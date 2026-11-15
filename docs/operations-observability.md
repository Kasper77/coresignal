# Worker observability

## Structured logs

The Temporal worker uses Pino and writes newline-delimited JSON to stdout. The application cycles already emit structured summaries and source/article-level failure events. The worker adds startup, shutdown, and fatal-error events. When deployed on Cloud Run, stdout/stderr are collected by the platform and can be queried in Cloud Logging.

Do not add API keys, database connection strings, source content, or full generated article text to log fields. Use stable IDs for diagnostics, and keep source/article IDs out of metric labels.

## Prometheus metrics

The worker exposes `GET /metrics` in Prometheus text exposition format on the same port as its health endpoints. The endpoint is served by the worker process and is not exposed publicly by the planned Cloud Run configuration (worker ingress is internal-only).

Metrics currently include:

| Metric                                          | Type      | Meaning                                                                                              |
| ----------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| `coresignal_worker_ready`                       | Gauge     | 1 after database and Temporal connections are established and the worker starts polling; otherwise 0 |
| `process_start_time_seconds`                    | Gauge     | Unix timestamp when this worker process started                                                      |
| `coresignal_temporal_activity_executions_total` | Counter   | Activity attempts by fixed Activity name and success/failure outcome                                 |
| `coresignal_temporal_activity_duration_seconds` | Histogram | Activity-attempt duration in seconds                                                                 |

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

## Cloud Run metrics collection

When `enable_cloud_run = true`, Terraform adds Google's Managed Service for Prometheus sidecar to the Temporal worker. The sidecar uses its default RunMonitoring configuration: it scrapes port `8080`, path `/metrics`, every 30 seconds. No public endpoint or custom collector image is required. The worker keeps internal-only ingress; the sidecar scrapes the application container over the instance-local network.

The sidecar exports these series to Cloud Monitoring as `prometheus.googleapis.com` metrics. For example:

- `prometheus.googleapis.com/coresignal_worker_ready/gauge`
- `prometheus.googleapis.com/coresignal_temporal_activity_executions_total/counter`
- `prometheus.googleapis.com/coresignal_temporal_activity_duration_seconds/histogram`

Cloud Run service, revision, configuration, and instance labels are added by the sidecar. Application labels remain bounded to the fixed Activity names and success/failure outcomes.

The worker dashboard charts readiness, Activity attempt rate, and p99 Activity duration. Terraform also defines two alert policies: readiness below 1 (or missing telemetry) for five minutes, and more than three failed Activity attempts per minute sustained for five minutes. The latter counts failed attempts, including failures that Temporal may later retry successfully.

The sidecar uses 0.25 vCPU and 256 MiB in addition to the worker container. At the default 30-second scrape interval, the current fixed metric set is approximately 72 time series per worker instance, or up to about 207,000 samples per day per continuously running instance. Managed Prometheus samples are billable; check actual ingestion and Cloud Monitoring costs after deployment.

The alert policies are created without notification channels by default. Set `monitoring_notification_channels` to existing Cloud Monitoring channel resource names to send notifications. Until an owner and channels are configured, incidents are visible in Cloud Monitoring but are not routed to a person or paging system.

## Deployment and monitoring boundary

CI validates the Terraform configuration, but it does not run `terraform apply`, create dashboards, install the sidecar, or verify ingestion in a live GCP project. The sidecar, dashboard, and alert policies are provisioned only when the approved Cloud Run deployment is enabled. Distributed traces and trace propagation across Temporal Workflow and Activity boundaries are still not implemented.
