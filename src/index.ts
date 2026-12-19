#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { destination, pino } from 'pino';
import { clockStartingAt, systemClock } from './clock.js';
import { loadConfig } from './config.js';
import { LocalEmbeddings } from './rag/embeddings.js';
import { KnowledgeBase } from './rag/knowledge-base.js';
import { createServer } from './server.js';
import { UcPlatform } from './uc/platform.js';
import { createSeedData } from './uc/seed.js';

const config = loadConfig();
const clock = config.startAt ? clockStartingAt(config.startAt) : systemClock;

// stdout carries the MCP protocol, so logs go to stderr.
const logger = pino({ name: 'uc-agent-mcp', level: config.logLevel }, destination(2));

const server = createServer({
  callerId: config.callerId,
  messagesPerMinute: config.messagesPerMinute,
  platform: new UcPlatform(createSeedData(clock()), clock),
  knowledge: new KnowledgeBase(new LocalEmbeddings()),
  clock,
  logger,
});

await server.connect(new StdioServerTransport());
logger.info({ caller: config.callerId }, 'server_started');
