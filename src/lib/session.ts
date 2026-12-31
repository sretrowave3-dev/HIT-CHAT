import { headers } from 'next/headers';
import { eq, or } from 'drizzle-orm';
import { getDb, hasDatabaseUrl } from '@/db';
import { blocks, profiles } from '@/db/schema';
import { getAuth } from './auth';
import { AVATAR_MOTIFS, MOOD_TAGS, POSTER_COLORS } from './constants';
import { generateAnonymousHandle } from './security';
import { calculateProfileCompleteness, parseInterests } from './matching';

export interface PublicPersona {
  userId: string;
  handle: string;
  displayName: string;
  avatarMotif: string;
  avatarColor: string;
  moodTag: string;
  bio: string;
  orgType: string;
  organization: string;
  department: string;
  interests: string[];
  chatStyle: string;
  preferredSlot: string;
  timezoneOffsetMin: number;
  profilePercent: number;
  profileMissing: string[];
  locationOptIn: boolean;
  coarseLabel: string | null;
  onboardingDone: boolean;
  lastSeenAt: string;
  isOnline: boolean;
}

/**
 * Resolves the authenticated Google session + ensures a pseudonymous public profile exists.
 * Real Google email, name, and photo are NEVER copied into the public profile by default.
 */
export async function getSessionAndProfile(requestHeaders?: Headers) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  const hdrs = requestHeaders ?? (await headers());
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: hdrs });
  if (!session?.user?.id) {
    return null;
  }

  const db = getDb();
  const userId = session.user.id;

  let existing = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (existing.length === 0) {
    // Generate a completely anonymous starter persona (no real name/email leaked!)
    const handle = generateAnonymousHandle();
    const motif = AVATAR_MOTIFS[Math.floor(Math.random() * AVATAR_MOTIFS.length)].id;
    const color = POSTER_COLORS[Math.floor(Math.random() * POSTER_COLORS.length)];
    const displayName = handle
      .split('_')
      .slice(0, 2)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ');

    await db
      .insert(profiles)
      .values({
        userId,
        handle,
        displayName,
        avatarMotif: motif,
        avatarColor: color,
        moodTag: MOOD_TAGS[0],
        bio: '',
        locationOptIn: false,
        onboardingDone: false,
        lastSeenAt: new Date(),
      })
      .onConflictDoNothing();

    existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
  }

  const profile = existing[0];
  if (!profile || profile.isBanned) {
    return null;
  }

  // Non-blocking heartbeat update
  await db
    .update(profiles)
    .set({ lastSeenAt: new Date(), updatedAt: new Date() })
    .where(eq(profiles.userId, userId));

  return { userId, session, profile };
}

/**
 * Returns the set of user IDs that have a mutual block relationship with the given user.
 */
export async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const db = getDb();
  const rows = await db
    .select({
      blockerId: blocks.blockerId,
      blockedId: blocks.blockedId,
    })
    .from(blocks)
    .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));

  const ids = new Set<string>();
  for (const row of rows) {
    if (row.blockerId === userId) ids.add(row.blockedId);
    if (row.blockedId === userId) ids.add(row.blockerId);
  }
  return ids;
}

export function toPublicPersona(
  row: typeof profiles.$inferSelect,
  includeCoarseLabel = true
): PublicPersona {
  const isOnline = Date.now() - row.lastSeenAt.getTime() < 2 * 60 * 1000;
  const interests = parseInterests(row.interests);
  const completeness = calculateProfileCompleteness({
    organization: row.organization,
    department: row.department,
    interests,
    chatStyle: row.chatStyle,
    preferredSlot: row.preferredSlot,
  });

  return {
    userId: row.userId,
    handle: row.handle,
    displayName: row.displayName,
    avatarMotif: row.avatarMotif,
    avatarColor: row.avatarColor,
    moodTag: row.moodTag,
    bio: row.bio,
    orgType: row.orgType,
    organization: row.organization,
    department: row.department,
    interests,
    chatStyle: row.chatStyle,
    preferredSlot: row.preferredSlot,
    timezoneOffsetMin: row.timezoneOffsetMin,
    profilePercent: completeness.percent,
    profileMissing: completeness.missing,
    locationOptIn: row.locationOptIn,
    coarseLabel: includeCoarseLabel && row.locationOptIn ? row.coarseLabel : null,
    onboardingDone: row.onboardingDone,
    lastSeenAt: row.lastSeenAt.toISOString(),
    isOnline,
  };
}
