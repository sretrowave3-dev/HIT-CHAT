import { NextRequest, NextResponse } from 'next/server';
import { lt } from 'drizzle-orm';
import { getDb, hasDatabaseUrl } from '@/db';
import { matchQueue, messages, rateLimitBuckets, rtcSignals } from '@/db/schema';

/**
 * Scheduled cleanup endpoint for expired ephemeral messages, stale match queues, RTC signals, and rate-limit buckets.
 * Protected by Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!hasDatabaseUrl()) {
    return NextResponse.json({ skipped: true, reason: 'DATABASE_URL not set' });
  }

  const db = getDb();
  const now = new Date();
  const queueCutoff = new Date(now.getTime() - 10 * 60 * 1000);

  const deletedMessages = await db
    .delete(messages)
    .where(lt(messages.expiresAt, now))
    .returning({ id: messages.id });

  const deletedBuckets = await db
    .delete(rateLimitBuckets)
    .where(lt(rateLimitBuckets.resetAt, now))
    .returning({ key: rateLimitBuckets.key });

  const deletedQueue = await db
    .delete(matchQueue)
    .where(lt(matchQueue.enqueuedAt, queueCutoff))
    .returning({ userId: matchQueue.userId });

  const deletedSignals = await db
    .delete(rtcSignals)
    .where(lt(rtcSignals.expiresAt, now))
    .returning({ id: rtcSignals.id });

  return NextResponse.json({
    ok: true,
    purged: {
      messages: deletedMessages.length,
      rateLimitBuckets: deletedBuckets.length,
      staleQueueEntries: deletedQueue.length,
      rtcSignals: deletedSignals.length,
    },
    ranAt: now.toISOString(),
  });
}
