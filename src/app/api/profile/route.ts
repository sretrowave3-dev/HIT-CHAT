import { NextRequest, NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { profiles } from '@/db/schema';
import { getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { updateProfileSchema } from '@/lib/validators';
import { sanitizePlainText } from '@/lib/security';
import { normalizeOrganization } from '@/lib/matching';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  return NextResponse.json({
    profile: toPublicPersona(ctx.profile, true),
    verifiedGoogle: true,
  });
}

export async function PATCH(request: NextRequest) {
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

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid profile payload' },
      { status: 400 }
    );
  }

  const db = getDb();
  const data = parsed.data;

  // Ensure handle uniqueness
  const conflict = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(and(eq(profiles.handle, data.handle), ne(profiles.userId, ctx.userId)))
    .limit(1);

  if (conflict.length > 0) {
    return NextResponse.json({ error: 'That handle is already taken.' }, { status: 409 });
  }

  const cleanOrg =
    data.organization !== undefined
      ? sanitizePlainText(data.organization, 64)
      : ctx.profile.organization;
  const cleanDept =
    data.department !== undefined
      ? sanitizePlainText(data.department, 48)
      : ctx.profile.department;

  const [updated] = await db
    .update(profiles)
    .set({
      handle: data.handle,
      displayName: sanitizePlainText(data.displayName, 32),
      avatarMotif: data.avatarMotif,
      avatarColor: data.avatarColor,
      moodTag: data.moodTag,
      bio: sanitizePlainText(data.bio, 140),
      orgType: data.orgType ?? ctx.profile.orgType,
      organization: cleanOrg,
      organizationKey: normalizeOrganization(cleanOrg),
      department: cleanDept,
      interests:
        data.interests !== undefined
          ? JSON.stringify(Array.from(new Set(data.interests)))
          : ctx.profile.interests,
      chatStyle: data.chatStyle ?? ctx.profile.chatStyle,
      preferredSlot: data.preferredSlot ?? ctx.profile.preferredSlot,
      timezoneOffsetMin: data.timezoneOffsetMin ?? ctx.profile.timezoneOffsetMin,
      profileUpdatedAt: new Date(),
      onboardingDone: true,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, ctx.userId))
    .returning();

  return NextResponse.json({ profile: toPublicPersona(updated, true) });
}
