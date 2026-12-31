'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Clock, Sparkles } from 'lucide-react';
import {
  AVATAR_MOTIFS,
  CHAT_STYLES,
  INTEREST_TAGS,
  MOOD_TAGS,
  ORG_TYPES,
  POSTER_COLORS,
  PUNCTUAL_SLOTS,
} from '@/lib/constants';
import { PersonaAvatar } from './PosterMotifs';

interface OnboardingFormProps {
  initialProfile: {
    handle: string;
    displayName: string;
    avatarMotif: string;
    avatarColor: string;
    moodTag: string;
    bio: string;
    orgType?: string;
    organization?: string;
    department?: string;
    interests?: string[];
    chatStyle?: string;
    preferredSlot?: string;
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

  // Campus / Office / Behavioral Matching fields
  const [orgType, setOrgType] = useState(initialProfile.orgType || 'office');
  const [organization, setOrganization] = useState(initialProfile.organization || '');
  const [department, setDepartment] = useState(initialProfile.department || '');
  const [interests, setInterests] = useState<string[]>(initialProfile.interests || []);
  const [chatStyle, setChatStyle] = useState(initialProfile.chatStyle || 'daily_checkin');
  const [preferredSlot, setPreferredSlot] = useState(
    initialProfile.preferredSlot || 'evening_unwind'
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const toggleInterest = (tag: string) => {
    setInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 8) return prev;
      return [...prev, tag];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const tzOffset = typeof window !== 'undefined' ? -new Date().getTimezoneOffset() : 330;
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
          orgType,
          organization: organization.trim(),
          department: department.trim(),
          interests,
          chatStyle,
          preferredSlot,
          timezoneOffsetMin: tzOffset,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not save profile.');
        setSaving(false);
        return;
      }
      if (mode === 'onboarding') {
        router.push('/app');
        router.refresh();
      } else {
        setSavedMsg('Profile saved! Your match queue & office circle are updated.');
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
          <p className="font-bungee text-base truncate">{displayName || 'Your Name'}</p>
          <p className="font-mono text-xs text-poster-deepred truncate">
            @{handle || 'member'}
            {organization ? ` · ${organization}` : ''}
          </p>
          <span className="inline-block mt-1 px-2 py-0.5 bg-poster-yellow border border-poster-ink text-[10px] font-mono font-bold rounded-sm">
            {PUNCTUAL_SLOTS.find((s) => s.id === preferredSlot)?.label ?? 'Evening Unwind'} ·{' '}
            {interests.length} interests
          </span>
        </div>
      </div>

      {/* Prominent Company / Office / Campus Section */}
      <div className="bg-poster-yellow/55 border-2 border-poster-ink shadow-hard-sm rounded-[18px_6px_18px_6px] p-4 space-y-3">
        <div className="flex items-center gap-2 font-bungee text-sm text-poster-ink">
          <Building2 className="w-4 h-4 text-poster-deepred" />
          <span>YOUR OFFICE / CAMPUS (PRIORITY #1 MATCH)</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-2">
          {ORG_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setOrgType(t.id)}
              className={`poster-btn py-2 px-2 rounded-[10px_3px_10px_3px] font-mono text-[11px] font-bold ${
                orgType === t.id ? 'bg-poster-ink text-poster-yellow' : 'bg-white text-poster-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              {orgType === 'campus' ? 'College / University Name' : 'Company / Office Name'}
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              maxLength={64}
              placeholder={orgType === 'campus' ? 'e.g. Heritage Institute' : 'e.g. XYZ Corp'}
              className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm font-medium"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              {orgType === 'campus' ? 'Branch / Year' : 'Team / Department'}
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              maxLength={48}
              placeholder={orgType === 'campus' ? 'e.g. CSE 3rd Year' : 'e.g. Engineering'}
              className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
            />
          </div>
        </div>
      </div>

      {/* Interests Picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="font-mono text-[11px] font-bold uppercase flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-poster-deepred" />
            Interests (Pick up to 8)
          </label>
          <span className="font-mono text-[10px] font-bold text-poster-ink/60">
            {interests.length}/8 selected
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {INTEREST_TAGS.map((tag) => {
            const active = interests.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleInterest(tag)}
                className={`px-2.5 py-1.5 border-2 border-poster-ink rounded-[10px_3px_10px_3px] font-mono text-[11px] font-bold transition-transform active:scale-95 ${
                  active
                    ? 'bg-poster-cobalt text-white shadow-hard-sm'
                    : 'bg-white text-poster-ink hover:bg-poster-cream'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Behavioral Pattern & Punctual Slot */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-poster-deepred" />
            Punctual Daily Chat Slot
          </label>
          <select
            value={preferredSlot}
            onChange={(e) => setPreferredSlot(e.target.value)}
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm font-medium"
          >
            {PUNCTUAL_SLOTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({s.range})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">
            Chat Rhythm / Style
          </label>
          <select
            value={chatStyle}
            onChange={(e) => setChatStyle(e.target.value)}
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm font-medium"
          >
            {CHAT_STYLES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} — {c.desc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Identity */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">Handle</label>
          <input
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            minLength={3}
            maxLength={24}
            required
            placeholder="aarav_xyz"
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] font-mono text-sm"
          />
        </div>
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">
            Display Name
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            minLength={2}
            maxLength={32}
            required
            placeholder="Aarav"
            className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block font-mono text-[11px] font-bold uppercase mb-2">
          Poster Avatar Motif & Color
        </label>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mb-2.5">
          {AVATAR_MOTIFS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setAvatarMotif(m.id)}
              title={m.label}
              className={`poster-btn h-10 rounded-[10px_3px_10px_3px] text-lg flex items-center justify-center ${
                avatarMotif === m.id ? 'bg-poster-yellow' : 'bg-white'
              }`}
            >
              {m.glyph}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {POSTER_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setAvatarColor(hex)}
              style={{ backgroundColor: hex }}
              className={`w-8 h-8 rounded-[8px_2px_8px_2px] border-2 border-poster-ink ${
                avatarColor === hex ? 'ring-2 ring-offset-2 ring-poster-ink shadow-hard' : 'shadow-hard-sm'
              }`}
              aria-label={`Select color ${hex}`}
            />
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">
            Current Vibe (for anonymous tab)
          </label>
          <select
            value={moodTag}
            onChange={(e) => setMoodTag(e.target.value)}
            className="poster-input w-full px-3 py-2 rounded-[12px_4px_12px_4px] text-sm"
          >
            {MOOD_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-mono text-[11px] font-bold uppercase mb-1">Short Bio</label>
          <input
            type="text"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={140}
            placeholder="Coffee, shipping code & evening walks."
            className="poster-input w-full px-3 py-2 rounded-[12px_4px_12px_4px] text-sm"
          />
        </div>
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
          ? 'SAVE & FIND MY CIRCLE →'
          : 'UPDATE MY PROFILE & MATCHES'}
      </button>
    </form>
  );
};
