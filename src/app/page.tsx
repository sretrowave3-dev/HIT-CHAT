import React from 'react';
import Link from 'next/link';
import { desc, and, eq } from 'drizzle-orm';
import { Shield, Flame, MapPin, MessageCircleHeart, Trophy, Lock } from 'lucide-react';
import { getDb, hasDatabaseUrl } from '@/db';
import { groupChats } from '@/db/schema';
import { isGoogleAuthConfigured } from '@/lib/auth';
import { getSessionAndProfile } from '@/lib/session';
import { hasOwnerAccess, isLocalDevAuthEnabled, isOwnerGateActive } from '@/lib/owner-gate';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { ChevronMotif, GoogleIcon, LotusMotif, PersonaAvatar, SparkleMotif } from '@/components/PosterMotifs';

export const dynamic = 'force-dynamic';

async function getTopGroupsPreview() {
  if (!hasDatabaseUrl()) return [];
  try {
    const db = getDb();
    return await db
      .select({
        id: groupChats.id,
        name: groupChats.name,
        topicTag: groupChats.topicTag,
        coverMotif: groupChats.coverMotif,
        coverColor: groupChats.coverColor,
        memberCount: groupChats.memberCount,
        boostCount: groupChats.boostCount,
        scoreWeekly: groupChats.scoreWeekly,
        coarseLabel: groupChats.coarseLabel,
      })
      .from(groupChats)
      .where(and(eq(groupChats.isPublic, true), eq(groupChats.isActive, true)))
      .orderBy(desc(groupChats.scoreWeekly), desc(groupChats.boostCount))
      .limit(5);
  } catch {
    return [];
  }
}

