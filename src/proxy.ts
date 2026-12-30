import { NextRequest, NextResponse } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

/**
 * Next.js 16 proxy (cookie-only check — never queries the database here).
 * Real session verification happens inside Server Components & API routes.
 */
export function proxy(request: NextRequest) {
  const hasCookie = Boolean(getSessionCookie(request));
  if (!hasCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/app/:path*', '/onboarding/:path*'],
};
