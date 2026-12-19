import {
  calleeNotInDoNotDisturb,
  callerWithinWorkingHours,
  externalCallConfirmed,
  messageRateLimit,
  ownCallHistoryOnly,
  threadMembersOnly,
} from './rules.js';
import type { Action, ActionFor, Denial, PolicyContext, Rule, ToolName } from './types.js';

/**
 * Which rules guard which tool, in order. The mapped type makes this exhaustive: a new tool does
 * not compile until someone decides its rules, even if the answer is "none".
 */
const policies: { [T in ToolName]: Rule<ActionFor<T>>[] } = {
  search_contacts: [],
  get_presence: [],
  search_knowledge: [],
  send_chat_message: [threadMembersOnly, messageRateLimit],
  start_call: [callerWithinWorkingHours, calleeNotInDoNotDisturb, externalCallConfirmed],
  get_call_history: [ownCallHistoryOnly],
  summarize_thread: [threadMembersOnly],
};

/** Returns the first denial, or undefined when the action is allowed. */
export function evaluatePolicy(action: Action, context: PolicyContext): Denial | undefined {
  // TypeScript cannot link a union member to its own key here; the table above guarantees it.
  const rules = policies[action.tool] as Rule<Action>[];
  for (const rule of rules) {
    const denial = rule(action, context);
    if (denial) return denial;
  }
  return undefined;
}
