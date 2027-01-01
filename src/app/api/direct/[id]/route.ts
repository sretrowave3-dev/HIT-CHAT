import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, messages } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { toggleBurnSchema } from '@/lib/validators';
import { messageCache } from '@/lib/cache';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = toggleBurnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid burnOnRead value' }, { status: 400 });
  }

  const db = getDb();
  const [updated] = await db
    .update(directThreads)
    .set({ burnOnRead: parsed.data.burnOnRead })
    .where(
      and(
        eq(directThreads.id, id),
        or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
  }

  return NextResponse.json({ burnOnRead: updated.burnOnRead });
}

/**
 * Panic Shred / End Chat: permanently deletes messages inside this 1:1 thread and marks it ended.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  const existing = await db
    .select()
    .from(directThreads)
    .where(
      and(
        eq(directThreads.id, id),
        or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
      )
    )
    .limit(1);

  if (existing.length === 0) {
    return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
  }

  await db
    .delete(messages)
    .where(and(eq(messages.threadType, 'direct'), eq(messages.threadId, id)));

  await db
    .update(directThreads)
    .set({ status: 'ended', lastMessageAt: new Date() })
    .where(eq(directThreads.id, id));

  messageCache.invalidate('direct', id);

  return NextResponse.json({ shredded: true });
}
