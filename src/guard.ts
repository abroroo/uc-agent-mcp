import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Logger } from 'pino';
import type { Clock } from './clock.js';
import { evaluatePolicy } from './policy/engine.js';
import { maskDeep } from './policy/mask.js';
import { RATE_WINDOW_MS } from './policy/rules.js';
import type { Action, ToolName } from './policy/types.js';
import type { UcPlatform } from './uc/platform.js';
import type { Person } from './uc/types.js';

/** A problem the assistant can fix, such as an unknown user id. Its message is safe to show. */
export class ToolInputError extends Error {}

export interface PreparedCall {
  action: Action;
  /** Runs only if the policy allows `action`. */
  execute: () => unknown;
}

export interface GuardOptions {
  caller: Person;
  clock: Clock;
  platform: UcPlatform;
  messagesPerMinute: number;
  logger: Logger;
}

/**
 * Wraps a tool handler so that each call goes through the same steps:
 * prepare (resolve ids) -> policy -> execute -> mask -> log.
 */
export function createGuard({ caller, clock, platform, messagesPerMinute, logger }: GuardOptions) {
  return function guard<Args extends object>(
    tool: ToolName,
    prepare: (args: Args) => PreparedCall,
  ): (args: Args) => Promise<CallToolResult> {
    return async (args) => {
      const startedAt = performance.now();
      const entry: Record<string, unknown> = {
        tool,
        caller: caller.id,
        args: argsForLog(args),
        decision: 'none',
      };

      try {
        const { action, execute } = prepare(args);
        const now = clock();
        const denial = evaluatePolicy(action, {
          caller,
          now,
          messagesPerMinute,
          recentMessageTimes: platform.messageTimesSince(
            caller.id,
            new Date(now.getTime() - RATE_WINDOW_MS),
          ),
        });

        if (denial) {
          Object.assign(entry, { decision: 'deny', rule: denial.rule, outcome: 'refused' });
          return respond({ status: 'refused', ...denial });
        }

        entry.decision = 'allow';
        const data = await execute();
        entry.outcome = 'ok';
        return respond({ status: 'ok', data });
      } catch (error) {
        entry.outcome = 'error';
        if (error instanceof ToolInputError) {
          entry.error = maskDeep(error.message);
          return respond({ status: 'error', reason: error.message }, true);
        }
        entry.err = error;
        return respond({ status: 'error', reason: 'The tool failed. Try again later.' }, true);
      } finally {
        entry.latencyMs = Math.round((performance.now() - startedAt) * 10) / 10;
        logger[entry.err ? 'error' : 'info'](entry, 'tool_call');
      }
    };
  };
}

function respond(body: Record<string, unknown>, isError = false): CallToolResult {
  const structuredContent = maskDeep(body) as Record<string, unknown>;
  return {
    content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
    structuredContent,
    isError,
  };
}

/** Chat text is private, so only its length is logged. Everything else is masked. */
function argsForLog(args: object): unknown {
  return maskDeep(
    Object.fromEntries(
      Object.entries(args).map(([key, value]) => [
        key,
        key === 'text' && typeof value === 'string'
          ? `[${value.length} chars]`
          : (value as unknown),
      ]),
    ),
  );
}
