import React from 'react';
import { redirect } from 'next/navigation';
import { getSessionAndProfile } from '@/lib/session';
import { hasOwnerAccess } from '@/lib/owner-gate';
import { parseInterests } from '@/lib/matching';
import { OnboardingForm } from '@/components/OnboardingForm';
import { LotusMotif } from '@/components/PosterMotifs';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  if (!(await hasOwnerAccess())) {
    redirect('/login');
  }

  const ctx = await getSessionAndProfile();
  if (!ctx) {
    redirect('/login');
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-2xl paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[28px_8px_28px_8px] p-6 sm:p-8">
        <div className="flex items-center gap-3 border-b-2 border-poster-ink pb-4 mb-5">
          <div className="bg-poster-mustard border-2 border-poster-ink p-2 rounded-[12px_4px_12px_4px] shadow-hard-sm">
            <LotusMotif size={26} />
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred tracking-widest">
              Google Verified ✓ · Campus & Office Circle
            </p>
            <h1 className="font-bungee text-2xl text-poster-ink leading-tight">
              SET UP YOUR CIRCLE PROFILE
            </h1>
          </div>
        </div>

        <OnboardingForm
          mode="onboarding"
          initialProfile={{
            handle: ctx.profile.handle,
            displayName: ctx.profile.displayName,
            avatarMotif: ctx.profile.avatarMotif,
            avatarColor: ctx.profile.avatarColor,
            moodTag: ctx.profile.moodTag,
            bio: ctx.profile.bio,
            orgType: ctx.profile.orgType,
            organization: ctx.profile.organization,
            department: ctx.profile.department,
            interests: parseInterests(ctx.profile.interests),
            chatStyle: ctx.profile.chatStyle,
            preferredSlot: ctx.profile.preferredSlot,
          }}
        />
      </div>
    </main>
  );
}
