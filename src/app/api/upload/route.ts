import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { processScheduleImage } from '@/lib/parsing/pipeline';

const uploadTypeSchema = z.enum(['day', 'week']);

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function sessionUserId(session: Session | null): string | null {
  const id = (session?.user as { id?: string } | undefined)?.id;
  return id ?? null;
}

function extFromMime(mime: string): string | null {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  return null;
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = sessionUserId(session);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const uploadTypeRaw = formData.get('uploadType');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing file' }, { status: 400 });
    }

    const uploadTypeParsed = uploadTypeSchema.safeParse(
      typeof uploadTypeRaw === 'string' ? uploadTypeRaw : ''
    );
    if (!uploadTypeParsed.success) {
      return NextResponse.json(
        { error: uploadTypeParsed.error.issues[0]?.message ?? 'Invalid uploadType' },
        { status: 400 }
      );
    }
    const uploadType = uploadTypeParsed.data;

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File must be 10MB or smaller' }, { status: 400 });
    }

    const mime = (file.type || '').toLowerCase();
    const origName = file.name || 'image';
    let ext = path.extname(origName).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      const fromMime = extFromMime(mime);
      if (!fromMime) {
        return NextResponse.json(
          { error: 'Invalid file type. Use png, jpg, jpeg, or webp' },
          { status: 400 }
        );
      }
      ext = fromMime;
    }

    if (mime && !ALLOWED_MIME.has(mime)) {
      return NextResponse.json(
        { error: 'Invalid file type. Use png, jpg, jpeg, or webp' },
        { status: 400 }
      );
    }

    const uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadDir, { recursive: true });

    const filename = `${userId}_${Date.now()}_${randomUUID()}${ext}`;
    const absolutePath = path.join(uploadDir, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(absolutePath, buffer);

    const imagePath = path.posix.join('uploads', filename);

    const now = new Date();

    const upload = await prisma.$transaction(async (tx) => {
      await tx.scheduleUpload.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false, replacedAt: now },
      });

      return tx.scheduleUpload.create({
        data: {
          userId,
          imagePath,
          uploadType,
          sourceTimezone: user.timezone,
          isActive: true,
          processingStatus: 'pending',
        },
      });
    });

    try {
      const parsedBlocks = await processScheduleImage(
        absolutePath,
        uploadType,
        userId,
        upload.id
      );

      const processedAt = new Date();

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.scheduleUpload.update({
          where: { id: upload.id },
          data: {
            processingStatus: 'completed',
            processedAt,
          },
        });

        await tx.scheduleBlock.createMany({
          data: parsedBlocks.map((b) => ({
            scheduleUploadId: upload.id,
            userId,
            dayOfWeek: b.dayOfWeek,
            date: b.date ?? null,
            startTime: b.startTime,
            endTime: b.endTime,
            blockType: b.blockType ?? 'busy',
            title: b.title ?? null,
            confidence: b.confidence ?? null,
          })),
        });

        const blocks = await tx.scheduleBlock.findMany({
          where: { scheduleUploadId: upload.id },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        });

        return { upload: updated, blocks };
      });

      return NextResponse.json(result);
    } catch (parseError) {
      console.error('Schedule image parse error:', parseError);

      const failed = await prisma.scheduleUpload.update({
        where: { id: upload.id },
        data: { processingStatus: 'failed', processedAt: new Date() },
      });

      return NextResponse.json({
        upload: failed,
        blocks: [],
        error: 'Could not parse the screenshot',
      });
    }
  } catch (error) {
    console.error('POST /api/upload error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
