'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Send,
  ShieldAlert,
  Trash2,
  Timer,
  Copy,
  Check,
  LogOut,
  Users,
  Share2,
  X,
  Video,
  Paperclip,
  Zap,
} from 'lucide-react';
import { PersonaAvatar } from './PosterMotifs';
import { SafetyModal } from './SafetyModal';
import { EncryptedMediaCard } from './EncryptedMediaCard';
import { VideoCallModal } from './VideoCallModal';
import { clientChatCache } from '@/lib/cache/client-cache';
import {
  encodeMediaMessageBody,
  encryptMediaBytes,
  MAX_ENCRYPTED_MEDIA_BYTES,
  parseMediaMessageBody,
} from '@/lib/crypto/media-e2ee';
import { DirectThreadDTO, GroupDTO, MessageDTO, PersonaDTO } from './types';

interface ChatThreadPaneProps {
  threadType: 'group' | 'direct';
  group?: GroupDTO;
  direct?: DirectThreadDTO;
  myUserId?: string;
  onBack: () => void;
  onChanged: () => void;
  onStartDirect?: (userId: string) => void;
}

export const ChatThreadPane: React.FC<ChatThreadPaneProps> = ({
  threadType,
  group,
  direct,
  myUserId,
  onBack,
  onChanged,
  onStartDirect,
}) => {
  const threadId = threadType === 'group' ? group?.id ?? '' : direct?.id ?? '';
  const cacheKey = `${threadType}:${threadId}`;
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [burnOnRead, setBurnOnRead] = useState(Boolean(direct?.burnOnRead));
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [boostedToday, setBoostedToday] = useState(Boolean(group?.boostedToday));
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [cacheState, setCacheState] = useState<'RAM' | 'HIT' | 'MISS' | 'LIVE'>('RAM');
  const [membersOpen, setMembersOpen] = useState(false);
  const [members, setMembers] = useState<(PersonaDTO & { role: string })[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const loadMembers = useCallback(async () => {
    if (threadType !== 'group' || !threadId) return;
    setMembersLoading(true);
    try {
      const res = await fetch(`/api/groups/${threadId}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members ?? []);
      }
    } finally {
      setMembersLoading(false);
    }
  }, [threadType, threadId]);

  useEffect(() => {
    setBurnOnRead(Boolean(direct?.burnOnRead));
    setBoostedToday(Boolean(group?.boostedToday));
  }, [direct?.burnOnRead, group?.boostedToday, threadId]);

  const fetchMessages = useCallback(async () => {
    if (!threadId) return;
    try {
      const res = await fetch(
        `/api/messages?threadType=${threadType}&threadId=${encodeURIComponent(threadId)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        const nextMsgs: MessageDTO[] = data.messages ?? [];
        setMessages(nextMsgs);
        clientChatCache.set(cacheKey, nextMsgs);
        if (data.cache === 'HIT' || data.cache === 'MISS') {
          setCacheState((prev) => (prev === 'LIVE' ? 'LIVE' : data.cache));
        }
      }
    } catch {
      // Quiet retry on next poll
    }
  }, [threadType, threadId, cacheKey]);

  // 0ms instant paint from browser RAM/session cache + laptop WebSocket push + fallback poll
  useEffect(() => {
    if (!threadId) return;
    const warm = clientChatCache.get<MessageDTO[]>(cacheKey);
    if (warm && warm.length > 0) {
      setMessages(warm);
      setCacheState('RAM');
    }

    fetchMessages();

    let ws: WebSocket | null = null;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(
        `${proto}//${window.location.host}/ws/realtime${myUserId ? `?userId=${encodeURIComponent(myUserId)}` : ''}`
      );
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'join', threadId }));
        setCacheState('LIVE');
      };
      ws.onmessage = (evt) => {
        try {
          const pkt = JSON.parse(evt.data);
          if (pkt.type === 'chat:new' && pkt.threadId === threadId) {
            fetchMessages();
          }
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onerror = () => {
        // Fallback polling continues seamlessly
      };
      wsRef.current = ws;
    } catch {
      // Fallback polling continues seamlessly
    }

    const timer = setInterval(fetchMessages, 2500);
    return () => {
      clearInterval(timer);
      ws?.close();
      wsRef.current = null;
    };
  }, [fetchMessages, threadId, cacheKey, myUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendPayloadBody = async (bodyToSend: string): Promise<boolean> => {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        threadType,
        threadId,
        body: bodyToSend,
        burnOnRead: threadType === 'direct' ? burnOnRead : false,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'Message failed.');
      return false;
    }
    setMessages((prev) => {
      const updated = [...prev, data.message];
      clientChatCache.set(cacheKey, updated);
      return updated;
    });
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:new', threadId }));
    }
    return true;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    setText('');
    try {
      const ok = await sendPayloadBody(trimmed);
      if (!ok) setText(trimmed);
    } catch {
      setError('Network error sending message.');
      setText(trimmed);
    } finally {
      setSending(false);
    }
  };

  const handleEncryptedFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_ENCRYPTED_MEDIA_BYTES) {
      setError('File must be 15 MB or smaller.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const plainBytes = await file.arrayBuffer();
      const { ciphertext, iv, key, sha256 } = await encryptMediaBytes(plainBytes);

      const form = new FormData();
      form.append('file', new Blob([ciphertext], { type: 'application/octet-stream' }), 'cipher.enc');
      form.append('threadType', threadType);
      form.append('threadId', threadId);
      form.append('sha256', sha256);

      const uploadRes = await fetch('/api/media/upload', { method: 'POST', body: form });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.error ?? 'Encrypted upload failed.');
      }

      const encoded = encodeMediaMessageBody({
        id: uploadData.id,
        name: file.name.slice(0, 80),
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        iv,
        key,
        sha256,
      });

      await sendPayloadBody(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to encrypt & upload file.');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleBurn = async () => {
    if (threadType !== 'direct') return;
    const next = !burnOnRead;
    setBurnOnRead(next);
    await fetch(`/api/direct/${threadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ burnOnRead: next }),
    });
  };

  const handlePanicShred = async () => {
    if (threadType !== 'direct') return;
    if (!confirm('Permanently shred all messages and end this stranger chat?')) return;
    const res = await fetch(`/api/direct/${threadId}`, { method: 'DELETE' });
    if (res.ok) {
      clientChatCache.remove(cacheKey);
      onChanged();
      onBack();
    }
  };

  const handleLeaveGroup = async () => {
    if (threadType !== 'group') return;
    if (!confirm('Leave this group chat?')) return;
    const res = await fetch(`/api/groups/${threadId}`, { method: 'DELETE' });
    if (res.ok) {
      onChanged();
      onBack();
    }
  };

  const handleBoost = async () => {
    if (threadType !== 'group' || boosting || boostedToday) return;
    setBoosting(true);
    setError(null);
    try {
      const res = await fetch(`/api/groups/${threadId}/boost`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setBoostedToday(true);
        onChanged();
      } else {
        setError(data.error ?? 'Already boosted today.');
        if (res.status === 409) setBoostedToday(true);
      }
    } catch {
      setError('Network error boosting GC.');
    } finally {
      setBoosting(false);
    }
  };

  const copyInvite = async () => {
    if (!group?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(group.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const copyShareLink = async () => {
    if (!group?.inviteCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/app?join=${encodeURIComponent(group.inviteCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const title =
    threadType === 'group'
      ? group?.name ?? 'Group Chat'
      : direct?.peer?.displayName ?? 'Stranger';
  const subtitle =
    threadType === 'group'
      ? `${group?.topicTag ?? ''} · ${group?.memberCount ?? 1} members · ${group?.scoreWeekly ?? 0} pts`
      : `@${direct?.peer?.handle ?? 'stranger'} · ${direct?.topicTag ?? 'Random match'}`;

  return (
    <div className="paper-surface border-2 border-poster-ink shadow-hard-lg rounded-[24px_8px_24px_8px] flex flex-col h-[74vh] min-h-[480px] overflow-hidden">
      {/* Header */}
      <div className="bg-poster-yellow border-b-2 border-poster-ink p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="poster-btn p-1.5 bg-white rounded-[8px_2px_8px_2px]"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <PersonaAvatar
            motif={
              threadType === 'group'
                ? group?.coverMotif ?? 'lotus'
                : direct?.peer?.avatarMotif ?? 'sparkle'
            }
            color={
              threadType === 'group'
                ? group?.coverColor ?? '#F2A33A'
                : direct?.peer?.avatarColor ?? '#2457E0'
            }
            size="sm"
            online={threadType === 'direct' ? direct?.peer?.isOnline : undefined}
          />
          <div className="min-w-0">
            <h3 className="font-bungee text-sm sm:text-base truncate leading-tight">{title}</h3>
            <p className="font-mono text-[10px] font-bold text-poster-ink/80 truncate">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {threadType === 'group' && group?.isPublic !== false && (
            <button
              type="button"
              onClick={handleBoost}
              disabled={boosting || boostedToday}
              className={`poster-btn px-2.5 py-1.5 rounded-[8px_2px_8px_2px] font-mono text-[11px] font-bold flex items-center gap-1 ${
                boostedToday ? 'bg-poster-green text-white' : 'bg-poster-red text-white'
              }`}
              title="Push this GC up the leaderboard (once per day)"
            >
              <Flame className="w-3.5 h-3.5" />
              {boostedToday ? 'BOOSTED' : 'BOOST +15'}
            </button>
          )}
          {threadType === 'group' && group?.inviteCode && (
            <>
              <button
                type="button"
                onClick={copyInvite}
                className="poster-btn px-2.5 py-1.5 bg-white rounded-[8px_2px_8px_2px] font-mono text-[11px] font-bold flex items-center gap-1"
                title="Copy invite code"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-poster-green" /> : <Copy className="w-3.5 h-3.5" />}
                {group.inviteCode}
              </button>
              <button
                type="button"
                onClick={copyShareLink}
                className="poster-btn p-1.5 bg-white rounded-[8px_2px_8px_2px]"
                title={linkCopied ? 'Invite link copied!' : 'Copy shareable invite link'}
              >
                {linkCopied ? (
                  <Check className="w-4 h-4 text-poster-green" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>
            </>
          )}
          {threadType === 'group' && (
            <button
              type="button"
              onClick={() => {
                setMembersOpen(true);
                loadMembers();
              }}
              className="poster-btn p-1.5 bg-white rounded-[8px_2px_8px_2px]"
              title="View GC members"
            >
              <Users className="w-4 h-4" />
            </button>
          )}
          {threadType === 'direct' && (
            <>
              <button
                type="button"
                onClick={() => setVideoOpen(true)}
                className="poster-btn px-2.5 py-1.5 bg-poster-cobalt text-white rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1"
                title="Start motion-gated P2P video call"
              >
                <Video className="w-3.5 h-3.5" />
                CALL
              </button>
              <button
                type="button"
                onClick={handleToggleBurn}
                className={`poster-btn px-2.5 py-1.5 rounded-[8px_2px_8px_2px] font-mono text-[10px] font-bold flex items-center gap-1 ${
                  burnOnRead ? 'bg-poster-ink text-poster-yellow' : 'bg-white text-poster-ink'
                }`}
                title="Messages auto-burn 30 seconds after peer reads them"
              >
                <Timer className="w-3.5 h-3.5" />
                {burnOnRead ? 'BURN 30S ON' : 'BURN OFF'}
              </button>
              <button
                type="button"
                onClick={handlePanicShred}
                className="poster-btn p-1.5 bg-poster-red text-white rounded-[8px_2px_8px_2px]"
                title="Panic Shred & End Chat"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
          {threadType === 'group' && (
            <button
              type="button"
              onClick={handleLeaveGroup}
              className="poster-btn p-1.5 bg-white hover:bg-poster-red hover:text-white rounded-[8px_2px_8px_2px]"
              title="Leave GC"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSafetyOpen(true)}
            className="poster-btn p-1.5 bg-white hover:bg-poster-ink hover:text-poster-yellow rounded-[8px_2px_8px_2px]"
            title="Report or Block"
          >
            <ShieldAlert className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
        <div className="text-center flex items-center justify-center gap-2 flex-wrap">
          <span className="inline-block bg-poster-cream border border-poster-ink px-3 py-1 rounded-full font-mono text-[10px] font-bold text-poster-ink/80">
            🔒 Ephemeral · AES-256-GCM Media · 24h auto-expire
          </span>
          <span className="inline-flex items-center gap-1 bg-poster-ink text-poster-yellow px-2.5 py-1 rounded-full font-mono text-[10px] font-bold">
            <Zap className="w-3 h-3" /> {cacheState}
          </span>
        </div>

        {messages.length === 0 && (
          <div className="paper-card p-6 rounded-[18px_6px_18px_6px] text-center max-w-sm mx-auto mt-6">
            <p className="font-bungee text-sm">BREAK THE ICE</p>
            <p className="text-xs text-poster-ink/75 mt-1">
              Say hi, share an encrypted photo/voice clip, or start a motion-gated video call.
            </p>
          </div>
        )}

        {messages.map((m) => {
          const mediaEnv = parseMediaMessageBody(m.body);
          return (
            <div
              key={m.id}
              className={`flex items-end gap-2 ${m.isMine ? 'justify-end' : 'justify-start'}`}
            >
              {!m.isMine && (
                <PersonaAvatar motif={m.senderMotif} color={m.senderColor} size="sm" />
              )}
              <div
                className={`max-w-[78%] border-2 border-poster-ink shadow-hard-sm px-3.5 py-2 ${
                  m.isMine
                    ? 'bg-poster-yellow rounded-bubble-me'
                    : 'bg-white rounded-bubble-peer'
                }`}
              >
                {!m.isMine && threadType === 'group' && (
                  <p className="font-mono text-[10px] font-bold text-poster-deepred mb-0.5">
                    {m.senderName} <span className="text-poster-ink/50">@{m.senderHandle}</span>
                  </p>
                )}
                {mediaEnv ? (
                  <EncryptedMediaCard envelope={mediaEnv} isMine={m.isMine} />
                ) : (
                  <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                )}
                <div className="flex items-center justify-end gap-1.5 mt-1 font-mono text-[9px] text-poster-ink/60">
                  {m.burnSeconds && (
                    <span className="text-poster-deepred font-bold">🔥 {m.burnSeconds}s</span>
                  )}
                  <span>
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="px-3 py-1.5 bg-poster-red text-white font-mono text-xs border-t-2 border-poster-ink">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="border-t-2 border-poster-ink bg-poster-cream p-2.5 sm:p-3 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleEncryptedFilePick}
          accept="image/*,audio/*,video/*,application/pdf,text/plain"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="poster-btn p-2.5 bg-white hover:bg-poster-yellow text-poster-ink rounded-[12px_4px_12px_4px]"
          title="Send AES-256-GCM encrypted media (up to 15 MB)"
        >
          <Paperclip className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          placeholder={uploading ? 'Encrypting & uploading...' : 'Say something kind or chaotic...'}
          className="poster-input flex-1 px-3.5 py-2.5 rounded-[12px_4px_12px_4px] text-sm"
        />
        <button
          type="submit"
          disabled={sending || uploading || !text.trim()}
          className="poster-btn px-4 py-2.5 bg-poster-red text-white font-bungee text-xs rounded-[12px_4px_12px_4px] flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">SEND</span>
        </button>
      </form>

      {threadType === 'direct' && direct?.peer && (
        <VideoCallModal
          isOpen={videoOpen}
          role="caller"
          onClose={() => setVideoOpen(false)}
          threadId={threadId}
          peerUserId={direct.peer.userId}
          peerName={direct.peer.displayName}
          myUserId={myUserId}
        />
      )}

      <SafetyModal
        isOpen={safetyOpen}
        onClose={() => setSafetyOpen(false)}
        targetType={threadType === 'group' ? 'group' : 'user'}
        targetId={threadType === 'group' ? threadId : direct?.peer?.userId ?? threadId}
        targetLabel={title}
        blockableUserId={threadType === 'direct' ? direct?.peer?.userId : undefined}
        onBlocked={() => {
          onChanged();
          onBack();
        }}
      />

      {membersOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-poster-ink/75 p-4">
          <div className="w-full max-w-md paper-surface border-2 border-poster-ink shadow-hard-xl rounded-[24px_8px_24px_8px] p-5 relative max-h-[82vh] flex flex-col">
            <button
              type="button"
              onClick={() => setMembersOpen(false)}
              className="poster-btn absolute top-3.5 right-3.5 p-1.5 bg-white hover:bg-poster-red hover:text-white rounded-[8px_2px_8px_2px]"
              aria-label="Close members list"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 border-b-2 border-poster-ink pb-3 mb-3 pr-8">
              <Users className="w-5 h-5 text-poster-deepred" />
              <div>
                <p className="font-mono text-[10px] font-bold uppercase text-poster-deepred">
                  Anonymous Roster
                </p>
                <h3 className="font-bungee text-base truncate">{title}</h3>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {membersLoading ? (
                <p className="font-mono text-xs text-poster-ink/70 py-6 text-center">
                  Loading members...
                </p>
              ) : members.length === 0 ? (
                <p className="font-mono text-xs text-poster-ink/70 py-6 text-center">
                  No members found.
                </p>
              ) : (
                members.map((m) => (
                  <div
                    key={m.userId}
                    className="paper-card p-2.5 rounded-[12px_4px_12px_4px] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PersonaAvatar
                        motif={m.avatarMotif}
                        color={m.avatarColor}
                        size="sm"
                        online={m.isOnline}
                      />
                      <div className="min-w-0">
                        <p className="font-bungee text-xs truncate">
                          {m.displayName}
                          {m.role === 'owner' && (
                            <span className="ml-1.5 bg-poster-yellow border border-poster-ink px-1 py-0.5 font-mono text-[9px] rounded-sm">
                              HOST
                            </span>
                          )}
                        </p>
                        <p className="font-mono text-[10px] text-poster-deepred truncate">
                          @{m.handle} · {m.moodTag}
                        </p>
                      </div>
                    </div>
                    {onStartDirect && (
                      <button
                        type="button"
                        onClick={() => {
                          setMembersOpen(false);
                          onStartDirect(m.userId);
                        }}
                        className="poster-btn px-2.5 py-1 bg-poster-yellow font-bungee text-[10px] rounded-[8px_2px_8px_2px] shrink-0"
                      >
                        WAVE
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
