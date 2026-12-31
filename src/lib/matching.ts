import {
  MATCH_WEIGHTS,
  PAIR_REWARD_POINTS,
  PAIR_REWARD_TIERS,
  PUNCTUAL_SLOTS,
} from './constants';

export interface MatchableProfile {
  userId: string;
  organization: string;
  organizationKey: string;
  orgType: string;
  department: string;
  interests: string[];
  chatStyle: string;
  preferredSlot: string;
  coarseCellHash: string | null;
  locationOptIn: boolean;
  isOnline: boolean;
}

export interface MatchEvaluation {
  score: number;
  sameOrg: boolean;
  sharedInterests: string[];
  sharedSlot: string;
  reasons: string[];
}

export interface ProfileCompleteness {
  percent: number;
  isComplete: boolean;
  missing: string[];
}

/**
 * Normalizes a company/office/campus name so "XYZ Corp.", "xyz corp", and "XYZ  Corp" match together.
 */
export function normalizeOrganization(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseInterests(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    }
    return [];
  } catch {
    return [];
  }
}

export function getSlotMeta(slotId: string) {
  return PUNCTUAL_SLOTS.find((s) => s.id === slotId) ?? PUNCTUAL_SLOTS[2];
}

/**
 * Calculates how complete a user's campus/office profile is so the UI can nudge
 * them prominently whenever they join a new company/campus or leave key fields blank.
 */
export function calculateProfileCompleteness(profile: {
  organization?: string | null;
  department?: string | null;
  interests?: string[] | string | null;
  chatStyle?: string | null;
  preferredSlot?: string | null;
}): ProfileCompleteness {
  const interests = parseInterests(profile.interests);
  const missing: string[] = [];
  let earned = 0;

  if (profile.organization && profile.organization.trim().length >= 2) {
    earned += 40;
  } else {
    missing.push('Company / Office / Campus');
  }

  if (profile.department && profile.department.trim().length >= 2) {
    earned += 15;
  } else {
    missing.push('Team / Branch');
  }

  if (interests.length >= 2) {
    earned += 25;
  } else {
    missing.push('At least 2 Interests');
  }

  if (profile.preferredSlot && profile.preferredSlot.trim().length > 0) {
    earned += 10;
  } else {
    missing.push('Punctual Chat Time Slot');
  }

  if (profile.chatStyle && profile.chatStyle.trim().length > 0) {
    earned += 10;
  } else {
    missing.push('Chat Style');
  }

  return {
    percent: earned,
    isComplete: earned >= 80 && missing.indexOf('Company / Office / Campus') === -1,
    missing,
  };
}

/**
 * Prioritized Campus/Office matching score:
 * 1. Same company / office / campus gets the biggest boost (+50)
 * 2. Same team / department (+15)
 * 3. Shared interests (+10 each, capped at +40)
 * 4. Same preferred punctual chat slot (+25)
 * 5. Same chat style (+15)
 * 6. Same opted-in coarse city (+10) + online bonus (+5)
 */
export function computeMatchScore(me: MatchableProfile, peer: MatchableProfile): MatchEvaluation {
  let score = 0;
  const reasons: string[] = [];

  const sameOrg = Boolean(
    me.organizationKey &&
      peer.organizationKey &&
      me.organizationKey === peer.organizationKey
  );

  if (sameOrg) {
    score += MATCH_WEIGHTS.SAME_ORG;
    reasons.push(`Same ${me.orgType === 'campus' ? 'campus' : 'office'} · ${me.organization}`);
  }

  if (
    sameOrg &&
    me.department &&
    peer.department &&
    normalizeOrganization(me.department) === normalizeOrganization(peer.department)
  ) {
    score += MATCH_WEIGHTS.SAME_DEPARTMENT;
    reasons.push(`Same team · ${me.department}`);
  }

  const mySet = new Set(me.interests.map((i) => i.toLowerCase()));
  const sharedInterests = peer.interests.filter((i) => mySet.has(i.toLowerCase()));
  if (sharedInterests.length > 0) {
    score += Math.min(MATCH_WEIGHTS.MAX_INTEREST_PTS, sharedInterests.length * MATCH_WEIGHTS.PER_INTEREST);
    reasons.push(
      sharedInterests.length === 1
        ? `Both like ${sharedInterests[0]}`
        : `${sharedInterests.length} shared interests`
    );
  }

  const sharedSlot =
    me.preferredSlot === peer.preferredSlot ? me.preferredSlot : me.preferredSlot || 'evening_unwind';
  if (me.preferredSlot && peer.preferredSlot && me.preferredSlot === peer.preferredSlot) {
    score += MATCH_WEIGHTS.SAME_TIME_SLOT;
    const slotMeta = getSlotMeta(me.preferredSlot);
    reasons.push(`Same chat slot · ${slotMeta.label}`);
  }

  if (me.chatStyle && peer.chatStyle && me.chatStyle === peer.chatStyle) {
    score += MATCH_WEIGHTS.SAME_CHAT_STYLE;
    reasons.push('Matching chat rhythm');
  }

  if (
    me.locationOptIn &&
    peer.locationOptIn &&
    me.coarseCellHash &&
    peer.coarseCellHash &&
    me.coarseCellHash === peer.coarseCellHash
  ) {
    score += MATCH_WEIGHTS.SAME_CITY;
    reasons.push('Nearby city zone');
  }

  if (peer.isOnline) {
    score += MATCH_WEIGHTS.ONLINE_BONUS;
  }

  return {
    score,
    sameOrg,
    sharedInterests,
    sharedSlot,
    reasons,
  };
}

/**
 * Computes YYYY-MM-DD in the pair's local timezone offset (minutes east of UTC; IST = +330).
 */
export function localDayKeyForOffset(date: Date, offsetMin: number): string {
  const shifted = new Date(date.getTime() + offsetMin * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function previousDayKey(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Returns true if the given UTC timestamp falls inside the pair's punctual slot in their local timezone.
 */
export function isWithinPunctualSlot(date: Date, slotId: string, offsetMin: number): boolean {
  const slot = getSlotMeta(slotId);
  const shifted = new Date(date.getTime() + offsetMin * 60 * 1000);
  const hour = shifted.getUTCHours();
  return hour >= slot.startHour && hour < slot.endHour;
}

/**
 * Calculates points awarded when both partners complete a daily check-in chat.
 */
export function computeCheckinPoints(streakDays: number, wasPunctual: boolean): number {
  const streakBonus = Math.min(streakDays, PAIR_REWARD_POINTS.STREAK_MULTIPLIER_CAP) * 2;
  return (
    PAIR_REWARD_POINTS.DAILY_CHAT +
    streakBonus +
    (wasPunctual ? PAIR_REWARD_POINTS.PUNCTUAL_BONUS : 0)
  );
}

export function computeRewardTier(pairPoints: number, streakDays: number) {
  let current: (typeof PAIR_REWARD_TIERS)[number] = PAIR_REWARD_TIERS[0];
  for (const tier of PAIR_REWARD_TIERS) {
    if (pairPoints >= tier.minPoints || streakDays >= tier.minStreak) {
      current = tier;
    }
  }
  return current;
}

export function nextRewardTier(pairPoints: number, streakDays: number) {
  for (const tier of PAIR_REWARD_TIERS) {
    if (pairPoints < tier.minPoints && streakDays < tier.minStreak) {
      return tier;
    }
  }
  return null;
}
