'use client';

import React, { useState } from 'react';
import { X, Users } from 'lucide-react';
import { AVATAR_MOTIFS, MOOD_TAGS, POSTER_COLORS } from '@/lib/constants';
import { GroupDTO } from './types';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationOptIn: boolean;
  coarseLabel: string | null;
  onCreated: (group: GroupDTO) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  locationOptIn,
  coarseLabel,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [topicTag, setTopicTag] = useState<string>(MOOD_TAGS[0]);
  const [coverMotif, setCoverMotif] = useState<string>('lotus');
  const [coverColor, setCoverColor] = useState<string>(POSTER_COLORS[1]);
  const [isPublic, setIsPublic] = useState(true);
  const [attachCoarseArea, setAttachCoarseArea] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          topicTag,
          coverMotif,
          coverColor,
          isPublic,
          attachCoarseArea,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not create GC.');
      } else {
        onCreated(data.group);
        setName('');
        setDescription('');
        onClose();
      }
    } catch {
      setError('Network error.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-poster-ink/75 p-4">
      <div className="w-full max-w-lg paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[26px_8px_26px_8px] p-5 sm:p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="poster-btn absolute top-3.5 right-3.5 p-1.5 bg-white hover:bg-poster-red hover:text-white rounded-[8px_2px_8px_2px]"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 border-b-2 border-poster-ink pb-3 mb-4 pr-8">
          <Users className="w-5 h-5 text-poster-deepred" />
          <h3 className="font-bungee text-xl">START A STRANGER GC</h3>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              Group Chat Name
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="2AM Overthinkers Club"
              className="poster-input w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1">
              Vibe / Description
            </label>
            <textarea
              maxLength={200}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="No judgment, random playlists, and warm late-night company."
              className="poster-input w-full px-3 py-2 rounded-[12px_4px_12px_4px] text-sm resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase mb-1">Topic</label>
              <select
                value={topicTag}
                onChange={(e) => setTopicTag(e.target.value)}
                className="poster-input w-full px-3 py-2 rounded-[10px_3px_10px_3px] text-sm"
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
                Visibility
              </label>
              <button
                type="button"
                onClick={() => setIsPublic(!isPublic)}
                className={`poster-btn w-full py-2 px-3 rounded-[10px_3px_10px_3px] font-mono text-xs font-bold ${
                  isPublic ? 'bg-poster-green text-white' : 'bg-white text-poster-ink'
                }`}
              >
                {isPublic ? 'PUBLIC (ON LEADERBOARD)' : 'INVITE-ONLY PRIVATE'}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] font-bold uppercase mb-1.5">
              Sticker Motif & Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_MOTIFS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCoverMotif(m.id)}
                  className={`poster-btn w-9 h-9 rounded-[8px_2px_8px_2px] flex items-center justify-center ${
                    coverMotif === m.id ? 'bg-poster-yellow' : 'bg-white'
                  }`}
                >
                  {m.glyph}
                </button>
              ))}
              <div className="w-full flex gap-2 pt-1">
                {POSTER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setCoverColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-7 h-7 rounded-[6px_2px_6px_2px] border-2 border-poster-ink ${
                      coverColor === hex ? 'ring-2 ring-offset-1 ring-poster-ink' : ''
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {locationOptIn && coarseLabel && (
            <label className="paper-card p-3 rounded-[12px_4px_12px_4px] flex items-center gap-2.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={attachCoarseArea}
                onChange={(e) => setAttachCoarseArea(e.target.checked)}
                className="w-4 h-4 accent-poster-red"
              />
              <span>
                Tag as local GC near <strong>{coarseLabel}</strong> (coarse area only)
              </span>
            </label>
          )}

          {error && (
            <p className="font-mono text-xs bg-poster-red text-white px-3 py-2 border-2 border-poster-ink rounded-[8px_2px_8px_2px]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="poster-btn w-full py-3 bg-poster-yellow hover:bg-poster-mustard font-bungee text-sm rounded-[14px_4px_14px_4px]"
          >
            {saving ? 'CREATING...' : 'CREATE GC & ENTER'}
          </button>
        </form>
      </div>
    </div>
  );
};
