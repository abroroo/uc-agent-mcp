/* eslint-disable no-console -- this is a terminal program, not the MCP server */
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Stream } from 'node:stream';

/**
 * Plays a fixed conversation against the real server over stdio. The tool calls are scripted, so no
 * LLM or API key is needed; the results come from the server.
 */
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['--import', 'tsx', fileURLToPath(new URL('./index.ts', import.meta.url))],
  // A Wednesday afternoon, so the demo shows the same result at any hour.
  env: { UC_CALLER_ID: 'u_alex', UC_NOW: '2026-12-16T14:10:00+09:00' },
  stderr: 'pipe',
});
const serverLog = collect(transport.stderr);
const client = new Client({ name: 'uc-agent-demo', version: '0.1.0' });

interface ToolResult {
  status: 'ok' | 'refused' | 'error';
  data?: unknown;
  reason?: string;
  rule?: string;
}

async function call(name: string, args: Record<string, unknown>): Promise<void> {
  console.log(`  ${styleText('cyan', '→')} ${styleText('bold', name)} ${JSON.stringify(args)}`);
  const result = await client.callTool({ name, arguments: args });
  const body = result.structuredContent as ToolResult | undefined;
  if (body?.status === 'ok') {
    const items = Array.isArray(body.data) ? body.data : [body.data];
    for (const item of items) console.log(`  ${styleText('green', '✓')} ${compact(item)}`);
  } else if (body?.status === 'refused') {
    console.log(
      `  ${styleText('red', '✗')} ${styleText('yellow', `[${body.rule}]`)} ${body.reason}`,
    );
  } else {
    process.exitCode = 1;
    console.log(
      `  ${styleText('red', '! error')} ${body?.reason ?? JSON.stringify(result.content)}`,
    );
  }
}

function user(line: string): void {
  console.log(`\n${styleText(['bold', 'magenta'], 'Alex')}  ${line}`);
}

try {
  await client.connect(transport);
  console.log(styleText('dim', 'Scripted demo: fixed tool calls, real MCP server, no LLM.'));

  user('Call Kim from Support.');
  await call('search_contacts', { query: 'kim support' });
  await call('start_call', { to: 'u_kim' });

  user('OK, send a message instead.');
  await call('send_chat_message', { to: 'u_kim', text: 'Can you call me when you are free?' });

  user('Now call the supplier on +1 202-555-0142.');
  await call('start_call', { to: '+1 202-555-0142' });

  user('Yes, I confirm.');
  await call('start_call', { to: '+1 202-555-0142', confirm: true });

  user('Who has Choi been calling?');
  await call('get_call_history', { user_id: 'u_choi', limit: 5 });

  user('How do I hand a caller over to a colleague?');
  console.log(styleText('dim', '  (the first run downloads a 25 MB embedding model)'));
  await call('search_knowledge', { query: 'How do I hand a caller over to a colleague?' });
} finally {
  await client.close();
}

console.log(`\n${styleText('bold', 'Server log')}`);
for (const line of (await serverLog).split('\n').filter((entry) => entry.includes('"tool_call"'))) {
  const { tool, args, decision, rule, latencyMs } = JSON.parse(line) as Record<string, unknown>;
  console.log(styleText('dim', `  ${JSON.stringify({ tool, args, decision, rule, latencyMs })}`));
}

function collect(stream: Stream | null): Promise<string> {
  return stream ? text(stream as NodeJS.ReadableStream) : Promise.resolve('');
}

function compact(value: unknown): string {
  const line = JSON.stringify(value);
  return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}
