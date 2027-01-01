import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { DEV_SESSION_COOKIE } from '@/lib/owner-gate';

/**
 * Next.js 16 proxy (cookie-only check — never queries the database here).
 * Allows either a Better Auth session cookie OR the signed local dev session cookie.
 */
export function proxy(request: NextRequest) {
  const hasBetterAuthCookie = Boolean(getSessionCookie(request));
  const hasDevCookie = Boolean(request.cookies.get(DEV_SESSION_COOKIE)?.value);

  if (!hasBetterAuthCookie && !hasDevCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/app/:path*', '/onboarding/:path*'],
};
