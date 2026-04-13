import sharp from 'sharp';

interface DetectedBlock {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

const RESIZE_WIDTH = 1400;
const MIN_BLOCK_HEIGHT_RATIO = 0.015;
const MERGE_GAP_PX = 6;
const EVENT_THRESHOLD = 0.20;

/**
 * Detects schedule blocks by analyzing pixel colors in the image.
 *
 * Instead of trying to OCR text, this scans for colored rectangles
 * (the event blocks Teams renders) and maps their vertical position
 * to time slots. Much more reliable than text extraction for
 * calendar screenshots.
 */
export async function detectBlocksVisually(
  imagePath: string,
  uploadType: 'day' | 'week',
  timeAnchors?: { time: string; y: number }[]
): Promise<DetectedBlock[]> {
  const { data, info } = await sharp(imagePath)
    .resize(RESIZE_WIDTH, null, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;

  const gridBounds = findGridBounds(data, width, height, channels);
  const { left: gLeft, top: gTop, right: gRight, bottom: gBottom } = gridBounds;
  const gridWidth = gRight - gLeft;
  const gridHeight = gBottom - gTop;

  if (gridWidth < 50 || gridHeight < 50) return [];

  const numDays = uploadType === 'day' ? 1 : detectDayCount(data, width, height, channels, gridBounds);
  const colWidth = gridWidth / numDays;

  const timeMap = buildTimeMapper(gTop, gBottom, timeAnchors);

  const blocks: DetectedBlock[] = [];

  for (let col = 0; col < numDays; col++) {
    const colLeft = Math.round(gLeft + col * colWidth + colWidth * 0.04);
    const colRight = Math.round(gLeft + (col + 1) * colWidth - colWidth * 0.04);
    const sampleStep = Math.max(1, Math.round((colRight - colLeft) / 30));

    const rowHasEvent: boolean[] = [];

    for (let y = gTop; y < gBottom; y++) {
      let eventCount = 0;
      let total = 0;

      for (let x = colLeft; x < colRight; x += sampleStep) {
        const idx = (y * width + x) * channels;
        if (isEventPixel(data[idx], data[idx + 1], data[idx + 2])) {
          eventCount++;
        }
        total++;
      }

      rowHasEvent.push(total > 0 && eventCount / total >= EVENT_THRESHOLD);
    }

    const runs = extractRuns(rowHasEvent, MERGE_GAP_PX);

    const minRunPx = Math.max(4, Math.round(gridHeight * MIN_BLOCK_HEIGHT_RATIO));
    const filtered = runs.filter((r) => r.end - r.start >= minRunPx);

    for (const run of filtered) {
      const startTime = timeMap(gTop + run.start);
      const endTime = timeMap(gTop + run.end);

      if (startTime && endTime && startTime < endTime) {
        blocks.push({
          dayOfWeek: uploadType === 'day' ? 0 : col,
          startTime,
          endTime,
        });
      }
    }
  }

  return blocks;
}

/**
 * A pixel is considered part of an event block if it has noticeable
 * color saturation — i.e. it's not white, gray, or black.
 */
function isEventPixel(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  if (max < 70) return false;
  if (min > 235) return false;

  const satRange = max - min;
  if (satRange < 22) return false;

  const lightness = (r + g + b) / 3;
  if (lightness > 232 && satRange < 35) return false;

  return true;
}

function isGridLinePixel(r: number, g: number, b: number): boolean {
  const avg = (r + g + b) / 3;
  const maxDiff = Math.max(Math.abs(r - avg), Math.abs(g - avg), Math.abs(b - avg));
  return avg > 195 && avg < 248 && maxDiff < 8;
}

/**
 * Estimate where the actual calendar grid lives inside the screenshot.
 *
 * Scans for the densest region of horizontal grid lines (light gray rows
 * spanning most of the width) and vertical structure.
 */
function findGridBounds(
  data: Buffer,
  width: number,
  height: number,
  channels: number
): { left: number; top: number; right: number; bottom: number } {
  const step = 3;

  const sampleX0 = Math.round(width * 0.12);
  const sampleX1 = Math.round(width * 0.95);

  let firstGridRow = Math.round(height * 0.06);
  let lastGridRow = Math.round(height * 0.96);

  for (let y = Math.round(height * 0.02); y < Math.round(height * 0.30); y++) {
    let grayCount = 0;
    let total = 0;
    for (let x = sampleX0; x < sampleX1; x += step) {
      const idx = (y * width + x) * channels;
      if (isGridLinePixel(data[idx], data[idx + 1], data[idx + 2])) grayCount++;
      total++;
    }
    if (total > 0 && grayCount / total > 0.35) {
      firstGridRow = y;
      break;
    }
  }

  for (let y = height - 1; y > Math.round(height * 0.60); y--) {
    let grayCount = 0;
    let total = 0;
    for (let x = sampleX0; x < sampleX1; x += step) {
      const idx = (y * width + x) * channels;
      if (isGridLinePixel(data[idx], data[idx + 1], data[idx + 2])) grayCount++;
      total++;
    }
    if (total > 0 && grayCount / total > 0.35) {
      lastGridRow = y;
      break;
    }
  }

  let gridLeft = Math.round(width * 0.06);
  for (let x = Math.round(width * 0.03); x < Math.round(width * 0.20); x++) {
    let grayCount = 0;
    let total = 0;
    for (let y = firstGridRow; y < lastGridRow; y += step * 2) {
      const idx = (y * width + x) * channels;
      if (isGridLinePixel(data[idx], data[idx + 1], data[idx + 2])) grayCount++;
      total++;
    }
    if (total > 0 && grayCount / total > 0.15) {
      gridLeft = x;
      break;
    }
  }

  return {
    left: gridLeft,
    top: firstGridRow,
    right: Math.round(width * 0.98),
    bottom: lastGridRow,
  };
}

/**
 * Try to figure out whether this is a 5-day or 7-day week view by
 * checking whether the rightmost two seventh-width columns contain
 * any vertical grid lines.
 */
function detectDayCount(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  bounds: { left: number; top: number; right: number; bottom: number }
): number {
  const gridWidth = bounds.right - bounds.left;
  const seventhWidth = gridWidth / 7;

  let weekendActivity = 0;
  let totalSamples = 0;
  const step = 4;

  for (let dayIdx = 5; dayIdx < 7; dayIdx++) {
    const colCenter = Math.round(bounds.left + (dayIdx + 0.5) * seventhWidth);
    for (let y = bounds.top; y < bounds.bottom; y += step) {
      const idx = (y * width + colCenter) * channels;
      if (isEventPixel(data[idx], data[idx + 1], data[idx + 2])) {
        weekendActivity++;
      }
      totalSamples++;
    }
  }

  if (totalSamples > 0 && weekendActivity / totalSamples > 0.03) {
    return 7;
  }

  const fiveColWidth = gridWidth / 5;
  const sevenColWidth = gridWidth / 7;
  let fiveScore = 0;
  let sevenScore = 0;

  for (let y = bounds.top + 10; y < bounds.top + 40 && y < bounds.bottom; y++) {
    for (let d = 1; d < 5; d++) {
      const x5 = Math.round(bounds.left + d * fiveColWidth);
      const idx5 = (y * width + x5) * channels;
      if (isGridLinePixel(data[idx5], data[idx5 + 1], data[idx5 + 2])) fiveScore++;
    }
    for (let d = 1; d < 7; d++) {
      const x7 = Math.round(bounds.left + d * sevenColWidth);
      const idx7 = (y * width + x7) * channels;
      if (isGridLinePixel(data[idx7], data[idx7 + 1], data[idx7 + 2])) sevenScore++;
    }
  }

  const normalizedFive = fiveScore / 4;
  const normalizedSeven = sevenScore / 6;

  return normalizedSeven > normalizedFive * 1.1 ? 7 : 5;
}

/**
 * Build a function that converts a pixel Y coordinate to an "HH:mm"
 * time string.
 *
 * If OCR-detected time labels with positions are available, uses
 * linear interpolation between them. Otherwise falls back to a fixed
 * range based on the grid bounds.
 */
function buildTimeMapper(
  gridTop: number,
  gridBottom: number,
  anchors?: { time: string; y: number }[]
): (y: number) => string | null {
  const gridHeight = gridBottom - gridTop;

  if (anchors && anchors.length >= 2) {
    const sorted = [...anchors].sort((a, b) => a.y - b.y);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const firstMins = timeToMinutes(first.time);
    const lastMins = timeToMinutes(last.time);

    if (firstMins !== null && lastMins !== null && lastMins > firstMins) {
      return (y: number) => {
        const ratio = (y - first.y) / (last.y - first.y);
        const mins = firstMins + ratio * (lastMins - firstMins);
        return minutesToRoundedTime(mins);
      };
    }
  }

  const defaultStartMins = 7 * 60;
  const defaultEndMins = 19 * 60;

  return (y: number) => {
    const ratio = (y - gridTop) / gridHeight;
    if (ratio < -0.02 || ratio > 1.02) return null;
    const mins = defaultStartMins + ratio * (defaultEndMins - defaultStartMins);
    return minutesToRoundedTime(mins);
  };
}

function timeToMinutes(t: string): number | null {
  const parts = t.split(':').map(Number);
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
}

function minutesToRoundedTime(mins: number): string {
  const clamped = Math.max(0, Math.min(mins, 23 * 60 + 59));
  const rounded = Math.round(clamped / 15) * 15;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Find contiguous runs of `true` values, merging small gaps.
 */
function extractRuns(
  flags: boolean[],
  mergeGap: number
): { start: number; end: number }[] {
  const raw: { start: number; end: number }[] = [];
  let inRun = false;
  let start = 0;

  for (let i = 0; i < flags.length; i++) {
    if (flags[i] && !inRun) {
      inRun = true;
      start = i;
    } else if (!flags[i] && inRun) {
      raw.push({ start, end: i });
      inRun = false;
    }
  }
  if (inRun) raw.push({ start, end: flags.length });

  if (raw.length === 0) return [];

  const merged: { start: number; end: number }[] = [{ ...raw[0] }];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    if (raw[i].start - prev.end <= mergeGap) {
      prev.end = raw[i].end;
    } else {
      merged.push({ ...raw[i] });
    }
  }

  return merged;
}
