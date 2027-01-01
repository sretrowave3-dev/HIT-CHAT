import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb, hasDatabaseUrl } from '@/db';
import { groupBoosts, groupChats, groupMembers } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { utcDayKey } from '@/lib/security';
import { groupCache } from '@/lib/cache';

export async function GET(request: NextRequest) {
  if (!hasDatabaseUrl()) {
    return NextResponse.json({
      period: 'weekly',
      groups: [],
      setupRequired: true,
    });
  }

  const { searchParams } = new URL(request.url);
  const periodParam = searchParams.get('period');
  const period = periodParam === 'daily' || periodParam === 'all' ? periodParam : 'weekly';

  const db = getDb();
  const orderColumn =
    period === 'daily'
      ? groupChats.scoreDaily
      : period === 'all'
      ? groupChats.scoreAllTime
      : groupChats.scoreWeekly;

  let rows = groupCache.getLeaderboard<
    {
      id: string;
      slug: string;
      name: string;
      description: string;
      topicTag: string;
      coverMotif: string;
      coverColor: string;
      coarseLabel: string | null;
      scoreDaily: number;
      scoreWeekly: number;
      scoreAllTime: number;
      boostCount: number;
      messageCount: number;
      memberCount: number;
      streakDays: number;
      lastActivityAt: Date;
    }[]
  >(period);

  if (!rows) {
    rows = await db
      .select({
        id: groupChats.id,
        slug: groupChats.slug,
        name: groupChats.name,
        description: groupChats.description,
        topicTag: groupChats.topicTag,
        coverMotif: groupChats.coverMotif,
        coverColor: groupChats.coverColor,
        coarseLabel: groupChats.coarseLabel,
        scoreDaily: groupChats.scoreDaily,
        scoreWeekly: groupChats.scoreWeekly,
        scoreAllTime: groupChats.scoreAllTime,
        boostCount: groupChats.boostCount,
        messageCount: groupChats.messageCount,
        memberCount: groupChats.memberCount,
        streakDays: groupChats.streakDays,
        lastActivityAt: groupChats.lastActivityAt,
      })
      .from(groupChats)
      .where(and(eq(groupChats.isPublic, true), eq(groupChats.isActive, true)))
      .orderBy(desc(orderColumn), desc(groupChats.boostCount))
      .limit(25);
    groupCache.setLeaderboard(period, rows);
  }

  let joinedSet = new Set<string>();
  let boostedSet = new Set<string>();

  try {
    const ctx = await getSessionAndProfile(request.headers);
    if (ctx) {
      const memberships = await db
        .select({ groupId: groupMembers.groupId })
        .from(groupMembers)
        .where(eq(groupMembers.userId, ctx.userId));
      joinedSet = new Set(memberships.map((m) => m.groupId));

      const boosts = await db
        .select({ groupId: groupBoosts.groupId })
        .from(groupBoosts)
        .where(and(eq(groupBoosts.userId, ctx.userId), eq(groupBoosts.dayKey, utcDayKey())));
      boostedSet = new Set(boosts.map((b) => b.groupId));
    }
  } catch {
    // Public leaderboard preview stays available even when unauthenticated
  }

  return NextResponse.json({
    period,
    groups: rows.map((row, idx) => ({
      rank: idx + 1,
      ...row,
      score:
        period === 'daily'
          ? row.scoreDaily
          : period === 'all'
          ? row.scoreAllTime
          : row.scoreWeekly,
      lastActivityAt: row.lastActivityAt.toISOString(),
      isMember: joinedSet.has(row.id),
      boostedToday: boostedSet.has(row.id),
    })),
  });
}
