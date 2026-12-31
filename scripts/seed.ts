import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from '../src/db/schema';

dotenv.config({ path: '.env.local' });

const SEED_OWNER_ID = 'usr_meetiour_host';

const STARTER_GCS = [
  {
    id: 'gc_seed_overthinkers',
    slug: '2am-overthinkers-club',
    name: '2AM Overthinkers Club',
    description: 'For minds that refuse to sleep. Zero judgment, warm company, and weird shower thoughts.',
    topicTag: 'Overthinkers',
    coverMotif: 'moon',
    coverColor: '#2457E0',
    inviteCode: '2AMCLUB1',
    scoreDaily: 185,
    scoreWeekly: 640,
    scoreAllTime: 1820,
    boostCount: 41,
    messageCount: 215,
    memberCount: 28,
    streakDays: 9,
  },
  {
    id: 'gc_seed_chai_radio',
    slug: 'chai-and-indie-radio',
    name: 'Chai & Indie Radio',
    description: 'Swap songs that hit too hard at midnight. Lo-fi, ghazals, dream pop, and rain playlists.',
    topicTag: 'Indie Music',
    coverMotif: 'chai',
    coverColor: '#F2A33A',
    inviteCode: 'CHAI2026',
    scoreDaily: 162,
    scoreWeekly: 590,
    scoreAllTime: 1490,
    boostCount: 36,
    messageCount: 192,
    memberCount: 24,
    streakDays: 7,
  },
  {
    id: 'gc_seed_just_vent',
    slug: 'vent-without-fixes',
    name: 'Vent Without Fixes',
    description: 'Sometimes you just need someone to listen, not hand out a 10-step productivity lecture.',
    topicTag: 'Just Venting',
    coverMotif: 'lotus',
    coverColor: '#2E8B3D',
    inviteCode: 'LISTEN24',
    scoreDaily: 140,
    scoreWeekly: 510,
    scoreAllTime: 1210,
    boostCount: 31,
    messageCount: 158,
    memberCount: 19,
    streakDays: 6,
  },
  {
    id: 'gc_seed_late_gaming',
    slug: 'late-night-gaming-lobby',
    name: 'Late-Night Gaming Lobby',
    description: 'Looking for chill teammates, co-op squads, or people to argue about RPG endings with.',
    topicTag: 'Gaming',
    coverMotif: 'thunder',
    coverColor: '#D7191F',
    inviteCode: 'SQUAD777',
    scoreDaily: 124,
    scoreWeekly: 430,
    scoreAllTime: 980,
    boostCount: 25,
    messageCount: 142,
    memberCount: 17,
    streakDays: 5,
  },
  {
    id: 'gc_seed_memes_chaos',
    slug: 'memes-and-polite-chaos',
    name: 'Memes & Polite Chaos',
    description: 'Unserious banter, cursed screenshots, and friends who actually reply.',
    topicTag: 'Memes & Chaos',
    coverMotif: 'chilli',
    coverColor: '#F7D63C',
    inviteCode: 'CHAOS888',
    scoreDaily: 98,
    scoreWeekly: 355,
    scoreAllTime: 810,
    boostCount: 19,
    messageCount: 118,
    memberCount: 15,
    streakDays: 4,
  },
  {
    id: 'gc_seed_making_friends',
    slug: 'new-city-no-friends',
    name: 'New City, Zero Friends',
    description: 'Moved somewhere new or outgrew your old circle? Say hi and start fresh.',
    topicTag: 'Making Friends',
    coverMotif: 'sparkle',
    coverColor: '#8E0E12',
    inviteCode: 'FRESHSTART',
    scoreDaily: 84,
    scoreWeekly: 295,
    scoreAllTime: 640,
    boostCount: 15,
    messageCount: 89,
    memberCount: 12,
    streakDays: 3,
  },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is missing in .env.local');
  }

  const sql = neon(url);
  const db = drizzle(sql, { schema });

  // Ensure internal host account exists (never exposes any real email or person)
  await db
    .insert(schema.user)
    .values({
      id: SEED_OWNER_ID,
      name: 'Meetiour Host',
      email: 'host@meetiour.internal',
      emailVerified: true,
    })
    .onConflictDoNothing();

  await db
    .insert(schema.profiles)
    .values({
      userId: SEED_OWNER_ID,
      handle: 'meetiour_host',
      displayName: 'Meetiour Host',
      avatarMotif: 'lotus',
      avatarColor: '#F7D63C',
      moodTag: 'Late Night Talk',
      bio: 'Keeping the porch light on for starter rooms.',
      locationOptIn: false,
      onboardingDone: true,
    })
    .onConflictDoNothing();

  for (const gc of STARTER_GCS) {
    await db
      .insert(schema.groupChats)
      .values({
        ...gc,
        isPublic: true,
        ownerId: SEED_OWNER_ID,
        isActive: true,
        lastActivityAt: new Date(),
      })
      .onConflictDoNothing();

    await db
      .insert(schema.groupMembers)
      .values({
        groupId: gc.id,
        userId: SEED_OWNER_ID,
        role: 'owner',
      })
      .onConflictDoNothing();
  }

  console.log(`Seeded ${STARTER_GCS.length} starter Meetiour GCs successfully.`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
