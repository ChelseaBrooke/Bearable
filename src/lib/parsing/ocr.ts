import { createWorker } from 'tesseract.js';

let cachedWorker: Awaited<ReturnType<typeof createWorker>> | null = null;

async function getWorker() {
  if (!cachedWorker) {
    cachedWorker = await createWorker('eng');
  }
  return cachedWorker;
}

export interface OcrWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface OcrResult {
  text: string;
  words: OcrWord[];
}

/**
 * Run OCR on an image and return both the raw text and individual
 * word bounding boxes. The bounding boxes let the visual parser
 * calibrate its time-axis mapping against actual time labels.
 */
export async function performOCR(imagePath: string): Promise<OcrResult> {
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(imagePath);
    const words: OcrWord[] = (data.words || []).map((w: any) => ({
      text: w.text,
      confidence: w.confidence,
      bbox: w.bbox,
    }));
    return { text: data.text, words };
  } catch (error) {
    console.error('OCR failed:', error);
    return { text: '', words: [] };
  }
}

const TIME_RE = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM|am|pm|a\.?m\.?|p\.?m\.?)?$/;

/**
 * Scan OCR words for anything that looks like a time label and return
 * its value plus its vertical pixel position. These anchors let the
 * visual parser know which Y coordinate corresponds to which hour.
 */
export function extractTimeAnchors(
  words: OcrWord[],
  imageWidth: number
): { time: string; y: number }[] {
  const anchors: { time: string; y: number }[] = [];

  const leftEdge = imageWidth * 0.15;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];

    if (w.bbox.x0 > leftEdge) continue;
    if (w.confidence < 40) continue;

    let text = w.text.trim();

    if (i + 1 < words.length) {
      const next = words[i + 1];
      if (
        next.bbox.x0 < leftEdge &&
        Math.abs(next.bbox.y0 - w.bbox.y0) < 10 &&
        /^(AM|PM|am|pm|a\.?m\.?|p\.?m\.?)$/.test(next.text.trim())
      ) {
        text = text + ' ' + next.text.trim();
      }
    }

    const parsed = parseTimeLabel(text);
    if (parsed) {
      const yCenter = (w.bbox.y0 + w.bbox.y1) / 2;
      anchors.push({ time: parsed, y: yCenter });
    }
  }

  const seen = new Set<string>();
  return anchors.filter((a) => {
    if (seen.has(a.time)) return false;
    seen.add(a.time);
    return true;
  });
}

function parseTimeLabel(text: string): string | null {
  const cleaned = text.replace(/[^0-9:aApPmM. ]/g, '').trim();
  const m = cleaned.match(TIME_RE);
  if (!m) return null;

  let hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = (m[3] || '').replace(/\./g, '').toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  if (hours > 23 || minutes > 59) return null;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
