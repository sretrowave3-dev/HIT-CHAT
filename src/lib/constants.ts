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
