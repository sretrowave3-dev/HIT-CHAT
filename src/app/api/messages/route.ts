import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gt, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, groupChats, groupMembers, messages, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile } from '@/lib/session';
import { sendMessageSchema } from '@/lib/validators';
import { generateId, sanitizePlainText } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { DEFAULT_BURN_SECONDS, EPHEMERAL_TTL_HOURS, GC_SCORE_WEIGHTS, RATE_LIMITS } from '@/lib/constants';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const threadType = searchParams.get('threadType');
  const threadId = searchParams.get('threadId');

  if ((threadType !== 'group' && threadType !== 'direct') || !threadId) {
    return NextResponse.json({ error: 'Valid threadType and threadId required' }, { status: 400 });
  }

  const db = getDb();
  const now = new Date();

  // Authorization check
  if (threadType === 'group') {
    const member = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, threadId), eq(groupMembers.userId, ctx.userId)))
      .limit(1);

    if (member.length === 0) {
      return NextResponse.json({ error: 'Join this GC to read messages.' }, { status: 403 });
    }
  } else {
    const thread = await db
      .select()
      .from(directThreads)
      .where(
        and(
          eq(directThreads.id, threadId),
          or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
        )
      )
      .limit(1);

    if (thread.length === 0) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }
    if (thread[0].status === 'blocked') {
      return NextResponse.json({ error: 'Conversation is blocked.' }, { status: 403 });
    }

    // Mark unread burn-on-read messages from the peer as read and shorten expiry
    const burnExpireAt = new Date(now.getTime() + DEFAULT_BURN_SECONDS * 1000);
    await db
      .update(messages)
      .set({
        readByOtherAt: now,
        expiresAt: sql`CASE WHEN ${messages.burnSeconds} IS NOT NULL THEN LEAST(${messages.expiresAt}, ${burnExpireAt}) ELSE ${messages.expiresAt} END`,
      })
      .where(
        and(
          eq(messages.threadType, 'direct'),
          eq(messages.threadId, threadId),
          ne(messages.senderId, ctx.userId),
          sql`${messages.readByOtherAt} IS NULL`
        )
      );
  }

  // Opportunistic ephemeral sweep for this thread
  await db
    .delete(messages)
    .where(
      and(
        eq(messages.threadType, threadType),
        eq(messages.threadId, threadId),
        lt(messages.expiresAt, now)
      )
    );

  const blockedIds = await getBlockedUserIds(ctx.userId);
  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.threadType, threadType),
        eq(messages.threadId, threadId),
        gt(messages.expiresAt, now)
      )
    )
    .orderBy(asc(messages.createdAt))
    .limit(120);

  const visibleRows = rows.filter((r) => !blockedIds.has(r.senderId));
  const senderIds = Array.from(new Set(visibleRows.map((r) => r.senderId)));

  const senderProfiles =
    senderIds.length > 0
      ? await db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            displayName: profiles.displayName,
            avatarMotif: profiles.avatarMotif,
            avatarColor: profiles.avatarColor,
          })
          .from(profiles)
          .where(inArray(profiles.userId, senderIds))
      : [];

  const senderMap = new Map(senderProfiles.map((p) => [p.userId, p]));

  return NextResponse.json({
    messages: visibleRows.map((m) => {
      const sender = senderMap.get(m.senderId);
      return {
        id: m.id,
        threadType: m.threadType,
        threadId: m.threadId,
        senderId: m.senderId,
        isMine: m.senderId === ctx.userId,
        senderHandle: sender?.handle ?? 'stranger',
        senderName: sender?.displayName ?? 'Stranger',
        senderMotif: sender?.avatarMotif ?? 'lotus',
        senderColor: sender?.avatarColor ?? '#F2A33A',
        body: m.body,
        burnSeconds: m.burnSeconds,
        expiresAt: m.expiresAt.toISOString(),
        readByOther: Boolean(m.readByOtherAt),
        createdAt: m.createdAt.toISOString(),
      };
    }),
  });
}

export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('msg', ctx.userId, RATE_LIMITS.MESSAGE_PER_MIN, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Slow down a little — max 20 messages per minute.' },
      { status: 429 }
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = sendMessageSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid message payload' },
      { status: 400 }
    );
  }

  const db = getDb();
  const { threadType, threadId, burnOnRead } = parsed.data;
  const cleanBody = sanitizePlainText(parsed.data.body, 1000);
  if (!cleanBody) {
    return NextResponse.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }

  const now = new Date();
  let useBurn = Boolean(burnOnRead);

  if (threadType === 'group') {
    const member = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, threadId), eq(groupMembers.userId, ctx.userId)))
      .limit(1);

    if (member.length === 0) {
      return NextResponse.json({ error: 'Join this GC before sending messages.' }, { status: 403 });
    }
    useBurn = false; // Group chats use 24h ephemeral retention
  } else {
    const threadRows = await db
      .select()
      .from(directThreads)
      .where(
        and(
          eq(directThreads.id, threadId),
          or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
        )
      )
      .limit(1);

    const thread = threadRows[0];
    if (!thread || thread.status !== 'active') {
      return NextResponse.json({ error: 'This chat is closed or unavailable.' }, { status: 403 });
    }

    const peerId = thread.userAId === ctx.userId ? thread.userBId : thread.userAId;
    const blockedIds = await getBlockedUserIds(ctx.userId);
    if (blockedIds.has(peerId)) {
      return NextResponse.json({ error: 'Cannot message this user.' }, { status: 403 });
    }

    useBurn = useBurn || thread.burnOnRead;
  }

  const expiresAt = new Date(now.getTime() + EPHEMERAL_TTL_HOURS * 60 * 60 * 1000);

  const [created] = await db
    .insert(messages)
    .values({
      id: generateId('msg'),
      threadType,
      threadId,
      senderId: ctx.userId,
      body: cleanBody,
      burnSeconds: useBurn ? DEFAULT_BURN_SECONDS : null,
      expiresAt,
      createdAt: now,
    })
    .returning();

  // Update GC leaderboard score (anti-spam capped by per-minute rate limit)
  if (threadType === 'group') {
    await db
      .update(groupChats)
      .set({
        messageCount: sql`${groupChats.messageCount} + 1`,
        scoreAllTime: sql`${groupChats.scoreAllTime} + ${GC_SCORE_WEIGHTS.MESSAGE}`,
        scoreWeekly: sql`${groupChats.scoreWeekly} + ${GC_SCORE_WEIGHTS.MESSAGE}`,
        scoreDaily: sql`${groupChats.scoreDaily} + ${GC_SCORE_WEIGHTS.MESSAGE}`,
        lastActivityAt: now,
        updatedAt: now,
      })
      .where(eq(groupChats.id, threadId));
  } else {
    await db
      .update(directThreads)
      .set({ lastMessageAt: now })
      .where(eq(directThreads.id, threadId));
  }

  return NextResponse.json(
    {
      message: {
        id: created.id,
        threadType: created.threadType,
        threadId: created.threadId,
        senderId: ctx.userId,
        isMine: true,
        senderHandle: ctx.profile.handle,
        senderName: ctx.profile.displayName,
        senderMotif: ctx.profile.avatarMotif,
        senderColor: ctx.profile.avatarColor,
        body: created.body,
        burnSeconds: created.burnSeconds,
        expiresAt: created.expiresAt.toISOString(),
        readByOther: false,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
