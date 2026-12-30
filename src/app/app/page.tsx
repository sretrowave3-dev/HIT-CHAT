import React from 'react';
import { redirect } from 'next/navigation';
import { getSessionAndProfile, toPublicPersona } from '@/lib/session';
import { MeetiourWorkspace } from '@/components/MeetiourWorkspace';

export const dynamic = 'force-dynamic';

export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await getSessionAndProfile();
  if (!ctx) {
    redirect('/login');
  }

  if (!ctx.profile.onboardingDone) {
    redirect('/onboarding');
  }

  const params = await searchParams;

  return (
    <MeetiourWorkspace
      initialProfile={toPublicPersona(ctx.profile, true)}
      initialTab={params.tab}
    />
  );
}
