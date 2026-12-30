import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { blocks, directThreads, profiles } from '@/db/schema';
import { getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { blockUserSchema } from '@/lib/validators';
import { canonicalUserPair } from '@/lib/security';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select({ blockedId: blocks.blockedId })
    .from(blocks)
    .where(eq(blocks.blockerId, ctx.userId));

  const ids = rows.map((r) => r.blockedId);
  const blockedProfiles =
    ids.length > 0 ? await db.select().from(profiles).where(inArray(profiles.userId, ids)) : [];

  return NextResponse.json({
    blocked: blockedProfiles.map((p) => toPublicPersona(p, false)),
  });
}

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

  const parsed = blockUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid targetUserId' }, { status: 400 });
  }

  const { targetUserId } = parsed.data;
  if (targetUserId === ctx.userId) {
    return NextResponse.json({ error: 'Cannot block yourself.' }, { status: 400 });
  }

  const db = getDb();
  await db
    .insert(blocks)
    .values({ blockerId: ctx.userId, blockedId: targetUserId })
    .onConflictDoNothing();

  // Immediately lock any existing 1:1 thread between the two users
  const [userAId, userBId] = canonicalUserPair(ctx.userId, targetUserId);
  await db
    .update(directThreads)
    .set({ status: 'blocked' })
    .where(and(eq(directThreads.userAId, userAId), eq(directThreads.userBId, userBId)));

  return NextResponse.json({ blocked: true });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const targetUserId = searchParams.get('targetUserId');
  if (!targetUserId) {
    return NextResponse.json({ error: 'targetUserId is required' }, { status: 400 });
  }

  const db = getDb();
  await db
    .delete(blocks)
    .where(and(eq(blocks.blockerId, ctx.userId), eq(blocks.blockedId, targetUserId)));

  return NextResponse.json({ unblocked: true });
}
