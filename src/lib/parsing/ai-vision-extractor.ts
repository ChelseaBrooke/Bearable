import { readFile } from 'fs/promises';
import sharp from 'sharp';
import { z } from 'zod';

const blockSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});

const responseSchema = z.object({
  blocks: z.array(blockSchema),
});

export interface AiExtractedBlock {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

const MAX_EDGE = 1800;
const JPEG_QUALITY = 82;

const LOG = '[Bearable][OpenAI]';

/** `OPENAI_API_KEY` preferred; `OPEN_API_KEY` accepted as a common typo. */
export function getOpenAiApiKey(): string | undefined {
  const k =
    process.env.OPENAI_API_KEY?.trim() || process.env.OPEN_API_KEY?.trim();
  return k || undefined;
}

/** Safe preview for logs — never log the full secret. */
function maskApiKey(key: string): string {
  const t = key.trim();
  if (t.length <= 10) return '(set, too short to preview safely)';
  return `${t.slice(0, 7)}…${t.slice(-4)} (${t.length} chars)`;
}

/**
 * Uses a multimodal vision model to read a Microsoft Teams–style
 * calendar screenshot and return **busy time ranges only** (no titles).
 *
 * Requires `OPENAI_API_KEY` in the environment. When unset, callers
 * should skip this and use the heuristic parsers instead.
 */
export async function extractScheduleWithVision(
  imagePath: string,
  uploadType: 'day' | 'week'
): Promise<AiExtractedBlock[] | null> {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    console.info(
      `${LOG} OPENAI_API_KEY not set — vision step skipped (local parsers only). Use OPENAI_API_KEY (not OPEN_API_KEY).`
    );
    return null;
  }

  const model = process.env.OPENAI_VISION_MODEL?.trim() || 'gpt-4o-mini';
  console.info(
    `${LOG} Key loaded: ${maskApiKey(apiKey)} | model=${model} | uploadType=${uploadType}`
  );

  let base64: string;
  let mime: string;
  try {
    const buf = await readFile(imagePath);
    const processed = await sharp(buf)
      .rotate()
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
    base64 = processed.toString('base64');
    mime = 'image/jpeg';
    console.info(
      `${LOG} Image prepared for API: ${mime}, ~${Math.round(processed.length / 1024)} KB (base64 payload larger)`
    );
  } catch (e) {
    console.error(`${LOG} Could not read/resize image`, e);
    return null;
  }

  const dayHint =
    uploadType === 'day'
      ? 'The screenshot is a SINGLE-DAY view. Put every busy block on dayOfWeek 0 (Monday slot in the schema — we remap later).'
      : 'The screenshot is a WEEK view. Map each column to dayOfWeek: leftmost visible workday column = 0 (Monday), then 1=Tuesday … 6=Sunday. If only Mon–Fri are shown, use 0–4 only.';

  const system = `You are a precise calendar reader. You output ONLY valid JSON, no markdown, no commentary.

The user will send a screenshot of a calendar grid (often Microsoft Teams). Your job is to list every **visible busy block** (colored meeting / focus / event rectangles) as a time range.

Rules:
- Use the **time labels on the left axis** (or top axis if horizontal) to determine start and end times. Align each block's top and bottom edges to the scale — do not guess from block height alone if labels exist.
- Times must be 24-hour strings "HH:mm" (e.g. 09:30, 14:00).
- dayOfWeek: integer 0 = Monday, 1 = Tuesday, … 6 = Sunday.
- ${dayHint}
- **Do not** include meeting titles, people names, or any text from inside blocks. Ignore all event labels.
- If two blocks overlap in time on the same day, merge into one range covering the union.
- If you cannot read the time axis reliably, return {"blocks": []}.
- Small gaps (e.g. 5 min between blocks) can stay separate if they are separate rectangles.

Output shape exactly:
{"blocks":[{"dayOfWeek":0,"startTime":"09:00","endTime":"10:30"}, ...]}`;

  try {
    console.info(`${LOG} POST https://api.openai.com/v1/chat/completions …`);
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0.1,
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract all busy time blocks from this calendar screenshot as JSON only.',
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mime};base64,${base64}`,
                  detail: 'high',
                },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(
        `${LOG} API HTTP ${res.status} — key may be invalid, expired, or lacks billing. Body (truncated):`,
        errText.slice(0, 400)
      );
      if (res.status === 401) {
        console.error(`${LOG} 401 Unauthorized — check that OPENAI_API_KEY is correct and starts with sk-`);
      }
      return null;
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) {
      console.warn(`${LOG} API returned 200 but empty message content — treating as no blocks`);
      return null;
    }

    const jsonStr = extractJsonObject(raw);
    if (!jsonStr) {
      console.warn(
        `${LOG} Could not extract JSON object from model reply (first 200 chars):`,
        raw.slice(0, 200)
      );
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      console.warn(`${LOG} JSON.parse failed on extracted snippet`);
      return null;
    }

    const validated = responseSchema.safeParse(parsed);
    if (!validated.success) {
      console.warn(
        `${LOG} Response failed schema check — expected {"blocks":[{"dayOfWeek",...}]}. Zod:`,
        validated.error.flatten()
      );
      return null;
    }

    const blocks = validated.data.blocks
      .filter((b) => b.startTime < b.endTime)
      .map((b) => ({
        dayOfWeek: b.dayOfWeek,
        startTime: b.startTime,
        endTime: b.endTime,
      }));

    const deduped = dedupeBlocks(blocks);
    if (deduped.length === 0) {
      console.info(
        `${LOG} API OK and JSON valid, but 0 busy blocks after filters — model may not see events in this image`
      );
    } else {
      console.info(
        `${LOG} Success — ${deduped.length} block(s). Sample:`,
        deduped.slice(0, 3).map((b) => `${b.dayOfWeek}:${b.startTime}-${b.endTime}`).join(', ')
      );
    }
    return deduped;
  } catch (e) {
    console.error(`${LOG} Network or unexpected error`, e);
    return null;
  }
}

function extractJsonObject(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    const inner = fenced[1].trim();
    if (inner.startsWith('{')) return inner;
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  return null;
}

function dedupeBlocks(blocks: AiExtractedBlock[]): AiExtractedBlock[] {
  const seen = new Set<string>();
  return blocks.filter((b) => {
    const k = `${b.dayOfWeek}|${b.startTime}|${b.endTime}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
