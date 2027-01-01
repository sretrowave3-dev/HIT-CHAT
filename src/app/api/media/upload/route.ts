import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { directThreads, groupMembers } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { generateId } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { EPHEMERAL_TTL_HOURS } from '@/lib/constants';
import { MAX_ENCRYPTED_MEDIA_BYTES } from '@/lib/crypto/media-e2ee';

const MEDIA_DIR =
  process.env.MEDIA_DIR ||
  (process.env.VERCEL
    ? '/tmp/meetiour-encrypted-media'
    : path.join(process.cwd(), 'data', 'encrypted-media'));

export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('media_upload', ctx.userId, 20, 3600);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Upload rate limit reached (20 files/hour).' }, { status: 429 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form-data upload.' }, { status: 400 });
  }

  const file = formData.get('file');
  const threadType = String(formData.get('threadType') ?? '');
  const threadId = String(formData.get('threadId') ?? '');
  const sha256 = String(formData.get('sha256') ?? '');

  if (!(file instanceof File) || (threadType !== 'group' && threadType !== 'direct') || !threadId) {
    return NextResponse.json({ error: 'Missing encrypted file or thread reference.' }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_ENCRYPTED_MEDIA_BYTES + 4096) {
    return NextResponse.json({ error: 'Encrypted file must be between 1 byte and 15 MB.' }, { status: 413 });
  }

  const db = getDb();
  if (threadType === 'group') {
    const member = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, threadId), eq(groupMembers.userId, ctx.userId)))
      .limit(1);
    if (member.length === 0) {
      return NextResponse.json({ error: 'Not a member of this group.' }, { status: 403 });
    }
  } else {
    const thread = await db
      .select({ id: directThreads.id })
      .from(directThreads)
      .where(
        and(
          eq(directThreads.id, threadId),
          or(eq(directThreads.userAId, ctx.userId), eq(directThreads.userBId, ctx.userId))
        )
      )
      .limit(1);
    if (thread.length === 0) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }
  }

  const mediaId = generateId('enc');
  const expiresAt = new Date(Date.now() + EPHEMERAL_TTL_HOURS * 60 * 60 * 1000).toISOString();
  const cipherBuffer = Buffer.from(await file.arrayBuffer());

  await fs.mkdir(MEDIA_DIR, { recursive: true });
  await fs.writeFile(path.join(MEDIA_DIR, `${mediaId}.enc`), cipherBuffer);
  await fs.writeFile(
    path.join(MEDIA_DIR, `${mediaId}.meta.json`),
    JSON.stringify({
      id: mediaId,
      threadType,
      threadId,
      uploaderId: ctx.userId,
      sizeBytes: cipherBuffer.byteLength,
      sha256: sha256.slice(0, 64),
      expiresAt,
      createdAt: new Date().toISOString(),
    })
  );

  return NextResponse.json(
    {
      id: mediaId,
      sizeBytes: cipherBuffer.byteLength,
      expiresAt,
    },
    { status: 201 }
  );
}
