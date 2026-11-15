# Worker observability

## Structured logs

The Temporal worker uses Pino and writes newline-delimited JSON to stdout. The application cycles already emit structured summaries and source/article-level failure events. The worker adds startup, shutdown, and fatal-error events. When deployed on Cloud Run, stdout/stderr are collected by the platform and can be queried in Cloud Logging.

Do not add API keys, database connection strings, source content, or full generated article text to log fields. Use stable IDs for diagnostics, and keep source/article IDs out of metric labels.

## Prometheus metrics

The worker exposes `GET /metrics` in Prometheus text exposition format on the same port as its health endpoints. The endpoint is served by the worker process and is not exposed publicly by the planned Cloud Run configuration (worker ingress is internal-only).

Metrics currently include:

| Metric                                            | Type      | Meaning                                                                                              |
| ------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| `coresignal_worker_ready`                         | Gauge     | 1 after database and Temporal connections are established and the worker starts polling; otherwise 0 |
| `process_start_time_seconds`                      | Gauge     | Unix timestamp when this worker process started                                                      |
| `coresignal_temporal_activity_executions_total`   | Counter   | Activity attempts by fixed Activity name and success/failure outcome                                 |
| `coresignal_temporal_activity_duration_seconds`   | Histogram | Activity-attempt duration in seconds                                                                 |

The Activity label is one of `ingest`, `rank`, `generate_editorial`, `validate_editorial`, and `publish`. The outcome label is `success` or `failure`. Histogram buckets are 0.1, 0.5, 1, 5, 15, 30, 60, 300, and 900 seconds, plus `+Inf`.

Counters and histograms are process-local and reset when a worker instance restarts. Temporal Workflow history remains the durable record of Activity attempts and retries. Use `rate`/`increase` queries over a scrape interval for operational trends; do not treat in-memory metric counters as an audit trail.

## Local verification

Run the worker with a local Temporal server and database, then check the health and metrics endpoints:

```bash
curl --fail http://localhost:8080/healthz
curl --fail http://localhost:8080/readyz
curl --fail http://localhost:8080/metrics
```

`/healthz` is process liveness. `/readyz` becomes healthy only after PostgreSQL and Temporal are connected and the worker starts polling. `/metrics` exposes process-local instrumentation.

## Deployment and monitoring boundary

CI tests metric rendering and Activity instrumentation, but it does not provision a collector or scrape configuration. The next operations slice must configure authenticated scraping or an OpenTelemetry Collector, Cloud Monitoring dashboards, alert policies, and alert ownership. Do not make the worker publicly accessible just to scrape metrics.

Distributed traces are not emitted yet. Add trace propagation across Temporal Workflow and Activity boundaries together with the chosen collector/exporter configuration, rather than introducing an exporter without an endpoint or credentials.
