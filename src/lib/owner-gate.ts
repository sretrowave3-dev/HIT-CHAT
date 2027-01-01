import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const OWNER_GATE_COOKIE = 'meetiour_owner_gate';
export const DEV_SESSION_COOKIE = 'meetiour_dev_session';
const GATE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSigningSecret(): string {
  return (
    process.env.BETTER_AUTH_SECRET ||
    process.env.OWNER_ACCESS_PASSWORD ||
    'meetiour-dev-gate-fallback'
  );
}

/**
 * When DISABLE_GOOGLE_AUTH=true (default for laptop self-hosting),
 * Google OAuth is turned off and users sign in with the dev password + profile handle.
 */
export function isLocalDevAuthEnabled(): boolean {
  return process.env.DISABLE_GOOGLE_AUTH === 'true';
}

/**
 * The site is in password-gated construction mode whenever OWNER_ACCESS_PASSWORD is set.
 * Removing OWNER_ACCESS_PASSWORD from Vercel env vars opens the site publicly with zero code edits.
 */
export function isOwnerGateActive(): boolean {
  return Boolean(process.env.OWNER_ACCESS_PASSWORD && process.env.OWNER_ACCESS_PASSWORD.length > 0);
}

/**
 * Constant-time password comparison (hashes both sides to avoid length timing leaks).
 */
export function verifyOwnerPassword(candidate: string): boolean {
  const expected = process.env.OWNER_ACCESS_PASSWORD;
  if (!expected || !candidate) return false;

  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

/**
 * Mints a signed HttpOnly token valid for 7 days proving the owner unlocked the gate.
 */
export function createOwnerGateToken(): string {
  const expiresAt = Date.now() + GATE_TTL_MS;
  const payload = `owner:v1:${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${expiresAt}.${sig}`;
}

/**
 * Verifies a signed owner gate token in constant time.
 */
export function verifyOwnerGateToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [expRaw, providedSig] = parts;
  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return false;
  }

  const payload = `owner:v1:${expRaw}`;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Mints a signed HttpOnly dev session token carrying userId (only used when DISABLE_GOOGLE_AUTH=true).
 */
export function createDevSessionToken(userId: string): string {
  const expiresAt = Date.now() + GATE_TTL_MS;
  const payload = `dev:v1:${userId}:${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${userId}.${expiresAt}.${sig}`;
}

/**
 * Verifies a signed dev session token and returns the userId if valid.
 */
export function verifyDevSessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [userId, expRaw, providedSig] = parts;
  if (!userId || userId.length > 80) return null;
  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return null;
  }

  const payload = `dev:v1:${userId}:${expRaw}`;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export function extractCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!match) return null;
  return decodeURIComponent(match.slice(name.length + 1));
}

/**
 * Server helper: returns true when the owner gate is disabled OR the caller holds a valid owner cookie.
 */
export async function hasOwnerAccess(): Promise<boolean> {
  if (!isOwnerGateActive()) return true;
  const store = await cookies();
  return verifyOwnerGateToken(store.get(OWNER_GATE_COOKIE)?.value);
}

/**
 * Request helper for Route Handlers.
 */
export function hasOwnerAccessFromCookieHeader(cookieHeader: string | null): boolean {
  if (!isOwnerGateActive()) return true;
  return verifyOwnerGateToken(extractCookieValue(cookieHeader, OWNER_GATE_COOKIE));
}
