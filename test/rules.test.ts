import { describe, expect, it } from 'vitest';
import { evaluatePolicy } from '../src/policy/engine.js';
import {
  calleeNotInDoNotDisturb,
  callerWithinWorkingHours,
  externalCallConfirmed,
  messageRateLimit,
  ownCallHistoryOnly,
  threadMembersOnly,
} from '../src/policy/rules.js';
import type { ChatThread } from '../src/uc/types.js';
import { context, external, internal, NOW, person, seoul } from './helpers.js';

const callTo = (target = internal('u_lee'), confirm = false) =>
  ({ tool: 'start_call', target, confirm }) as const;

describe('callerWithinWorkingHours', () => {
  it.each([
    ['at opening time', '2026-12-16T09:00:00', true],
    ['one second before opening', '2026-12-16T08:59:59', false],
    ['one second before closing', '2026-12-16T17:59:59', true],
    ['at closing time', '2026-12-16T18:00:00', false],
    ['at midnight', '2026-12-16T00:00:00', false],
    ['on Saturday', '2026-12-19T14:00:00', false],
    // Still Sunday evening in UTC: the caller's own time zone must decide.
    ['on Monday morning in Seoul', '2026-12-21T09:30:00', true],
  ])('%s', (_name, time, allowed) => {
    const denial = callerWithinWorkingHours(callTo(), context({ now: seoul(time) }));
    expect(denial === undefined).toBe(allowed);
  });

  it('suggests a chat message for colleagues but not for external numbers', () => {
    const now = seoul('2026-12-16T20:00:00');
    expect(callerWithinWorkingHours(callTo(), context({ now }))?.suggestion).toEqual({
      tool: 'send_chat_message',
      args: { to: 'u_lee' },
    });
    expect(callerWithinWorkingHours(callTo(external), context({ now }))).not.toHaveProperty(
      'suggestion',
    );
  });
});

describe('calleeNotInDoNotDisturb', () => {
  it('refuses, says until when in the caller time zone, and suggests a chat message', () => {
    const target = internal('u_kim', {
      status: 'do_not_disturb',
      until: seoul('2026-12-16T15:00:00'),
    });
    expect(calleeNotInDoNotDisturb(callTo(target), context())).toEqual({
      rule: 'callee_do_not_disturb',
      reason: 'Kim Minji is in do-not-disturb until 15:00. I can send a chat message instead.',
      suggestion: { tool: 'send_chat_message', args: { to: 'u_kim' } },
    });
  });

  it('refuses when do-not-disturb has no end time', () => {
    const target = internal('u_omar', { status: 'do_not_disturb' });
    expect(calleeNotInDoNotDisturb(callTo(target), context())?.reason).toContain(
      'is in do-not-disturb. I can',
    );
  });

  it.each(['available', 'busy', 'in_a_call'] as const)('allows a callee who is %s', (status) => {
    expect(
      calleeNotInDoNotDisturb(callTo(internal('u_lee', { status })), context()),
    ).toBeUndefined();
  });
});

describe('externalCallConfirmed', () => {
  it('refuses an unconfirmed external call', () => {
    expect(externalCallConfirmed(callTo(external), context())?.rule).toBe(
      'external_call_confirmation',
    );
  });

  it('allows a confirmed external call', () => {
    expect(externalCallConfirmed(callTo(external, true), context())).toBeUndefined();
  });

  it('does not ask for confirmation inside the company', () => {
    expect(externalCallConfirmed(callTo(), context())).toBeUndefined();
  });
});

describe('messageRateLimit', () => {
  const action = { tool: 'send_chat_message' } as const;
  const secondsAgo = (...seconds: number[]) =>
    seconds.map((s) => new Date(NOW.getTime() - s * 1000));

  it('allows messages below the limit', () => {
    const recentMessageTimes = secondsAgo(20, 10);
    expect(messageRateLimit(action, context({ recentMessageTimes }))).toBeUndefined();
  });

  it('refuses at the limit and says how long to wait', () => {
    const recentMessageTimes = secondsAgo(45, 20, 10);
    expect(messageRateLimit(action, context({ recentMessageTimes }))).toEqual({
      rule: 'message_rate_limit',
      reason: 'You can send 3 messages per minute. Try again in 15 seconds.',
    });
  });
});

describe('threadMembersOnly', () => {
  const thread = (...memberIds: string[]): ChatThread => ({
    id: 't',
    title: 'T',
    memberIds,
    messages: [],
  });

  it.each(['summarize_thread', 'send_chat_message'] as const)('guards %s', (tool) => {
    expect(threadMembersOnly({ tool, thread: thread('u_omar', 'u_yoon') }, context())?.rule).toBe(
      'thread_members_only',
    );
    expect(
      threadMembersOnly({ tool, thread: thread('u_alex', 'u_yoon') }, context()),
    ).toBeUndefined();
  });

  it('allows a message that starts a new direct thread', () => {
    expect(threadMembersOnly({ tool: 'send_chat_message' }, context())).toBeUndefined();
  });
});

describe('ownCallHistoryOnly', () => {
  it('allows the caller and refuses anyone else', () => {
    const history = (userId: string) => ({ tool: 'get_call_history', userId }) as const;
    expect(ownCallHistoryOnly(history(person('u_alex').id), context())).toBeUndefined();
    expect(ownCallHistoryOnly(history('u_choi'), context())?.rule).toBe('own_call_history_only');
  });
});

describe('evaluatePolicy', () => {
  it('does not let confirm: true override another rule', () => {
    const now = seoul('2026-12-16T22:00:00');
    expect(evaluatePolicy(callTo(external, true), context({ now }))?.rule).toBe(
      'caller_working_hours',
    );
  });

  it('allows an action when every rule passes', () => {
    expect(evaluatePolicy(callTo(), context())).toBeUndefined();
  });
});
