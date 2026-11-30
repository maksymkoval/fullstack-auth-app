import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

// stdout is the MCP protocol channel: never console.log in this file — any
// stray line corrupts the stream. Diagnostics go to stderr (console.error).

const logFile = resolve(process.argv[2] ?? 'apps/api/logs/api.log');

const LEVEL_NAMES: Record<number, string> = {
  10: 'TRACE',
  20: 'DEBUG',
  30: 'INFO',
  40: 'WARN',
  50: 'ERROR',
  60: 'FATAL',
};
const ERROR_LEVEL = 50;
const STACK_LINES = 8;

type LogEntry = {
  level: number;
  time: number;
  msg?: string;
  req?: { id?: string | number; method?: string; url?: string };
  res?: { statusCode?: number };
  responseTime?: number;
  err?: { message?: string; stack?: string };
};

function readEntries(): LogEntry[] | null {
  if (!existsSync(logFile)) return null;

  return readFileSync(logFile, 'utf8')
    .split('\n')
    .flatMap((line) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line) as LogEntry];
      } catch {
        return []; // a half-written last line while the API is mid-write
      }
    });
}

// One compact line per entry instead of raw pino JSON (which carries every
// header): whatever a tool returns lands in the agent's context.
function formatEntry(entry: LogEntry): string {
  const parts = [
    new Date(entry.time).toISOString(),
    LEVEL_NAMES[entry.level] ?? String(entry.level),
  ];
  if (entry.req?.method) parts.push(`${entry.req.method} ${entry.req.url}`);
  if (entry.res?.statusCode) parts.push(`→ ${entry.res.statusCode}`);
  if (entry.responseTime !== undefined) parts.push(`${entry.responseTime}ms`);
  if (entry.req?.id !== undefined) parts.push(`reqId=${entry.req.id}`);
  if (entry.msg) parts.push(`"${entry.msg}"`);

  const stack = entry.err?.stack?.split('\n').slice(0, STACK_LINES).join('\n');
  return stack ? `${parts.join(' ')}\n${stack}` : parts.join(' ');
}

function text(body: string) {
  return { content: [{ type: 'text' as const, text: body }] };
}

const missingLog = () =>
  text(
    `Log file not found: ${logFile}. Start the API in dev mode (pnpm dev) — it writes its logs there.`,
  );

const server = new McpServer({ name: 'api-logs', version: '1.0.0' });

server.registerTool(
  'recent_errors',
  {
    description:
      'Recent ERROR/FATAL entries from the local NestJS API dev log: 5xx responses and unhandled exceptions, with stack traces. Use when debugging a failing API request or a backend crash in local development. Expected 4xx responses (e.g. 401 on a wrong password) are INFO level and not included — use recent_requests for those.',
    inputSchema: { limit: z.number().int().min(1).max(100).default(20) },
  },
  async ({ limit }) => {
    const entries = readEntries();
    if (!entries) return missingLog();

    const errors = entries.filter((entry) => entry.level >= ERROR_LEVEL).slice(-limit);
    if (errors.length === 0) return text(`No errors among ${entries.length} log entries.`);
    return text(errors.map(formatEntry).join('\n\n'));
  },
);

server.registerTool(
  'recent_requests',
  {
    description:
      'Most recent completed HTTP requests handled by the local NestJS API (method, path, status, duration, reqId). Use to find the reqId of a request that misbehaved, including 4xx responses, then pass it to request_logs.',
    inputSchema: {
      limit: z.number().int().min(1).max(100).default(20),
      minStatus: z
        .number()
        .int()
        .min(100)
        .max(599)
        .optional()
        .describe('e.g. 400 to list only failed requests'),
    },
  },
  async ({ limit, minStatus }) => {
    const entries = readEntries();
    if (!entries) return missingLog();

    const requests = entries
      .filter((entry) => entry.res?.statusCode !== undefined)
      .filter((entry) => minStatus === undefined || (entry.res?.statusCode ?? 0) >= minStatus)
      .slice(-limit);
    if (requests.length === 0) return text('No matching requests in the log.');
    return text(requests.map(formatEntry).join('\n'));
  },
);

server.registerTool(
  'request_logs',
  {
    description:
      'Every log entry for a single HTTP request, by its request id (the reqId shown by recent_errors / recent_requests). Use to trace what happened during one request.',
    inputSchema: { reqId: z.string().min(1) },
  },
  async ({ reqId }) => {
    const entries = readEntries();
    if (!entries) return missingLog();

    const matching = entries.filter((entry) => String(entry.req?.id) === reqId);
    if (matching.length === 0) return text(`No log entries with reqId=${reqId}.`);
    return text(matching.map(formatEntry).join('\n'));
  },
);

await server.connect(new StdioServerTransport());
console.error(`api-logs MCP server reading ${logFile}`);
