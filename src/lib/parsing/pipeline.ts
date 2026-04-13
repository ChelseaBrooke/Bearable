import { extractScheduleWithVision, getOpenAiApiKey } from './ai-vision-extractor';
import { performOCR, extractTimeAnchors } from './ocr';
import { detectBlocksVisually } from './visual-parser';
import { parseTeamsSchedule } from './teams-parser';

export interface ParsedBlock {
  dayOfWeek: number;
  date?: string | null;
  startTime: string;
  endTime: string;
  blockType?: string;
  title?: string | null;
  confidence?: number | null;
}

/**
 * Main schedule image processing pipeline.
 *
 * Strategy (in order of preference):
 *
 *   1. **AI vision** (optional) — if `OPENAI_API_KEY` is set, sends a
 *      resized JPEG to OpenAI’s vision model. This reads the time axis
 *      and colored blocks like a human and is **much** more accurate
 *      than pixels or OCR for real Teams screenshots.
 *
 *   2. **Visual detection** — colored-pixel scan + OCR time anchors.
 *
 *   3. **OCR text parsing** — last resort pattern matching on raw text.
 *
 * Titles are never extracted — timing only.
 */
const SCHEDULE_LOG = '[Bearable][schedule]';

export async function processScheduleImage(
  imagePath: string,
  uploadType: 'day' | 'week',
  _userId: string,
  _uploadId: string
): Promise<ParsedBlock[]> {
  const openaiConfigured = Boolean(getOpenAiApiKey());
  console.info(`${SCHEDULE_LOG} Parse start`, {
    uploadType,
    openaiConfigured,
    model: process.env.OPENAI_VISION_MODEL?.trim() || 'gpt-4o-mini',
    imagePath: imagePath.replace(/\\/g, '/').split('/').pop(),
  });

  const aiBlocks = await extractScheduleWithVision(imagePath, uploadType);
  if (aiBlocks && aiBlocks.length > 0) {
    console.info(
      `${SCHEDULE_LOG} Using OpenAI vision output (${aiBlocks.length} blocks) — skipping local pixel/OCR heuristics`
    );
    return aiBlocks.map((b) => ({
      dayOfWeek: b.dayOfWeek,
      startTime: b.startTime,
      endTime: b.endTime,
      blockType: 'busy',
      title: null,
      confidence: 0.92,
    }));
  }

  if (openaiConfigured) {
    console.info(
      `${SCHEDULE_LOG} OpenAI is configured but vision returned no usable blocks — falling back to local pixel + OCR pipeline`
    );
  } else {
    console.info(`${SCHEDULE_LOG} OpenAI not configured — using local pixel + OCR pipeline`);
  }

  let ocrResult: Awaited<ReturnType<typeof performOCR>> | null = null;
  let timeAnchors: { time: string; y: number }[] | undefined;

  try {
    ocrResult = await performOCR(imagePath);
    if (ocrResult.words.length > 0) {
      const imgMeta = await getImageWidth(imagePath);
      timeAnchors = extractTimeAnchors(ocrResult.words, imgMeta);
    }
  } catch {
    /* OCR failures are non-fatal — visual parser can work without anchors */
  }

  try {
    const visualBlocks = await detectBlocksVisually(imagePath, uploadType, timeAnchors);

    if (visualBlocks.length > 0) {
      console.info(`${SCHEDULE_LOG} Local visual parser produced ${visualBlocks.length} block(s)`);
      return visualBlocks.map((b) => ({
        dayOfWeek: b.dayOfWeek,
        startTime: b.startTime,
        endTime: b.endTime,
        blockType: 'busy',
        title: null,
        confidence: 0.8,
      }));
    }
  } catch (err) {
    console.error('Visual parser error:', err);
  }

  if (ocrResult && ocrResult.text.trim().length > 10) {
    const textBlocks = parseTeamsSchedule(ocrResult.text, uploadType);
    console.info(`${SCHEDULE_LOG} OCR text heuristics produced ${textBlocks.length} block(s)`);
    return textBlocks.map((b) => ({
      ...b,
      title: null,
      confidence: b.confidence ?? 0.5,
    }));
  }

  console.warn(`${SCHEDULE_LOG} No blocks from any parser — returning empty array`);
  return [];
}

async function getImageWidth(imagePath: string): Promise<number> {
  const sharp = (await import('sharp')).default;
  const meta = await sharp(imagePath).metadata();
  return meta.width ?? 1400;
}
