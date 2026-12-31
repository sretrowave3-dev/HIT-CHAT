import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hasDatabaseUrl } from '@/db';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  createOwnerGateToken,
  isOwnerGateActive,
  OWNER_GATE_COOKIE,
  verifyOwnerPassword,
} from '@/lib/owner-gate';

export async function POST(request: NextRequest) {
  if (!isOwnerGateActive()) {
    return NextResponse.json({ unlocked: true, gateActive: false });
  }

  // Rate-limit password attempts by hashed IP to block brute force
  if (hasDatabaseUrl()) {
    try {
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
      const ipHash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
      const rl = await checkRateLimit('owner_gate', ipHash, 10, 15 * 60);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many attempts. Give the toolbox 15 minutes to cool off.' },
          { status: 429 }
        );
      }
    } catch {
      // Do not fail closed if rate-limit DB table is momentarily unreachable
    }
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const candidate = typeof body.password === 'string' ? body.password : '';
  if (!verifyOwnerPassword(candidate)) {
    return NextResponse.json(
      { error: 'Wrong key. The hard-hat mascot is unimpressed.' },
      { status: 401 }
    );
  }

  const token = createOwnerGateToken();
  const response = NextResponse.json({ unlocked: true });
  response.cookies.set(OWNER_GATE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
