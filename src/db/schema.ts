import {
  pgTable,
  text,
  boolean,
  integer,
  timestamp,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// --- Better Auth Core Tables (Private Identity Layer) ---
// NOTE: email, name, and image from Google OAuth are strictly server-side
// and MUST NEVER be exposed to other users in any API response.

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// --- Meetiour Public Pseudonymous Persona ---

export const profiles = pgTable(
  'profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    handle: text('handle').notNull().unique(),
    displayName: text('display_name').notNull(),
    avatarMotif: text('avatar_motif').notNull().default('lotus'),
    avatarColor: text('avatar_color').notNull().default('#F2A33A'),
    moodTag: text('mood_tag').notNull().default('Late Night Talk'),
    bio: text('bio').notNull().default(''),
    // --- Campus / Office / Behavioral Matching Fields ---
    orgType: text('org_type').notNull().default('office'), // office | campus | community
    organization: text('organization').notNull().default(''),
    organizationKey: text('organization_key').notNull().default(''), // normalized lowercase for matching
    department: text('department').notNull().default(''),
    interests: text('interests').notNull().default('[]'), // JSON string[] of INTEREST_TAGS
    chatStyle: text('chat_style').notNull().default('daily_checkin'),
    preferredSlot: text('preferred_slot').notNull().default('evening_unwind'),
    // Offset in minutes east of UTC (default +330 = IST)
    timezoneOffsetMin: integer('timezone_offset_min').notNull().default(330),
    profileUpdatedAt: timestamp('profile_updated_at'),
    // --- Coarse Location (opt-in) ---
    locationOptIn: boolean('location_opt_in').notNull().default(false),
    // HMAC-SHA256 hash of coarse city/region (~11km cell). Never raw GPS.
    coarseCellHash: text('coarse_cell_hash'),
    coarseLabel: text('coarse_label'),
    lastSeenAt: timestamp('last_seen_at').notNull().defaultNow(),
    onboardingDone: boolean('onboarding_done').notNull().default(false),
    isBanned: boolean('is_banned').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => ({
    coarseCellIdx: index('profiles_coarse_cell_idx').on(table.coarseCellHash),
    lastSeenIdx: index('profiles_last_seen_idx').on(table.lastSeenAt),
    orgKeyIdx: index('profiles_org_key_idx').on(table.organizationKey),
  })
);

// --- Stranger Group Chats (GCs) & Leaderboards ---

export const groupChats = pgTable(
  'group_chats',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    topicTag: text('topic_tag').notNull().default('Chill Vibes'),
    coverMotif: text('cover_motif').notNull().default('lotus'),
    coverColor: text('cover_color').notNull().default('#F2A33A'),
    isPublic: boolean('is_public').notNull().default(true),
    inviteCode: text('invite_code').notNull().unique(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    coarseCellHash: text('coarse_cell_hash'),
    coarseLabel: text('coarse_label'),
    scoreAllTime: integer('score_all_time').notNull().default(10),
    scoreWeekly: integer('score_weekly').notNull().default(10),
    scoreDaily: integer('score_daily').notNull().default(10),
    boostCount: integer('boost_count').notNull().default(0),
    messageCount: integer('message_count').notNull().default(0),
    memberCount: integer('member_count').notNull().default(1),
    streakDays: integer('streak_days').notNull().default(1),
    lastActivityAt: timestamp('last_activity_at').notNull().defaultNow(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => ({
    leaderboardAllIdx: index('gc_score_all_idx').on(table.scoreAllTime),
    leaderboardWeekIdx: index('gc_score_week_idx').on(table.scoreWeekly),
    leaderboardDayIdx: index('gc_score_day_idx').on(table.scoreDaily),
    coarseIdx: index('gc_coarse_idx').on(table.coarseCellHash),
  })
);

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: text('group_id')
      .notNull()
      .references(() => groupChats.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'), // owner | mod | member
    joinedAt: timestamp('joined_at').notNull().defaultNow(),
    lastReadAt: timestamp('last_read_at').notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.groupId, table.userId] }),
    userIdx: index('gm_user_idx').on(table.userId),
  })
);

// Anti-spam GC upvote / "Push to Top" (max 1 boost per user per GC per UTC day)
export const groupBoosts = pgTable(
  'group_boosts',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groupChats.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(), // YYYY-MM-DD (UTC)
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    uniqUserGroupDay: uniqueIndex('gb_user_group_day_idx').on(
      table.groupId,
      table.userId,
      table.dayKey
    ),
    groupDayIdx: index('gb_group_day_idx').on(table.groupId, table.dayKey),
  })
);

// --- 1:1 Stranger Direct Threads ---

export const directThreads = pgTable(
  'direct_threads',
  {
    id: text('id').primaryKey(),
    userAId: text('user_a_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userBId: text('user_b_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    topicTag: text('topic_tag'),
    burnOnRead: boolean('burn_on_read').notNull().default(false),
    status: text('status').notNull().default('active'), // active | ended | blocked
    lastMessageAt: timestamp('last_message_at').notNull().defaultNow(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    pairIdx: uniqueIndex('dt_pair_idx').on(table.userAId, table.userBId),
    userAIdx: index('dt_user_a_idx').on(table.userAId),
    userBIdx: index('dt_user_b_idx').on(table.userBId),
  })
);

// --- Ephemeral Messages (Unified for Group Chats & Direct Threads) ---

export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    threadType: text('thread_type').notNull(), // 'group' | 'direct'
    threadId: text('thread_id').notNull(),
    senderId: text('sender_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    burnSeconds: integer('burn_seconds'),
    readByOtherAt: timestamp('read_by_other_at'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    threadCreatedIdx: index('msg_thread_created_idx').on(
      table.threadType,
      table.threadId,
      table.createdAt
    ),
    expiresIdx: index('msg_expires_idx').on(table.expiresAt),
  })
);

