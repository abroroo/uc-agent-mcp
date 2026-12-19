import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { pino } from 'pino';
import { beforeEach, describe, expect, it } from 'vitest';
import { createServer } from '../src/server.js';
import { UcPlatform } from '../src/uc/platform.js';
import { createSeedData } from '../src/uc/seed.js';
import { NOW } from './helpers.js';

let client: Client;
let logs: Record<string, unknown>[];
let now: Date;
let searchKnowledge: () => Promise<[]>;

beforeEach(async () => {
  now = NOW;
  logs = [];
  searchKnowledge = () => Promise.resolve([]);
  const clock = () => now;
  const server = createServer({
    callerId: 'u_alex',
    messagesPerMinute: 2,
    platform: new UcPlatform(createSeedData(NOW), clock),
    knowledge: { search: () => searchKnowledge() },
    clock,
    logger: pino({}, { write: (line) => logs.push(JSON.parse(line) as Record<string, unknown>) }),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
});

async function call(name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  return result.structuredContent as {
    status: string;
    rule?: string;
    reason?: string;
    data?: unknown;
  };
}

const myCalls = async () =>
  (await call('get_call_history', { user_id: 'u_alex', limit: 50 })).data as unknown[];

it('exposes the seven tools', async () => {
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name).sort()).toEqual([
    'get_call_history',
    'get_presence',
    'search_contacts',
    'search_knowledge',
    'send_chat_message',
    'start_call',
    'summarize_thread',
  ]);
});

describe('refusals', () => {
  it('does not place a refused call', async () => {
    const before = await myCalls();
    expect(await call('start_call', { to: 'u_kim' })).toMatchObject({
      status: 'refused',
      rule: 'callee_do_not_disturb',
      suggestion: { tool: 'send_chat_message', args: { to: 'u_kim' } },
    });
    expect(await myCalls()).toHaveLength(before.length);
  });

  it('places an external call only after confirmation', async () => {
    const to = '+1 202-555-0142';
    expect(await call('start_call', { to })).toMatchObject({ rule: 'external_call_confirmation' });
    expect(await call('start_call', { to, confirm: true })).toMatchObject({
      status: 'ok',
      data: { to: '***-0142', status: 'ringing' },
    });
  });

  it('limits messages across threads and recovers after a minute', async () => {
    const send = (to: string) => call('send_chat_message', { to, text: 'Hi' });
    expect((await send('u_kim')).status).toBe('ok');
    expect((await send('t_headsets')).status).toBe('ok');
    expect((await send('u_lee')).rule).toBe('message_rate_limit');
    now = new Date(NOW.getTime() + 60_000);
    expect((await send('u_lee')).status).toBe('ok');
  });

  it('keeps other people’s threads and call history private', async () => {
    expect((await call('summarize_thread', { thread_id: 't_payroll' })).rule).toBe(
      'thread_members_only',
    );
    expect((await call('get_call_history', { user_id: 'u_choi' })).rule).toBe(
      'own_call_history_only',
    );
  });
});

it('masks contact details inside chat messages', async () => {
  const text = JSON.stringify(await call('summarize_thread', { thread_id: 't_headsets' }));
  expect(text).toContain('***-0177');
  expect(text).toContain('d***@courier.example.com');
  expect(text).not.toContain('202-555');
});

describe('errors', () => {
  it('tells the assistant how to fix an unknown id', async () => {
    const result = await client.callTool({ name: 'get_presence', arguments: { user_id: 'kim' } });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ status: 'error' });
  });

  it('hides internal error details from the assistant but logs them', async () => {
    searchKnowledge = () => Promise.reject(new Error('secret path /srv/x'));
    const result = await call('search_knowledge', { query: 'voicemail' });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(logs.at(-1)).toMatchObject({ outcome: 'error', err: { message: 'secret path /srv/x' } });
  });
});

describe('logging', () => {
  it('records the decision and masks the arguments', async () => {
    await call('start_call', { to: '+1 202-555-0142' });
    expect(logs.at(-1)).toMatchObject({
      tool: 'start_call',
      caller: 'u_alex',
      args: { to: '***-0142' },
      decision: 'deny',
      rule: 'external_call_confirmation',
      outcome: 'refused',
    });
    expect(logs.at(-1)?.latencyMs).toBeTypeOf('number');
  });

  it('never logs chat text', async () => {
    await call('send_chat_message', { to: 'u_kim', text: 'private words' });
    expect(JSON.stringify(logs)).not.toContain('private words');
    expect(logs.at(-1)).toMatchObject({ args: { text: '[13 chars]' }, decision: 'allow' });
  });
});
