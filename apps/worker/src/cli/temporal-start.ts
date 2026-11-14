import { Client, Connection } from '@temporalio/client';
import { parseEditionDate } from '../publication.js';
import { readTemporalConfig, temporalConnectionOptions } from '../temporal/config.js';
import { dailyEditionWorkflow } from '../temporal/workflows.js';

async function main(): Promise<void> {
  const config = readTemporalConfig();
  const editionDate = parseEditionDate(
    process.env.EDITION_DATE?.trim() ||
      new Date().toISOString().slice(0, 10),
  )
    .toISOString()
    .slice(0, 10);

  const connection = await Connection.connect(
    temporalConnectionOptions(config),
  );

  try {
    const client = new Client({
      connection,
      namespace: config.namespace,
    });
    const workflowId = `coresignal-daily-edition-${editionDate}`;
    const handle = await client.workflow.start(dailyEditionWorkflow, {
      taskQueue: config.taskQueue,
      workflowId,
      args: [{ editionDate }],
      workflowExecutionTimeout: '8 hours',
    });

    console.info(
      JSON.stringify(
        {
          workflowId: handle.workflowId,
          firstExecutionRunId: handle.firstExecutionRunId,
          editionDate,
          namespace: config.namespace,
          taskQueue: config.taskQueue,
        },
        null,
        2,
      ),
    );
  } finally {
    await connection.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
