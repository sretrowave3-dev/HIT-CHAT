import { z } from 'zod';
import {
  AVATAR_MOTIFS,
  CHAT_STYLES,
  INTEREST_TAGS,
  MOOD_TAGS,
  ORG_TYPES,
  POSTER_COLORS,
  PUNCTUAL_SLOTS,
  REPORT_REASONS,
} from './constants';

const motifIds = AVATAR_MOTIFS.map((m) => m.id) as [string, ...string[]];
const reasonIds = REPORT_REASONS.map((r) => r.id) as [string, ...string[]];
const orgTypeIds = ORG_TYPES.map((o) => o.id) as [string, ...string[]];
const chatStyleIds = CHAT_STYLES.map((c) => c.id) as [string, ...string[]];
const slotIds = PUNCTUAL_SLOTS.map((s) => s.id) as [string, ...string[]];

export const updateProfileSchema = z.object({
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Handle must be at least 3 characters')
    .max(24, 'Handle must be at most 24 characters')
    .regex(/^[a-z0-9_]+$/, 'Only lowercase letters, numbers, and underscores allowed'),
  displayName: z.string().trim().min(2).max(32),
  avatarMotif: z.enum(motifIds),
  avatarColor: z.enum(POSTER_COLORS as unknown as [string, ...string[]]),
  moodTag: z.enum(MOOD_TAGS as unknown as [string, ...string[]]),
  bio: z.string().trim().max(140).default(''),
  orgType: z.enum(orgTypeIds).optional(),
  organization: z.string().trim().max(64).optional(),
  department: z.string().trim().max(48).optional(),
  interests: z
    .array(z.enum(INTEREST_TAGS as unknown as [string, ...string[]]))
    .max(8)
    .optional(),
  chatStyle: z.enum(chatStyleIds).optional(),
  preferredSlot: z.enum(slotIds).optional(),
  timezoneOffsetMin: z.number().int().min(-720).max(840).optional(),
});

export const inviteActionSchema = z.object({
  targetUserId: z.string().min(1).max(80),
  action: z.enum(['accept', 'decline']),
});

export const toggleLocationSchema = z.object({
  enabled: z.boolean(),
  cityLabel: z.string().trim().max(48).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(3, 'Name must be at least 3 chars').max(48),
  description: z.string().trim().max(200).default(''),
  topicTag: z.enum(MOOD_TAGS as unknown as [string, ...string[]]),
  coverMotif: z.enum(motifIds).default('lotus'),
  coverColor: z.enum(POSTER_COLORS as unknown as [string, ...string[]]).default('#F2A33A'),
  isPublic: z.boolean().default(true),
  attachCoarseArea: z.boolean().default(false),
});

export const joinGroupSchema = z.object({
  groupId: z.string().min(1).optional(),
  inviteCode: z.string().trim().toUpperCase().min(6).max(12).optional(),
}).refine((d) => Boolean(d.groupId || d.inviteCode), {
  message: 'Provide a groupId or inviteCode',
});

export const sendMessageSchema = z.object({
  threadType: z.enum(['group', 'direct']),
  threadId: z.string().min(1).max(80),
  body: z.string().trim().min(1, 'Message cannot be empty').max(1000, 'Message too long'),
  burnOnRead: z.boolean().optional(),
});

export const matchRequestSchema = z.object({
  moodTag: z.enum(MOOD_TAGS as unknown as [string, ...string[]]).default('Late Night Talk'),
  preferNearby: z.boolean().default(false),
});

export const directStartSchema = z.object({
  targetUserId: z.string().min(1).max(80),
  topicTag: z.string().trim().max(40).optional(),
  burnOnRead: z.boolean().optional(),
});

export const blockUserSchema = z.object({
  targetUserId: z.string().min(1).max(80),
});

export const reportSchema = z.object({
  targetType: z.enum(['user', 'group', 'message']),
  targetId: z.string().min(1).max(80),
  reason: z.enum(reasonIds),
  details: z.string().trim().max(500).default(''),
});

export const toggleBurnSchema = z.object({
  burnOnRead: z.boolean(),
});
