import type { ParsedBlock } from './pipeline';

/**
 * Day name variants mapped to dayOfWeek index (0=Monday in our system).
 * Teams can show full names, abbreviations, or partial matches.
 */
const DAY_PATTERNS: [RegExp, number][] = [
  [/\b(?:mon(?:day)?)\b/i, 0],
  [/\b(?:tue(?:s(?:day)?)?)\b/i, 1],
  [/\b(?:wed(?:nes(?:day)?)?)\b/i, 2],
  [/\b(?:thu(?:rs(?:day)?)?)\b/i, 3],
  [/\b(?:fri(?:day)?)\b/i, 4],
  [/\b(?:sat(?:ur(?:day)?)?)\b/i, 5],
  [/\b(?:sun(?:day)?)\b/i, 6],
];

/**
 * Common time formats in Teams screenshots.
 */
const TIME_PATTERN = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM|am|pm|a\.m\.|p\.m\.)?/;
const TIME_LINE = /^.*?(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm|a\.m\.|p\.m\.)?)\s*$/;

const TIME_RANGE =
  /(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)\s*[-–—to]+\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)/gi;

/**
 * Parse a time string like "9:30 AM", "14:00", "2 PM" into "HH:mm" 24h format.
 */
function parseTime(raw: string): string | null {
  const m = raw.match(TIME_PATTERN);
  if (!m) return null;

  let hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = (m[3] || '').replace(/\./g, '').toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

/**
 * Identify which day of the week a line of text refers to.
 */
function detectDay(text: string): number | null {
  for (const [pattern, day] of DAY_PATTERNS) {
    if (pattern.test(text)) return day;
  }
  return null;
}

/**
 * Try to extract time ranges from a line of text.
 * e.g. "9:00 AM - 10:30 AM  Team standup" → { start, end, title }
 */
function extractTimeRanges(text: string): { start: string; end: string; title: string }[] {
  const results: { start: string; end: string; title: string }[] = [];
  let match;
  const regex = new RegExp(TIME_RANGE.source, 'gi');

  while ((match = regex.exec(text)) !== null) {
    const start = parseTime(match[1]);
    const end = parseTime(match[2]);
    if (start && end && start < end) {
      const titlePart = text.substring(match.index + match[0].length).trim();
      const title = titlePart.replace(/^[-–—|:,]\s*/, '').trim();
      results.push({ start, end, title: title || '' });
    }
  }

  return results;
}

/**
 * Detect standalone time labels that form a time axis (the left column of a calendar).
 */
function extractTimeAxis(lines: string[]): string[] {
  const times: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 20) continue;
    const parsed = parseTime(trimmed);
    if (parsed) times.push(parsed);
  }
  return times;
}

/**
 * Parse Teams calendar screenshot OCR text into schedule blocks.
 *
 * Strategies (tried in order):
 *   1. Look for explicit time ranges (e.g., "9:00 AM - 10:00 AM Meeting")
 *   2. Look for time labels + adjacent event text
 *   3. Infer blocks from time axis positions
 */
export function parseTeamsSchedule(
  ocrText: string,
  uploadType: 'day' | 'week'
): ParsedBlock[] {
  const lines = ocrText.split('\n').map((l) => l.trim()).filter(Boolean);
  const blocks: ParsedBlock[] = [];

  let currentDay = uploadType === 'day' ? 0 : -1;

  const timeRangeBlocks = tryTimeRangeExtraction(lines, uploadType);
  if (timeRangeBlocks.length > 0) return timeRangeBlocks;

  const timeAxis = extractTimeAxis(lines);
  const hasTimeAxis = timeAxis.length >= 3;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const detectedDay = detectDay(line);
    if (detectedDay !== null) {
      currentDay = detectedDay;
      continue;
    }

    const ranges = extractTimeRanges(line);
    for (const range of ranges) {
      blocks.push({
        dayOfWeek: currentDay >= 0 ? currentDay : 0,
        startTime: range.start,
        endTime: range.end,
        blockType: 'busy',
        title: range.title || null,
        confidence: 0.7,
      });
    }
  }

  if (blocks.length === 0 && hasTimeAxis && timeAxis.length >= 2) {
    return inferBlocksFromTimeAxis(timeAxis, lines, currentDay);
  }

  return deduplicateBlocks(blocks);
}

/**
 * First-pass strategy: scan all lines for explicit time ranges.
 */
function tryTimeRangeExtraction(lines: string[], uploadType: 'day' | 'week'): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  let currentDay = uploadType === 'day' ? 0 : -1;

  for (const line of lines) {
    const dayDetected = detectDay(line);
    if (dayDetected !== null) {
      currentDay = dayDetected;
    }

    const ranges = extractTimeRanges(line);
    for (const range of ranges) {
      blocks.push({
        dayOfWeek: currentDay >= 0 ? currentDay : 0,
        startTime: range.start,
        endTime: range.end,
        blockType: 'busy',
        title: range.title || null,
        confidence: 0.8,
      });
    }
  }

  return deduplicateBlocks(blocks);
}

/**
 * Fallback: infer busy blocks from a detected time axis.
 * If we see time labels but no explicit ranges, assume busy
 * blocks between consecutive time labels.
 */
function inferBlocksFromTimeAxis(
  timeAxis: string[],
  lines: string[],
  defaultDay: number
): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  const sorted = Array.from(new Set(timeAxis)).sort();

  const nonTimeLines = lines.filter((l) => {
    const trimmed = l.trim();
    return trimmed.length > 3 && !parseTime(trimmed) && !detectDay(trimmed);
  });

  const hasContent = nonTimeLines.length > 0;

  if (hasContent && sorted.length >= 2) {
    for (let i = 0; i < sorted.length - 1; i++) {
      blocks.push({
        dayOfWeek: defaultDay >= 0 ? defaultDay : 0,
        startTime: sorted[i],
        endTime: sorted[i + 1],
        blockType: 'busy',
        title: nonTimeLines[i] || null,
        confidence: 0.4,
      });
    }
  }

  return blocks;
}

function deduplicateBlocks(blocks: ParsedBlock[]): ParsedBlock[] {
  const seen = new Set<string>();
  return blocks.filter((b) => {
    const key = `${b.dayOfWeek}:${b.startTime}:${b.endTime}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
