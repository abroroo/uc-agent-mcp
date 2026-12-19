import type { CallTarget, ChatThread, Person } from '../uc/types.js';

/** What the assistant wants to do, with every name and number already resolved. */
export type Action =
  | { tool: 'search_contacts' }
  | { tool: 'get_presence' }
  | { tool: 'search_knowledge' }
  | { tool: 'send_chat_message'; thread?: ChatThread }
  | { tool: 'start_call'; target: CallTarget; confirm: boolean }
  | { tool: 'get_call_history'; userId: string }
  | { tool: 'summarize_thread'; thread: ChatThread };

export type ToolName = Action['tool'];
export type ActionFor<T extends ToolName> = Extract<Action, { tool: T }>;

export interface PolicyContext {
  caller: Person;
  now: Date;
  messagesPerMinute: number;
  /** When the caller sent messages during the last minute, oldest first. */
  recentMessageTimes: Date[];
}

export interface Denial {
  rule: string;
  /** Written for the end user; the assistant can repeat it as is. */
  reason: string;
  /** A next step the assistant can offer. */
  suggestion?: { tool: ToolName; args: Record<string, unknown> };
}

/** A rule returns a denial, or undefined when it has no objection. */
export type Rule<A extends Action> = (action: A, context: PolicyContext) => Denial | undefined;
