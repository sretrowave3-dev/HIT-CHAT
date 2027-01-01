import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { directThreads } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile } from '@/lib/session';
import { presenceCache } from '@/lib/cache';
import type { RtcSignalItem } from '@/lib/cache/presence-cache';
import { generateId } from '@/lib/security';

const signalSchema = z.object({
  threadId: z.string().min(1).max(80),
  toUserId: z.string().min(1).max(80),
  type: z.enum(['offer', 'answer', 'ice', 'activity', 'hangup', 'ring']),
  payload: z.unknown(),
});

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const threadId = searchParams.get('threadId') ?? undefined;
  const signals = presenceCache.drainSignals(ctx.userId, threadId);
  return NextResponse.json({ signals });
}

export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = signalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid signal payload' }, { status: 400 });
  }

  const { threadId, toUserId, type, payload } = parsed.data;
  const blockedIds = await getBlockedUserIds(ctx.userId);
  if (blockedIds.has(toUserId)) {
    return NextResponse.json({ error: 'Blocked user' }, { status: 403 });
  }

  const db = getDb();
  const thread = await db
    .select({ id: directThreads.id })
    .from(directThreads)
    .where(
      and(
        eq(directThreads.id, threadId),
        or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
      )
    )
    .limit(1);

  if (thread.length === 0) {
    return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
  }

  const item: RtcSignalItem = {
    id: generateId('sig'),
    fromUserId: ctx.userId,
    toUserId,
    threadId,
    type,
    payload,
    createdAt: Date.now(),
  };

  presenceCache.pushSignal(item);
  return NextResponse.json({ sent: true, id: item.id });
}
