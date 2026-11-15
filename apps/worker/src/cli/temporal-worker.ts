import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import {
  createDatabase,
  createEditorialRepository,
  createIngestionRepository,
  createPublicationRepository,
  createRankingRepository,
} from '@coresignal/database';
import { DEFAULT_EDITORIAL_MODEL } from '@coresignal/editorial';
import pino from 'pino';
import { NativeConnection, Worker } from '@temporalio/worker';
import { WorkerMetrics } from '../observability/metrics.js';
import { createDailyPipelineActivities } from '../temporal/activities.js';
import {
  readTemporalConfig,
  temporalConnectionOptions,
} from '../temporal/config.js';

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function readPositiveInteger(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

async function main(): Promise<void> {
  const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
  const port = readPositiveInteger('PORT', 8080);
  const databaseUrl = requiredEnvironment('DATABASE_URL');
  const apiKey = requiredEnvironment('OPENAI_API_KEY');
  const temporalConfig = readTemporalConfig();

  let ready = false;
  const metrics = new WorkerMetrics();
  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/metrics') {
      response.writeHead(200, {
        'content-type': 'text/plain; version=0.0.4; charset=utf-8',
        'cache-control': 'no-store',
      });
      response.end(metrics.toPrometheus());
      return;
    }

    if (request.method === 'GET' && request.url === '/healthz') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({ status: 'ok', service: 'coresignal-temporal-worker' }),
      );
      return;
    }

    if (request.method === 'GET' && request.url === '/readyz') {
      response.writeHead(ready ? 200 : 503, {
        'content-type': 'application/json',
      });
      response.end(
        JSON.stringify({
          status: ready ? 'ready' : 'not_ready',
          service: 'coresignal-temporal-worker',
        }),
      );
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'not_found' }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const shutdownSignal = new Promise<NodeJS.Signals>((resolve) => {
    process.once('SIGTERM', () => resolve('SIGTERM'));
    process.once('SIGINT', () => resolve('SIGINT'));
  });

  const database = createDatabase(databaseUrl);
  let temporalConnection: NativeConnection | undefined;
  let worker: Worker | undefined;
  let workerRun: Promise<void> | undefined;

  try {
    await database.db.execute(sql`select 1`);

    const model = process.env.OPENAI_MODEL ?? DEFAULT_EDITORIAL_MODEL;
    const activities = createDailyPipelineActivities(
      {
        ingestion: createIngestionRepository(database.db),
        ranking: createRankingRepository(database.db),
        editorial: createEditorialRepository(database.db),
        publication: createPublicationRepository(database.db),
      },
      logger,
      {
        apiKey,
        model,
        validatorModel: process.env.OPENAI_VALIDATION_MODEL || model,
        minimumScore: readPositiveInteger('RANKING_MINIMUM_SCORE', 45),
        editorialBatchSize: readPositiveInteger('EDITORIAL_BATCH_SIZE', 5),
        validationBatchSize: readPositiveInteger(
          'EDITORIAL_VALIDATION_BATCH_SIZE',
          5,
        ),
      },
      metrics,
    );

    temporalConnection = await NativeConnection.connect(
      temporalConnectionOptions(temporalConfig),
    );

    worker = await Worker.create({
      connection: temporalConnection,
      namespace: temporalConfig.namespace,
      taskQueue: temporalConfig.taskQueue,
      workflowsPath: fileURLToPath(
        new URL('../temporal/workflows.ts', import.meta.url),
      ),
      activities,
    });

    workerRun = worker.run();
    ready = true;
    metrics.setReady(true);
    logger.info(
      {
        namespace: temporalConfig.namespace,
        taskQueue: temporalConfig.taskQueue,
        port,
      },
      'Temporal worker is polling',
    );

    const outcome = await Promise.race([
      workerRun.then(() => ({ type: 'stopped' as const })),
      shutdownSignal.then((signal) => ({ type: 'signal' as const, signal })),
    ]);

    if (outcome.type === 'stopped') {
      throw new Error('Temporal worker stopped unexpectedly.');
    }

    logger.info(
      { signal: outcome.signal },
      'Temporal worker shutdown requested',
    );
  } catch (error) {
    logger.fatal({ err: error }, 'Temporal worker failed');
    process.exitCode = 1;
  } finally {
    ready = false;
    metrics.setReady(false);

    if (worker) {
      try {
        await worker.shutdown();
      } catch (error) {
        logger.error({ err: error }, 'Temporal worker shutdown failed');
        process.exitCode = 1;
      }
    }

    if (workerRun) {
      try {
        await workerRun;
      } catch (error) {
        logger.error({ err: error }, 'Temporal worker run failed');
        process.exitCode = 1;
      }
    }

    if (temporalConnection) {
      try {
        await temporalConnection.close();
      } catch (error) {
        logger.error({ err: error }, 'Temporal connection close failed');
        process.exitCode = 1;
      }
    }

    try {
      await database.client.end({ timeout: 5 });
    } catch (error) {
      logger.error({ err: error }, 'Database connection close failed');
      process.exitCode = 1;
    }

    await new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
