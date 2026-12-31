'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Flame,
  HeartHandshake,
  MessageCircle,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { PersonaAvatar } from './PosterMotifs';
import { DirectThreadDTO, PairDTO, PersonaDTO, RecommendationDTO } from './types';

interface ConnectTabProps {
  profile: PersonaDTO;
  onOpenProfileEdit: () => void;
  onOpenDirect: (thread: DirectThreadDTO) => void;
  onToast: (msg: string) => void;
}

export const ConnectTab: React.FC<ConnectTabProps> = ({
  profile,
  onOpenProfileEdit,
  onOpenDirect,
  onToast,
}) => {
  const [incomingInvites, setIncomingInvites] = useState<RecommendationDTO[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationDTO[]>([]);
  const [pairs, setPairs] = useState<PairDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, pairRes] = await Promise.all([
        fetch('/api/matches/recommendations', { cache: 'no-store' }),
        fetch('/api/pairs', { cache: 'no-store' }),
      ]);
      if (recRes.ok) {
        const d = await recRes.json();
        setIncomingInvites(d.incomingInvites ?? []);
        setRecommendations(d.recommendations ?? []);
      }
      if (pairRes.ok) {
        const p = await pairRes.json();
        setPairs(p.pairs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const respondInvite = async (targetUserId: string, action: 'accept' | 'decline') => {
    setBusyId(targetUserId);
    try {
      const res = await fetch('/api/matches/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error ?? 'Could not process invite.');
        return;
      }
      if (data.connected && data.thread) {
        onToast('Mutual match! +15 welcome points — chat during your punctual slot for bonus rewards!');
        onOpenDirect(data.thread);
      } else if (action === 'accept') {
        onToast('Invite sent! Once they accept, your pair streak unlocks.');
      } else {
        onToast('Skipped.');
      }
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Connected Pairs / Couples with Punctual Streak Rewards */}
      <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-poster-ink pb-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4" /> Your Active Pairs & Rewards
            </p>
            <h2 className="font-bungee text-2xl">PUNCTUAL STREAKS</h2>
          </div>
          <button
            type="button"
            onClick={onOpenProfileEdit}
            className="poster-btn px-3 py-1.5 bg-poster-cream text-poster-ink font-mono text-[11px] font-bold rounded-[10px_3px_10px_3px] inline-flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5 text-poster-deepred" />
            {profile.organization ? `AT ${profile.organization.toUpperCase()}` : 'SET COMPANY/CAMPUS'}
          </button>
        </div>

        {pairs.length === 0 ? (
          <div className="paper-card p-5 rounded-[16px_4px_16px_4px] text-center space-y-1">
            <p className="font-bungee text-sm">NO CONNECTED PAIRS YET</p>
            <p className="text-xs text-poster-ink/80">
              Accept an invite below or invite someone from your office/campus. Chat daily at your
              punctual slot to climb reward tiers together!
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {pairs.map((pair) => (
              <div
                key={pair.id}
                className={`border-2 border-poster-ink shadow-hard rounded-[18px_6px_18px_6px] p-4 space-y-3 ${
                  pair.isSlotOpenNow ? 'bg-poster-yellow' : 'bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonaAvatar
                      motif={pair.peer?.avatarMotif ?? 'lotus'}
                      color={pair.peer?.avatarColor ?? '#F2A33A'}
                      size="sm"
                      online={pair.peer?.isOnline}
                    />
                    <div className="min-w-0">
                      <p className="font-bungee text-sm truncate">
                        {pair.peer?.displayName ?? 'Partner'}
                      </p>
                      <p className="font-mono text-[10px] text-poster-deepred truncate">
                        {pair.sharedOrg || 'Cross-Campus'} · {pair.slotLabel}
                      </p>
                    </div>
                  </div>
                  <span className="bg-poster-ink text-poster-yellow font-mono text-[10px] font-bold px-2 py-0.5 rounded-sm shrink-0">
                    {pair.rewardTier.badge} {pair.rewardTier.label}
                  </span>
                </div>

                {pair.isSlotOpenNow && (
                  <div className="bg-poster-red text-white border border-poster-ink px-2.5 py-1 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    PUNCTUAL WINDOW OPEN ({pair.slotRange}) · +20 BONUS XP!
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-mono font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-poster-red" />
                    {pair.streakDays}d streak
                  </span>
                  <span className="inline-flex items-center gap-1 text-poster-deepred">
                    <Trophy className="w-3.5 h-3.5" />
                    {pair.pairPoints} XP
                  </span>
                  <span className="text-[10px] text-poster-ink/70">
                    {pair.today.completed
                      ? 'Today ✓'
                      : pair.today.iChatted
                      ? 'Waiting on them'
                      : 'Check in today!'}
                  </span>
                </div>

                {pair.nextTier && (
                  <p className="font-mono text-[10px] text-poster-ink/75">
                    Next reward: <strong>{pair.nextTier.badge} {pair.nextTier.label}</strong> (
                    {pair.nextTier.perk})
                  </p>
                )}

                {pair.thread && (
                  <button
                    type="button"
                    onClick={() => onOpenDirect(pair.thread!)}
                    className="poster-btn w-full py-2 bg-poster-ink text-poster-yellow font-bungee text-xs rounded-[10px_3px_10px_3px] flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {pair.isSlotOpenNow ? 'CHECK IN NOW (+20 XP)' : 'OPEN CHAT'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incoming Mutual Invitations */}
      {incomingInvites.length > 0 && (
        <div className="bg-poster-yellow border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-3">
          <h3 className="font-bungee text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-poster-red" />
            INVITATIONS TO CONNECT ({incomingInvites.length})
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {incomingInvites.map((rec) => (
              <div
                key={rec.peer.userId}
                className="paper-card p-4 rounded-[16px_4px_16px_4px] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonaAvatar
                      motif={rec.peer.avatarMotif}
                      color={rec.peer.avatarColor}
                      size="sm"
                      online={rec.peer.isOnline}
                    />
                    <div className="min-w-0">
                      <p className="font-bungee text-sm truncate">{rec.peer.displayName}</p>
                      <p className="font-mono text-[10px] text-poster-deepred truncate">
                        {rec.peer.organization || 'Meetiour Member'}
                      </p>
                    </div>
                  </div>
                  <span className="bg-poster-green text-white font-mono text-[10px] font-bold px-2 py-0.5 border border-poster-ink rounded-sm">
                    {rec.matchScore} MATCH
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {rec.reasons.map((r) => (
                    <span
                      key={r}
                      className="bg-poster-cream border border-poster-ink px-2 py-0.5 rounded-sm font-mono text-[10px] font-bold"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === rec.peer.userId}
                    onClick={() => respondInvite(rec.peer.userId, 'accept')}
                    className="poster-btn flex-1 py-2 bg-poster-green text-white font-bungee text-xs rounded-[10px_3px_10px_3px] flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> ACCEPT
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rec.peer.userId}
                    onClick={() => respondInvite(rec.peer.userId, 'decline')}
                    className="poster-btn px-3 py-2 bg-white font-bungee text-xs rounded-[10px_3px_10px_3px]"
                    aria-label="Decline"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Prioritized Office / Campus Recommendations */}
      <div className="paper-surface border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-5 space-y-3">
        <div className="border-b-2 border-poster-ink pb-2.5">
          <h3 className="font-bungee text-lg">PRIORITIZED FOR YOU</h3>
          <p className="font-mono text-[11px] text-poster-ink/75">
            Ranked by same office/campus (+50), shared punctual slot (+25), shared interests (+40),
            and chat rhythm (+15).
          </p>
        </div>

        {loading ? (
          <p className="font-mono text-xs text-poster-ink/70 py-6 text-center">
            Ranking your circle...
          </p>
        ) : recommendations.length === 0 ? (
          <div className="paper-card p-6 rounded-[16px_4px_16px_4px] text-center space-y-2">
            <p className="font-bungee text-base">INVITE YOUR COWORKERS OR CLASSMATES</p>
            <p className="text-xs text-poster-ink/80 max-w-md mx-auto">
              Right now you&apos;re the pioneer in your company/campus circle. Once teammates join
              and set the same office name, they&apos;ll appear right at the top here!
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {recommendations.map((rec) => (
              <div
                key={rec.peer.userId}
                className="paper-card p-4 rounded-[16px_4px_16px_4px] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PersonaAvatar
                        motif={rec.peer.avatarMotif}
                        color={rec.peer.avatarColor}
                        size="sm"
                        online={rec.peer.isOnline}
                      />
                      <div className="min-w-0">
                        <p className="font-bungee text-sm truncate">{rec.peer.displayName}</p>
                        <p className="font-mono text-[10px] text-poster-deepred truncate">
                          {rec.peer.organization
                            ? `${rec.peer.organization}${rec.peer.department ? ` · ${rec.peer.department}` : ''}`
                            : `@${rec.peer.handle}`}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 border border-poster-ink rounded-sm shrink-0 ${
                        rec.sameOrg ? 'bg-poster-yellow text-poster-ink' : 'bg-poster-cream'
                      }`}
                    >
                      {rec.matchScore} PTS
                    </span>
                  </div>

                  {rec.reasons.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {rec.reasons.map((r) => (
                        <span
                          key={r}
                          className="bg-poster-cream border border-poster-ink/70 px-1.5 py-0.5 rounded-sm font-mono text-[10px]"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-1">
                  {rec.myStatus === 'accepted' ? (
                    <span className="w-full text-center py-2 bg-poster-cream border-2 border-poster-ink rounded-[10px_3px_10px_3px] font-mono text-[11px] font-bold">
                      INVITE SENT · WAITING
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyId === rec.peer.userId}
                        onClick={() => respondInvite(rec.peer.userId, 'accept')}
                        className="poster-btn flex-1 py-2 bg-poster-yellow hover:bg-poster-mustard font-bungee text-xs rounded-[10px_3px_10px_3px]"
                      >
                        SEND INVITE
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rec.peer.userId}
                        onClick={() => respondInvite(rec.peer.userId, 'decline')}
                        className="poster-btn px-3 py-2 bg-white font-mono text-[10px] font-bold rounded-[10px_3px_10px_3px]"
                      >
                        SKIP
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
