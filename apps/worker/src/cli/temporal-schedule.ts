import {
  Client,
  Connection,
  ScheduleOverlapPolicy,
} from '@temporalio/client';
import pino from 'pino';
import {
  readTemporalConfig,
  temporalConnectionOptions,
} from '../temporal/config.js';
import { dailyEditionWorkflow } from '../temporal/workflows.js';

async function main(): Promise<void> {
  const config = readTemporalConfig();
  const scheduleId =
    process.env.TEMPORAL_SCHEDULE_ID?.trim() || 'coresignal-daily-edition';
  const cronExpression =
    process.env.TEMPORAL_DAILY_CRON?.trim() || '0 6 * * *';

  if (!cronExpression) {
    throw new Error('TEMPORAL_DAILY_CRON must not be empty.');
  }

  const connection = await Connection.connect(
    temporalConnectionOptions(config),
  );

  try {
    const client = new Client({
      connection,
      namespace: config.namespace,
    });

    try {
      await client.schedule.create({
        scheduleId,
        action: {
          type: 'startWorkflow',
          workflowType: dailyEditionWorkflow,
          args: [{}],
          taskQueue: config.taskQueue,
        },
        spec: {
          cronExpressions: [cronExpression],
        },
        policies: {
          catchupWindow: '24 hours',
          overlap: ScheduleOverlapPolicy.SKIP,
          pauseOnFailure: true,
        },
      });

      pino().info(
        {
          scheduleId,
          cronExpression,
          timezone: 'UTC',
          taskQueue: config.taskQueue,
        },
        'Daily CoreSignal workflow schedule created',
      );
    } catch (error) {
      if (error instanceof Error && /already exists/i.test(error.message)) {
        pino().info(
          { scheduleId },
          'Daily CoreSignal workflow schedule already exists; leaving it unchanged',
        );
        return;
      }
      throw error;
    }
  } finally {
    await connection.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
