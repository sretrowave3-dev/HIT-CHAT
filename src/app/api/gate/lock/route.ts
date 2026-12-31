import { NextResponse } from 'next/server';
import { OWNER_GATE_COOKIE } from '@/lib/owner-gate';

export async function POST() {
  const response = NextResponse.json({ locked: true });
  response.cookies.set(OWNER_GATE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
