import { describe, expect, it } from 'vitest';
import {
  buildCoarseLocationFromCoords,
  extractCoarseLocationFromHeaders,
  hashCoarseCell,
} from '@/lib/geo';
import {
  canonicalUserPair,
  generateAnonymousHandle,
  generateInviteCode,
  sanitizePlainText,
  utcDayKey,
} from '@/lib/security';
import {
  createGroupSchema,
  sendMessageSchema,
  updateProfileSchema,
} from '@/lib/validators';

describe('Meetiour privacy & coarse geo invariants', () => {
  it('rounds coordinates into coarse ~11km cells and produces identical hashes nearby', () => {
    const a = buildCoarseLocationFromCoords(22.5726, 88.3639, 'Kolkata');
    const b = buildCoarseLocationFromCoords(22.5612, 88.3701, 'Kolkata');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a!.coarseCellHash).toBe(b!.coarseCellHash);
    expect(a!.coarseCellHash).not.toContain('22.5726');
    expect(a!.coarseCellHash).not.toContain('88.3639');
  });

  it('rejects invalid coordinates', () => {
    expect(buildCoarseLocationFromCoords(999, 0)).toBeNull();
    expect(buildCoarseLocationFromCoords(0, -200)).toBeNull();
  });

  it('extracts coarse location from Vercel IP geo headers without leaking IP', () => {
    const hdrs = new Headers({
      'x-vercel-ip-city': 'Bengaluru',
      'x-vercel-ip-country-region': 'KA',
      'x-vercel-ip-country': 'IN',
      'x-forwarded-for': '123.45.67.89',
    });
    const res = extractCoarseLocationFromHeaders(hdrs);
    expect(res).not.toBeNull();
    expect(res!.coarseLabel).toBe('Bengaluru, KA');
    expect(res!.coarseCellHash).not.toContain('123.45.67.89');
  });

  it('normalizes cell hashes consistently', () => {
    expect(hashCoarseCell('City:Mumbai')).toBe(hashCoarseCell('  city:mumbai '));
  });
});

describe('Meetiour security helpers', () => {
  it('canonicalizes direct thread user pairs symmetrically', () => {
    expect(canonicalUserPair('u_z', 'u_a')).toEqual(['u_a', 'u_z']);
    expect(canonicalUserPair('u_a', 'u_z')).toEqual(['u_a', 'u_z']);
  });

  it('generates clean anonymous handles and readable invite codes', () => {
    const handle = generateAnonymousHandle();
    expect(handle).toMatch(/^[a-z0-9_]+$/);

    const code = generateInviteCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('strips ASCII control chars and caps length', () => {
    expect(sanitizePlainText('  hello\u0000\u0007world  ', 100)).toBe('helloworld');
    expect(sanitizePlainText('abcdef', 3)).toBe('abc');
  });

  it('produces YYYY-MM-DD UTC day keys', () => {
    expect(utcDayKey(new Date('2026-12-30T23:59:59Z'))).toBe('2026-12-30');
  });
});

describe('Meetiour Zod validators', () => {
  it('accepts valid anonymous profile handles and rejects invalid chars', () => {
    expect(
      updateProfileSchema.safeParse({
        handle: 'midnight_chai',
        displayName: 'Midnight Chai',
        avatarMotif: 'chai',
        avatarColor: '#F2A33A',
        moodTag: 'Late Night Talk',
        bio: 'Hi!',
      }).success
    ).toBe(true);

    expect(
      updateProfileSchema.safeParse({
        handle: 'Bad Handle!',
        displayName: 'Nope',
        avatarMotif: 'chai',
        avatarColor: '#F2A33A',
        moodTag: 'Late Night Talk',
      }).success
    ).toBe(false);
  });

  it('validates group chat creation and message length limits', () => {
    expect(
      createGroupSchema.safeParse({
        name: '2AM Overthinkers',
        description: 'Kind strangers only',
        topicTag: 'Overthinkers',
        coverMotif: 'moon',
        coverColor: '#2457E0',
        isPublic: true,
      }).success
    ).toBe(true);

    expect(
      sendMessageSchema.safeParse({
        threadType: 'direct',
        threadId: 'dm_123',
        body: 'a'.repeat(1001),
      }).success
    ).toBe(false);
  });
});

import {
  createDevSessionToken,
  createOwnerGateToken,
  isLocalDevAuthEnabled,
  isOwnerGateActive,
  verifyDevSessionToken,
  verifyOwnerGateToken,
  verifyOwnerPassword,
} from '@/lib/owner-gate';

describe('Meetiour owner construction gate & local dev auth', () => {
  it('activates only when OWNER_ACCESS_PASSWORD is set and verifies constant-time password & tokens', () => {
    const prev = process.env.OWNER_ACCESS_PASSWORD;
    delete process.env.OWNER_ACCESS_PASSWORD;
    expect(isOwnerGateActive()).toBe(false);

    process.env.OWNER_ACCESS_PASSWORD = 'super-secret-builder-key';
    expect(isOwnerGateActive()).toBe(true);
    expect(verifyOwnerPassword('super-secret-builder-key')).toBe(true);
    expect(verifyOwnerPassword('wrong-key')).toBe(false);
    expect(verifyOwnerPassword('')).toBe(false);

    const token = createOwnerGateToken();
    expect(verifyOwnerGateToken(token)).toBe(true);
    expect(verifyOwnerGateToken(`${token}tampered`)).toBe(false);
    expect(verifyOwnerGateToken('invalid')).toBe(false);

    const devToken = createDevSessionToken('dev_parivx');
    expect(verifyDevSessionToken(devToken)).toBe('dev_parivx');
    expect(verifyDevSessionToken(`${devToken}x`)).toBeNull();

    const prevMode = process.env.DISABLE_GOOGLE_AUTH;
    delete process.env.DISABLE_GOOGLE_AUTH;
    expect(isLocalDevAuthEnabled()).toBe(false);
    process.env.DISABLE_GOOGLE_AUTH = 'true';
    expect(isLocalDevAuthEnabled()).toBe(true);

    if (prevMode === undefined) delete process.env.DISABLE_GOOGLE_AUTH;
    else process.env.DISABLE_GOOGLE_AUTH = prevMode;

    if (prev === undefined) {
      delete process.env.OWNER_ACCESS_PASSWORD;
    } else {
      process.env.OWNER_ACCESS_PASSWORD = prev;
    }
  });
});

