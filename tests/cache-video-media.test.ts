import { describe, expect, it } from 'vitest';
import { MessageMemoryCache } from '@/lib/cache/message-cache';
import { PresenceMemoryCache } from '@/lib/cache/presence-cache';
import { ProfileMemoryCache } from '@/lib/cache/profile-cache';
import { GroupMemoryCache } from '@/lib/cache/group-cache';
import {
  computeAudioRms,
  computeMotionDelta,
  shouldTransmitFullVideo,
} from '@/lib/video/activity-gate';
import {
  decryptMediaBytes,
  encodeMediaMessageBody,
  encryptMediaBytes,
  parseMediaMessageBody,
} from '@/lib/crypto/media-e2ee';

describe('Multi-tier RAM cache memory modules', () => {
  it('caches thread messages, hits on repeat read, appends, and invalidates', () => {
    const cache = new MessageMemoryCache();
    expect(cache.getThread('direct', 'dm_1')).toBeNull();

    const future = new Date(Date.now() + 60_000).toISOString();
    cache.setThread('direct', 'dm_1', [
      {
        id: 'm1',
        threadType: 'direct',
        threadId: 'dm_1',
        senderId: 'u1',
        senderHandle: 'alice',
        senderName: 'Alice',
        senderMotif: 'lotus',
        senderColor: '#F7D63C',
        body: 'hi',
        burnSeconds: null,
        expiresAt: future,
        readByOtherAt: null,
        createdAt: new Date().toISOString(),
      },
    ]);

    expect(cache.getThread('direct', 'dm_1')?.length).toBe(1);
    cache.append({
      id: 'm2',
      threadType: 'direct',
      threadId: 'dm_1',
      senderId: 'u2',
      senderHandle: 'bob',
      senderName: 'Bob',
      senderMotif: 'chai',
      senderColor: '#F2A33A',
      body: 'hey',
      burnSeconds: null,
      expiresAt: future,
      readByOtherAt: null,
      createdAt: new Date().toISOString(),
    });
    expect(cache.getThread('direct', 'dm_1')?.length).toBe(2);
    expect(cache.stats().hits).toBe(2);

    cache.invalidate('direct', 'dm_1');
    expect(cache.getThread('direct', 'dm_1')).toBeNull();
  });

  it('tracks presence, typing, and drains WebRTC signaling queue', () => {
    const p = new PresenceMemoryCache();
    p.touch('u1', 'dm_1');
    expect(p.isOnline('u1')).toBe(true);

    p.setTyping('dm_1', 'u1', 'alice', true);
    expect(p.getTyping('dm_1', 'u2')).toEqual(['alice']);
    expect(p.getTyping('dm_1', 'u1')).toEqual([]);

    p.pushSignal({
      id: 's1',
      fromUserId: 'u1',
      toUserId: 'u2',
      threadId: 'dm_1',
      type: 'activity',
      payload: { videoActive: true },
      createdAt: Date.now(),
    });
    const drained = p.drainSignals('u2', 'dm_1');
    expect(drained.length).toBe(1);
    expect(p.drainSignals('u2', 'dm_1').length).toBe(0);
  });

  it('caches profiles, block sets, leaderboards, and memberships', () => {
    const prof = new ProfileMemoryCache();
    prof.setProfile({
      userId: 'u1',
      handle: 'alice',
      displayName: 'Alice',
      avatarMotif: 'lotus',
      avatarColor: '#F7D63C',
    });
    expect(prof.getProfile('u1')?.handle).toBe('alice');

    const grp = new GroupMemoryCache();
    grp.setLeaderboard('weekly', [{ id: 'g1' }]);
    expect(grp.getLeaderboard<{ id: string }[]>('weekly')?.[0]?.id).toBe('g1');
    grp.setMembership('g1', 'u1', true);
    expect(grp.getMembership('g1', 'u1')).toBe(true);
  });
});

describe('Activity/motion-gated P2P video call engine', () => {
  it('computes zero motion delta for identical frames and high delta for movement', () => {
    const a = new Uint8ClampedArray(64 * 48 * 4).fill(50);
    const b = new Uint8ClampedArray(64 * 48 * 4).fill(50);
    const c = new Uint8ClampedArray(64 * 48 * 4).fill(180);

    expect(computeMotionDelta(a, b)).toBe(0);
    expect(computeMotionDelta(a, c)).toBeGreaterThan(100);
  });

  it('computes audio RMS near zero for silence and positive for speech', () => {
    const silence = new Uint8Array(128).fill(128);
    const loud = new Uint8Array(128).map((_, i) => (i % 2 === 0 ? 220 : 36));
    expect(computeAudioRms(silence)).toBe(0);
    expect(computeAudioRms(loud)).toBeGreaterThan(0.5);
  });

  it('only sends full video when both ends are active or within hold window', () => {
    const now = 10_000;
    expect(
      shouldTransmitFullVideo({
        gateEnabled: true,
        localActive: true,
        remoteActive: false,
        lastBothActiveAt: 1_000,
        now,
        holdMs: 2500,
      })
    ).toBe(false);

    expect(
      shouldTransmitFullVideo({
        gateEnabled: true,
        localActive: true,
        remoteActive: true,
        lastBothActiveAt: now,
        now,
        holdMs: 2500,
      })
    ).toBe(true);

    expect(
      shouldTransmitFullVideo({
        gateEnabled: true,
        localActive: false,
        remoteActive: false,
        lastBothActiveAt: 8_500,
        now,
        holdMs: 2500,
      })
    ).toBe(true);
  });
});

describe('AES-256-GCM encrypted media sharing', () => {
  it('encrypts, round-trips, verifies SHA-256, and rejects tampered ciphertext', async () => {
    const plain = new TextEncoder().encode('super secret laptop photo bytes!').buffer;
    const encrypted = await encryptMediaBytes(plain);

    expect(new Uint8Array(encrypted.ciphertext)).not.toEqual(new Uint8Array(plain));

    const decrypted = await decryptMediaBytes({
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      key: encrypted.key,
      expectedSha256: encrypted.sha256,
    });
    expect(new TextDecoder().decode(decrypted)).toBe('super secret laptop photo bytes!');

    const tampered = new Uint8Array(encrypted.ciphertext.slice(0));
    tampered[0] ^= 0xff;
    await expect(
      decryptMediaBytes({
        ciphertext: tampered.buffer,
        iv: encrypted.iv,
        key: encrypted.key,
        expectedSha256: encrypted.sha256,
      })
    ).rejects.toThrow();

    const encoded = encodeMediaMessageBody({
      id: 'enc_0123456789abcdef01234567',
      name: 'note.txt',
      mimeType: 'text/plain',
      sizeBytes: 32,
      iv: encrypted.iv,
      key: encrypted.key,
      sha256: encrypted.sha256,
    });
    expect(parseMediaMessageBody(encoded)?.name).toBe('note.txt');
  });
});
