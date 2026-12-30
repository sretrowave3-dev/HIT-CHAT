import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { groupChats, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (!ctx.profile.locationOptIn || !ctx.profile.coarseCellHash) {
    return NextResponse.json({
      optedIn: false,
      coarseLabel: null,
      strangers: [],
      localGroups: [],
      message: 'Turn on Near You mode to discover opted-in strangers and GCs in your coarse area.',
    });
  }

  const db = getDb();
  const blockedIds = await getBlockedUserIds(ctx.userId);

  const nearbyRows = await db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.locationOptIn, true),
        eq(profiles.coarseCellHash, ctx.profile.coarseCellHash),
        eq(profiles.isBanned, false),
        ne(profiles.userId, ctx.userId)
      )
    )
    .orderBy(desc(profiles.lastSeenAt))
    .limit(40);

  const strangers = nearbyRows
    .filter((row) => !blockedIds.has(row.userId))
    .map((row) => toPublicPersona(row, true));

  const localGroups = await db
    .select({
      id: groupChats.id,
      slug: groupChats.slug,
      name: groupChats.name,
      description: groupChats.description,
      topicTag: groupChats.topicTag,
      coverMotif: groupChats.coverMotif,
      coverColor: groupChats.coverColor,
      coarseLabel: groupChats.coarseLabel,
      memberCount: groupChats.memberCount,
      boostCount: groupChats.boostCount,
      scoreWeekly: groupChats.scoreWeekly,
      lastActivityAt: groupChats.lastActivityAt,
    })
    .from(groupChats)
    .where(
      and(
        eq(groupChats.isPublic, true),
        eq(groupChats.isActive, true),
        eq(groupChats.coarseCellHash, ctx.profile.coarseCellHash)
      )
    )
    .orderBy(desc(groupChats.scoreWeekly))
    .limit(12);

  return NextResponse.json({
    optedIn: true,
    coarseLabel: ctx.profile.coarseLabel,
    strangers,
    localGroups,
  });
}
