import { NextRequest, NextResponse } from 'next/server';
import { getSessionAndProfile } from '@/lib/session';
import { getAllCacheStats, shredAllServerCaches } from '@/lib/cache';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    stats: getAllCacheStats(),
    timestamp: new Date().toISOString(),
  });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  shredAllServerCaches();
  return NextResponse.json({ flushed: true });
}
