import { wallClock } from '../clock.js';
import type { CallTarget } from '../uc/types.js';
import type { ActionFor, Denial, Rule } from './types.js';

export const RATE_WINDOW_MS = 60_000;

export const callerWithinWorkingHours: Rule<ActionFor<'start_call'>> = (
  { target },
  { caller, now },
) => {
  const { timeZone, days, start, end } = caller.workingHours;
  const { weekday, time } = wallClock(now, timeZone);
  if (days.includes(weekday) && time >= start && time < end) return undefined;
  return {
    rule: 'caller_working_hours',
    reason: `Calls can only be started during your working hours (${start}-${end}, ${timeZone}, on working days).`,
    ...suggestChat(target),
  };
};

export const calleeNotInDoNotDisturb: Rule<ActionFor<'start_call'>> = ({ target }, { caller }) => {
  if (target.kind !== 'internal' || target.presence.status !== 'do_not_disturb') return undefined;
  const { until } = target.presence;
  const untilText = until ? ` until ${wallClock(until, caller.workingHours.timeZone).time}` : '';
  return {
    rule: 'callee_do_not_disturb',
    reason: `${target.person.name} is in do-not-disturb${untilText}. I can send a chat message instead.`,
    ...suggestChat(target),
  };
};

export const externalCallConfirmed: Rule<ActionFor<'start_call'>> = ({ target, confirm }) => {
  if (target.kind !== 'external' || confirm) return undefined;
  return {
    rule: 'external_call_confirmation',
    reason:
      'This number is outside the company. Ask the user to confirm, then retry with confirm: true.',
  };
};

export const messageRateLimit: Rule<ActionFor<'send_chat_message'>> = (
  _action,
  { now, messagesPerMinute, recentMessageTimes },
) => {
  if (recentMessageTimes.length < messagesPerMinute) return undefined;
  // A slot opens when the Nth most recent message leaves the window.
  const blocking = recentMessageTimes.at(-messagesPerMinute)!;
  const waitMs = blocking.getTime() + RATE_WINDOW_MS - now.getTime();
  return {
    rule: 'message_rate_limit',
    reason: `You can send ${messagesPerMinute} messages per minute. Try again in ${Math.ceil(waitMs / 1000)} seconds.`,
  };
};

export const threadMembersOnly: Rule<ActionFor<'send_chat_message' | 'summarize_thread'>> = (
  { thread },
  { caller },
) => {
  if (!thread || thread.memberIds.includes(caller.id)) return undefined;
  return { rule: 'thread_members_only', reason: 'You are not a member of this chat thread.' };
};

export const ownCallHistoryOnly: Rule<ActionFor<'get_call_history'>> = ({ userId }, { caller }) => {
  if (userId === caller.id) return undefined;
  return {
    rule: 'own_call_history_only',
    reason: 'You can only see your own call history.',
    suggestion: { tool: 'get_call_history', args: { user_id: caller.id } },
  };
};

function suggestChat(target: CallTarget): Pick<Denial, 'suggestion'> {
  if (target.kind !== 'internal') return {};
  return { suggestion: { tool: 'send_chat_message', args: { to: target.person.id } } };
}
