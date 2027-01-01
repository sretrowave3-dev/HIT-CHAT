/**
 * In-memory cache for GC leaderboard snapshots and group membership checks.
 * Cuts repeated database reads on fast polling & public leaderboard previews.
 */

interface TimedEntry<T> {
  value: T;
  expiresAt: number;
}

const LEADERBOARD_TTL_MS = 15 * 1000;
const MEMBERSHIP_TTL_MS = 60 * 1000;

export class GroupMemoryCache {
  private leaderboards = new Map<string, TimedEntry<unknown>>();
  private memberships = new Map<string, TimedEntry<boolean>>();
  public hits = 0;
  public misses = 0;

  getLeaderboard<T>(period: string): T | null {
    const entry = this.leaderboards.get(period);
    if (!entry || entry.expiresAt < Date.now()) {
      this.leaderboards.delete(period);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.value as T;
  }

  setLeaderboard<T>(period: string, data: T): void {
    this.leaderboards.set(period, {
      value: data,
      expiresAt: Date.now() + LEADERBOARD_TTL_MS,
    });
  }

  invalidateLeaderboards(): void {
    this.leaderboards.clear();
  }

  getMembership(groupId: string, userId: string): boolean | null {
    const k = `${groupId}:${userId}`;
    const entry = this.memberships.get(k);
    if (!entry || entry.expiresAt < Date.now()) {
      this.memberships.delete(k);
      return null;
    }
    return entry.value;
  }

  setMembership(groupId: string, userId: string, isMember: boolean): void {
    this.memberships.set(`${groupId}:${userId}`, {
      value: isMember,
      expiresAt: Date.now() + MEMBERSHIP_TTL_MS,
    });
  }

  invalidateMembership(groupId: string, userId: string): void {
    this.memberships.delete(`${groupId}:${userId}`);
  }

  clear(): void {
    this.leaderboards.clear();
    this.memberships.clear();
    this.hits = 0;
    this.misses = 0;
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      leaderboards: this.leaderboards.size,
      memberships: this.memberships.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total === 0 ? 0 : Math.round((this.hits / total) * 1000) / 10,
    };
  }
}
