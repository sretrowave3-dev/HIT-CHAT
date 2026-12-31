import { describe, expect, it } from 'vitest';
import {
  calculateProfileCompleteness,
  computeCheckinPoints,
  computeMatchScore,
  computeRewardTier,
  isWithinPunctualSlot,
  localDayKeyForOffset,
  nextRewardTier,
  normalizeOrganization,
  previousDayKey,
} from '@/lib/matching';

describe('Meetiour campus/office matching algorithm', () => {
  it('normalizes company/campus names consistently', () => {
    expect(normalizeOrganization('XYZ Corp.')).toBe('xyz corp');
    expect(normalizeOrganization('  xyz   CORP ')).toBe('xyz corp');
  });

  it('strongly prioritizes same office + shared interests + same punctual slot', () => {
    const me = {
      userId: 'u1',
      organization: 'XYZ Corp',
      organizationKey: 'xyz corp',
      orgType: 'office',
      department: 'Engineering',
      interests: ['Coding & Tech', 'Chai & Coffee', 'Gaming'],
      chatStyle: 'daily_checkin',
      preferredSlot: 'evening_unwind',
      coarseCellHash: 'cell_a',
      locationOptIn: true,
      isOnline: true,
    };

    const coworker = {
      userId: 'u2',
      organization: 'XYZ Corp.',
      organizationKey: 'xyz corp',
      orgType: 'office',
      department: 'Engineering',
      interests: ['Coding & Tech', 'Chai & Coffee'],
      chatStyle: 'daily_checkin',
      preferredSlot: 'evening_unwind',
      coarseCellHash: 'cell_a',
      locationOptIn: true,
      isOnline: true,
    };

    const stranger = {
      userId: 'u3',
      organization: 'Other Inc',
      organizationKey: 'other inc',
      orgType: 'office',
      department: 'Sales',
      interests: ['Coding & Tech'],
      chatStyle: 'banter',
      preferredSlot: 'late_night',
      coarseCellHash: 'cell_b',
      locationOptIn: true,
      isOnline: false,
    };

    const coworkerScore = computeMatchScore(me, coworker);
    const strangerScore = computeMatchScore(me, stranger);

    expect(coworkerScore.sameOrg).toBe(true);
    expect(coworkerScore.score).toBeGreaterThan(strangerScore.score + 80);
    expect(coworkerScore.reasons.some((r) => r.includes('Same office'))).toBe(true);
    expect(coworkerScore.reasons.some((r) => r.includes('Evening Unwind'))).toBe(true);
  });

  it('flags missing organization prominently in profile completeness', () => {
    const incomplete = calculateProfileCompleteness({
      organization: '',
      department: '',
      interests: ['Gaming'],
      preferredSlot: 'evening_unwind',
      chatStyle: 'daily_checkin',
    });
    expect(incomplete.isComplete).toBe(false);
    expect(incomplete.missing).toContain('Company / Office / Campus');

    const complete = calculateProfileCompleteness({
      organization: 'XYZ Corp',
      department: 'Product',
      interests: ['Gaming', 'Chai & Coffee'],
      preferredSlot: 'evening_unwind',
      chatStyle: 'daily_checkin',
    });
    expect(complete.percent).toBe(100);
    expect(complete.isComplete).toBe(true);
  });
});

describe('Meetiour punctual streak & reward tiers', () => {
  it('detects IST punctual chat slot accurately', () => {
    // 12:30 UTC = 18:00 IST (inside evening_unwind 17:00 - 19:00)
    const inSlot = new Date('2026-12-30T12:30:00Z');
    const outSlot = new Date('2026-12-30T05:00:00Z'); // 10:30 IST

    expect(isWithinPunctualSlot(inSlot, 'evening_unwind', 330)).toBe(true);
    expect(isWithinPunctualSlot(outSlot, 'evening_unwind', 330)).toBe(false);
  });

  it('computes local day key and previous day correctly', () => {
    const d = new Date('2026-12-30T20:00:00Z'); // 2026-12-31 01:30 IST
    expect(localDayKeyForOffset(d, 330)).toBe('2026-12-31');
    expect(previousDayKey('2026-12-31')).toBe('2026-12-30');
  });

  it('awards bigger bonuses for punctual check-ins and unlocks escalating tiers', () => {
    const normal = computeCheckinPoints(3, false);
    const punctual = computeCheckinPoints(3, true);
    expect(punctual).toBe(normal + 20);

    expect(computeRewardTier(0, 0).id).toBe('spark');
    expect(computeRewardTier(60, 1).id).toBe('daily_chai');
    expect(computeRewardTier(10, 7).id).toBe('golden_hour');
    expect(computeRewardTier(400, 14).id).toBe('legends');
    expect(computeRewardTier(850, 30).id).toBe('soul_sync');
    expect(nextRewardTier(10, 1)?.id).toBe('daily_chai');
    expect(nextRewardTier(900, 35)).toBeNull();
  });
});
