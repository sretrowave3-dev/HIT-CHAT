import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, groupMembers } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';

const MEDIA_DIR =
  process.env.MEDIA_DIR ||
  (process.env.VERCEL
    ? '/tmp/meetiour-encrypted-media'
    : path.join(process.cwd(), 'data', 'encrypted-media'));
const SAFE_ID_RE = /^enc_[a-f0-9]{24}$/;

interface MediaMeta {
  id: string;
  threadType: 'group' | 'direct';
  threadId: string;
  uploaderId: string;
  sizeBytes: number;
  sha256: string;
  expiresAt: string;
}

async function authorizeAndLoadMeta(mediaId: string, userId: string): Promise<MediaMeta | NextResponse> {
  if (!SAFE_ID_RE.test(mediaId)) {
    return NextResponse.json({ error: 'Invalid media ID.' }, { status: 400 });
  }

  let meta: MediaMeta;
  try {
    const raw = await fs.readFile(path.join(MEDIA_DIR, `${mediaId}.meta.json`), 'utf8');
    meta = JSON.parse(raw) as MediaMeta;
  } catch {
    return NextResponse.json({ error: 'Encrypted file not found or expired.' }, { status: 404 });
  }

  if (Date.parse(meta.expiresAt) < Date.now()) {
    await fs.unlink(path.join(MEDIA_DIR, `${mediaId}.enc`)).catch(() => {});
    await fs.unlink(path.join(MEDIA_DIR, `${mediaId}.meta.json`)).catch(() => {});
    return NextResponse.json({ error: 'Encrypted file has expired.' }, { status: 410 });
  }

  const db = getDb();
  if (meta.threadType === 'group') {
    const member = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, meta.threadId), eq(groupMembers.userId, userId)))
      .limit(1);
    if (member.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  } else {
    const thread = await db
      .select({ id: directThreads.id })
      .from(directThreads)
      .where(
        and(
          eq(directThreads.id, meta.threadId),
          or(eq(directThreads.userAId, userId), eq(directThreads.userBId, userId))
        )
      )
      .limit(1);
    if (thread.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  return meta;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const auth = await authorizeAndLoadMeta(id, ctx.userId);
  if (auth instanceof NextResponse) return auth;

  try {
    const bytes = await fs.readFile(path.join(MEDIA_DIR, `${id}.enc`));
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
        'X-Media-SHA256': auth.sha256 || '',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Encrypted file missing on server.' }, { status: 404 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const auth = await authorizeAndLoadMeta(id, ctx.userId);
  if (auth instanceof NextResponse) return auth;

  await fs.unlink(path.join(MEDIA_DIR, `${id}.enc`)).catch(() => {});
  await fs.unlink(path.join(MEDIA_DIR, `${id}.meta.json`)).catch(() => {});
  return NextResponse.json({ shredded: true });
}
