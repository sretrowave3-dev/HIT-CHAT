export interface PersonaDTO {
  userId: string;
  handle: string;
  displayName: string;
  avatarMotif: string;
  avatarColor: string;
  moodTag: string;
  bio: string;
  locationOptIn: boolean;
  coarseLabel: string | null;
  onboardingDone: boolean;
  lastSeenAt: string;
  isOnline: boolean;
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
