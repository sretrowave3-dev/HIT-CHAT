'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Flame,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircleHeart,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
  EyeOff,
  Loader2,
  Ban,
  Building2,
  HeartHandshake,
} from 'lucide-react';
import { MOOD_TAGS } from '@/lib/constants';
import { authClient } from '@/lib/auth-client';
import { LotusMotif, PersonaAvatar } from './PosterMotifs';
import { ChatThreadPane } from './ChatThreadPane';
import { CreateGroupModal } from './CreateGroupModal';
import { OnboardingForm } from './OnboardingForm';
import { ConnectTab } from './ConnectTab';
import { IncomingCallBanner, IncomingCallDTO } from './IncomingCallBanner';
import { VideoCallModal } from './VideoCallModal';
import { DirectThreadDTO, GroupDTO, PairLeaderboardDTO, PersonaDTO } from './types';

type TabKey = 'connect' | 'strangers' | 'groups' | 'leaderboard' | 'nearby' | 'safety';

interface MeetiourWorkspaceProps {
  initialProfile: PersonaDTO;
  initialTab?: string;
  initialJoinCode?: string;
}

export const MeetiourWorkspace: React.FC<MeetiourWorkspaceProps> = ({
  initialProfile,
  initialTab,
  initialJoinCode,
}) => {
  const router = useRouter();
  const validTabs: TabKey[] = ['connect', 'strangers', 'groups', 'leaderboard', 'nearby', 'safety'];
  const startTab: TabKey = validTabs.includes(initialTab as TabKey)
    ? (initialTab as TabKey)
    : 'connect';

  const [tab, setTab] = useState<TabKey>(startTab);
  const [profile, setProfile] = useState<PersonaDTO>(initialProfile);
  const [toast, setToast] = useState<string | null>(null);

  // Active open chat
  const [activeGroup, setActiveGroup] = useState<GroupDTO | null>(null);
  const [activeDirect, setActiveDirect] = useState<DirectThreadDTO | null>(null);

  // 1:1 Strangers & Matchmaker
  const [directThreads, setDirectThreads] = useState<DirectThreadDTO[]>([]);
  const [matchMood, setMatchMood] = useState<string>(initialProfile.moodTag || MOOD_TAGS[0]);
  const [matchPreferNearby, setMatchPreferNearby] = useState(false);
  const [matching, setMatching] = useState(false);

  // Group Chats
  const [gcScope, setGcScope] = useState<'discover' | 'mine'>('discover');
  const [groups, setGroups] = useState<GroupDTO[]>([]);
  const [gcSearch, setGcSearch] = useState('');
  const [gcTopic, setGcTopic] = useState('All');
  const [inviteCode, setInviteCode] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Leaderboard
  const [lbPeriod, setLbPeriod] = useState<'daily' | 'weekly' | 'all'>('weekly');
  const [leaderboard, setLeaderboard] = useState<GroupDTO[]>([]);
  const [pairLeaderboard, setPairLeaderboard] = useState<PairLeaderboardDTO[]>([]);

  // Nearby Strangers
  const [nearbyStrangers, setNearbyStrangers] = useState<PersonaDTO[]>([]);
  const [nearbyGroups, setNearbyGroups] = useState<GroupDTO[]>([]);
  const [cityInput, setCityInput] = useState(initialProfile.coarseLabel ?? '');
  const [geoBusy, setGeoBusy] = useState(false);

  // Safety
  const [blockedUsers, setBlockedUsers] = useState<PersonaDTO[]>([]);

  // Global Incoming Video Calls (works on ANY tab or chat!)
  const [incomingCall, setIncomingCall] = useState<IncomingCallDTO | null>(null);
  const [answeredCall, setAnsweredCall] = useState<IncomingCallDTO | null>(null);

  useEffect(() => {
    if (answeredCall) return;
    let cancelled = false;
    const pollIncoming = async () => {
      try {
        const res = await fetch('/api/rtc/signal?scope=incoming', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const first = (data.incoming ?? [])[0] ?? null;
        if (!cancelled) {
          setIncomingCall(first);
        }
      } catch {
        // Quiet retry
      }
    };
    pollIncoming();
    const timer = setInterval(pollIncoming, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [answeredCall]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshProfile = useCallback(async () => {
    const res = await fetch('/api/profile', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setProfile(data.profile);
    }
  }, []);

  const refreshDirect = useCallback(async () => {
    const res = await fetch('/api/direct', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setDirectThreads(data.threads ?? []);
    }
  }, []);

  const refreshGroups = useCallback(async () => {
    const params = new URLSearchParams({ scope: gcScope });
    if (gcTopic !== 'All') params.set('topic', gcTopic);
    if (gcSearch.trim()) params.set('q', gcSearch.trim());
    const res = await fetch(`/api/groups?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setGroups(data.groups ?? []);
    }
  }, [gcScope, gcTopic, gcSearch]);

  const refreshLeaderboard = useCallback(async () => {
    const [gcRes, pairRes] = await Promise.all([
      fetch(`/api/leaderboard?period=${lbPeriod}`, { cache: 'no-store' }),
      fetch('/api/pairs/leaderboard', { cache: 'no-store' }),
    ]);
    if (gcRes.ok) {
      const data = await gcRes.json();
      setLeaderboard(data.groups ?? []);
    }
    if (pairRes.ok) {
      const pData = await pairRes.json();
      setPairLeaderboard(pData.pairs ?? []);
    }
  }, [lbPeriod]);

  const refreshNearby = useCallback(async () => {
    const res = await fetch('/api/nearby', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setNearbyStrangers(data.strangers ?? []);
      setNearbyGroups(data.localGroups ?? []);
    }
  }, []);

  const refreshBlocked = useCallback(async () => {
    const res = await fetch('/api/safety/block', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setBlockedUsers(data.blocked ?? []);
    }
  }, []);

  useEffect(() => {
    if (tab === 'strangers') refreshDirect();
    if (tab === 'groups') refreshGroups();
    if (tab === 'leaderboard') refreshLeaderboard();
    if (tab === 'nearby') refreshNearby();
    if (tab === 'safety') refreshBlocked();
  }, [tab, refreshDirect, refreshGroups, refreshLeaderboard, refreshNearby, refreshBlocked]);

  // Poll match queue when waiting for a stranger
  useEffect(() => {
    if (!matching) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moodTag: matchMood, preferNearby: matchPreferNearby }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.matched && data.thread) {
            setMatching(false);
            setActiveDirect(data.thread);
            setActiveGroup(null);
            showToast('Matched with a stranger! Say hi 👋');
            refreshDirect();
          }
        }
      } catch {
        // Keep waiting
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [matching, matchMood, matchPreferNearby, refreshDirect, showToast]);

  const handleFindMatch = async () => {
    if (matching) {
      setMatching(false);
      await fetch('/api/match', { method: 'DELETE' });
      return;
    }
    setMatching(true);
    try {
      const res = await fetch('/api/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moodTag: matchMood, preferNearby: matchPreferNearby }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMatching(false);
        showToast(data.error ?? 'Could not match right now.');
        return;
      }
      if (data.matched && data.thread) {
        setMatching(false);
        setActiveDirect(data.thread);
        setActiveGroup(null);
        refreshDirect();
        showToast('Matched! Say hello 👋');
      } else {
        showToast('Waiting in the queue for someone with a similar vibe...');
      }
    } catch {
      setMatching(false);
      showToast('Network error.');
    }
  };

  const handleJoinGroup = async (groupId?: string, code?: string) => {
    const res = await fetch('/api/groups/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(code ? { inviteCode: code } : { groupId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not join GC.');
      return;
    }
    setInviteCode('');
    showToast(data.alreadyMember ? `Opening ${data.name}` : `Joined ${data.name}! +10 GC PTS`);
    await refreshGroups();
    await refreshLeaderboard();
    // Open the joined group
    const detail = await fetch(`/api/groups/${data.groupId}`);
    if (detail.ok) {
      const d = await detail.json();
      setActiveGroup(d.group);
      setActiveDirect(null);
    }
  };

  useEffect(() => {
    const code = initialJoinCode?.trim().toUpperCase();
    if (!code || code.length < 6) return;
    setTab('groups');
    handleJoinGroup(undefined, code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialJoinCode]);

  const handleBoost = async (groupId: string) => {
    const res = await fetch(`/api/groups/${groupId}/boost`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not boost GC.');
    } else {
      showToast(`Boosted! +${data.pointsAdded} PTS pushed to leaderboard 🔥`);
      refreshLeaderboard();
      refreshGroups();
    }
  };

  const handleStartDirectWith = async (targetUserId: string) => {
    const res = await fetch('/api/direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not open chat.');
      return;
    }
    setActiveDirect(data.thread);
    setActiveGroup(null);
    setTab('strangers');
    refreshDirect();
  };

  const handleEnableNearby = async (useBrowserCoords: boolean) => {
    setGeoBusy(true);
    try {
      let payload: Record<string, unknown> = {
        enabled: true,
        cityLabel: cityInput.trim() || undefined,
      };
      if (useBrowserCoords && typeof navigator !== 'undefined' && navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 6000 })
        );
        payload = {
          enabled: true,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          cityLabel: cityInput.trim() || undefined,
        };
      }
      const res = await fetch('/api/profile/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Could not enable Near You mode.');
      } else {
        setProfile(data.profile);
        showToast(`Near You ON (${data.profile.coarseLabel}). Coarse cell only!`);
        refreshNearby();
      }
    } catch {
      showToast('Location permission skipped — type a city name instead!');
    } finally {
      setGeoBusy(false);
    }
  };

  const handleDisableNearby = async () => {
    setGeoBusy(true);
    try {
      const res = await fetch('/api/profile/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      const data = await res.json();
      if (res.ok) {
        setProfile(data.profile);
        setNearbyStrangers([]);
        setNearbyGroups([]);
        showToast('Ghost Mode ON — coarse location wiped immediately.');
      }
    } finally {
      setGeoBusy(false);
    }
  };

  const handleUnblock = async (userId: string) => {
    const res = await fetch(`/api/safety/block?targetUserId=${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('User unblocked.');
      refreshBlocked();
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/gate/lock', { method: 'POST' }).catch(() => {});
    await authClient.signOut().catch(() => {});
    router.push('/');
    router.refresh();
  };

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'connect', label: 'Connect', icon: <HeartHandshake className="w-4 h-4" /> },
    { key: 'strangers', label: 'Strangers', icon: <MessageCircleHeart className="w-4 h-4" /> },
    { key: 'groups', label: 'GCs', icon: <Users className="w-4 h-4" /> },
    { key: 'leaderboard', label: 'Top', icon: <Trophy className="w-4 h-4" /> },
    { key: 'nearby', label: 'Near You', icon: <MapPin className="w-4 h-4" /> },
    { key: 'safety', label: 'Profile', icon: <Shield className="w-4 h-4" /> },
  ];

  const switchTab = (next: TabKey) => {
    setTab(next);
    setActiveGroup(null);
    setActiveDirect(null);
  };

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-6">
      {/* Top Bar */}
      <header className="max-w-6xl w-full mx-auto px-3 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => switchTab('strangers')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="bg-poster-cream border-2 border-poster-ink shadow-hard-sm p-1.5 rounded-[10px_3px_10px_3px]">
            <LotusMotif size={22} />
          </span>
          <div>
            <span className="font-bungee text-xl text-poster-yellow poster-hard-title leading-none block">
              MEETIOUR
            </span>
            <span className="font-mono text-[10px] font-bold text-poster-cream uppercase tracking-widest">
              @{profile.handle}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1.5 bg-poster-cream border-2 border-poster-ink px-2.5 py-1 rounded-[10px_3px_10px_3px] font-mono text-[10px] font-bold">
            <span
              className={`w-2 h-2 rounded-full border border-poster-ink ${
                profile.locationOptIn ? 'bg-poster-green' : 'bg-poster-red'
              }`}
            />
            {profile.locationOptIn ? profile.coarseLabel : 'GHOST MODE'}
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            className="poster-btn px-3 py-1.5 bg-poster-cream hover:bg-poster-ink hover:text-poster-yellow font-mono text-[11px] font-bold rounded-[10px_3px_10px_3px] inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">SIGN OUT</span>
          </button>
        </div>
      </header>

      {/* Main Grid */}
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 flex-1 grid md:grid-cols-12 gap-5 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:col-span-3 flex-col gap-3 sticky top-4">
          <div className="paper-surface border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-4 space-y-3">
            <div className="flex items-center gap-3 pb-3 border-b-2 border-poster-ink">
              <PersonaAvatar
                motif={profile.avatarMotif}
                color={profile.avatarColor}
                size="md"
                online
              />
              <div className="min-w-0">
                <p className="font-bungee text-sm truncate">{profile.displayName}</p>
                <p className="font-mono text-[10px] text-poster-deepred truncate">
                  {profile.moodTag}
                </p>
              </div>
            </div>
            <nav className="space-y-1.5">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => switchTab(item.key)}
                  className={`poster-btn w-full px-3 py-2.5 rounded-[12px_4px_12px_4px] font-bungee text-xs flex items-center gap-2.5 ${
                    tab === item.key
                      ? 'bg-poster-yellow text-poster-ink'
                      : 'bg-white text-poster-ink hover:bg-poster-cream'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="bg-poster-ink text-poster-cream border-2 border-poster-ink shadow-hard rounded-[18px_6px_18px_6px] p-3.5 text-[11px] font-mono space-y-1">
            <p className="text-poster-yellow font-bold">ZERO-DOXXING SHIELD</p>
            <p className="text-poster-cream/85">
              Your Google email & name are hidden from every stranger. Messages expire in 24h.
            </p>
          </div>
        </aside>

        {/* Main Panel */}
        <section className="md:col-span-9 min-w-0">
          {activeGroup ? (
            <ChatThreadPane
              threadType="group"
              group={activeGroup}
              myUserId={profile.userId}
              onBack={() => setActiveGroup(null)}
              onStartDirect={handleStartDirectWith}
              onChanged={() => {
                refreshGroups();
                refreshLeaderboard();
              }}
            />
          ) : activeDirect ? (
            <ChatThreadPane
              threadType="direct"
              direct={activeDirect}
              myUserId={profile.userId}
              onBack={() => setActiveDirect(null)}
              onChanged={refreshDirect}
            />
          ) : (
            <div className="space-y-5">
              {/* IN-YOUR-FACE PROFILE / OFFICE UPDATE NUDGE */}
              {tab !== 'safety' &&
                (!profile.organization || (profile.profilePercent ?? 0) < 80) && (
                  <div className="bg-poster-yellow border-3 border-poster-ink shadow-hard-lg rounded-[22px_6px_22px_6px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-poster-deepred flex items-center gap-1.5">
                        <Building2 className="w-4 h-4" />
                        ACTION NEEDED · PROFILE {profile.profilePercent ?? 0}% COMPLETE
                      </p>
                      <h2 className="font-bungee text-lg sm:text-xl text-poster-ink leading-tight">
                        {profile.organization
                          ? 'FINISH YOUR PROFILE FOR BETTER MATCHES'
                          : 'JOINED A NEW OFFICE OR CAMPUS?'}
                      </h2>
                      <p className="text-xs sm:text-sm text-poster-ink/90">
                        Update your company/campus, interests, and punctual chat slot so our
                        algorithm prioritizes <strong>your people</strong> first!
                      </p>
                      <div className="w-full max-w-xs h-3 bg-white border-2 border-poster-ink rounded-full overflow-hidden">
                        <div
                          className="h-full bg-poster-red transition-all"
                          style={{ width: `${Math.max(10, profile.profilePercent ?? 10)}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab('safety')}
                      className="poster-btn px-5 py-3 bg-poster-ink text-poster-yellow font-bungee text-xs rounded-[12px_4px_12px_4px] shrink-0"
                    >
                      UPDATE PROFILE NOW →
                    </button>
                  </div>
                )}

              {/* TAB: CAMPUS / OFFICE CONNECT & PUNCTUAL PAIRS */}
              {tab === 'connect' && (
                <ConnectTab
                  profile={profile}
                  onOpenProfileEdit={() => switchTab('safety')}
                  onOpenDirect={(thread) => {
                    setActiveDirect(thread);
                    setActiveGroup(null);
                  }}
                  onToast={showToast}
                />
              )}

              {/* TAB: 1:1 STRANGERS */}
              {tab === 'strangers' && (
                <>
                  <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 sm:p-6">
                    <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase text-poster-deepred">
                      <Sparkles className="w-4 h-4" /> Random 1:1 Matching
                    </div>
                    <h2 className="font-bungee text-2xl sm:text-3xl mt-1">
                      TALK TO A STRANGER
                    </h2>
                    <p className="text-sm text-poster-ink/85 mt-1 max-w-xl">
                      Feeling lonely, restless, or just need to vent? Pick your vibe and we&apos;ll
                      pair you with a verified Google-gated stranger in seconds.
                    </p>

                    <div className="mt-4 flex flex-col sm:flex-row gap-3">
                      <select
                        value={matchMood}
                        onChange={(e) => setMatchMood(e.target.value)}
                        className="poster-input px-3 py-3 rounded-[12px_4px_12px_4px] text-sm font-medium flex-1"
                      >
                        {MOOD_TAGS.map((tag) => (
                          <option key={tag} value={tag}>
                            Vibe: {tag}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleFindMatch}
                        className={`poster-btn px-6 py-3 rounded-[14px_4px_14px_4px] font-bungee text-sm flex items-center justify-center gap-2 ${
                          matching
                            ? 'bg-poster-ink text-poster-yellow'
                            : 'bg-poster-yellow hover:bg-poster-mustard text-poster-ink'
                        }`}
                      >
                        {matching ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            WAITING... (CANCEL)
                          </>
                        ) : (
                          <>
                            <MessageCircleHeart className="w-4 h-4" />
                            FIND STRANGER
                          </>
                        )}
                      </button>
                    </div>

                    {profile.locationOptIn && (
                      <label className="mt-3 inline-flex items-center gap-2 font-mono text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={matchPreferNearby}
                          onChange={(e) => setMatchPreferNearby(e.target.checked)}
                          className="w-4 h-4 accent-poster-red"
                        />
                        <span>Prefer someone near {profile.coarseLabel}</span>
                      </label>
                    )}
                  </div>

                  <div className="paper-surface border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-5">
                    <h3 className="font-bungee text-base border-b-2 border-poster-ink pb-2 mb-3">
                      YOUR 1:1 CHATS
                    </h3>
                    {directThreads.length === 0 ? (
                      <p className="text-sm text-poster-ink/75 py-4 text-center">
                        No active stranger chats yet. Hit <strong>Find Stranger</strong> above or
                        message someone from <strong>Near You</strong>.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {directThreads.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveDirect(t)}
                            className="paper-card hover:bg-poster-yellow/40 w-full p-3 rounded-[14px_4px_14px_4px] flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <PersonaAvatar
                                motif={t.peer?.avatarMotif ?? 'sparkle'}
                                color={t.peer?.avatarColor ?? '#2457E0'}
                                size="sm"
                                online={t.peer?.isOnline}
                              />
                              <div className="min-w-0">
                                <p className="font-bungee text-sm truncate">
                                  {t.peer?.displayName ?? 'Stranger'}
                                </p>
                                <p className="font-mono text-[10px] text-poster-ink/70 truncate">
                                  @{t.peer?.handle ?? 'stranger'} · {t.topicTag ?? 'Chat'}
                                  {t.burnOnRead ? ' · 🔥 Burn 30s' : ''}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-[10px] font-bold bg-poster-cream border border-poster-ink px-2 py-1 rounded-sm shrink-0">
                              OPEN →
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB: STRANGER GROUP CHATS */}
              {tab === 'groups' && (
                <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-poster-ink pb-3">
                    <div>
                      <h2 className="font-bungee text-2xl">STRANGER GCs</h2>
                      <p className="font-mono text-[11px] text-poster-deepred">
                        Create a group, invite strangers, push it to #1
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="poster-btn px-4 py-2.5 bg-poster-yellow text-poster-ink font-bungee text-xs rounded-[12px_4px_12px_4px] flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> NEW GC
                    </button>
                  </div>

                  {/* Scope + Search + Invite Join */}
                  <div className="grid sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setGcScope('discover')}
                        className={`poster-btn flex-1 py-2 font-bungee text-[11px] rounded-[10px_3px_10px_3px] ${
                          gcScope === 'discover' ? 'bg-poster-ink text-poster-yellow' : 'bg-white'
                        }`}
                      >
                        DISCOVER
                      </button>
                      <button
                        type="button"
                        onClick={() => setGcScope('mine')}
                        className={`poster-btn flex-1 py-2 font-bungee text-[11px] rounded-[10px_3px_10px_3px] ${
                          gcScope === 'mine' ? 'bg-poster-ink text-poster-yellow' : 'bg-white'
                        }`}
                      >
                        MY GCs
                      </button>
                    </div>
                    <div className="sm:col-span-4 relative">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-poster-ink/60" />
                      <input
                        type="text"
                        value={gcSearch}
                        onChange={(e) => setGcSearch(e.target.value)}
                        placeholder="Search GCs..."
                        className="poster-input w-full pl-9 pr-3 py-2 rounded-[10px_3px_10px_3px] text-xs"
                      />
                    </div>
                    <select
                      value={gcTopic}
                      onChange={(e) => setGcTopic(e.target.value)}
                      className="sm:col-span-4 poster-input px-3 py-2 rounded-[10px_3px_10px_3px] text-xs font-medium"
                    >
                      <option value="All">All Vibes</option>
                      {MOOD_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Join by invite code */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-poster-ink/60" />
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="Have a private GC invite code? e.g. AB12CD34"
                        maxLength={12}
                        className="poster-input w-full pl-9 pr-3 py-2 rounded-[10px_3px_10px_3px] font-mono text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={inviteCode.trim().length < 6}
                      onClick={() => handleJoinGroup(undefined, inviteCode.trim())}
                      className="poster-btn px-4 py-2 bg-poster-mustard font-bungee text-xs rounded-[10px_3px_10px_3px]"
                    >
                      JOIN
                    </button>
                  </div>

                  {/* GC Cards */}
                  {groups.length === 0 ? (
                    <div className="paper-card p-6 rounded-[18px_6px_18px_6px] text-center space-y-2">
                      <p className="font-bungee text-base">NO GCs HERE YET</p>
                      <p className="text-xs text-poster-ink/75">
                        Launch a stranger GC and be the first on the leaderboard!
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {groups.map((gc) => (
                        <div
                          key={gc.id}
                          className="paper-card p-4 rounded-[18px_6px_18px_6px] flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <PersonaAvatar
                                  motif={gc.coverMotif}
                                  color={gc.coverColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <h3 className="font-bungee text-sm truncate">{gc.name}</h3>
                                  <p className="font-mono text-[10px] text-poster-deepred truncate">
                                    {gc.topicTag}
                                    {gc.coarseLabel ? ` · ${gc.coarseLabel}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono text-[10px] font-bold bg-poster-yellow border border-poster-ink px-1.5 py-0.5 rounded-sm shrink-0">
                                {gc.scoreWeekly} PTS
                              </span>
                            </div>
                            {gc.description && (
                              <p className="text-xs text-poster-ink/80 mt-2 line-clamp-2">
                                {gc.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-poster-ink/20">
                            <span className="font-mono text-[10px] font-bold text-poster-ink/70">
                              👥 {gc.memberCount} · 🔥 {gc.boostCount}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {gc.isPublic !== false && (
                                <button
                                  type="button"
                                  disabled={gc.boostedToday}
                                  onClick={() => handleBoost(gc.id)}
                                  className={`poster-btn px-2.5 py-1 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold ${
                                    gc.boostedToday
                                      ? 'bg-poster-green text-white'
                                      : 'bg-poster-red text-white'
                                  }`}
                                >
                                  {gc.boostedToday ? 'BOOSTED' : 'BOOST'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  gc.isMember ? setActiveGroup(gc) : handleJoinGroup(gc.id)
                                }
                                className="poster-btn px-3 py-1 bg-poster-yellow font-bungee text-[10px] rounded-[8px_2px_8px_2px]"
                              >
                                {gc.isMember ? 'OPEN' : 'JOIN'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: LEADERBOARD */}
              {tab === 'leaderboard' && (
                <div className="space-y-5">
                  <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
                    <div className="border-b-2 border-poster-ink pb-3">
                      <h2 className="font-bungee text-2xl flex items-center gap-2">
                        <HeartHandshake className="w-6 h-6 text-poster-deepred" /> TOP PUNCTUAL PAIRS
                      </h2>
                      <p className="font-mono text-[11px] text-poster-ink/75">
                        Couples who chat consistently inside their shared time slot earn higher XP,
                        badges, and priority pushes!
                      </p>
                    </div>
                    {pairLeaderboard.length === 0 ? (
                      <div className="paper-card p-5 rounded-[16px_4px_16px_4px] text-center">
                        <p className="font-bungee text-sm">NO PAIR STREAKS YET</p>
                        <p className="text-xs text-poster-ink/75 mt-1">
                          Connect with someone from your office or campus and hit your punctual
                          window daily to claim #1!
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {pairLeaderboard.map((pair, idx) => (
                          <div
                            key={pair.id}
                            className="paper-card p-3.5 rounded-[16px_4px_16px_4px] flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-9 h-9 shrink-0 border-2 border-poster-ink rounded-[10px_3px_10px_3px] font-bungee text-sm flex items-center justify-center shadow-hard-sm ${
                                  idx === 0
                                    ? 'bg-poster-yellow'
                                    : idx === 1
                                    ? 'bg-poster-cream'
                                    : 'bg-white'
                                }`}
                              >
                                #{pair.rank}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bungee text-sm truncate">
                                  {pair.memberA?.displayName ?? 'Member'} ×{' '}
                                  {pair.memberB?.displayName ?? 'Member'}
                                </p>
                                <p className="font-mono text-[10px] text-poster-ink/75 truncate">
                                  {pair.sharedOrg} · {pair.slotLabel} · 🔥 {pair.streakDays}d streak
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="bg-poster-ink text-poster-yellow font-mono text-[10px] font-bold px-2 py-1 rounded-sm">
                                {pair.rewardTier.badge} {pair.rewardTier.label}
                              </span>
                              <span className="font-bungee text-sm text-poster-deepred">
                                {pair.pairPoints} XP
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-poster-ink pb-3">
                    <div>
                      <h2 className="font-bungee text-2xl flex items-center gap-2">
                        <Trophy className="w-6 h-6 text-poster-deepred" /> GC LEADERBOARD
                      </h2>
                      <p className="font-mono text-[11px] text-poster-ink/75">
                        +15 daily boost · +10 new verified member · +2 per chat message (rate-limited)
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {(['daily', 'weekly', 'all'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setLbPeriod(p)}
                          className={`poster-btn px-3 py-1.5 font-bungee text-[10px] uppercase rounded-[10px_3px_10px_3px] ${
                            lbPeriod === p ? 'bg-poster-ink text-poster-yellow' : 'bg-white'
                          }`}
                        >
                          {p === 'all' ? 'ALL-TIME' : p}
                        </button>
                      ))}
                    </div>
                  </div>

                  {leaderboard.length === 0 ? (
                    <div className="paper-card p-6 rounded-[16px_4px_16px_4px] text-center">
                      <p className="font-bungee">No public GCs ranked yet!</p>
                      <button
                        type="button"
                        onClick={() => setCreateOpen(true)}
                        className="poster-btn mt-3 px-4 py-2 bg-poster-yellow font-bungee text-xs rounded-[10px_3px_10px_3px]"
                      >
                        CLAIM #1 SPOT
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {leaderboard.map((gc, idx) => (
                        <div
                          key={gc.id}
                          className="paper-card p-3.5 rounded-[16px_4px_16px_4px] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-10 h-10 shrink-0 border-2 border-poster-ink rounded-[10px_3px_10px_3px] font-bungee text-sm flex items-center justify-center shadow-hard-sm ${
                                idx === 0
                                  ? 'bg-poster-yellow'
                                  : idx === 1
                                  ? 'bg-poster-cream'
                                  : idx === 2
                                  ? 'bg-poster-mustard'
                                  : 'bg-white'
                              }`}
                            >
                              #{gc.rank ?? idx + 1}
                            </span>
                            <PersonaAvatar
                              motif={gc.coverMotif}
                              color={gc.coverColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-bungee text-sm truncate">{gc.name}</p>
                              <p className="font-mono text-[10px] text-poster-ink/75 truncate">
                                {gc.topicTag} · {gc.memberCount} members · 🔥 {gc.boostCount} boosts
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bungee text-sm text-poster-deepred mr-1">
                              {gc.score ?? gc.scoreWeekly} PTS
                            </span>
                            <button
                              type="button"
                              disabled={gc.boostedToday}
                              onClick={() => handleBoost(gc.id)}
                              className={`poster-btn px-2.5 py-1.5 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1 ${
                                gc.boostedToday
                                  ? 'bg-poster-green text-white'
                                  : 'bg-poster-red text-white'
                              }`}
                            >
                              <Flame className="w-3 h-3" />
                              {gc.boostedToday ? 'BOOSTED' : '+15'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleJoinGroup(gc.id)}
                              className="poster-btn px-3 py-1.5 bg-poster-yellow font-bungee text-[10px] rounded-[8px_2px_8px_2px]"
                            >
                              {gc.isMember ? 'OPEN' : 'JOIN'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  </div>
                </div>
              )}

              {/* TAB: STRANGERS NEAR YOU */}
              {tab === 'nearby' && (
                <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-poster-ink pb-3">
                    <div>
                      <h2 className="font-bungee text-2xl flex items-center gap-2">
                        <MapPin className="w-6 h-6 text-poster-cobalt" /> STRANGERS NEAR YOU
                      </h2>
                      <p className="font-mono text-[11px] text-poster-ink/75">
                        Opt-in only · Stores an HMAC-hashed ~11km coarse zone · Never raw GPS
                      </p>
                    </div>
                    {profile.locationOptIn && (
                      <button
                        type="button"
                        disabled={geoBusy}
                        onClick={handleDisableNearby}
                        className="poster-btn px-3 py-2 bg-poster-red text-white font-bungee text-xs rounded-[10px_3px_10px_3px] flex items-center gap-1.5"
                      >
                        <EyeOff className="w-4 h-4" /> GHOST MODE
                      </button>
                    )}
                  </div>

                  {!profile.locationOptIn ? (
                    <div className="paper-card p-5 rounded-[18px_6px_18px_6px] space-y-3">
                      <p className="font-bungee text-base">YOUR LOCATION IS CURRENTLY HIDDEN</p>
                      <p className="text-sm text-poster-ink/80">
                        You&apos;re in Ghost Mode. To see other opted-in strangers and local GCs in
                        your city, enter a broad city name OR allow approximate browser location
                        (immediately rounded to ~11km and hashed).
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={cityInput}
                          onChange={(e) => setCityInput(e.target.value)}
                          placeholder="City or broad area (e.g. Kolkata, Mumbai, Bengaluru)"
                          maxLength={48}
                          className="poster-input flex-1 px-3 py-2.5 rounded-[10px_3px_10px_3px] text-sm"
                        />
                        <button
                          type="button"
                          disabled={geoBusy}
                          onClick={() => handleEnableNearby(false)}
                          className="poster-btn px-4 py-2.5 bg-poster-yellow font-bungee text-xs rounded-[10px_3px_10px_3px]"
                        >
                          {geoBusy ? 'SAVING...' : 'ENABLE CITY'}
                        </button>
                        <button
                          type="button"
                          disabled={geoBusy}
                          onClick={() => handleEnableNearby(true)}
                          className="poster-btn px-4 py-2.5 bg-poster-mustard font-bungee text-xs rounded-[10px_3px_10px_3px]"
                        >
                          AUTO-DETECT
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="bg-poster-green/15 border-2 border-poster-ink rounded-[12px_4px_12px_4px] px-3.5 py-2 font-mono text-xs font-bold flex items-center justify-between gap-2">
                        <span>📍 Active coarse zone: {profile.coarseLabel}</span>
                        <span className="text-poster-green">EXACT GPS NEVER STORED</span>
                      </div>

                      <div className="space-y-2.5">
                        <h3 className="font-bungee text-sm">OPTED-IN STRANGERS NEARBY</h3>
                        {nearbyStrangers.length === 0 ? (
                          <p className="text-xs text-poster-ink/75 paper-card p-4 rounded-[14px_4px_14px_4px]">
                            Nobody else has opted in from {profile.coarseLabel} right now — check
                            back tonight or start a local GC!
                          </p>
                        ) : (
                          <div className="grid sm:grid-cols-2 gap-3">
                            {nearbyStrangers.map((s) => (
                              <div
                                key={s.userId}
                                className="paper-card p-3.5 rounded-[14px_4px_14px_4px] flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PersonaAvatar
                                    motif={s.avatarMotif}
                                    color={s.avatarColor}
                                    size="sm"
                                    online={s.isOnline}
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bungee text-xs truncate">{s.displayName}</p>
                                    <p className="font-mono text-[10px] text-poster-deepred truncate">
                                      @{s.handle} · {s.moodTag}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleStartDirectWith(s.userId)}
                                  className="poster-btn px-3 py-1.5 bg-poster-yellow font-bungee text-[10px] rounded-[8px_2px_8px_2px] shrink-0"
                                >
                                  WAVE 👋
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {nearbyGroups.length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <h3 className="font-bungee text-sm">LOCAL GCs</h3>
                          <div className="grid sm:grid-cols-2 gap-3">
                            {nearbyGroups.map((gc) => (
                              <div
                                key={gc.id}
                                className="paper-card p-3.5 rounded-[14px_4px_14px_4px] flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-bungee text-xs truncate">{gc.name}</p>
                                  <p className="font-mono text-[10px] text-poster-ink/70">
                                    {gc.topicTag} · {gc.memberCount} members
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleJoinGroup(gc.id)}
                                  className="poster-btn px-3 py-1 bg-poster-mustard font-bungee text-[10px] rounded-[8px_2px_8px_2px]"
                                >
                                  JOIN
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB: PRIVACY & SAFETY */}
              {tab === 'safety' && (
                <div className="space-y-5">
                  <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[26px_8px_26px_8px] p-5 space-y-4">
                    <h2 className="font-bungee text-2xl flex items-center gap-2 border-b-2 border-poster-ink pb-3">
                      <Building2 className="w-6 h-6 text-poster-deepred" /> YOUR PROFILE & OFFICE
                    </h2>
                    <OnboardingForm
                      mode="settings"
                      initialProfile={{
                        handle: profile.handle,
                        displayName: profile.displayName,
                        avatarMotif: profile.avatarMotif,
                        avatarColor: profile.avatarColor,
                        moodTag: profile.moodTag,
                        bio: profile.bio,
                        orgType: profile.orgType,
                        organization: profile.organization,
                        department: profile.department,
                        interests: profile.interests,
                        chatStyle: profile.chatStyle,
                        preferredSlot: profile.preferredSlot,
                      }}
                      onSaved={refreshProfile}
                    />
                  </div>

                  <div className="paper-surface border-2 border-poster-ink shadow-hard rounded-[22px_6px_22px_6px] p-5 space-y-3">
                    <h3 className="font-bungee text-base flex items-center gap-2">
                      <Ban className="w-5 h-5 text-poster-red" /> BLOCKED STRANGERS
                    </h3>
                    {blockedUsers.length === 0 ? (
                      <p className="text-xs text-poster-ink/75">
                        You haven&apos;t blocked anyone. Blocking is mutual and instantly locks any
                        direct chat.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {blockedUsers.map((b) => (
                          <div
                            key={b.userId}
                            className="paper-card p-3 rounded-[12px_4px_12px_4px] flex items-center justify-between gap-2"
                          >
                            <span className="font-mono text-xs font-bold">
                              {b.displayName} (@{b.handle})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUnblock(b.userId)}
                              className="poster-btn px-3 py-1 bg-white font-mono text-[10px] font-bold rounded-[8px_2px_8px_2px]"
                            >
                              UNBLOCK
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-poster-ink border-t-2 border-poster-ink px-2 py-2 flex justify-around">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => switchTab(item.key)}
            className={`px-2.5 py-1.5 rounded-[10px_3px_10px_3px] flex flex-col items-center gap-0.5 text-[10px] font-mono font-bold ${
              tab === item.key ? 'bg-poster-yellow text-poster-ink' : 'text-poster-cream'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-poster-ink text-poster-yellow border-2 border-poster-yellow shadow-hard px-4 py-2.5 rounded-[12px_4px_12px_4px] font-mono text-xs font-bold max-w-xs">
          {toast}
        </div>
      )}

      <CreateGroupModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        locationOptIn={profile.locationOptIn}
        coarseLabel={profile.coarseLabel}
        onCreated={(group) => {
          setActiveGroup(group);
          setTab('groups');
          refreshGroups();
          refreshLeaderboard();
          showToast(`Created ${group.name}! Invite code: ${group.inviteCode}`);
        }}
      />

      <IncomingCallBanner
        call={answeredCall ? null : incomingCall}
        onAccept={(call) => {
          setIncomingCall(null);
          setAnsweredCall(call);
        }}
        onDecline={async (call) => {
          setIncomingCall(null);
          await fetch('/api/rtc/signal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              threadId: call.threadId,
              toUserId: call.fromUserId,
              type: 'hangup',
              payload: { reason: 'declined' },
            }),
          }).catch(() => {});
          showToast('Call declined.');
        }}
      />

      {answeredCall && (
        <VideoCallModal
          isOpen
          role="callee"
          initialOffer={answeredCall.offer}
          threadId={answeredCall.threadId}
          peerUserId={answeredCall.fromUserId}
          peerName={answeredCall.caller?.displayName ?? 'Caller'}
          myUserId={profile.userId}
          onClose={() => {
            setAnsweredCall(null);
            setIncomingCall(null);
          }}
        />
      )}
    </div>
  );
};
