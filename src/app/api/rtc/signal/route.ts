import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gt, inArray, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { directThreads, profiles, rtcSignals } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { presenceCache } from '@/lib/cache';
import { generateId } from '@/lib/security';

const signalSchema = z.object({
  threadId: z.string().min(1).max(80),
  toUserId: z.string().min(1).max(80),
  type: z.enum(['offer', 'answer', 'ice', 'activity', 'hangup', 'ring']),
  payload: z.unknown(),
});

const SIGNAL_TTL_MS = 90 * 1000;

/**
 * Durable + RAM hybrid WebRTC signaling route.
 * Stores signals in Neon Postgres (90s TTL) so caller and callee reliably find each other
 * even when Vercel routes their requests to different serverless instances.
 *
 * Query params:
 * - ?threadId=...       -> drains unconsumed signals for an active call thread
 * - ?scope=incoming     -> peeks unconsumed incoming 'ring' signals globally (never consumes 'offer'/'ice' early!)
 */
export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const now = new Date();
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope');
  const threadId = searchParams.get('threadId') ?? undefined;

  // Opportunistic sweep of expired signals
  await db.delete(rtcSignals).where(lt(rtcSignals.expiresAt, now));

  // Global incoming call poll (returns active ringing calls without destroying pending offer/ICE)
  if (scope === 'incoming') {
    const blockedIds = await getBlockedUserIds(ctx.userId);
    const activeRows = await db
      .select()
      .from(rtcSignals)
      .where(
        and(
          eq(rtcSignals.toUserId, ctx.userId),
          eq(rtcSignals.consumed, false),
          gt(rtcSignals.expiresAt, now),
          inArray(rtcSignals.type, ['ring', 'offer', 'hangup'])
        )
      )
      .orderBy(asc(rtcSignals.createdAt))
      .limit(40);

    // Track latest state per thread (hangup cancels an earlier ring/offer)
    const callByThread = new Map<
      string,
      {
        threadId: string;
        fromUserId: string;
        hasRing: boolean;
        offer: unknown;
        createdAt: number;
      }
    >();

    for (const row of activeRows) {
      if (blockedIds.has(row.fromUserId)) continue;
      let parsedPayload: unknown = null;
      try {
        parsedPayload = JSON.parse(row.payload);
      } catch {
        parsedPayload = null;
      }

      if (row.type === 'hangup') {
        callByThread.delete(row.threadId);
        continue;
      }

      const existing = callByThread.get(row.threadId) ?? {
        threadId: row.threadId,
        fromUserId: row.fromUserId,
        hasRing: false,
        offer: null,
        createdAt: row.createdAt.getTime(),
      };
      if (row.type === 'ring') existing.hasRing = true;
      if (row.type === 'offer') existing.offer = parsedPayload;
      existing.createdAt = row.createdAt.getTime();
      callByThread.set(row.threadId, existing);
    }

    const incomingList = Array.from(callByThread.values()).filter(
      (c) => c.hasRing || c.offer !== null
    );

    if (incomingList.length === 0) {
      return NextResponse.json({ incoming: [] });
    }

    const callerIds = Array.from(new Set(incomingList.map((c) => c.fromUserId)));
    const callerProfiles = await db
      .select()
      .from(profiles)
      .where(inArray(profiles.userId, callerIds));
    const callerMap = new Map(callerProfiles.map((p) => [p.userId, toPublicPersona(p, true)]));

    return NextResponse.json({
      incoming: incomingList.map((c) => ({
        threadId: c.threadId,
        fromUserId: c.fromUserId,
        caller: callerMap.get(c.fromUserId) ?? null,
        offer: c.offer,
        createdAt: c.createdAt,
      })),
    });
  }

  // Active call drain for a specific thread (marks fetched signals consumed)
  const conditions = [
    eq(rtcSignals.toUserId, ctx.userId),
    eq(rtcSignals.consumed, false),
    gt(rtcSignals.expiresAt, now),
  ];
  if (threadId) {
    conditions.push(eq(rtcSignals.threadId, threadId));
  }

  const rows = await db
    .select()
    .from(rtcSignals)
    .where(and(...conditions))
    .orderBy(asc(rtcSignals.createdAt))
    .limit(60);

  if (rows.length > 0) {
    await db
      .update(rtcSignals)
      .set({ consumed: true })
      .where(
        inArray(
          rtcSignals.id,
          rows.map((r) => r.id)
        )
      );
  }

  // Merge any RAM signals too (for ultra-low-latency laptop mode)
  const ramSignals = presenceCache.drainSignals(ctx.userId, threadId);
  const seenIds = new Set(rows.map((r) => r.id));

  const signals = [
    ...rows.map((r) => {
      let parsedPayload: unknown = null;
      try {
        parsedPayload = JSON.parse(r.payload);
      } catch {
        parsedPayload = null;
      }
      return {
        id: r.id,
        fromUserId: r.fromUserId,
        toUserId: r.toUserId,
        threadId: r.threadId,
        type: r.type,
        payload: parsedPayload,
        createdAt: r.createdAt.getTime(),
      };
    }),
    ...ramSignals.filter((s) => !seenIds.has(s.id)),
  ];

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

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SIGNAL_TTL_MS);
  const id = generateId('sig');

  // If hanging up, consume any pending rings/offers from either direction so the banner clears immediately
  if (type === 'hangup') {
    await db
      .update(rtcSignals)
      .set({ consumed: true })
      .where(
        and(
          eq(rtcSignals.threadId, threadId),
          inArray(rtcSignals.type, ['ring', 'offer', 'answer', 'ice'])
        )
      );
  }

  await db.insert(rtcSignals).values({
    id,
    threadId,
    fromUserId: ctx.userId,
    toUserId,
    type,
    payload: JSON.stringify(payload ?? {}),
    consumed: false,
    expiresAt,
    createdAt: now,
  });

  // Also mirror into RAM cache for zero-delay local laptop reads
  presenceCache.pushSignal({
    id,
    fromUserId: ctx.userId,
    toUserId,
    threadId,
    type,
    payload,
    createdAt: now.getTime(),
  });

  return NextResponse.json({ sent: true, id });
}
