import { describe, expect, it } from 'vitest';
import {
  readTemporalConfig,
  temporalConnectionOptions,
} from '../apps/worker/src/temporal/config';

describe('Temporal runtime configuration', () => {
  it('requires an address and namespace', () => {
    expect(() => readTemporalConfig({})).toThrow('TEMPORAL_ADDRESS');
    expect(() =>
      readTemporalConfig({ TEMPORAL_ADDRESS: 'localhost:7233' }),
    ).toThrow('TEMPORAL_NAMESPACE');
  });

  it('uses the configured task queue or the CoreSignal default', () => {
    expect(
      readTemporalConfig({
        TEMPORAL_ADDRESS: 'localhost:7233',
        TEMPORAL_NAMESPACE: 'default',
      }),
    ).toMatchObject({
      address: 'localhost:7233',
      namespace: 'default',
      taskQueue: 'coresignal-daily',
    });

    expect(
      readTemporalConfig({
        TEMPORAL_ADDRESS: 'localhost:7233',
        TEMPORAL_NAMESPACE: 'default',
        TEMPORAL_TASK_QUEUE: 'coresignal-test',
      }).taskQueue,
    ).toBe('coresignal-test');
  });

  it('requires API-key authentication for Temporal Cloud', () => {
    expect(() =>
      readTemporalConfig({
        TEMPORAL_ADDRESS: 'coresignal.account.tmprl.cloud:7233',
        TEMPORAL_NAMESPACE: 'coresignal.account',
      }),
    ).toThrow('TEMPORAL_API_KEY');

    const config = readTemporalConfig({
      TEMPORAL_ADDRESS: 'coresignal.account.tmprl.cloud:7233',
      TEMPORAL_NAMESPACE: 'coresignal.account',
      TEMPORAL_API_KEY: 'test-key',
    });

    expect(temporalConnectionOptions(config)).toEqual({
      address: 'coresignal.account.tmprl.cloud:7233',
      tls: true,
      apiKey: 'test-key',
    });
  });

  it('does not enable TLS for a local development server without an API key', () => {
    const config = readTemporalConfig({
      TEMPORAL_ADDRESS: 'localhost:7233',
      TEMPORAL_NAMESPACE: 'default',
    });

    expect(temporalConnectionOptions(config)).toEqual({
      address: 'localhost:7233',
    });
  });
});
