import { GroupMemoryCache } from './group-cache';
import { MessageMemoryCache } from './message-cache';
import { PresenceMemoryCache } from './presence-cache';
import { ProfileMemoryCache } from './profile-cache';

/**
 * Global server-side RAM cache singleton (survives Next.js dev HMR & Fluid Compute reuse).
 * Eliminates unnecessary DB round-trips for low-ping chatting on a self-hosted laptop.
 */
interface GlobalCacheBag {
  messageCache: MessageMemoryCache;
  presenceCache: PresenceMemoryCache;
  profileCache: ProfileMemoryCache;
  groupCache: GroupMemoryCache;
}

const g = globalThis as typeof globalThis & { __meetiourCaches?: GlobalCacheBag };

if (!g.__meetiourCaches) {
  g.__meetiourCaches = {
    messageCache: new MessageMemoryCache(),
    presenceCache: new PresenceMemoryCache(),
    profileCache: new ProfileMemoryCache(),
    groupCache: new GroupMemoryCache(),
  };
}

export const messageCache = g.__meetiourCaches.messageCache;
export const presenceCache = g.__meetiourCaches.presenceCache;
export const profileCache = g.__meetiourCaches.profileCache;
export const groupCache = g.__meetiourCaches.groupCache;

export function getAllCacheStats() {
  return {
    messages: messageCache.stats(),
    presence: presenceCache.stats(),
    profiles: profileCache.stats(),
    groups: groupCache.stats(),
    nodeMemoryMB:
      typeof process !== 'undefined' && process.memoryUsage
        ? Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10
        : 0,
  };
}

export function shredAllServerCaches(): void {
  messageCache.clear();
  presenceCache.clear();
  profileCache.clear();
  groupCache.clear();
}
