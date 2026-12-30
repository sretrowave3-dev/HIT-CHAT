import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { groupChats, groupMembers, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  const rows = await db
    .select()
    .from(groupChats)
    .where(and(eq(groupChats.id, id), eq(groupChats.isActive, true)))
    .limit(1);

  const group = rows[0];
  if (!group) {
    return NextResponse.json({ error: 'Group chat not found' }, { status: 404 });
  }

  const membership = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, ctx.userId)))
    .limit(1);

  if (!group.isPublic && membership.length === 0) {
    return NextResponse.json({ error: 'Join via invite code to view this private GC.' }, { status: 403 });
  }

  const blockedIds = await getBlockedUserIds(ctx.userId);
  const memberRows = await db
    .select({ userId: groupMembers.userId, role: groupMembers.role })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, id))
    .limit(60);

  const memberIds = memberRows.map((m) => m.userId).filter((uid) => !blockedIds.has(uid));
  const roleByUser = new Map(memberRows.map((m) => [m.userId, m.role]));

  const memberProfiles =
    memberIds.length > 0
      ? await db.select().from(profiles).where(inArray(profiles.userId, memberIds))
      : [];

  return NextResponse.json({
    group: {
      id: group.id,
      slug: group.slug,
      name: group.name,
      description: group.description,
      topicTag: group.topicTag,
      coverMotif: group.coverMotif,
      coverColor: group.coverColor,
      isPublic: group.isPublic,
      inviteCode: membership.length > 0 ? group.inviteCode : undefined,
      coarseLabel: group.coarseLabel,
      scoreAllTime: group.scoreAllTime,
      scoreWeekly: group.scoreWeekly,
      scoreDaily: group.scoreDaily,
      boostCount: group.boostCount,
      messageCount: group.messageCount,
      memberCount: group.memberCount,
      streakDays: group.streakDays,
      isMember: membership.length > 0,
      myRole: membership[0]?.role ?? null,
    },
    members: memberProfiles.map((p) => ({
      ...toPublicPersona(p, true),
      role: roleByUser.get(p.userId) ?? 'member',
    })),
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  const existing = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, ctx.userId)))
    .limit(1);

  if (existing.length === 0) {
    return NextResponse.json({ error: 'Not a member of this group' }, { status: 404 });
  }

  await db
    .delete(groupMembers)
    .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, ctx.userId)));

  await db
    .update(groupChats)
    .set({
      memberCount: sql`GREATEST(0, ${groupChats.memberCount} - 1)`,
      updatedAt: new Date(),
    })
    .where(eq(groupChats.id, id));

  return NextResponse.json({ left: true });
}
