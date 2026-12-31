import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { connectionInvites, connectionPairs, profiles } from '@/db/schema';
import { getBlockedUserIds, getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { computeMatchScore, parseInterests } from '@/lib/matching';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const blockedIds = await getBlockedUserIds(ctx.userId);
  const myInterests = parseInterests(ctx.profile.interests);
  const myMatchable = {
    userId: ctx.userId,
    organization: ctx.profile.organization,
    organizationKey: ctx.profile.organizationKey,
    orgType: ctx.profile.orgType,
    department: ctx.profile.department,
    interests: myInterests,
    chatStyle: ctx.profile.chatStyle,
    preferredSlot: ctx.profile.preferredSlot,
    coarseCellHash: ctx.profile.coarseCellHash,
    locationOptIn: ctx.profile.locationOptIn,
    isOnline: true,
  };

  // Existing invites & pairs involving this user
  const myInvites = await db
    .select()
    .from(connectionInvites)
    .where(
      or(
        eq(connectionInvites.userAId, ctx.userId),
        eq(connectionInvites.userBId, ctx.userId)
      )
    );

  const myPairs = await db
    .select({ userAId: connectionPairs.userAId, userBId: connectionPairs.userBId })
    .from(connectionPairs)
    .where(
      or(
        eq(connectionPairs.userAId, ctx.userId),
        eq(connectionPairs.userBId, ctx.userId)
      )
    );

  const connectedPeerIds = new Set<string>();
  for (const p of myPairs) {
    connectedPeerIds.add(p.userAId === ctx.userId ? p.userBId : p.userAId);
  }

  const inviteByPeer = new Map<string, typeof connectionInvites.$inferSelect>();
  for (const inv of myInvites) {
    const peerId = inv.userAId === ctx.userId ? inv.userBId : inv.userAId;
    inviteByPeer.set(peerId, inv);
  }

  // Pull candidate pool (exclude banned, self, and internal seed host)
  const candidateRows = await db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.isBanned, false),
        ne(profiles.userId, ctx.userId),
        ne(profiles.userId, 'usr_meetiour_host')
      )
    )
    .orderBy(desc(profiles.lastSeenAt))
    .limit(120);

  const recommendations = candidateRows
    .filter((row) => !blockedIds.has(row.userId) && !connectedPeerIds.has(row.userId))
    .map((row) => {
      const peerPersona = toPublicPersona(row, true);
      const evaluation = computeMatchScore(myMatchable, {
        userId: row.userId,
        organization: row.organization,
        organizationKey: row.organizationKey,
        orgType: row.orgType,
        department: row.department,
        interests: peerPersona.interests,
        chatStyle: row.chatStyle,
        preferredSlot: row.preferredSlot,
        coarseCellHash: row.coarseCellHash,
        locationOptIn: row.locationOptIn,
        isOnline: peerPersona.isOnline,
      });

      const inv = inviteByPeer.get(row.userId);
      type ParticipantStatus = 'none' | 'pending' | 'accepted' | 'declined';
      let myStatus: ParticipantStatus = 'none';
      let peerStatus: ParticipantStatus = 'none';
      if (inv) {
        const amA = inv.userAId === ctx.userId;
        myStatus = (amA ? inv.userAStatus : inv.userBStatus) as ParticipantStatus;
        peerStatus = (amA ? inv.userBStatus : inv.userAStatus) as ParticipantStatus;
      }

      return {
        peer: peerPersona,
        matchScore: evaluation.score,
        sameOrg: evaluation.sameOrg,
        sharedInterests: evaluation.sharedInterests,
        sharedSlot: evaluation.sharedSlot,
        reasons: evaluation.reasons,
        inviteStatus: inv?.status ?? 'none',
        myStatus,
        peerStatus,
      };
    })
    .filter((item) => item.myStatus !== 'declined' && item.peerStatus !== 'declined')
    .sort((a, b) => {
      // Pending invites from the peer come first so both sides see them immediately!
      if (a.peerStatus === 'accepted' && b.peerStatus !== 'accepted') return -1;
      if (b.peerStatus === 'accepted' && a.peerStatus !== 'accepted') return 1;
      if (a.sameOrg !== b.sameOrg) return a.sameOrg ? -1 : 1;
      return b.matchScore - a.matchScore;
    })
    .slice(0, 24);

  // Pull incoming invites specifically (where peer accepted and I haven't answered yet)
  const incomingPeerIds = recommendations
    .filter((r) => r.peerStatus === 'accepted' && r.myStatus === 'pending')
    .map((r) => r.peer.userId);

  const incomingSet = new Set(incomingPeerIds);

  // Also grab any connected pairs' peer profiles just in case
  const connectedIds = Array.from(connectedPeerIds);
  const connectedProfiles =
    connectedIds.length > 0
      ? await db.select().from(profiles).where(inArray(profiles.userId, connectedIds))
      : [];

  return NextResponse.json({
    myOrganization: ctx.profile.organization,
    myProfilePercent: toPublicPersona(ctx.profile, true).profilePercent,
    incomingInvites: recommendations.filter((r) => incomingSet.has(r.peer.userId)),
    recommendations: recommendations.filter((r) => !incomingSet.has(r.peer.userId)),
    connectedCount: connectedProfiles.length,
  });
}
