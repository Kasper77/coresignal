export interface TemporalConfig {
  address: string;
  namespace: string;
  taskQueue: string;
  apiKey?: string;
}

export function readTemporalConfig(
  env: Record<string, string | undefined> = process.env,
): TemporalConfig {
  const address = env.TEMPORAL_ADDRESS?.trim();
  if (!address) {
    throw new Error('TEMPORAL_ADDRESS is required to run durable workflows.');
  }

  const namespace = env.TEMPORAL_NAMESPACE?.trim();
  if (!namespace) {
    throw new Error('TEMPORAL_NAMESPACE is required to run durable workflows.');
  }

  const apiKey = env.TEMPORAL_API_KEY?.trim();
  if (/\.tmprl\.cloud(?::\d+)?$/i.test(address) && !apiKey) {
    throw new Error('TEMPORAL_API_KEY is required for Temporal Cloud.');
  }

  return {
    address,
    namespace,
    taskQueue: env.TEMPORAL_TASK_QUEUE?.trim() || 'coresignal-daily',
    ...(apiKey ? { apiKey } : {}),
  };
}

export function temporalConnectionOptions(config: TemporalConfig) {
  return config.apiKey
    ? { address: config.address, tls: true, apiKey: config.apiKey }
    : { address: config.address };
}
