import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gt, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, matchQueue, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { matchRequestSchema } from '@/lib/validators';
import { canonicalUserPair, generateId } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { RATE_LIMITS } from '@/lib/constants';

/**
 * Random 1:1 Stranger Matchmaker.
 * Prefers same mood tag & (if opted-in) same coarse city cell, falling back to any waiting stranger.
 */
export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('match', ctx.userId, RATE_LIMITS.MATCH_PER_MIN, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many match attempts. Wait a few seconds.' }, { status: 429 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body defaults
  }

  const parsed = matchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid match request' }, { status: 400 });
  }

  const { moodTag, preferNearby } = parsed.data;
  const db = getDb();
  const blockedIds = await getBlockedUserIds(ctx.userId);
  const cutoff = new Date(Date.now() - 3 * 60 * 1000);

  // Clean stale queue entries
  await db
    .delete(matchQueue)
    .where(and(eq(matchQueue.userId, ctx.userId)));

  const candidates = await db
    .select()
    .from(matchQueue)
    .where(and(ne(matchQueue.userId, ctx.userId), gt(matchQueue.enqueuedAt, cutoff)))
    .orderBy(asc(matchQueue.enqueuedAt))
    .limit(25);

  const filtered = candidates.filter((c) => !blockedIds.has(c.userId));

  // Rank candidates: nearby + same mood > same mood > any
  const myCell = ctx.profile.locationOptIn ? ctx.profile.coarseCellHash : null;
  let picked =
    (preferNearby && myCell
      ? filtered.find((c) => c.coarseCellHash === myCell && c.moodTag === moodTag)
      : undefined) ??
    filtered.find((c) => c.moodTag === moodTag) ??
    (preferNearby && myCell ? filtered.find((c) => c.coarseCellHash === myCell) : undefined) ??
    filtered[0];

  if (!picked) {
    // No waiting stranger — enqueue caller
    await db
      .insert(matchQueue)
      .values({
        userId: ctx.userId,
        moodTag,
        preferNearby: Boolean(preferNearby && myCell),
        coarseCellHash: preferNearby && myCell ? myCell : null,
        enqueuedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: matchQueue.userId,
        set: {
          moodTag,
          preferNearby: Boolean(preferNearby && myCell),
          coarseCellHash: preferNearby && myCell ? myCell : null,
          enqueuedAt: new Date(),
        },
      });

    return NextResponse.json({ matched: false, status: 'waiting', moodTag });
  }

  // Remove matched peer from queue and create/open direct thread
  await db.delete(matchQueue).where(eq(matchQueue.userId, picked.userId));

  const [userAId, userBId] = canonicalUserPair(ctx.userId, picked.userId);
  const existing = await db
    .select()
    .from(directThreads)
    .where(and(eq(directThreads.userAId, userAId), eq(directThreads.userBId, userBId)))
    .limit(1);

  let thread = existing[0];
  if (!thread) {
    const [created] = await db
      .insert(directThreads)
      .values({
        id: generateId('dm'),
        userAId,
        userBId,
        topicTag: moodTag,
        burnOnRead: false,
        status: 'active',
        lastMessageAt: new Date(),
      })
      .returning();
    thread = created;
  } else if (thread.status !== 'blocked') {
    const [updated] = await db
      .update(directThreads)
      .set({ status: 'active', topicTag: moodTag, lastMessageAt: new Date() })
      .where(eq(directThreads.id, thread.id))
      .returning();
    thread = updated;
  }

  const peerRows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, picked.userId))
    .limit(1);

  return NextResponse.json({
    matched: true,
    thread: {
      id: thread.id,
      topicTag: thread.topicTag,
      burnOnRead: thread.burnOnRead,
      status: thread.status,
      lastMessageAt: thread.lastMessageAt.toISOString(),
      peer: peerRows[0] ? toPublicPersona(peerRows[0], true) : null,
    },
  });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  const db = getDb();
  await db.delete(matchQueue).where(eq(matchQueue.userId, ctx.userId));
  return NextResponse.json({ leftQueue: true });
}
