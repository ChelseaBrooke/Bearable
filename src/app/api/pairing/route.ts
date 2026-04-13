import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { generatePairCode } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const joinBodySchema = z.object({
  pairCode: z.string().min(1).max(32),
});

function sessionUserId(session: Session | null): string | null {
  const id = (session?.user as { id?: string } | undefined)?.id;
  return id ?? null;
}

async function userHasOpenPairing(userId: string): Promise<boolean> {
  const existing = await prisma.pairing.findFirst({
    where: {
      status: { in: ['pending', 'active'] },
      OR: [{ userOneId: userId }, { userTwoId: userId }],
    },
    select: { id: true },
  });
  return Boolean(existing);
}

function mapPartner(
  pairing: { userOneId: string; userTwoId: string | null },
  userOne: {
    id: string;
    email: string;
    displayName: string | null;
    uploads: { id: string }[];
  },
  userTwo: {
    id: string;
    email: string;
    displayName: string | null;
    uploads: { id: string }[];
  } | null,
  currentUserId: string
) {
  if (pairing.userOneId === currentUserId) {
    if (!userTwo) return null;
    return {
      id: userTwo.id,
      displayName: userTwo.displayName,
      email: userTwo.email,
      hasActiveUpload: userTwo.uploads.length > 0,
    };
  }
  return {
    id: userOne.id,
    displayName: userOne.displayName,
    email: userOne.email,
    hasActiveUpload: userOne.uploads.length > 0,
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
        status: { not: 'cancelled' },
        OR: [{ userOneId: userId }, { userTwoId: userId }],
      },
      include: {
        userOne: {
          select: {
            id: true,
            email: true,
            displayName: true,
            uploads: { where: { isActive: true }, select: { id: true } },
          },
        },
        userTwo: {
          select: {
            id: true,
            email: true,
            displayName: true,
            uploads: { where: { isActive: true }, select: { id: true } },
          },
        },
      },
    });

    if (!pairing) {
      return NextResponse.json({ pairing: null });
    }

    const partner = mapPartner(pairing, pairing.userOne, pairing.userTwo, userId);

    return NextResponse.json({
      pairing: {
        id: pairing.id,
        pairCode: pairing.pairCode,
        status: pairing.status,
        partner,
      },
    });
  } catch (error) {
    console.error('GET /api/pairing error:', error);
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

    const body = await request.json().catch(() => ({}));

    if (body && typeof body === 'object' && 'pairCode' in body) {
      const parsed = joinBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid pairCode' },
          { status: 400 }
        );
      }

      const normalizedCode = parsed.data.pairCode.trim().toUpperCase();

      if (await userHasOpenPairing(userId)) {
        return NextResponse.json(
          { error: 'You already have an active pairing' },
          { status: 409 }
        );
      }

      const pending = await prisma.pairing.findFirst({
        where: { pairCode: normalizedCode, status: 'pending' },
      });

      if (!pending) {
        return NextResponse.json({ error: 'Invalid or expired pair code' }, { status: 404 });
      }

      if (pending.userOneId === userId) {
        return NextResponse.json({ error: 'You cannot join your own pairing' }, { status: 400 });
      }

      const updated = await prisma.pairing.update({
        where: { id: pending.id },
        data: { userTwoId: userId, status: 'active' },
      });

      return NextResponse.json({ pairing: updated });
    }

    if (await userHasOpenPairing(userId)) {
      return NextResponse.json(
        { error: 'You already have an active pairing' },
        { status: 409 }
      );
    }

    let pairCode = generatePairCode();
    for (let attempt = 0; attempt < 10; attempt++) {
      const collision = await prisma.pairing.findUnique({
        where: { pairCode },
        select: { id: true },
      });
      if (!collision) break;
      pairCode = generatePairCode();
    }

    const stillCollides = await prisma.pairing.findUnique({
      where: { pairCode },
      select: { id: true },
    });
    if (stillCollides) {
      return NextResponse.json(
        { error: 'Could not generate a unique pair code. Try again.' },
        { status: 500 }
      );
    }

    const pairing = await prisma.pairing.create({
      data: {
        userOneId: userId,
        status: 'pending',
        pairCode,
      },
    });

    return NextResponse.json({ pairing });
  } catch (error) {
    console.error('POST /api/pairing error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    const userId = sessionUserId(session);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const open = await prisma.pairing.findFirst({
      where: {
        status: { in: ['pending', 'active'] },
        OR: [{ userOneId: userId }, { userTwoId: userId }],
      },
      select: { id: true },
    });

    if (!open) {
      return NextResponse.json({ error: 'No active pairing to cancel' }, { status: 404 });
    }

    await prisma.pairing.update({
      where: { id: open.id },
      data: { status: 'cancelled' },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/pairing error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
