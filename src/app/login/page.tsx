import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Shield, Lock, ArrowLeft } from 'lucide-react';
import { isGoogleAuthConfigured } from '@/lib/auth';
import { getSessionAndProfile } from '@/lib/session';
import { hasOwnerAccess, isLocalDevAuthEnabled, isOwnerGateActive } from '@/lib/owner-gate';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { LotusMotif } from '@/components/PosterMotifs';
import { UnderConstructionGate } from '@/components/UnderConstructionGate';
import { LockGateButton } from '@/components/LockGateButton';
import { LocalDevLogin } from '@/components/LocalDevLogin';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (isLocalDevAuthEnabled()) {
    try {
      const ctx = await getSessionAndProfile();
      if (ctx) {
        redirect(ctx.profile.onboardingDone ? '/app' : '/onboarding');
      }
    } catch {
      // Fall through to dev login form
    }
    return <LocalDevLogin />;
  }

  const gateActive = isOwnerGateActive();
  const unlocked = await hasOwnerAccess();

  if (gateActive && !unlocked) {
    return <UnderConstructionGate />;
  }

  const configured = isGoogleAuthConfigured();
  try {
    const ctx = await getSessionAndProfile();
    if (ctx) {
      redirect(ctx.profile.onboardingDone ? '/app' : '/onboarding');
    }
  } catch {
    // Allow rendering setup guide if DB is not yet configured
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[28px_8px_28px_8px] p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-24 h-24 poster-halftone-pattern" />

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-poster-deepred hover:underline mb-5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Meetiour
        </Link>

        <div className="flex items-center gap-3 mb-4">
          <div className="bg-poster-yellow border-2 border-poster-ink shadow-hard-sm p-2 rounded-[12px_4px_12px_4px]">
            <LotusMotif size={28} />
          </div>
          <div>
            <h1 className="font-bungee text-2xl text-poster-ink leading-none">SIGN IN</h1>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred tracking-widest mt-1">
              Verified Google Entry Gate
            </p>
          </div>
        </div>

        <p className="text-sm text-poster-ink/90 mb-5">
          Every member verifies with a Google account to keep bots, spam raids, and ban-evaders out
          of Meetiour. Next, you&apos;ll pick an anonymous alias —{' '}
          <strong>your real name and email stay 100% private</strong>.
        </p>

        <div className="paper-card p-3.5 rounded-[14px_4px_14px_4px] mb-5 space-y-2">
          <div className="flex items-start gap-2 text-xs">
            <Lock className="w-4 h-4 text-poster-green shrink-0 mt-0.5" />
            <span>We only use Google to verify uniqueness and prevent abuse.</span>
          </div>
          <div className="flex items-start gap-2 text-xs">
            <Shield className="w-4 h-4 text-poster-cobalt shrink-0 mt-0.5" />
            <span>Strangers only see your custom handle, avatar motif, and mood tag.</span>
          </div>
        </div>

        <GoogleSignInButton
          label="CONTINUE WITH GOOGLE"
          callbackURL="/onboarding"
          configured={configured}
          className="w-full"
        />

        {!configured && (
          <div className="mt-4 p-3 bg-poster-ink text-poster-cream border-2 border-poster-ink rounded-[12px_4px_12px_4px] text-[11px] font-mono space-y-1">
            <p className="text-poster-yellow font-bold">SETUP NEEDED BEFORE LOGIN:</p>
            <p>
              Set <code className="text-poster-mustard">DATABASE_URL</code>,{' '}
              <code className="text-poster-mustard">BETTER_AUTH_SECRET</code>,{' '}
              <code className="text-poster-mustard">GOOGLE_CLIENT_ID</code>, and{' '}
              <code className="text-poster-mustard">GOOGLE_CLIENT_SECRET</code> in Vercel or{' '}
              <code>.env.local</code>, then run <code>npm run db:push</code>.
            </p>
          </div>
        )}

        {gateActive && (
          <div className="mt-4 pt-3 border-t border-poster-ink/20 text-center">
            <LockGateButton />
          </div>
        )}
      </div>
    </main>
  );
}
