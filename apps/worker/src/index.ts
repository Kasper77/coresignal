import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import {
  createDatabase,
  createIngestionRepository,
} from '@coresignal/database';
import { categories } from '@coresignal/domain';
import pino from 'pino';
import { runIngestionCycle } from './ingestion.js';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const port = Number.parseInt(process.env.PORT ?? '8080', 10);
const ingestionIntervalMs = Number.parseInt(
  process.env.INGESTION_INTERVAL_MS ?? '900000',
  10,
);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}
if (!Number.isInteger(ingestionIntervalMs) || ingestionIntervalMs < 10_000) {
  throw new Error(
    'INGESTION_INTERVAL_MS must be an integer of at least 10000.',
  );
}

let databaseReady = false;
let shuttingDown = false;
let ingestionTask: Promise<void> | undefined;
const shutdownController = new AbortController();
const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? createDatabase(databaseUrl) : undefined;
const repository = database
  ? createIngestionRepository(database.db)
  : undefined;

const server = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/healthz') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({ status: 'ok', service: 'coresignal-worker' }),
    );
    return;
  }

  if (request.method === 'GET' && request.url === '/readyz') {
    const status = databaseReady ? 200 : 503;
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({
        status: databaseReady ? 'ready' : 'not_ready',
        service: 'coresignal-worker',
        databaseConfigured: Boolean(databaseUrl),
      }),
    );
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

server.on('error', (error) => {
  logger.fatal({ err: error }, 'Worker health server failed');
  process.exitCode = 1;
});

server.listen(port, '0.0.0.0', () => {
  logger.info({ port, categories }, 'CoreSignal worker is listening');

  if (repository) {
    logger.info({ ingestionIntervalMs }, 'RSS ingestion loop starting');
    ingestionTask = ingestionLoop();
  } else {
    logger.warn(
      'DATABASE_URL is not configured; RSS ingestion is disabled and readiness remains false.',
    );
  }
});

async function ingestionLoop(): Promise<void> {
  if (!repository) return;

  while (!shuttingDown) {
    try {
      const summary = await runIngestionCycle(repository, logger);
      databaseReady = true;

      if (summary.failedSources > 0) {
        logger.warn(
          { failedSources: summary.failedSources },
          'Some RSS sources failed; the remaining sources were processed',
        );
      }
    } catch (error) {
      databaseReady = false;
      logger.error({ err: error }, 'RSS ingestion cycle failed');
    }

    try {
      await delay(ingestionIntervalMs, undefined, {
        signal: shutdownController.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      logger.error({ err: error }, 'RSS ingestion wait failed');
    }
  }
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Worker shutting down');
  shutdownController.abort();

  if (ingestionTask) {
    await ingestionTask;
  }

  await new Promise<void>((resolve) => {
    server.close((error) => {
      if (error) {
        logger.error({ err: error }, 'Worker HTTP server shutdown failed');
        process.exitCode = 1;
      }
      resolve();
    });
  });

  if (database) {
    try {
      await database.client.end({ timeout: 5 });
    } catch (error) {
      logger.error({ err: error }, 'Database connection shutdown failed');
      process.exitCode = 1;
    }
  }

  logger.info('Worker shutdown complete');
}

process.once('SIGTERM', (signal) => void shutdown(signal));
process.once('SIGINT', (signal) => void shutdown(signal));
