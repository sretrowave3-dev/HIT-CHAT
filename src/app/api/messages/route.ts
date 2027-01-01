import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gt, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  connectionPairs,
  directThreads,
  groupChats,
  groupMembers,
  messages,
  pairCheckins,
  profiles,
} from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile } from '@/lib/session';
import { sendMessageSchema } from '@/lib/validators';
import { generateId, sanitizePlainText } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { DEFAULT_BURN_SECONDS, EPHEMERAL_TTL_HOURS, GC_SCORE_WEIGHTS, RATE_LIMITS } from '@/lib/constants';
import {
  computeCheckinPoints,
  computeRewardTier,
  isWithinPunctualSlot,
  localDayKeyForOffset,
  previousDayKey,
} from '@/lib/matching';
import { groupCache, messageCache, presenceCache, profileCache } from '@/lib/cache';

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
  presenceCache.touch(ctx.userId, threadId);

  // Authorization check (uses membership RAM cache for fast group reads)
  if (threadType === 'group') {
    const cachedMember = groupCache.getMembership(threadId, ctx.userId);
    if (cachedMember === false) {
      return NextResponse.json({ error: 'Join this GC to read messages.' }, { status: 403 });
    }
    if (cachedMember === null) {
      const member = await db
        .select({ userId: groupMembers.userId })
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, threadId), eq(groupMembers.userId, ctx.userId)))
        .limit(1);

      const isMem = member.length > 0;
      groupCache.setMembership(threadId, ctx.userId, isMem);
      if (!isMem) {
        return NextResponse.json({ error: 'Join this GC to read messages.' }, { status: 403 });
      }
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

  const blockedIds = await getBlockedUserIds(ctx.userId);
  const cachedThread = messageCache.getThread(threadType, threadId);
  if (cachedThread) {
    const filtered = cachedThread.filter((m) => !blockedIds.has(m.senderId));
    return NextResponse.json(
      {
        messages: filtered.map((m) => ({
          id: m.id,
          threadType: m.threadType,
          threadId: m.threadId,
          senderId: m.senderId,
          isMine: m.senderId === ctx.userId,
          senderHandle: m.senderHandle,
          senderName: m.senderName,
          senderMotif: m.senderMotif,
          senderColor: m.senderColor,
          body: m.body,
          burnSeconds: m.burnSeconds,
          expiresAt: m.expiresAt,
          readByOther: Boolean(m.readByOtherAt),
          createdAt: m.createdAt,
        })),
        cache: 'HIT',
      },
      { headers: { 'X-Cache': 'HIT' } }
    );
  }

  // Cache MISS: sweep expired rows for this thread and load from Neon/Postgres
  await db
    .delete(messages)
    .where(
      and(
        eq(messages.threadType, threadType),
        eq(messages.threadId, threadId),
        lt(messages.expiresAt, now)
      )
    );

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

  const senderIds = Array.from(new Set(rows.map((r) => r.senderId)));
  const missingSenderIds = senderIds.filter((id) => !profileCache.getProfile(id));

  if (missingSenderIds.length > 0) {
    const fetchedProfiles = await db
      .select({
        userId: profiles.userId,
        handle: profiles.handle,
        displayName: profiles.displayName,
        avatarMotif: profiles.avatarMotif,
        avatarColor: profiles.avatarColor,
      })
      .from(profiles)
      .where(inArray(profiles.userId, missingSenderIds));
    for (const p of fetchedProfiles) {
      profileCache.setProfile(p);
    }
  }

  const normalized = rows.map((m) => {
    const sender = profileCache.getProfile(m.senderId);
    return {
      id: m.id,
      threadType: m.threadType as 'group' | 'direct',
      threadId: m.threadId,
      senderId: m.senderId,
      senderHandle: sender?.handle ?? 'stranger',
      senderName: sender?.displayName ?? 'Stranger',
      senderMotif: sender?.avatarMotif ?? 'lotus',
      senderColor: sender?.avatarColor ?? '#F2A33A',
      body: m.body,
      burnSeconds: m.burnSeconds,
      expiresAt: m.expiresAt.toISOString(),
      readByOtherAt: m.readByOtherAt ? m.readByOtherAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
    };
  });

  messageCache.setThread(threadType, threadId, normalized);

  const visible = normalized.filter((m) => !blockedIds.has(m.senderId));
  return NextResponse.json(
    {
      messages: visible.map((m) => ({
        id: m.id,
        threadType: m.threadType,
        threadId: m.threadId,
        senderId: m.senderId,
        isMine: m.senderId === ctx.userId,
        senderHandle: m.senderHandle,
        senderName: m.senderName,
        senderMotif: m.senderMotif,
        senderColor: m.senderColor,
        body: m.body,
        burnSeconds: m.burnSeconds,
        expiresAt: m.expiresAt,
        readByOther: Boolean(m.readByOtherAt),
        createdAt: m.createdAt,
      })),
      cache: 'MISS',
    },
    { headers: { 'X-Cache': 'MISS' } }
  );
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

    // Record automatic punctual check-in & streak reward if this thread belongs to a connected pair
    const pairRows = await db
      .select()
      .from(connectionPairs)
      .where(eq(connectionPairs.threadId, threadId))
      .limit(1);

    const pair = pairRows[0];
    if (pair) {
      const amA = pair.userAId === ctx.userId;
      const dayKey = localDayKeyForOffset(now, pair.timezoneOffsetMin);
      const isPunctualNow = isWithinPunctualSlot(now, pair.preferredSlot, pair.timezoneOffsetMin);

      const existingCheckinRows = await db
        .select()
        .from(pairCheckins)
        .where(and(eq(pairCheckins.pairId, pair.id), eq(pairCheckins.dayKey, dayKey)))
        .limit(1);

      let checkin = existingCheckinRows[0];
      if (!checkin) {
        const [inserted] = await db
          .insert(pairCheckins)
          .values({
            id: generateId('chk'),
            pairId: pair.id,
            dayKey,
            userAChatted: amA,
            userBChatted: !amA,
            wasPunctual: isPunctualNow,
            pointsAwarded: 0,
          })
          .onConflictDoNothing()
          .returning();
        checkin = inserted;
      }

      if (checkin) {
        const nextA = checkin.userAChatted || amA;
        const nextB = checkin.userBChatted || !amA;
        const nextPunctual = checkin.wasPunctual || isPunctualNow;

        if (!checkin.completedAt && nextA && nextB) {
          // Both partners showed up today! Award streak & punctual reward points.
          const yesterday = previousDayKey(dayKey);
          const nextStreak = pair.lastCheckinDay === yesterday ? pair.streakDays + 1 : 1;
          const earned = computeCheckinPoints(nextStreak, nextPunctual);
          const nextPoints = pair.pairPoints + earned;
          const nextBest = Math.max(pair.bestStreak, nextStreak);
          const nextTier = computeRewardTier(nextPoints, nextStreak);

          await db
            .update(pairCheckins)
            .set({
              userAChatted: true,
              userBChatted: true,
              wasPunctual: nextPunctual,
              pointsAwarded: earned,
              completedAt: now,
            })
            .where(eq(pairCheckins.id, checkin.id));

          await db
            .update(connectionPairs)
            .set({
              streakDays: nextStreak,
              bestStreak: nextBest,
              punctualDays: pair.punctualDays + (nextPunctual ? 1 : 0),
              pairPoints: nextPoints,
              rewardTier: nextTier.id,
              lastCheckinDay: dayKey,
              updatedAt: now,
            })
            .where(eq(connectionPairs.id, pair.id));
        } else if (!checkin.completedAt) {
          await db
            .update(pairCheckins)
            .set({
              userAChatted: nextA,
              userBChatted: nextB,
              wasPunctual: nextPunctual,
            })
            .where(eq(pairCheckins.id, checkin.id));
        }
      }
    }
  }

  const responseMsg = {
    id: created.id,
    threadType: created.threadType as 'group' | 'direct',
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
  };

  messageCache.append({
    id: responseMsg.id,
    threadType: responseMsg.threadType,
    threadId: responseMsg.threadId,
    senderId: responseMsg.senderId,
    senderHandle: responseMsg.senderHandle,
    senderName: responseMsg.senderName,
    senderMotif: responseMsg.senderMotif,
    senderColor: responseMsg.senderColor,
    body: responseMsg.body,
    burnSeconds: responseMsg.burnSeconds,
    expiresAt: responseMsg.expiresAt,
    readByOtherAt: null,
    createdAt: responseMsg.createdAt,
  });
  presenceCache.touch(ctx.userId, threadId);

  return NextResponse.json({ message: responseMsg }, { status: 201 });
}
