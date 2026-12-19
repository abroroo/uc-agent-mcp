import { describe, expect, it } from 'vitest';
import { UcPlatform } from '../src/uc/platform.js';
import { createSeedData } from '../src/uc/seed.js';
import { NOW } from './helpers.js';

const platformAt = (now: Date) => new UcPlatform(createSeedData(NOW), () => now);

describe('resolveCallTarget', () => {
  const platform = platformAt(NOW);

  it.each(['u_kim', '1002', '+1 202-555-0102', '202-555-0102', '0012025550102'])(
    'resolves %s to Kim, so do-not-disturb still applies',
    (to) => {
      expect(platform.resolveCallTarget(to)).toMatchObject({
        kind: 'internal',
        person: { id: 'u_kim' },
        presence: { status: 'do_not_disturb' },
      });
    },
  );

  it('treats an unknown phone number as external', () => {
    expect(platform.resolveCallTarget('+1 (202) 555-0142')).toEqual({
      kind: 'external',
      number: '+12025550142',
    });
  });

  it.each(['Kim', '9999', '', 'drop table'])('rejects %j', (to) => {
    expect(platform.resolveCallTarget(to)).toBeUndefined();
  });
});

it('presence goes back to available when do-not-disturb ends', () => {
  const end = new Date('2026-12-16T15:00:00+09:00');
  expect(platformAt(new Date(end.getTime() - 1)).getPresence('u_kim').status).toBe(
    'do_not_disturb',
  );
  expect(platformAt(end).getPresence('u_kim').status).toBe('available');
});
