import { NextResponse } from 'next/server';
import { hasDatabaseUrl } from '@/db';
import { isGoogleAuthConfigured } from '@/lib/auth';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'meetiour',
    version: '1.0.0',
    databaseConfigured: hasDatabaseUrl(),
    googleAuthConfigured: isGoogleAuthConfigured(),
    timestamp: new Date().toISOString(),
  });
}
