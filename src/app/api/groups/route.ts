import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { groupBoosts, groupChats, groupMembers } from '@/db/schema';
import { getSessionAndProfile } from '@/lib/session';
import { createGroupSchema } from '@/lib/validators';
import { generateId, generateInviteCode, generateSlug, sanitizePlainText, utcDayKey } from '@/lib/security';
import { checkRateLimit } from '@/lib/rate-limit';
import { RATE_LIMITS } from '@/lib/constants';

export async function GET(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const db = getDb();
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope') ?? 'discover'; // discover | mine
  const topic = searchParams.get('topic')?.trim() ?? '';
  const q = searchParams.get('q')?.trim() ?? '';

  const memberships = await db
    .select({ groupId: groupMembers.groupId, role: groupMembers.role })
    .from(groupMembers)
    .where(eq(groupMembers.userId, ctx.userId));

  const joinedSet = new Set(memberships.map((m) => m.groupId));
  const roleMap = new Map(memberships.map((m) => [m.groupId, m.role]));

  const today = utcDayKey();
  const todaysBoosts = await db
    .select({ groupId: groupBoosts.groupId })
    .from(groupBoosts)
    .where(and(eq(groupBoosts.userId, ctx.userId), eq(groupBoosts.dayKey, today)));
  const boostedTodaySet = new Set(todaysBoosts.map((b) => b.groupId));

  let rows: (typeof groupChats.$inferSelect)[] = [];

  if (scope === 'mine') {
    if (joinedSet.size === 0) {
      return NextResponse.json({ groups: [] });
    }
    rows = await db
      .select()
      .from(groupChats)
      .where(and(eq(groupChats.isActive, true), inArray(groupChats.id, Array.from(joinedSet))))
      .orderBy(desc(groupChats.lastActivityAt))
      .limit(50);
  } else {
    const conditions = [eq(groupChats.isPublic, true), eq(groupChats.isActive, true)];
    if (topic && topic !== 'All') {
      conditions.push(eq(groupChats.topicTag, topic));
    }
    if (q) {
      const pattern = `%${q.slice(0, 48)}%`;
      conditions.push(
        or(ilike(groupChats.name, pattern), ilike(groupChats.description, pattern))!
      );
    }
    rows = await db
      .select()
      .from(groupChats)
      .where(and(...conditions))
      .orderBy(desc(groupChats.scoreWeekly), desc(groupChats.lastActivityAt))
      .limit(50);
  }

  return NextResponse.json({
    groups: rows.map((g) => ({
      id: g.id,
      slug: g.slug,
      name: g.name,
      description: g.description,
      topicTag: g.topicTag,
      coverMotif: g.coverMotif,
      coverColor: g.coverColor,
      isPublic: g.isPublic,
      inviteCode: joinedSet.has(g.id) ? g.inviteCode : undefined,
      coarseLabel: g.coarseLabel,
      scoreAllTime: g.scoreAllTime,
      scoreWeekly: g.scoreWeekly,
      scoreDaily: g.scoreDaily,
      boostCount: g.boostCount,
      messageCount: g.messageCount,
      memberCount: g.memberCount,
      streakDays: g.streakDays,
      lastActivityAt: g.lastActivityAt.toISOString(),
      isMember: joinedSet.has(g.id),
      myRole: roleMap.get(g.id) ?? null,
      boostedToday: boostedTodaySet.has(g.id),
    })),
  });
}

export async function POST(request: NextRequest) {
  const ctx = await getSessionAndProfile(request.headers);
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit('create_gc', ctx.userId, RATE_LIMITS.CREATE_GC_PER_HOUR, 3600);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit reached: max 3 new group chats per hour.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid group chat details' },
      { status: 400 }
    );
  }

  const db = getDb();
  const data = parsed.data;
  const cleanName = sanitizePlainText(data.name, 48);
  const id = generateId('gc');
  const slug = generateSlug(cleanName);
  const inviteCode = generateInviteCode();

  const attachGeo = data.attachCoarseArea && ctx.profile.locationOptIn && ctx.profile.coarseCellHash;

  const [created] = await db
    .insert(groupChats)
    .values({
      id,
      slug,
      name: cleanName,
      description: sanitizePlainText(data.description, 200),
      topicTag: data.topicTag,
      coverMotif: data.coverMotif,
      coverColor: data.coverColor,
      isPublic: data.isPublic,
      inviteCode,
      ownerId: ctx.userId,
      coarseCellHash: attachGeo ? ctx.profile.coarseCellHash : null,
      coarseLabel: attachGeo ? ctx.profile.coarseLabel : null,
      scoreAllTime: 10,
      scoreWeekly: 10,
      scoreDaily: 10,
      memberCount: 1,
      streakDays: 1,
      lastActivityAt: new Date(),
    })
    .returning();

  await db.insert(groupMembers).values({
    groupId: created.id,
    userId: ctx.userId,
    role: 'owner',
  });

  return NextResponse.json(
    {
      group: {
        ...created,
        lastActivityAt: created.lastActivityAt.toISOString(),
        isMember: true,
        myRole: 'owner',
        boostedToday: false,
      },
    },
    { status: 201 }
  );
}
