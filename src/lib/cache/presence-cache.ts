/**
 * Ultra-fast in-memory presence, typing indicator, and WebRTC signaling buffer.
 * Zero DB round-trips for high-frequency heartbeats, typing flags, or call signals.
 */

export interface PresenceEntry {
  userId: string;
  lastSeenAt: number;
  activeThreadId: string | null;
}

export interface TypingEntry {
  userId: string;
  handle: string;
  expiresAt: number;
}

export interface RtcSignalItem {
  id: string;
  fromUserId: string;
  toUserId: string;
  threadId: string;
  type: 'offer' | 'answer' | 'ice' | 'activity' | 'hangup' | 'ring';
  payload: unknown;
  createdAt: number;
}

const ONLINE_TTL_MS = 90 * 1000;
const TYPING_TTL_MS = 4 * 1000;
const SIGNAL_TTL_MS = 30 * 1000;
const MAX_SIGNALS_PER_USER = 64;

export class PresenceMemoryCache {
  private presence = new Map<string, PresenceEntry>();
  private typing = new Map<string, Map<string, TypingEntry>>();
  private rtcInbox = new Map<string, RtcSignalItem[]>();

  touch(userId: string, activeThreadId: string | null = null): void {
    this.presence.set(userId, {
      userId,
      lastSeenAt: Date.now(),
      activeThreadId,
    });
  }

  isOnline(userId: string): boolean {
    const entry = this.presence.get(userId);
    if (!entry) return false;
    if (Date.now() - entry.lastSeenAt > ONLINE_TTL_MS) {
      this.presence.delete(userId);
      return false;
    }
    return true;
  }

  setTyping(threadId: string, userId: string, handle: string, active: boolean): void {
    let map = this.typing.get(threadId);
    if (!map) {
      map = new Map();
      this.typing.set(threadId, map);
    }
    if (!active) {
      map.delete(userId);
      return;
    }
    map.set(userId, { userId, handle, expiresAt: Date.now() + TYPING_TTL_MS });
  }

  getTyping(threadId: string, excludeUserId?: string): string[] {
    const map = this.typing.get(threadId);
    if (!map) return [];
    const now = Date.now();
    const active: string[] = [];
    for (const [uid, entry] of map.entries()) {
      if (entry.expiresAt < now) {
        map.delete(uid);
        continue;
      }
      if (uid !== excludeUserId) active.push(entry.handle);
    }
    return active;
  }

  pushSignal(signal: RtcSignalItem): void {
    const list = this.rtcInbox.get(signal.toUserId) ?? [];
    const now = Date.now();
    const fresh = list.filter((item) => now - item.createdAt < SIGNAL_TTL_MS);
    fresh.push(signal);
    this.rtcInbox.set(
      signal.toUserId,
      fresh.slice(-MAX_SIGNALS_PER_USER)
    );
  }

  drainSignals(userId: string, threadId?: string): RtcSignalItem[] {
    const list = this.rtcInbox.get(userId);
    if (!list || list.length === 0) return [];
    const now = Date.now();
    const matched: RtcSignalItem[] = [];
    const remaining: RtcSignalItem[] = [];

    for (const item of list) {
      if (now - item.createdAt >= SIGNAL_TTL_MS) continue;
      if (!threadId || item.threadId === threadId) {
        matched.push(item);
      } else {
        remaining.push(item);
      }
    }

    if (remaining.length > 0) {
      this.rtcInbox.set(userId, remaining);
    } else {
      this.rtcInbox.delete(userId);
    }
    return matched;
  }

  sweep(): void {
    const now = Date.now();
    for (const [uid, entry] of this.presence.entries()) {
      if (now - entry.lastSeenAt > ONLINE_TTL_MS) this.presence.delete(uid);
    }
    for (const [tid, map] of this.typing.entries()) {
      for (const [uid, entry] of map.entries()) {
        if (entry.expiresAt < now) map.delete(uid);
      }
      if (map.size === 0) this.typing.delete(tid);
    }
    for (const [uid, list] of this.rtcInbox.entries()) {
      const fresh = list.filter((s) => now - s.createdAt < SIGNAL_TTL_MS);
      if (fresh.length === 0) this.rtcInbox.delete(uid);
      else this.rtcInbox.set(uid, fresh);
    }
  }

  clear(): void {
    this.presence.clear();
    this.typing.clear();
    this.rtcInbox.clear();
  }

  stats() {
    this.sweep();
    let queuedSignals = 0;
    for (const list of this.rtcInbox.values()) queuedSignals += list.length;
    return {
      onlineUsers: this.presence.size,
      activeTypingThreads: this.typing.size,
      queuedSignals,
    };
  }
}
