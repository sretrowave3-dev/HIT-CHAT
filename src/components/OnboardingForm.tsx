'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AVATAR_MOTIFS, MOOD_TAGS, POSTER_COLORS } from '@/lib/constants';
import { PersonaAvatar } from './PosterMotifs';

interface OnboardingFormProps {
  initialProfile: {
    handle: string;
    displayName: string;
    avatarMotif: string;
    avatarColor: string;
    moodTag: string;
    bio: string;
  };
  mode?: 'onboarding' | 'settings';
  onSaved?: () => void;
}

export const OnboardingForm: React.FC<OnboardingFormProps> = ({
  initialProfile,
  mode = 'onboarding',
  onSaved,
}) => {
  const router = useRouter();
  const [handle, setHandle] = useState(initialProfile.handle);
  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [avatarMotif, setAvatarMotif] = useState(initialProfile.avatarMotif);
  const [avatarColor, setAvatarColor] = useState(initialProfile.avatarColor);
  const [moodTag, setMoodTag] = useState(initialProfile.moodTag);
  const [bio, setBio] = useState(initialProfile.bio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handle.trim().toLowerCase(),
          displayName: displayName.trim(),
          avatarMotif,
          avatarColor,
          moodTag,
          bio: bio.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not save persona.');
        setSaving(false);
        return;
      }
      if (mode === 'onboarding') {
        router.push('/app');
        router.refresh();
      } else {
        setSavedMsg('Persona updated!');
        onSaved?.();
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="paper-card p-4 rounded-[18px_6px_18px_6px] flex items-center gap-4">
        <PersonaAvatar motif={avatarMotif} color={avatarColor} size="lg" online />
        <div className="min-w-0">
          <p className="font-bungee text-base truncate">{displayName || 'Your Alias'}</p>
          <p className="font-mono text-xs text-poster-deepred truncate">@{handle || 'stranger'}</p>
          <span className="inline-block mt-1 px-2 py-0.5 bg-poster-yellow border border-poster-ink text-[10px] font-mono font-bold rounded-sm">
            {moodTag}
          </span>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">
            Anonymous Handle
          </label>
          <input
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            minLength={3}
            maxLength={24}
            required
            placeholder="midnight_chai"
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] font-mono text-sm"
          />
        </div>
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">
            Display Alias (Not real name)
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            minLength={2}
            maxLength={32}
            required
            placeholder="Midnight Chai"
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block font-mono text-[11px] font-bold uppercase mb-2">
          Poster Avatar Motif
        </label>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {AVATAR_MOTIFS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setAvatarMotif(m.id)}
              title={m.label}
              className={`poster-btn h-11 rounded-[10px_3px_10px_3px] text-lg flex items-center justify-center ${
                avatarMotif === m.id ? 'bg-poster-yellow' : 'bg-white'
              }`}
            >
              {m.glyph}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block font-mono text-[11px] font-bold uppercase mb-2">
          Avatar Color
        </label>
        <div className="flex flex-wrap gap-2.5">
          {POSTER_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setAvatarColor(hex)}
              style={{ backgroundColor: hex }}
              className={`w-9 h-9 rounded-[10px_3px_10px_3px] border-2 border-poster-ink ${
                avatarColor === hex ? 'ring-2 ring-offset-2 ring-poster-ink shadow-hard' : 'shadow-hard-sm'
              }`}
              aria-label={`Select color ${hex}`}
            />
          ))}
        </div>
      </div>

      <div>
        <label className="block font-mono text-[11px] font-bold uppercase mb-1.5">
          Current Mood / Vibe
        </label>
        <select
          value={moodTag}
          onChange={(e) => setMoodTag(e.target.value)}
          className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm font-medium"
        >
          {MOOD_TAGS.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block font-mono text-[11px] font-bold uppercase mb-1">
          Short Bio (Keep it anonymous!)
        </label>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={140}
          rows={2}
          placeholder="Up late listening to indie music. Don't put phone numbers or socials here."
          className="poster-input w-full px-3 py-2 rounded-[12px_4px_12px_4px] text-sm resize-none"
        />
      </div>

      {error && (
        <p className="font-mono text-xs bg-poster-red text-white px-3 py-2 border-2 border-poster-ink rounded-[10px_3px_10px_3px]">
          {error}
        </p>
      )}
      {savedMsg && (
        <p className="font-mono text-xs bg-poster-green text-white px-3 py-2 border-2 border-poster-ink rounded-[10px_3px_10px_3px]">
          {savedMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="poster-btn w-full py-3.5 bg-poster-yellow hover:bg-poster-mustard text-poster-ink font-bungee text-sm rounded-[14px_4px_14px_4px]"
      >
        {saving
          ? 'SAVING...'
          : mode === 'onboarding'
          ? 'ENTER MEETIOUR →'
          : 'SAVE PERSONA'}
      </button>
    </form>
  );
};
