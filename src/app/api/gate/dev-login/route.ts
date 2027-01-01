import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, hasDatabaseUrl } from '@/db';
import { profiles, user } from '@/db/schema';
import {
  createDevSessionToken,
  createOwnerGateToken,
  DEV_SESSION_COOKIE,
  isLocalDevAuthEnabled,
  isOwnerGateActive,
  OWNER_GATE_COOKIE,
  verifyOwnerPassword,
} from '@/lib/owner-gate';
import { checkRateLimit } from '@/lib/rate-limit';
import { AVATAR_MOTIFS, MOOD_TAGS, POSTER_COLORS } from '@/lib/constants';
import { sanitizePlainText } from '@/lib/security';

const devLoginSchema = z.object({
  password: z.string().min(1, 'Enter your dev password'),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Handle must be at least 3 characters')
    .max(24, 'Handle must be at most 24 characters')
    .regex(/^[a-z0-9_]+$/, 'Handle: lowercase letters, numbers, and underscores only')
    .default('dev_owner'),
  displayName: z.string().trim().min(2).max(32).optional(),
});

export async function POST(request: NextRequest) {
  if (!isLocalDevAuthEnabled()) {
    return NextResponse.json(
      { error: 'Local dev password login is disabled on this server.' },
      { status: 403 }
    );
  }

  if (!isOwnerGateActive()) {
    return NextResponse.json(
      {
        error:
          'OWNER_ACCESS_PASSWORD is not set in .env.local. Add it to protect your local PC server.',
      },
      { status: 503 }
    );
  }

  if (!hasDatabaseUrl()) {
    return NextResponse.json(
      { error: 'DATABASE_URL is not configured in .env.local.' },
      { status: 503 }
    );
  }

  // Rate limit brute-force attempts
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const ipHash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
    const rl = await checkRateLimit('dev_login', ipHash, 12, 15 * 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Wait 15 minutes and try again.' },
        { status: 429 }
      );
    }
  } catch {
    // Allow local login if rate-limit table is momentarily unavailable
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = devLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid login details.' },
      { status: 400 }
    );
  }

  if (!verifyOwnerPassword(parsed.data.password)) {
    return NextResponse.json(
      { error: 'Wrong dev password. Check OWNER_ACCESS_PASSWORD in .env.local.' },
      { status: 401 }
    );
  }

  const db = getDb();
  const handle = parsed.data.handle;
  const userId = `dev_${handle}`;
  const displayName = sanitizePlainText(
    parsed.data.displayName || handle.replace(/_/g, ' '),
    32
  );

  // Upsert local dev user (no Google account needed)
  await db
    .insert(user)
    .values({
      id: userId,
      name: displayName,
      email: `${handle}@local.meetiour`,
      emailVerified: true,
    })
    .onConflictDoNothing();

  const existingProfile = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  let onboardingDone = existingProfile[0]?.onboardingDone ?? false;

  if (existingProfile.length === 0) {
    const motif = AVATAR_MOTIFS[Math.floor(Math.random() * AVATAR_MOTIFS.length)].id;
    const color = POSTER_COLORS[Math.floor(Math.random() * POSTER_COLORS.length)];
    await db
      .insert(profiles)
      .values({
        userId,
        handle,
        displayName,
        avatarMotif: motif,
        avatarColor: color,
        moodTag: MOOD_TAGS[0],
        bio: '',
        locationOptIn: false,
        onboardingDone: false,
        lastSeenAt: new Date(),
      })
      .onConflictDoNothing();
    onboardingDone = false;
  }

  const secureCookie = request.nextUrl.protocol === 'https:';
  const res = NextResponse.json({ ok: true, userId, handle, onboardingDone });

  res.cookies.set(OWNER_GATE_COOKIE, createOwnerGateToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookie,
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });

  res.cookies.set(DEV_SESSION_COOKIE, createDevSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookie,
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });

  return res;
}
