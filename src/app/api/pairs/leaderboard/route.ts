import { NextResponse } from 'next/server';
import { desc, inArray } from 'drizzle-orm';
import { getDb, hasDatabaseUrl } from '@/db';
import { connectionPairs, profiles } from '@/db/schema';
import { computeRewardTier, getSlotMeta } from '@/lib/matching';

export async function GET() {
  if (!hasDatabaseUrl()) {
    return NextResponse.json({ pairs: [] });
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(connectionPairs)
    .orderBy(desc(connectionPairs.pairPoints), desc(connectionPairs.streakDays))
    .limit(20);

  if (rows.length === 0) {
    return NextResponse.json({ pairs: [] });
  }

  const userIds = Array.from(new Set(rows.flatMap((r) => [r.userAId, r.userBId])));
  const profileRows = await db
    .select({
      userId: profiles.userId,
      displayName: profiles.displayName,
      handle: profiles.handle,
      avatarMotif: profiles.avatarMotif,
      avatarColor: profiles.avatarColor,
    })
    .from(profiles)
    .where(inArray(profiles.userId, userIds));

  const map = new Map(profileRows.map((p) => [p.userId, p]));

  return NextResponse.json({
    pairs: rows.map((row, idx) => {
      const tier = computeRewardTier(row.pairPoints, row.streakDays);
      const slot = getSlotMeta(row.preferredSlot);
      return {
        rank: idx + 1,
        id: row.id,
        sharedOrg: row.sharedOrg || 'Cross-Campus Match',
        slotLabel: slot.label,
        streakDays: row.streakDays,
        punctualDays: row.punctualDays,
        pairPoints: row.pairPoints,
        rewardTier: tier,
        memberA: map.get(row.userAId) ?? null,
        memberB: map.get(row.userBId) ?? null,
      };
    }),
  });
}
