import { NextRequest, NextResponse } from 'next/server';
import { getAuth, isGoogleAuthConfigured } from '@/lib/auth';
import { hasOwnerAccessFromCookieHeader, isOwnerGateActive } from '@/lib/owner-gate';

export async function GET(request: NextRequest) {
  if (!isGoogleAuthConfigured()) {
    if (request.nextUrl.pathname.endsWith('/ok')) {
      return NextResponse.json(
        { status: 'setup_required', message: 'Configure DATABASE_URL, BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET.' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: 'Google authentication is not configured yet. Check environment variables.' },
      { status: 503 }
    );
  }
  return getAuth().handler(request);
}

export async function POST(request: NextRequest) {
  if (
    isOwnerGateActive() &&
    request.nextUrl.pathname.includes('/sign-in') &&
    !hasOwnerAccessFromCookieHeader(request.headers.get('cookie'))
  ) {
    return NextResponse.json(
      { error: 'Site is under construction. Owner key required.' },
      { status: 403 }
    );
  }
  if (!isGoogleAuthConfigured()) {
    return NextResponse.json(
      { error: 'Google authentication is not configured yet. Check environment variables.' },
      { status: 503 }
    );
  }
  return getAuth().handler(request);
}
