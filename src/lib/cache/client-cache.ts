/**
 * Browser-side dual-layer hot cache (RAM Map + sessionStorage snapshot).
 * Makes switching between chats render in ~0ms before the network round-trip completes,
 * keeping ping feel invisible even on slow connections or potato PCs.
 */

const PREFIX = 'meetiour_cache_v1:';
const MAX_SNAPSHOT_BYTES = 180_000;

class BrowserChatCache {
  private memory = new Map<string, { value: unknown; updatedAt: number }>();

  get<T>(key: string, maxAgeMs = 10 * 60 * 1000): T | null {
    const mem = this.memory.get(key);
    const now = Date.now();
    if (mem && now - mem.updatedAt <= maxAgeMs) {
      return mem.value as T;
    }

    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(`${PREFIX}${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { value: T; updatedAt: number };
      if (now - parsed.updatedAt > maxAgeMs) {
        window.sessionStorage.removeItem(`${PREFIX}${key}`);
        return null;
      }
      this.memory.set(key, parsed);
      return parsed.value;
    } catch {
      return null;
    }
  }

  set<T>(key: string, value: T): void {
    const record = { value, updatedAt: Date.now() };
    this.memory.set(key, record);

    if (typeof window === 'undefined') return;
    try {
      const serialized = JSON.stringify(record);
      if (serialized.length <= MAX_SNAPSHOT_BYTES) {
        window.sessionStorage.setItem(`${PREFIX}${key}`, serialized);
      }
    } catch {
      // Quota full on low-end device — RAM layer still stays hot
    }
  }

  remove(key: string): void {
    this.memory.delete(key);
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.removeItem(`${PREFIX}${key}`);
    } catch {
      // Ignore storage errors
    }
  }

  shredAll(): void {
    this.memory.clear();
    if (typeof window === 'undefined') return;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(PREFIX)) toRemove.push(k);
      }
      for (const k of toRemove) window.sessionStorage.removeItem(k);
    } catch {
      // Ignore
    }
  }
}

export const clientChatCache = new BrowserChatCache();
