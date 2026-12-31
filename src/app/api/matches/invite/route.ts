import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { connectionInvites, connectionPairs, directThreads, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { inviteActionSchema } from '@/lib/validators';
import { canonicalUserPair, generateId } from '@/lib/security';
import { computeMatchScore, parseInterests } from '@/lib/matching';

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

  const parsed = inviteActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid invite request' }, { status: 400 });
  }

  const { targetUserId, action } = parsed.data;
  if (targetUserId === ctx.userId) {
    return NextResponse.json({ error: 'Cannot invite yourself.' }, { status: 400 });
  }

  const blockedIds = await getBlockedUserIds(ctx.userId);
  if (blockedIds.has(targetUserId)) {
    return NextResponse.json({ error: 'Unable to connect with this user.' }, { status: 403 });
  }

  const db = getDb();
  const targetRows = await db
    .select()
    .from(profiles)
    .where(and(eq(profiles.userId, targetUserId), eq(profiles.isBanned, false)))
    .limit(1);

  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }

  const evaluation = computeMatchScore(
    {
      userId: ctx.userId,
      organization: ctx.profile.organization,
      organizationKey: ctx.profile.organizationKey,
      orgType: ctx.profile.orgType,
      department: ctx.profile.department,
      interests: parseInterests(ctx.profile.interests),
      chatStyle: ctx.profile.chatStyle,
      preferredSlot: ctx.profile.preferredSlot,
      coarseCellHash: ctx.profile.coarseCellHash,
      locationOptIn: ctx.profile.locationOptIn,
      isOnline: true,
    },
    {
      userId: target.userId,
      organization: target.organization,
      organizationKey: target.organizationKey,
      orgType: target.orgType,
      department: target.department,
      interests: parseInterests(target.interests),
      chatStyle: target.chatStyle,
      preferredSlot: target.preferredSlot,
      coarseCellHash: target.coarseCellHash,
      locationOptIn: target.locationOptIn,
      isOnline: true,
    }
  );

  const [userAId, userBId] = canonicalUserPair(ctx.userId, targetUserId);
  const amA = ctx.userId === userAId;

  const existingRows = await db
    .select()
    .from(connectionInvites)
    .where(
      and(eq(connectionInvites.userAId, userAId), eq(connectionInvites.userBId, userBId))
    )
    .limit(1);

  const newStatus = action === 'accept' ? 'accepted' : 'declined';
  let userAStatus = existingRows[0]?.userAStatus ?? 'pending';
  let userBStatus = existingRows[0]?.userBStatus ?? 'pending';

  if (amA) userAStatus = newStatus;
  else userBStatus = newStatus;

  const isMutual = userAStatus === 'accepted' && userBStatus === 'accepted';
  const overallStatus = isMutual
    ? 'connected'
    : userAStatus === 'declined' || userBStatus === 'declined'
    ? 'declined'
    : 'pending';

  if (existingRows.length === 0) {
    await db.insert(connectionInvites).values({
      id: generateId('inv'),
      userAId,
      userBId,
      userAStatus,
      userBStatus,
      matchScore: evaluation.score,
      matchReasons: JSON.stringify(evaluation.reasons),
      sharedOrg: evaluation.sameOrg ? ctx.profile.organization : '',
      sharedSlot: evaluation.sharedSlot,
      status: overallStatus,
    });
  } else {
    await db
      .update(connectionInvites)
      .set({
        userAStatus,
        userBStatus,
        matchScore: evaluation.score,
        matchReasons: JSON.stringify(evaluation.reasons),
        sharedOrg: evaluation.sameOrg ? ctx.profile.organization : '',
        sharedSlot: evaluation.sharedSlot,
        status: overallStatus,
        updatedAt: new Date(),
      })
      .where(eq(connectionInvites.id, existingRows[0].id));
  }

  if (!isMutual) {
    return NextResponse.json({
      connected: false,
      status: overallStatus,
      myStatus: newStatus,
      matchScore: evaluation.score,
    });
  }

  // Mutual match! Ensure a 1:1 direct thread & connection_pairs record exist.
  const existingThreads = await db
    .select()
    .from(directThreads)
    .where(and(eq(directThreads.userAId, userAId), eq(directThreads.userBId, userBId)))
    .limit(1);

  let thread = existingThreads[0];
  if (!thread) {
    const [createdThread] = await db
      .insert(directThreads)
      .values({
        id: generateId('dm'),
        userAId,
        userBId,
        topicTag: evaluation.sameOrg ? ctx.profile.organization : ctx.profile.moodTag,
        burnOnRead: false,
        status: 'active',
        lastMessageAt: new Date(),
      })
      .returning();
    thread = createdThread;
  } else if (thread.status !== 'blocked') {
    const [reactivated] = await db
      .update(directThreads)
      .set({ status: 'active', lastMessageAt: new Date() })
      .where(eq(directThreads.id, thread.id))
      .returning();
    thread = reactivated;
  }

  const existingPairs = await db
    .select()
    .from(connectionPairs)
    .where(and(eq(connectionPairs.userAId, userAId), eq(connectionPairs.userBId, userBId)))
    .limit(1);

  let pair = existingPairs[0];
  if (!pair) {
    const [createdPair] = await db
      .insert(connectionPairs)
      .values({
        id: generateId('pair'),
        userAId,
        userBId,
        threadId: thread.id,
        sharedOrg: evaluation.sameOrg ? ctx.profile.organization : '',
        preferredSlot: evaluation.sharedSlot,
        timezoneOffsetMin: ctx.profile.timezoneOffsetMin || 330,
        matchScore: evaluation.score,
        streakDays: 0,
        bestStreak: 0,
        punctualDays: 0,
        pairPoints: 15, // Welcome bonus for mutual connect!
        rewardTier: 'spark',
      })
      .returning();
    pair = createdPair;
  }

  return NextResponse.json({
    connected: true,
    pairId: pair.id,
    thread: {
      id: thread.id,
      topicTag: thread.topicTag,
      burnOnRead: thread.burnOnRead,
      status: thread.status,
      lastMessageAt: thread.lastMessageAt.toISOString(),
      peer: toPublicPersona(target, true),
    },
  });
}
