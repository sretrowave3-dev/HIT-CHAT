import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { profiles } from '@/db/schema';
import { getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { toggleLocationSchema } from '@/lib/validators';
import {
  buildCoarseLocationFromCoords,
  extractCoarseLocationFromHeaders,
  hashCoarseCell,
} from '@/lib/geo';
import { sanitizePlainText } from '@/lib/security';

/**
 * Privacy-first opt-in "Strangers Near You" toggle.
 * When disabled, coarseCellHash and coarseLabel are immediately nulled out (zero-bypass).
 * Raw GPS coordinates are NEVER persisted.
 */
export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = toggleLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid location request' },
      { status: 400 }
    );
  }

  const db = getDb();

  if (!parsed.data.enabled) {
    const [updated] = await db
      .update(profiles)
      .set({
        locationOptIn: false,
        coarseCellHash: null,
        coarseLabel: null,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, ctx.userId))
      .returning();

    return NextResponse.json({ profile: toPublicPersona(updated, true) });
  }

  // Priority: 1) User-provided city label 2) Coarse ~11km bucketed browser coords 3) Vercel IP geo headers
  let coarse = null;
  if (parsed.data.lat !== undefined && parsed.data.lon !== undefined) {
    coarse = buildCoarseLocationFromCoords(
      parsed.data.lat,
      parsed.data.lon,
      parsed.data.cityLabel ? sanitizePlainText(parsed.data.cityLabel, 48) : undefined
    );
  } else if (parsed.data.cityLabel) {
    const cleanCity = sanitizePlainText(parsed.data.cityLabel, 48);
    if (cleanCity.length >= 2) {
      coarse = {
        coarseCellHash: hashCoarseCell(`city:${cleanCity}`),
        coarseLabel: cleanCity,
      };
    }
  }

  if (!coarse) {
    coarse = extractCoarseLocationFromHeaders(request.headers);
  }

  if (!coarse) {
    return NextResponse.json(
      {
        error:
          'Could not detect coarse city automatically. Type a city/neighborhood name or allow approximate location.',
      },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(profiles)
    .set({
      locationOptIn: true,
      coarseCellHash: coarse.coarseCellHash,
      coarseLabel: coarse.coarseLabel,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, ctx.userId))
    .returning();

  return NextResponse.json({
    profile: toPublicPersona(updated, true),
    privacyNote: 'Only an HMAC-hashed ~11km coarse zone is stored. Exact coordinates are never saved.',
  });
}
