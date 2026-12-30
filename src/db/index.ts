import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not configured. Connect a free Neon Postgres database and set DATABASE_URL in .env.local or Vercel project environment variables.'
    );
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

let _db: ReturnType<typeof createDb> | null = null;

/**
 * Lazily initialized Neon Postgres Drizzle client.
 * Safe at Next.js build time before env vars are injected.
 * Never wrap in a JS Proxy (breaks Better Auth adapter inspection).
 */
export function getDb() {
  if (!_db) {
    _db = createDb();
  }
  return _db;
}

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL);
}
