import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { directStartSchema } from '@/lib/validators';
import { canonicalUserPair, generateId } from '@/lib/security';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const blockedIds = await getBlockedUserIds(ctx.userId);

  const threads = await db
    .select()
    .from(directThreads)
    .where(
      and(
        eq(directThreads.status, 'active'),
        or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
      )
    )
    .orderBy(desc(directThreads.lastMessageAt))
    .limit(40);

  const visible = threads.filter((t) => {
    const peerId = t.userAId === ctx.userId ? t.userBId : t.userAId;
    return !blockedIds.has(peerId);
  });

  const peerIds = visible.map((t) => (t.userAId === ctx.userId ? t.userBId : t.userAId));
  const peerProfiles =
    peerIds.length > 0
      ? await db.select().from(profiles).where(inArray(profiles.userId, peerIds))
      : [];
  const peerMap = new Map(peerProfiles.map((p) => [p.userId, toPublicPersona(p, true)]));

  return NextResponse.json({
    threads: visible.map((t) => {
      const peerId = t.userAId === ctx.userId ? t.userBId : t.userAId;
      return {
        id: t.id,
        topicTag: t.topicTag,
        burnOnRead: t.burnOnRead,
        status: t.status,
        lastMessageAt: t.lastMessageAt.toISOString(),
        peer: peerMap.get(peerId) ?? null,
      };
    }),
  });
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

  const parsed = directStartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid direct chat request' }, { status: 400 });
  }

  const { targetUserId, topicTag, burnOnRead } = parsed.data;
  if (targetUserId === ctx.userId) {
    return NextResponse.json({ error: 'Cannot start a chat with yourself.' }, { status: 400 });
  }

  const blockedIds = await getBlockedUserIds(ctx.userId);
  if (blockedIds.has(targetUserId)) {
    return NextResponse.json({ error: 'Unable to start a chat with this user.' }, { status: 403 });
  }

  const db = getDb();
  const targetRows = await db
    .select()
    .from(profiles)
    .where(and(eq(profiles.userId, targetUserId), eq(profiles.isBanned, false)))
    .limit(1);

  if (targetRows.length === 0) {
    return NextResponse.json({ error: 'Stranger not found.' }, { status: 404 });
  }

  const [userAId, userBId] = canonicalUserPair(ctx.userId, targetUserId);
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
        topicTag: topicTag ?? targetRows[0].moodTag,
        burnOnRead: Boolean(burnOnRead),
        status: 'active',
        lastMessageAt: new Date(),
      })
      .returning();
    thread = created;
  } else if (thread.status === 'ended') {
    const [reopened] = await db
      .update(directThreads)
      .set({ status: 'active', lastMessageAt: new Date() })
      .where(eq(directThreads.id, thread.id))
      .returning();
    thread = reopened;
  }

  return NextResponse.json({
    thread: {
      id: thread.id,
      topicTag: thread.topicTag,
      burnOnRead: thread.burnOnRead,
      status: thread.status,
      lastMessageAt: thread.lastMessageAt.toISOString(),
      peer: toPublicPersona(targetRows[0], true),
    },
  });
}
