import crypto from 'node:crypto';

/**
 * Generates a URL-safe random ID without relying on external packages.
 */
export function generateId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

/**
 * Generates a readable 8-character invite code (excluding ambiguous chars like 0/O, 1/I).
 */
export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

/**
 * Generates a slug from a group chat name plus short random suffix.
 */
export function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'adda'}-${suffix}`;
}

/**
 * Returns the canonical sorted pair for 1:1 direct threads so two users
 * always share one deterministic thread row.
 */
export function canonicalUserPair(idA: string, idB: string): [string, string] {
  return idA < idB ? [idA, idB] : [idB, idA];
}

/**
 * Returns UTC day key (YYYY-MM-DD) for daily anti-spam GC boost deduplication.
 */
export function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Generates a fun anonymous starter handle so a user's Google name/email is
 * NEVER exposed even before onboarding completes.
 */
export function generateAnonymousHandle(): string {
  const adj = ['quiet', 'midnight', 'chai', 'neon', 'paper', 'velvet', 'warm', 'wandering', 'soft', 'starlit'];
  const noun = ['nomad', 'echo', 'drifter', 'poet', 'owl', 'comet', 'radio', 'spark', 'lotus', 'kite'];
  const a = adj[crypto.randomInt(adj.length)];
  const n = noun[crypto.randomInt(noun.length)];
  const num = crypto.randomInt(100, 9999);
  return `${a}_${n}_${num}`;
}

/**
 * Strips invisible control characters & trims whitespace for safe text storage.
 */
export function sanitizePlainText(input: string, maxLen: number): string {
  // Remove ASCII control characters except newlines (\n)
  const cleaned = input.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  return cleaned.slice(0, maxLen);
}
