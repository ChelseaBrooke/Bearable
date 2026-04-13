import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { timeToMinutes } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const blockSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(timeRegex, 'startTime must be HH:mm'),
  endTime: z.string().regex(timeRegex, 'endTime must be HH:mm'),
  blockType: z.enum(['busy', 'free', 'tentative']).optional(),
  title: z.string().max(200).nullable().optional(),
});

const manualScheduleSchema = z
  .object({
    uploadType: z.enum(['day', 'week']),
    blocks: z.array(blockSchema).min(1, 'At least one block is required'),
  })
  .superRefine((data, ctx) => {
    data.blocks.forEach((b, i) => {
      const start = timeToMinutes(b.startTime);
      const end = timeToMinutes(b.endTime);
      if (start >= end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Block ${i + 1}: startTime must be before endTime`,
          path: ['blocks', i, 'endTime'],
        });
      }
    });
  });

function sessionUserId(session: Session | null): string | null {
  const id = (session?.user as { id?: string } | undefined)?.id;
  return id ?? null;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = sessionUserId(session);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const upload = await prisma.scheduleUpload.findFirst({
      where: { userId, isActive: true },
      include: {
        blocks: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
      },
    });

    if (!upload) {
      return NextResponse.json({ upload: null, blocks: [] });
    }

    const { blocks, ...rest } = upload;
    return NextResponse.json({ upload: rest, blocks });
  } catch (error) {
    console.error('GET /api/schedule error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = sessionUserId(session);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = manualScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request body' },
        { status: 400 }
      );
    }

    const { uploadType, blocks } = parsed.data;

    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const now = new Date();

    const { upload, createdBlocks } = await prisma.$transaction(async (tx) => {
      await tx.scheduleUpload.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false, replacedAt: now },
      });

      const upload = await tx.scheduleUpload.create({
        data: {
          userId,
          imagePath: 'manual',
          uploadType,
          sourceTimezone: dbUser.timezone,
          isActive: true,
          processingStatus: 'completed',
          processedAt: now,
        },
      });

      await tx.scheduleBlock.createMany({
        data: blocks.map((b) => ({
          scheduleUploadId: upload.id,
          userId,
          dayOfWeek: b.dayOfWeek,
          date: null,
          startTime: b.startTime,
          endTime: b.endTime,
          blockType: b.blockType ?? 'busy',
          title: b.title ?? null,
        })),
      });

      const createdBlocks = await tx.scheduleBlock.findMany({
        where: { scheduleUploadId: upload.id },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      });

      return { upload, createdBlocks };
    });

    return NextResponse.json({ upload, blocks: createdBlocks });
  } catch (error) {
    console.error('POST /api/schedule error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
