import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { groupChats, groupMembers } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { joinGroupSchema } from '@/lib/validators';
import { GC_SCORE_WEIGHTS } from '@/lib/constants';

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

  const parsed = joinGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid join request' },
      { status: 400 }
    );
  }

  const db = getDb();
  const { groupId, inviteCode } = parsed.data;

  const targetRows = await db
    .select()
    .from(groupChats)
    .where(
      inviteCode
        ? and(eq(groupChats.inviteCode, inviteCode), eq(groupChats.isActive, true))
        : and(eq(groupChats.id, groupId!), eq(groupChats.isPublic, true), eq(groupChats.isActive, true))
    )
    .limit(1);

  const group = targetRows[0];
  if (!group) {
    return NextResponse.json({ error: 'Group chat not found or invite code invalid.' }, { status: 404 });
  }

  const existing = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, ctx.userId)))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json({ joined: true, alreadyMember: true, groupId: group.id, name: group.name });
  }

  await db.insert(groupMembers).values({
    groupId: group.id,
    userId: ctx.userId,
    role: 'member',
  });

  await db
    .update(groupChats)
    .set({
      memberCount: sql`${groupChats.memberCount} + 1`,
      scoreAllTime: sql`${groupChats.scoreAllTime} + ${GC_SCORE_WEIGHTS.NEW_MEMBER}`,
      scoreWeekly: sql`${groupChats.scoreWeekly} + ${GC_SCORE_WEIGHTS.NEW_MEMBER}`,
      scoreDaily: sql`${groupChats.scoreDaily} + ${GC_SCORE_WEIGHTS.NEW_MEMBER}`,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(groupChats.id, group.id));

  return NextResponse.json({
    joined: true,
    alreadyMember: false,
    groupId: group.id,
    name: group.name,
  });
}
