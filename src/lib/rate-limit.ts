import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { rateLimitBuckets } from '@/db/schema';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

/**
 * Distributed fixed-window rate limiter backed by Neon Postgres.
 * Safe across concurrent Vercel Fluid Compute instances at $0 extra cost.
 */
export async function checkRateLimit(
  namespace: string,
  identifier: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const db = getDb();
  const now = new Date();
  const bucket = Math.floor(now.getTime() / (windowSeconds * 1000));
  const key = `${namespace}:${identifier}:${bucket}`;
  const resetAt = new Date((bucket + 1) * windowSeconds * 1000);

  const rows = await db
    .insert(rateLimitBuckets)
    .values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimitBuckets.key,
      set: {
        count: sql`${rateLimitBuckets.count} + 1`,
      },
    })
    .returning({ count: rateLimitBuckets.count, resetAt: rateLimitBuckets.resetAt });

  const current = rows[0];
  return {
    allowed: current.count <= limit,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
  };
}
