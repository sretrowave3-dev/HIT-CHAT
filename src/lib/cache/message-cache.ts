/**
 * Hot in-memory LRU ring-buffer cache for chat messages.
 * Keeps the newest messages per thread directly in RAM for sub-millisecond reads
 * and minimal ping/delay while chatting on the self-hosted laptop server.
 */

export interface CachedMessage {
  id: string;
  threadType: 'group' | 'direct';
  threadId: string;
  senderId: string;
  senderHandle: string;
  senderName: string;
  senderMotif: string;
  senderColor: string;
  body: string;
  burnSeconds: number | null;
  expiresAt: string;
  readByOtherAt: string | null;
  createdAt: string;
}

interface ThreadBucket {
  messages: CachedMessage[];
  populatedAt: number;
  lastAccessAt: number;
}

const MAX_THREADS = 250;
const MAX_MESSAGES_PER_THREAD = 200;
const THREAD_TTL_MS = 10 * 60 * 1000; // 10 min hot TTL

export class MessageMemoryCache {
  private buckets = new Map<string, ThreadBucket>();
  public hits = 0;
  public misses = 0;

  private key(threadType: 'group' | 'direct', threadId: string): string {
    return `${threadType}:${threadId}`;
  }

  getThread(threadType: 'group' | 'direct', threadId: string): CachedMessage[] | null {
    const k = this.key(threadType, threadId);
    const bucket = this.buckets.get(k);
    if (!bucket) {
      this.misses++;
      return null;
    }

    const now = Date.now();
    if (now - bucket.populatedAt > THREAD_TTL_MS) {
      this.buckets.delete(k);
      this.misses++;
      return null;
    }

    // Evict expired ephemeral messages on read
    bucket.messages = bucket.messages.filter((m) => Date.parse(m.expiresAt) > now);
    bucket.lastAccessAt = now;
    // Move to end for LRU ordering
    this.buckets.delete(k);
    this.buckets.set(k, bucket);
    this.hits++;
    return bucket.messages;
  }

  setThread(threadType: 'group' | 'direct', threadId: string, messages: CachedMessage[]): void {
    const k = this.key(threadType, threadId);
    const now = Date.now();
    this.evictIfNeeded();
    this.buckets.set(k, {
      messages: messages.slice(-MAX_MESSAGES_PER_THREAD),
      populatedAt: now,
      lastAccessAt: now,
    });
  }

  append(message: CachedMessage): void {
    const k = this.key(message.threadType, message.threadId);
    const bucket = this.buckets.get(k);
    const now = Date.now();
    if (!bucket) {
      return; // Only append to warm buckets so we never serve partial histories
    }
    if (!bucket.messages.some((m) => m.id === message.id)) {
      bucket.messages.push(message);
      if (bucket.messages.length > MAX_MESSAGES_PER_THREAD) {
        bucket.messages = bucket.messages.slice(-MAX_MESSAGES_PER_THREAD);
      }
    }
    bucket.lastAccessAt = now;
  }

  invalidate(threadType: 'group' | 'direct', threadId: string): void {
    this.buckets.delete(this.key(threadType, threadId));
  }

  clear(): void {
    this.buckets.clear();
    this.hits = 0;
    this.misses = 0;
  }

  stats() {
    let totalMessages = 0;
    for (const bucket of this.buckets.values()) {
      totalMessages += bucket.messages.length;
    }
    const total = this.hits + this.misses;
    return {
      threads: this.buckets.size,
      messages: totalMessages,
      hits: this.hits,
      misses: this.misses,
      hitRate: total === 0 ? 0 : Math.round((this.hits / total) * 1000) / 10,
    };
  }

  private evictIfNeeded(): void {
    if (this.buckets.size < MAX_THREADS) return;
    const oldestKey = this.buckets.keys().next().value;
    if (oldestKey) this.buckets.delete(oldestKey);
  }
}
