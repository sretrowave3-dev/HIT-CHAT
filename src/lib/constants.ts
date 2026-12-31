export const MOOD_TAGS = [
  'Late Night Talk',
  'Just Venting',
  'Chill Vibes',
  'Need Advice',
  'Indie Music',
  'Gaming',
  'Overthinkers',
  'Making Friends',
  'Heartbreak Club',
  'Memes & Chaos',
] as const;

export const AVATAR_MOTIFS = [
  { id: 'lotus', label: 'Lotus', glyph: '✿' },
  { id: 'chilli', label: 'Mirchi', glyph: '🌶' },
  { id: 'sparkle', label: 'Tara', glyph: '✦' },
  { id: 'moon', label: 'Chaand', glyph: '☾' },
  { id: 'chai', label: 'Chai', glyph: '☕' },
  { id: 'vinyl', label: 'Vinyl', glyph: '◉' },
  { id: 'thunder', label: 'Bijli', glyph: '⚡' },
  { id: 'heart', label: 'Dil', glyph: '♥' },
] as const;

export const POSTER_COLORS = [
  '#D7191F', // poster red
  '#F2A33A', // mustard
  '#F7D63C', // yellow
  '#2E8B3D', // green
  '#2457E0', // cobalt
  '#8E0E12', // deep red
] as const;

export const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'doxxing', label: 'Sharing personal info / doxxing' },
  { id: 'spam', label: 'Spam or bot flooding' },
  { id: 'nsfw', label: 'Inappropriate / NSFW content' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'self_harm', label: 'Self-harm concern' },
  { id: 'other', label: 'Other safety issue' },
] as const;

export const EPHEMERAL_TTL_HOURS = 24;
export const ONLINE_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
export const DEFAULT_BURN_SECONDS = 30;

// Leaderboard scoring weights (transparent & anti-spam)
export const GC_SCORE_WEIGHTS = {
  BOOST: 15, // 1 boost per user per GC per UTC day
  NEW_MEMBER: 10, // unique Google-verified member joining
  MESSAGE: 2, // capped per user per minute
} as const;

export const RATE_LIMITS = {
  MESSAGE_PER_MIN: 20,
  CREATE_GC_PER_HOUR: 3,
  REPORT_PER_HOUR: 10,
  MATCH_PER_MIN: 12,
  BOOST_PER_MIN: 15,
} as const;

// --- Campus / Office Matching & Behavioral Patterns ---

export const ORG_TYPES = [
  { id: 'office', label: 'Company / Office' },
  { id: 'campus', label: 'College / Campus' },
  { id: 'community', label: 'Club / Community' },
] as const;

export const INTEREST_TAGS = [
  'Coding & Tech',
  'Design & Art',
  'Chai & Coffee',
  'Fitness & Gym',
  'Gaming',
  'Indie Music',
  'Movies & Anime',
  'Startups',
  'Books & Writing',
  'Travel',
  'Foodie',
  'Football / Cricket',
  'Photography',
  'Deep Talks',
  'Memes',
  'Career Growth',
] as const;

export const CHAT_STYLES = [
  { id: 'daily_checkin', label: 'Quick Daily Check-in', desc: '5-10 min consistent catch-ups' },
  { id: 'deep_talks', label: 'Deep Talks', desc: 'Meaningful, thoughtful conversations' },
  { id: 'banter', label: 'Memes & Banter', desc: 'Lighthearted energy & laughs' },
  { id: 'buddy', label: 'Work / Study Buddy', desc: 'Accountability & co-working vibes' },
] as const;

// Hours are local 24h windows [startHour, endHour)
export const PUNCTUAL_SLOTS = [
  { id: 'morning_chai', label: 'Morning Chai', range: '8:00 – 10:00 AM', startHour: 8, endHour: 10 },
  { id: 'lunch_break', label: 'Lunch Break', range: '12:00 – 2:00 PM', startHour: 12, endHour: 14 },
  { id: 'evening_unwind', label: 'Evening Unwind', range: '5:00 – 7:00 PM', startHour: 17, endHour: 19 },
  { id: 'night_owls', label: 'Night Owls', range: '9:00 PM – 12:00 AM', startHour: 21, endHour: 24 },
  { id: 'late_night', label: 'Late Night', range: '12:00 – 3:00 AM', startHour: 0, endHour: 3 },
] as const;

export const MATCH_WEIGHTS = {
  SAME_ORG: 50,
  SAME_DEPARTMENT: 15,
  PER_INTEREST: 10,
  MAX_INTEREST_PTS: 40,
  SAME_TIME_SLOT: 25,
  SAME_CHAT_STYLE: 15,
  SAME_CITY: 10,
  ONLINE_BONUS: 5,
} as const;

export const PAIR_REWARD_POINTS = {
  DAILY_CHAT: 10,
  PUNCTUAL_BONUS: 20, // Extra reward when chatting during the shared punctual window
  STREAK_MULTIPLIER_CAP: 10, // +2 XP per streak day up to 10 days
} as const;

export const PAIR_REWARD_TIERS = [
  { id: 'spark', label: 'First Spark', minPoints: 0, minStreak: 0, badge: '✨', perk: 'Matched & connected' },
  { id: 'daily_chai', label: 'Daily Chai', minPoints: 50, minStreak: 3, badge: '☕', perk: 'Priority spotlight on Discover' },
  { id: 'golden_hour', label: 'Golden Hour', minPoints: 150, minStreak: 7, badge: '🌅', perk: 'Top Couples board + golden badge' },
  { id: 'legends', label: 'Office Legends', minPoints: 350, minStreak: 14, badge: '🏆', perk: 'Featured pair push + 1.5x vibe boost' },
  { id: 'soul_sync', label: 'Soul Sync', minPoints: 800, minStreak: 30, badge: '💎', perk: 'Hall of Fame permanent crest' },
] as const;

