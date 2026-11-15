import { performance } from 'node:perf_hooks';

export const WORKER_ACTIVITY_NAMES = [
  'ingest',
  'rank',
  'generate_editorial',
  'validate_editorial',
  'publish',
] as const;

export type WorkerActivityName = (typeof WORKER_ACTIVITY_NAMES)[number];

type ActivityOutcome = 'success' | 'failure';

const DURATION_BUCKETS_SECONDS = [
  0.1, 0.5, 1, 5, 15, 30, 60, 300, 900,
] as const;

interface ActivityMetrics {
  outcomes: Record<ActivityOutcome, number>;
  durationCount: number;
  durationSumSeconds: number;
  durationBuckets: number[];
}

function createActivityMetrics(): ActivityMetrics {
  return {
    outcomes: { success: 0, failure: 0 },
    durationCount: 0,
    durationSumSeconds: 0,
    durationBuckets: DURATION_BUCKETS_SECONDS.map(() => 0),
  };
}

function formatMetricValue(value: number): string {
  return Number(value.toFixed(6)).toString();
}

/**
 * Process-local, low-cardinality metrics for the long-running Temporal worker.
 *
 * A process restart resets the counters; Temporal history remains the durable
 * source of workflow execution history.
 */
export class WorkerMetrics {
  private readonly startedAtSeconds = Date.now() / 1_000;
  private readonly activities = new Map<WorkerActivityName, ActivityMetrics>();
  private ready = false;

  constructor() {
    for (const activity of WORKER_ACTIVITY_NAMES) {
      this.activities.set(activity, createActivityMetrics());
    }
  }

  setReady(ready: boolean): void {
    this.ready = ready;
  }

  async measureActivity<T>(
    activity: WorkerActivityName,
    operation: () => Promise<T>,
  ): Promise<T> {
    const startedAt = performance.now();
    let outcome: ActivityOutcome = 'failure';

    try {
      const result = await operation();
      outcome = 'success';
      return result;
    } finally {
      const durationSeconds = Math.max(
        0,
        (performance.now() - startedAt) / 1_000,
      );
      const metrics = this.activities.get(activity);

      if (!metrics) {
        throw new Error('Unknown Temporal Activity metric: ' + activity);
      }

      metrics.outcomes[outcome] += 1;
      metrics.durationCount += 1;
      metrics.durationSumSeconds += durationSeconds;

      DURATION_BUCKETS_SECONDS.forEach((upperBound, index) => {
        if (durationSeconds <= upperBound) {
          metrics.durationBuckets[index] =
            (metrics.durationBuckets[index] ?? 0) + 1;
        }
      });
    }
  }

  toPrometheus(): string {
    const lines = [
      '# HELP coresignal_worker_ready Whether the worker has connected to PostgreSQL and Temporal and started polling.',
      '# TYPE coresignal_worker_ready gauge',
      'coresignal_worker_ready ' + (this.ready ? 1 : 0),
      '# HELP process_start_time_seconds Start time of the worker process since the Unix epoch.',
      '# TYPE process_start_time_seconds gauge',
      'process_start_time_seconds ' + formatMetricValue(this.startedAtSeconds),
      '# HELP coresignal_temporal_activity_executions_total Total Temporal Activity attempts by fixed Activity name and outcome.',
      '# TYPE coresignal_temporal_activity_executions_total counter',
      '# HELP coresignal_temporal_activity_duration_seconds Duration of Temporal Activity attempts in seconds.',
      '# TYPE coresignal_temporal_activity_duration_seconds histogram',
    ];

    for (const activity of WORKER_ACTIVITY_NAMES) {
      const metrics = this.activities.get(activity);
      if (!metrics) continue;

      for (const outcome of ['success', 'failure'] as const) {
        lines.push(
          'coresignal_temporal_activity_executions_total{activity="' +
            activity +
            '",outcome="' +
            outcome +
            '"} ' +
            metrics.outcomes[outcome],
        );
      }

      DURATION_BUCKETS_SECONDS.forEach((upperBound, index) => {
        lines.push(
          'coresignal_temporal_activity_duration_seconds_bucket{activity="' +
            activity +
            '",le="' +
            upperBound +
            '"} ' +
            (metrics.durationBuckets[index] ?? 0),
        );
      });

      lines.push(
        'coresignal_temporal_activity_duration_seconds_bucket{activity="' +
          activity +
          '",le="+Inf"} ' +
          metrics.durationCount,
        'coresignal_temporal_activity_duration_seconds_sum{activity="' +
          activity +
          '"} ' +
          formatMetricValue(metrics.durationSumSeconds),
        'coresignal_temporal_activity_duration_seconds_count{activity="' +
          activity +
          '"} ' +
          metrics.durationCount,
      );
    }

    return lines.join('\n') + '\n';
  }
}
