import { describe, expect, it } from 'vitest';
import { WorkerMetrics } from '../apps/worker/src/observability/metrics';

describe('Temporal worker metrics', () => {
  it('exposes worker readiness and process start time', () => {
    const metrics = new WorkerMetrics();

    expect(metrics.toPrometheus()).toContain('coresignal_worker_ready 0');
    expect(metrics.toPrometheus()).toContain(
      '# TYPE process_start_time_seconds gauge',
    );

    metrics.setReady(true);

    expect(metrics.toPrometheus()).toContain('coresignal_worker_ready 1');
  });

  it('records successful Activity attempts and duration histograms', async () => {
    const metrics = new WorkerMetrics();

    await expect(
      metrics.measureActivity('ingest', async () => 'done'),
    ).resolves.toBe('done');

    const output = metrics.toPrometheus();

    expect(output).toContain(
      'coresignal_temporal_activity_executions_total{activity="ingest",outcome="success"} 1',
    );
    expect(output).toContain(
      'coresignal_temporal_activity_executions_total{activity="ingest",outcome="failure"} 0',
    );
    expect(output).toContain(
      'coresignal_temporal_activity_duration_seconds_bucket{activity="ingest",le="+Inf"} 1',
    );
    expect(output).toContain(
      'coresignal_temporal_activity_duration_seconds_count{activity="ingest"} 1',
    );
  });

  it('records failed Activity attempts and propagates the error', async () => {
    const metrics = new WorkerMetrics();

    await expect(
      metrics.measureActivity('publish', async () => {
        throw new Error('publication failed');
      }),
    ).rejects.toThrow('publication failed');

    const output = metrics.toPrometheus();

    expect(output).toContain(
      'coresignal_temporal_activity_executions_total{activity="publish",outcome="failure"} 1',
    );
    expect(output).toContain(
      'coresignal_temporal_activity_duration_seconds_count{activity="publish"} 1',
    );
  });

  it('does not expose dynamic article, source, or error labels', async () => {
    const metrics = new WorkerMetrics();
    await metrics.measureActivity('rank', async () => undefined);

    const output = metrics.toPrometheus();

    expect(output).not.toContain('articleId');
    expect(output).not.toContain('sourceId');
    expect(output).not.toContain('error=');
  });
});
