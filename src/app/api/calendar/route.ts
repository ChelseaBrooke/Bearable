import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

function sessionUserId(session: Session | null): string | null {
  const id = (session?.user as { id?: string } | undefined)?.id;
  return id ?? null;
}

async function loadUserSchedulePayload(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      displayName: true,
      timezone: true,
      uploads: {
        where: { isActive: true },
        take: 1,
        include: {
          blocks: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        },
      },
    },
  });

  if (!user) return null;

  const active = user.uploads[0];
  return {
    id: user.id,
    displayName: user.displayName,
    timezone: user.timezone,
    blocks: active?.blocks ?? [],
  };
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = sessionUserId(session);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const pairing = await prisma.pairing.findFirst({
      where: {
        status: 'active',
        OR: [{ userOneId: userId }, { userTwoId: userId }],
      },
      select: { userOneId: true, userTwoId: true },
    });

    if (!pairing || !pairing.userTwoId) {
      return NextResponse.json(
        { error: 'You must have an active pairing to view the shared calendar' },
        { status: 403 }
      );
    }

    const viewer = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });

    const partnerId =
      pairing.userOneId === userId ? pairing.userTwoId : pairing.userOneId;

    const [userA, userB] = await Promise.all([
      loadUserSchedulePayload(userId),
      loadUserSchedulePayload(partnerId),
    ]);

    if (!userA) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({
      displayTimezone: viewer?.timezone ?? userA.timezone,
      userA,
      userB,
    });
  } catch (error) {
    console.error('GET /api/calendar error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
