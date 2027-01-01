/**
 * Bounded TTL memory cache for user public personas and block sets.
 * Prevents repeated profile lookups on every message poll or group render.
 */

export interface CachedProfileSummary {
  userId: string;
  handle: string;
  displayName: string;
  avatarMotif: string;
  avatarColor: string;
  cachedAt: number;
}

const MAX_PROFILES = 1000;
const PROFILE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export class ProfileMemoryCache {
  private profiles = new Map<string, CachedProfileSummary>();
  private blocks = new Map<string, { ids: Set<string>; cachedAt: number }>();
  public hits = 0;
  public misses = 0;

  getProfile(userId: string): CachedProfileSummary | null {
    const entry = this.profiles.get(userId);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (Date.now() - entry.cachedAt > PROFILE_TTL_MS) {
      this.profiles.delete(userId);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry;
  }

  setProfile(profile: Omit<CachedProfileSummary, 'cachedAt'>): void {
    if (this.profiles.size >= MAX_PROFILES && !this.profiles.has(profile.userId)) {
      const oldest = this.profiles.keys().next().value;
      if (oldest) this.profiles.delete(oldest);
    }
    this.profiles.set(profile.userId, { ...profile, cachedAt: Date.now() });
  }

  invalidateProfile(userId: string): void {
    this.profiles.delete(userId);
  }

  getBlocks(userId: string): Set<string> | null {
    const entry = this.blocks.get(userId);
    if (!entry) return null;
    if (Date.now() - entry.cachedAt > 60 * 1000) {
      this.blocks.delete(userId);
      return null;
    }
    return entry.ids;
  }

  setBlocks(userId: string, ids: Set<string>): void {
    this.blocks.set(userId, { ids: new Set(ids), cachedAt: Date.now() });
  }

  invalidateBlocks(userIdA: string, userIdB?: string): void {
    this.blocks.delete(userIdA);
    if (userIdB) this.blocks.delete(userIdB);
  }

  clear(): void {
    this.profiles.clear();
    this.blocks.clear();
    this.hits = 0;
    this.misses = 0;
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      profiles: this.profiles.size,
      blockSets: this.blocks.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total === 0 ? 0 : Math.round((this.hits / total) * 1000) / 10,
    };
  }
}
