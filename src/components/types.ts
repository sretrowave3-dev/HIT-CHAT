export interface PersonaDTO {
  userId: string;
  handle: string;
  displayName: string;
  avatarMotif: string;
  avatarColor: string;
  moodTag: string;
  bio: string;
  orgType?: string;
  organization?: string;
  department?: string;
  interests?: string[];
  chatStyle?: string;
  preferredSlot?: string;
  timezoneOffsetMin?: number;
  profilePercent?: number;
  profileMissing?: string[];
  locationOptIn: boolean;
  coarseLabel: string | null;
  onboardingDone: boolean;
  lastSeenAt: string;
  isOnline: boolean;
}

export interface RecommendationDTO {
  peer: PersonaDTO;
  matchScore: number;
  sameOrg: boolean;
  sharedInterests: string[];
  sharedSlot: string;
  reasons: string[];
  inviteStatus: 'none' | 'pending' | 'connected' | 'declined';
  myStatus: 'none' | 'pending' | 'accepted' | 'declined';
  peerStatus: 'none' | 'pending' | 'accepted' | 'declined';
}

export interface RewardTierDTO {
  id: string;
  label: string;
  minPoints: number;
  minStreak: number;
  badge: string;
  perk: string;
}

export interface PairDTO {
  id: string;
  threadId: string;
  sharedOrg: string;
  preferredSlot: string;
  slotLabel: string;
  slotRange: string;
  isSlotOpenNow: boolean;
  matchScore: number;
  streakDays: number;
  bestStreak: number;
  punctualDays: number;
  pairPoints: number;
  rewardTier: RewardTierDTO;
  nextTier: RewardTierDTO | null;
  today: {
    dayKey: string;
    iChatted: boolean;
    peerChatted: boolean;
    completed: boolean;
    wasPunctual: boolean;
    pointsAwarded: number;
  };
  thread: DirectThreadDTO | null;
  peer: PersonaDTO | null;
}

export interface PairLeaderboardDTO {
  rank: number;
  id: string;
  sharedOrg: string;
  slotLabel: string;
  streakDays: number;
  punctualDays: number;
  pairPoints: number;
  rewardTier: RewardTierDTO;
  memberA: {
    userId: string;
    displayName: string;
    handle: string;
    avatarMotif: string;
    avatarColor: string;
  } | null;
  memberB: {
    userId: string;
    displayName: string;
    handle: string;
    avatarMotif: string;
    avatarColor: string;
  } | null;
}

export interface GroupDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  topicTag: string;
  coverMotif: string;
  coverColor: string;
  isPublic?: boolean;
  inviteCode?: string;
  coarseLabel: string | null;
  scoreAllTime: number;
  scoreWeekly: number;
  scoreDaily: number;
  score?: number;
  rank?: number;
  boostCount: number;
  messageCount: number;
  memberCount: number;
  streakDays: number;
  lastActivityAt: string;
  isMember?: boolean;
  myRole?: string | null;
  boostedToday?: boolean;
}

export interface DirectThreadDTO {
  id: string;
  topicTag: string | null;
  burnOnRead: boolean;
  status: string;
  lastMessageAt: string;
  peer: PersonaDTO | null;
}

export interface MessageDTO {
  id: string;
  threadType: 'group' | 'direct';
  threadId: string;
  senderId: string;
  isMine: boolean;
  senderHandle: string;
  senderName: string;
  senderMotif: string;
  senderColor: string;
  body: string;
  burnSeconds: number | null;
  expiresAt: string;
  readByOther: boolean;
  createdAt: string;
}
