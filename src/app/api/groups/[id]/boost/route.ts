import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { groupBoosts, groupChats } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { generateId, utcDayKey } from '@/lib/security';
import { GC_SCORE_WEIGHTS, RATE_LIMITS } from '@/lib/constants';
import { checkRateLimit } from '@/lib/rate-limit';

/**
 * Daily anti-spam "Push GC to Top" boost endpoint.
 * Each verified Google account can boost a given GC once per UTC day.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('boost', ctx.userId, RATE_LIMITS.BOOST_PER_MIN, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many boosts right now. Take a breather.' }, { status: 429 });
  }

  const { id: groupId } = await context.params;
  const db = getDb();

  const existingGroup = await db
    .select({ id: groupChats.id, isPublic: groupChats.isPublic, isActive: groupChats.isActive })
    .from(groupChats)
    .where(and(eq(groupChats.id, groupId), eq(groupChats.isActive, true)))
    .limit(1);

  if (existingGroup.length === 0 || !existingGroup[0].isPublic) {
    return NextResponse.json({ error: 'Only public active group chats can be boosted.' }, { status: 404 });
  }

  const dayKey = utcDayKey();

  const inserted = await db
    .insert(groupBoosts)
    .values({
      id: generateId('bst'),
      groupId,
      userId: ctx.userId,
      dayKey,
    })
    .onConflictDoNothing()
    .returning({ id: groupBoosts.id });

  if (inserted.length === 0) {
    return NextResponse.json(
      { error: 'You already boosted this GC today! Come back tomorrow to push it higher.' },
      { status: 409 }
    );
  }

  const [updated] = await db
    .update(groupChats)
    .set({
      boostCount: sql`${groupChats.boostCount} + 1`,
      scoreAllTime: sql`${groupChats.scoreAllTime} + ${GC_SCORE_WEIGHTS.BOOST}`,
      scoreWeekly: sql`${groupChats.scoreWeekly} + ${GC_SCORE_WEIGHTS.BOOST}`,
      scoreDaily: sql`${groupChats.scoreDaily} + ${GC_SCORE_WEIGHTS.BOOST}`,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(groupChats.id, groupId))
    .returning({
      boostCount: groupChats.boostCount,
      scoreDaily: groupChats.scoreDaily,
      scoreWeekly: groupChats.scoreWeekly,
      scoreAllTime: groupChats.scoreAllTime,
    });

  return NextResponse.json({
    boosted: true,
    pointsAdded: GC_SCORE_WEIGHTS.BOOST,
    ...updated,
  });
}