export default async function LandingPage() {
  const configured = isGoogleAuthConfigured();
  const localDevMode = isLocalDevAuthEnabled();
  const gateLocked = !localDevMode && isOwnerGateActive() && !(await hasOwnerAccess());
  let isSignedIn = false;
  try {
    const ctx = await getSessionAndProfile();
    isSignedIn = Boolean(ctx);
  } catch {
    isSignedIn = false;
  }

  const topGroups = await getTopGroupsPreview();

  return (
    <main className="min-h-screen flex flex-col">
      {/* Top Poster Marquee */}
      <div className="bg-poster-ink text-poster-yellow border-b-2 border-poster-ink py-2 marquee-container">
        <div className="marquee-content font-mono text-xs font-bold tracking-widest uppercase">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className="mx-6 inline-flex items-center gap-3">
              <SparkleMotif size={12} color="#F7D63C" />
              MEETIOUR · NOBODY SHOULD DO 2AM ALONE · GOOGLE-VERIFIED SAFETY · ZERO REAL NAMES EXPOSED
            </span>
          ))}
        </div>
      </div>

      {/* Navigation Header */}
      <header className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center gap-2.5 group">
          <span className="bg-poster-cream border-2 border-poster-ink shadow-hard-sm p-1.5 rounded-[10px_3px_10px_3px] group-hover:-rotate-3 transition-transform">
            <LotusMotif size={24} />
          </span>
          <div>
            <span className="font-bungee text-xl sm:text-2xl text-poster-yellow poster-hard-title tracking-wide block leading-none">
              MEETIOUR
            </span>
            <span className="font-mono text-[10px] font-bold text-poster-cream uppercase tracking-widest">
              Stranger Chat & GC Adda
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="#leaderboard"
            className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-poster-cream hover:text-poster-yellow px-3 py-2"
          >
            <Trophy className="w-4 h-4" />
            Top GCs
          </Link>
          {isSignedIn ? (
            <Link
              href="/app"
              className="poster-btn px-4 py-2 bg-poster-yellow text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px]"
            >
              OPEN APP →
            </Link>
          ) : (
            <Link
              href="/login"
              className="poster-btn px-4 py-2 bg-poster-cream text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px]"
            >
              SIGN IN
            </Link>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-14 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 bg-poster-cream border-2 border-poster-ink shadow-hard-sm px-3 py-1 rounded-[10px_3px_10px_3px] font-mono text-[11px] font-bold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5 text-poster-deepred" />
            <span>Google-Verified · Anonymous Handles · Ephemeral Chats</span>
          </div>

          <h1 className="font-bungee text-4xl sm:text-6xl text-poster-cream poster-hard-title leading-[1.06] tracking-wide">
            FEELING ALONE?
            <span className="block text-poster-yellow mt-1">MEET YOUR</span>
            <span className="block text-poster-cream">PEOPLE TONIGHT.</span>
          </h1>

          <p className="font-body text-base sm:text-lg text-poster-cream font-medium max-w-xl bg-poster-ink/85 border-2 border-poster-ink p-4 rounded-[18px_6px_18px_6px] shadow-hard">
            Talk 1:1 with a kind stranger, build chaotic late-night group chats, boost your favorite
            GC to the top of the leaderboard, and optionally spot friendly folks near you — all with{' '}
            <strong className="text-poster-yellow">zero real names or emails ever exposed</strong>.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
            {isSignedIn && !gateLocked ? (
              <Link
                href="/app"
                className="poster-btn px-7 py-4 bg-poster-yellow text-poster-ink font-bungee text-sm rounded-[16px_4px_16px_4px] text-center"
              >
                ENTER MEETIOUR →
              </Link>
            ) : localDevMode ? (
              <Link
                href="/login"
                className="poster-btn w-full sm:w-auto px-6 py-3.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-sm tracking-wide rounded-[16px_4px_16px_4px] flex items-center justify-center gap-3"
              >
                <Lock className="w-4 h-4" />
                <span>DEV PASSWORD LOGIN</span>
              </Link>
            ) : gateLocked ? (
              <Link
                href="/login"
                className="poster-btn w-full sm:w-auto px-6 py-3.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-sm tracking-wide rounded-[16px_4px_16px_4px] flex items-center justify-center gap-3"
              >
                <span className="bg-white p-1 border border-poster-ink rounded-sm inline-flex">
                  <GoogleIcon className="w-4 h-4" />
                </span>
                <span>JOIN WITH GOOGLE</span>
              </Link>
            ) : (
              <GoogleSignInButton
                label="JOIN WITH GOOGLE"
                callbackURL="/onboarding"
                configured={configured}
              />
            )}
            <a
              href="#privacy"
              className="poster-btn px-5 py-3.5 bg-poster-cream text-poster-ink font-bungee text-xs rounded-[14px_4px_14px_4px] inline-flex items-center justify-center gap-2"
            >
              <Shield className="w-4 h-4 text-poster-green" />
              PRIVACY FIRST
            </a>
          </div>
        </div>

        {/* Poster Collage Card */}
        <div className="lg:col-span-5">
          <div className="paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[28px_8px_28px_8px] p-5 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-28 h-28 poster-halftone-pattern" />
            <div className="flex items-center justify-between border-b-2 border-poster-ink pb-3 mb-4 relative z-10">
              <div className="flex items-center gap-2">
                <ChevronMotif size={16} />
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-poster-deepred">
                  LIVE ISSUE / MEETIOUR
                </span>
              </div>
              <span className="bg-poster-green text-white font-mono text-[10px] font-bold px-2 py-0.5 border border-poster-ink rounded-sm">
                $0 FREE
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4 relative z-10">
              <div className="border-2 border-poster-ink rounded-[16px_4px_16px_4px] overflow-hidden bg-poster-mustard aspect-[4/3] shadow-hard-sm">
                <img
                  src="/desi/truck_art_sabrina.jpg"
                  alt="Meetiour poster art"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="border-2 border-poster-ink rounded-[4px_16px_4px_16px] overflow-hidden bg-poster-yellow aspect-[4/3] shadow-hard-sm">
                <img
                  src="/desi/kalakaar_kali.jpg"
                  alt="Meetiour zine illustration"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="space-y-2.5 relative z-10">
              <div className="paper-card p-3 rounded-[14px_4px_14px_4px] flex items-start gap-3">
                <MessageCircleHeart className="w-5 h-5 text-poster-red shrink-0 mt-0.5" />
                <div>
                  <p className="font-bungee text-xs">1:1 MOOD MATCHING</p>
                  <p className="text-xs text-poster-ink/80">
                    Pick a mood — Late Night, Venting, Gaming, Music — and meet someone real.
                  </p>
                </div>
              </div>
              <div className="paper-card p-3 rounded-[14px_4px_14px_4px] flex items-start gap-3">
                <Flame className="w-5 h-5 text-poster-mustard shrink-0 mt-0.5" />
                <div>
                  <p className="font-bungee text-xs">PUSH YOUR GC TO #1</p>
                  <p className="text-xs text-poster-ink/80">
                    Build a stranger GC, invite friends, send daily boosts, climb the leaderboard.
                  </p>
                </div>
              </div>
              <div className="paper-card p-3 rounded-[14px_4px_14px_4px] flex items-start gap-3">
                <MapPin className="w-5 h-5 text-poster-cobalt shrink-0 mt-0.5" />
                <div>
                  <p className="font-bungee text-xs">STRANGERS NEAR YOU (OPT-IN)</p>
                  <p className="text-xs text-poster-ink/80">
                    Only coarse city/11km hashed cells. Exact GPS never touches our database.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top GCs Leaderboard Preview */}
      <section id="leaderboard" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-poster-ink pb-4 mb-6">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-poster-deepred flex items-center gap-1.5">
                <Trophy className="w-4 h-4" /> WEEKLY TOP ADDA
              </p>
              <h2 className="font-bungee text-2xl sm:text-3xl text-poster-ink mt-1">
                BEST STRANGER GCs
              </h2>
            </div>
            <Link
              href={isSignedIn ? '/app?tab=leaderboard' : '/login'}
              className="poster-btn px-4 py-2 bg-poster-mustard text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px] self-start sm:self-auto"
            >
              BOOST YOUR GC →
            </Link>
          </div>

          {topGroups.length === 0 ? (
            <div className="paper-card p-6 rounded-[18px_6px_18px_6px] text-center space-y-2">
              <p className="font-bungee text-lg">THE #1 SPOT IS WIDE OPEN</p>
              <p className="text-sm text-poster-ink/80 max-w-md mx-auto">
                Sign in with Google, create the very first Meetiour stranger GC, and claim the crown
                on the leaderboard.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {topGroups.map((gc, idx) => (
                <div
                  key={gc.id}
                  className="paper-card p-3.5 rounded-[16px_4px_16px_4px] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 shrink-0 border-2 border-poster-ink rounded-[10px_3px_10px_3px] font-bungee text-sm flex items-center justify-center shadow-hard-sm ${
                        idx === 0
                          ? 'bg-poster-yellow'
                          : idx === 1
                          ? 'bg-poster-cream'
                          : idx === 2
                          ? 'bg-poster-mustard'
                          : 'bg-white'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <PersonaAvatar motif={gc.coverMotif} color={gc.coverColor} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bungee text-sm truncate">{gc.name}</p>
                      <p className="font-mono text-[11px] text-poster-ink/70 truncate">
                        {gc.topicTag}
                        {gc.coarseLabel ? ` · ${gc.coarseLabel}` : ''} · {gc.memberCount} members
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bungee text-sm text-poster-deepred">{gc.scoreWeekly} PTS</p>
                    <p className="font-mono text-[10px] font-bold text-poster-ink/70">
                      🔥 {gc.boostCount} boosts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Privacy & Security Guarantees */}
      <section id="privacy" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 pb-14">
        <div className="grid md:grid-cols-3 gap-5">
          {[
            {
              title: 'Google-Gated, Zero Doxxing',
              body: 'Everyone must sign in with a verified Google account to stop bots and trolls — but your real email, name, and photo are strictly hidden from strangers.',
              bg: 'bg-poster-cream',
            },
            {
              title: 'Coarse Location Only',
              body: 'Strangers Near You is OFF by default. When you opt in, we only store an HMAC-hashed ~11km city cell. Turn it off anytime to wipe it immediately.',
              bg: 'bg-poster-yellow',
            },
            {
              title: 'Built-In Safety Tools',
              body: '24h auto-expiring messages, optional 30-second Burn-on-Read in 1:1 chats, instant mutual Block, Report, distributed rate limits, and Panic Shred.',
              bg: 'bg-poster-cream',
            },
          ].map((card) => (
            <div
              key={card.title}
              className={`${card.bg} border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-5 space-y-2`}
            >
              <Shield className="w-6 h-6 text-poster-deepred" />
              <h3 className="font-bungee text-base">{card.title}</h3>
              <p className="text-sm text-poster-ink/90">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-poster-ink text-poster-cream border-t-2 border-poster-ink py-5 px-4 text-center">
        <p className="font-mono text-xs tracking-wider">
          MEETIOUR · PRIVACY-FIRST STRANGER CHAT & GC PLATFORM · BUILT FOR $0 ON VERCEL + NEON
        </p>
      </footer>
    </main>
  );
}
