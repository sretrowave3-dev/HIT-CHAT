import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, inArray, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { connectionPairs, directThreads, pairCheckins, profiles } from '@/db/schema';
import { getSessionAndProfile, toPublicPersona } from '@/lib/session';
import {
  computeRewardTier,
  getSlotMeta,
  isWithinPunctualSlot,
  localDayKeyForOffset,
  nextRewardTier,
} from '@/lib/matching';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const now = new Date();

  const pairs = await db
    .select()
    .from(connectionPairs)
    .where(
      or(
        eq(connectionPairs.userAId, ctx.userId),
        eq(connectionPairs.userBId, ctx.userId)
      )
    )
    .orderBy(desc(connectionPairs.pairPoints), desc(connectionPairs.streakDays));

  if (pairs.length === 0) {
    return NextResponse.json({ pairs: [] });
  }

  const peerIds = pairs.map((p) => (p.userAId === ctx.userId ? p.userBId : p.userAId));
  const threadIds = pairs.map((p) => p.threadId);
  const pairIds = pairs.map((p) => p.id);

  const [peerProfiles, threads, recentCheckins] = await Promise.all([
    db.select().from(profiles).where(inArray(profiles.userId, peerIds)),
    db.select().from(directThreads).where(inArray(directThreads.id, threadIds)),
    db.select().from(pairCheckins).where(inArray(pairCheckins.pairId, pairIds)),
  ]);

  const peerMap = new Map(peerProfiles.map((p) => [p.userId, toPublicPersona(p, true)]));
  const threadMap = new Map(threads.map((t) => [t.id, t]));

  return NextResponse.json({
    pairs: pairs.map((pair) => {
      const peerId = pair.userAId === ctx.userId ? pair.userBId : pair.userAId;
      const amA = pair.userAId === ctx.userId;
      const todayKey = localDayKeyForOffset(now, pair.timezoneOffsetMin);
      const todayCheckin = recentCheckins.find(
        (c) => c.pairId === pair.id && c.dayKey === todayKey
      );
      const slot = getSlotMeta(pair.preferredSlot);
      const currentTier = computeRewardTier(pair.pairPoints, pair.streakDays);
      const upcomingTier = nextRewardTier(pair.pairPoints, pair.streakDays);
      const thread = threadMap.get(pair.threadId);

      return {
        id: pair.id,
        threadId: pair.threadId,
        sharedOrg: pair.sharedOrg,
        preferredSlot: pair.preferredSlot,
        slotLabel: slot.label,
        slotRange: slot.range,
        isSlotOpenNow: isWithinPunctualSlot(now, pair.preferredSlot, pair.timezoneOffsetMin),
        matchScore: pair.matchScore,
        streakDays: pair.streakDays,
        bestStreak: pair.bestStreak,
        punctualDays: pair.punctualDays,
        pairPoints: pair.pairPoints,
        rewardTier: currentTier,
        nextTier: upcomingTier,
        today: {
          dayKey: todayKey,
          iChatted: todayCheckin ? (amA ? todayCheckin.userAChatted : todayCheckin.userBChatted) : false,
          peerChatted: todayCheckin ? (amA ? todayCheckin.userBChatted : todayCheckin.userAChatted) : false,
          completed: Boolean(todayCheckin?.completedAt),
          wasPunctual: Boolean(todayCheckin?.wasPunctual),
          pointsAwarded: todayCheckin?.pointsAwarded ?? 0,
        },
        thread: thread
          ? {
              id: thread.id,
              topicTag: thread.topicTag,
              burnOnRead: thread.burnOnRead,
              status: thread.status,
              lastMessageAt: thread.lastMessageAt.toISOString(),
              peer: peerMap.get(peerId) ?? null,
            }
          : null,
        peer: peerMap.get(peerId) ?? null,
      };
    }),
  });
}