// --- Random Stranger Matchmaking Queue ---

export const matchQueue = pgTable(
  'match_queue',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    moodTag: text('mood_tag').notNull().default('Late Night Talk'),
    preferNearby: boolean('prefer_nearby').notNull().default(false),
    coarseCellHash: text('coarse_cell_hash'),
    enqueuedAt: timestamp('enqueued_at').notNull().defaultNow(),
  },
  (table) => ({
    moodIdx: index('mq_mood_idx').on(table.moodTag, table.enqueuedAt),
  })
);

// --- Safety: Blocks, Reports & Rate Limiting ---

export const blocks = pgTable(
  'blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.blockerId, table.blockedId] }),
    blockedIdx: index('blocks_blocked_idx').on(table.blockedId),
  })
);

export const reports = pgTable(
  'reports',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(), // 'user' | 'group' | 'message'
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details').notNull().default(''),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    targetIdx: index('reports_target_idx').on(table.targetType, table.targetId),
  })
);

export const rateLimitBuckets = pgTable('rate_limit_buckets', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(1),
  resetAt: timestamp('reset_at').notNull(),
});

// --- Campus / Office Mutual Connection Invites & Punctual Reward Pairs ---

export const connectionInvites = pgTable(
  'connection_invites',
  {
    id: text('id').primaryKey(),
    userAId: text('user_a_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userBId: text('user_b_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userAStatus: text('user_a_status').notNull().default('pending'), // pending | accepted | declined
    userBStatus: text('user_b_status').notNull().default('pending'),
    matchScore: integer('match_score').notNull().default(0),
    matchReasons: text('match_reasons').notNull().default('[]'), // JSON string[]
    sharedOrg: text('shared_org').notNull().default(''),
    sharedSlot: text('shared_slot').notNull().default('evening_unwind'),
    status: text('status').notNull().default('pending'), // pending | connected | declined
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => ({
    pairIdx: uniqueIndex('ci_pair_idx').on(table.userAId, table.userBId),
    userAIdx: index('ci_user_a_idx').on(table.userAId),
    userBIdx: index('ci_user_b_idx').on(table.userBId),
  })
);

export const connectionPairs = pgTable(
  'connection_pairs',
  {
    id: text('id').primaryKey(),
    userAId: text('user_a_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userBId: text('user_b_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    threadId: text('thread_id')
      .notNull()
      .references(() => directThreads.id, { onDelete: 'cascade' }),
    sharedOrg: text('shared_org').notNull().default(''),
    preferredSlot: text('preferred_slot').notNull().default('evening_unwind'),
    timezoneOffsetMin: integer('timezone_offset_min').notNull().default(330),
    matchScore: integer('match_score').notNull().default(0),
    streakDays: integer('streak_days').notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    punctualDays: integer('punctual_days').notNull().default(0),
    pairPoints: integer('pair_points').notNull().default(0),
    rewardTier: text('reward_tier').notNull().default('spark'),
    lastCheckinDay: text('last_checkin_day'), // YYYY-MM-DD in pair local timezone
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => ({
    pairIdx: uniqueIndex('cp_pair_idx').on(table.userAId, table.userBId),
    leaderboardIdx: index('cp_points_idx').on(table.pairPoints),
    streakIdx: index('cp_streak_idx').on(table.streakDays),
  })
);

export const pairCheckins = pgTable(
  'pair_checkins',
  {
    id: text('id').primaryKey(),
    pairId: text('pair_id')
      .notNull()
      .references(() => connectionPairs.id, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(), // YYYY-MM-DD in pair local timezone
    userAChatted: boolean('user_a_chatted').notNull().default(false),
    userBChatted: boolean('user_b_chatted').notNull().default(false),
    wasPunctual: boolean('was_punctual').notNull().default(false),
    pointsAwarded: integer('points_awarded').notNull().default(0),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    uniqPairDay: uniqueIndex('pc_pair_day_idx').on(table.pairId, table.dayKey),
  })
);

// --- Durable Ephemeral WebRTC Signaling (90s TTL for Vercel serverless reliability) ---

export const rtcSignals = pgTable(
  'rtc_signals',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id').notNull(),
    fromUserId: text('from_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    toUserId: text('to_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // ring | offer | answer | ice | activity | hangup
    payload: text('payload').notNull().default('{}'), // JSON string
    consumed: boolean('consumed').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => ({
    toUserIdx: index('rtc_to_user_idx').on(table.toUserId, table.consumed, table.createdAt),
    threadIdx: index('rtc_thread_idx').on(table.threadId, table.toUserId, table.consumed),
    expiresIdx: index('rtc_expires_idx').on(table.expiresAt),
  })
);


