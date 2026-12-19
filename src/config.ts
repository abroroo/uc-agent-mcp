import * as z from 'zod';

const Env = z.object({
  /** The signed-in user. Fixed per process, so the model cannot act as someone else. */
  UC_CALLER_ID: z.string().min(1).default('u_alex'),
  /** Optional ISO start time for the server clock. Defaults to the real time. */
  UC_NOW: z.iso.datetime({ offset: true }).optional(),
  UC_MESSAGES_PER_MINUTE: z.coerce.number().int().positive().default(5),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
});

export interface Config {
  callerId: string;
  startAt?: Date;
  messagesPerMinute: number;
  logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const { UC_CALLER_ID, UC_NOW, UC_MESSAGES_PER_MINUTE, LOG_LEVEL } = parsed.data;
  return {
    callerId: UC_CALLER_ID,
    startAt: UC_NOW ? new Date(UC_NOW) : undefined,
    messagesPerMinute: UC_MESSAGES_PER_MINUTE,
    logLevel: LOG_LEVEL,
  };
}
