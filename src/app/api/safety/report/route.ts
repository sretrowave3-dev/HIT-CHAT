import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { reports } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { reportSchema } from '@/lib/validators';
import { generateId, sanitizePlainText } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { RATE_LIMITS } from '@/lib/constants';

export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('report', ctx.userId, RATE_LIMITS.REPORT_PER_HOUR, 3600);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Report limit reached for this hour.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid report payload' },
      { status: 400 }
    );
  }

  const db = getDb();
  const [created] = await db
    .insert(reports)
    .values({
      id: generateId('rpt'),
      reporterId: ctx.userId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: sanitizePlainText(parsed.data.details, 500),
      status: 'open',
    })
    .returning({ id: reports.id });

  return NextResponse.json({ submitted: true, reportId: created.id }, { status: 201 });
}
