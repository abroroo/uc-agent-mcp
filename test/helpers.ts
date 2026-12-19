import type { PolicyContext } from '../src/policy/types.js';
import { createSeedData } from '../src/uc/seed.js';
import type { CallTarget, Person, Presence } from '../src/uc/types.js';

/** Wednesday 14:10 in Seoul. */
export const NOW = new Date('2026-12-16T14:10:00+09:00');

export const seoul = (dateTime: string) => new Date(`${dateTime}+09:00`);

export function person(id: string): Person {
  const found = createSeedData(NOW).people.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`No seed person ${id}`);
  return found;
}

export function context(overrides: Partial<PolicyContext> = {}): PolicyContext {
  return {
    caller: person('u_alex'),
    now: NOW,
    messagesPerMinute: 3,
    recentMessageTimes: [],
    ...overrides,
  };
}

export function internal(id: string, presence: Presence = { status: 'available' }): CallTarget {
  return { kind: 'internal', person: person(id), presence };
}

export const external: CallTarget = { kind: 'external', number: '+12025550142' };
