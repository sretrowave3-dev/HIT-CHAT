'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Laptop, Lock, UserCheck } from 'lucide-react';
import { LotusMotif } from './PosterMotifs';

export const LocalDevLogin: React.FC = () => {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState('parivx');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const res = await fetch('/api/gate/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password,
          handle: handle.trim().toLowerCase(),
          displayName: displayName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not sign in.');
        setBusy(false);
        return;
      }
      router.push(data.onboardingDone ? '/app' : '/onboarding');
      router.refresh();
    } catch {
      setError('Network error. Make sure the laptop server is running.');
      setBusy(false);
    }
  };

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
            <h1 className="font-bungee text-2xl text-poster-ink leading-none">DEV ACCESS</h1>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-green tracking-widest mt-1 flex items-center gap-1">
              <Laptop className="w-3 h-3" /> Local PC · Google Auth Off
            </p>
          </div>
        </div>

        <p className="text-sm text-poster-ink/90 mb-5">
          Google OAuth is disabled on your laptop server. Enter your{' '}
          <strong>dev password</strong> and pick any profile handle to jump in. Open an incognito
          window with a second handle to test invites, streaks & video calls!
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              Dev Password (OWNER_ACCESS_PASSWORD)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-poster-ink/55" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Enter dev password"
                autoComplete="current-password"
                className="poster-input w-full pl-9 pr-3 py-2.5 rounded-[12px_4px_12px_4px] font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase mb-1">
                Profile Handle
              </label>
              <input
                type="text"
                value={handle}
                onChange={(e) =>
                  setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                }
                minLength={3}
                maxLength={24}
                required
                placeholder="parivx"
                className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] font-mono text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase mb-1">
                Display Name (Optional)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={32}
                placeholder="Parivx"
                className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
              />
            </div>
          </div>

          {error && (
            <p className="font-mono text-xs bg-poster-red text-white px-3 py-2 border-2 border-poster-ink rounded-[10px_3px_10px_3px]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="poster-btn w-full py-3.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-sm rounded-[14px_4px_14px_4px] flex items-center justify-center gap-2"
          >
            <UserCheck className="w-4 h-4" />
            {busy ? 'ENTERING...' : 'ENTER MEETIOUR →'}
          </button>
        </form>
      </div>
    </main>
  );
};
