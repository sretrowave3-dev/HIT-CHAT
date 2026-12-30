'use client';

import React, { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { GoogleIcon } from './PosterMotifs';

export const GoogleSignInButton: React.FC<{
  label?: string;
  callbackURL?: string;
  configured?: boolean;
  className?: string;
}> = ({
  label = 'Continue with Google',
  callbackURL = '/app',
  configured = true,
  className = '',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setError(null);
    if (!configured) {
      setError(
        'Google OAuth & Neon env vars are not set yet. Add DATABASE_URL, BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET.'
      );
      return;
    }
    setLoading(true);
    try {
      await authClient.signIn.social({
        provider: 'google',
        callbackURL,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleSignIn}
        disabled={loading}
        className="poster-btn w-full sm:w-auto px-6 py-3.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-sm tracking-wide rounded-[16px_4px_16px_4px] flex items-center justify-center gap-3"
      >
        <span className="bg-white p-1 border border-poster-ink rounded-sm inline-flex">
          <GoogleIcon className="w-4 h-4" />
        </span>
        <span>{loading ? 'REDIRECTING...' : label}</span>
      </button>
      {error && (
        <p className="mt-2 text-xs font-mono bg-poster-ink text-poster-yellow px-3 py-2 border-2 border-poster-ink rounded-[10px_2px_10px_2px]">
          {error}
        </p>
      )}
    </div>
  );
};
