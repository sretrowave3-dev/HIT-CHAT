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
