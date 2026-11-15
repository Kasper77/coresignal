# Worker observability

## Structured logs

The Temporal worker uses Pino and writes newline-delimited JSON to stdout. The application cycles already emit structured summaries and source/article-level failure events. The worker adds startup, shutdown, and fatal-error events. When deployed on Cloud Run, stdout/stderr are collected by the platform and can be queried in Cloud Logging.

Do not add API keys, database connection strings, source content, or full generated article text to log fields. Use stable IDs for diagnostics, and keep source/article IDs out of metric labels.

## Prometheus metrics

The worker exposes `GET /metrics` in Prometheus text exposition format on the same port as its health endpoints. The endpoint is served by the worker process and is not exposed publicly by the planned Cloud Run configuration (worker ingress is internal-only). The Cloud Run service uses Google's Managed Service for Prometheus sidecar (cloud-run-gmp-sidecar:1.2.0) to scrape this endpoint over the instance-local network and write the samples to Cloud Monitoring. The sidecar uses the default RunMonitoring configuration: port 8080, path /metrics, 30-second interval. No public scrape route or custom collector is required.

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

## Production collection in Cloud Monitoring

The Temporal worker Cloud Run service runs Google's Managed Service for Prometheus sidecar alongside the worker container. The sidecar starts after the worker and shuts down before it, using Cloud Run's container-dependency annotation. It scrapes localhost:8080/metrics every 30 seconds. The worker service remains internal-ingress only; the metrics endpoint is reachable only within the instance. The sidecar writes to Managed Service for Prometheus in the same GCP project using the worker service account, which receives roles/monitoring.metricWriter for telemetry export and roles/logging.logWriter for sidecar logs.

The Terraform configuration creates:

- A **CoreSignal worker reliability** dashboard with readiness, Activity throughput, Activity failures, and p95 Activity duration.
- A **worker not ready** critical alert when coresignal_worker_ready remains below 1 for five minutes.
- A **worker metrics missing** critical alert when readiness telemetry has been absent for ten minutes.
- A **repeated Activity failures** warning when any Activity records at least three failed attempts in a rolling 15-minute window.
- Email notification channels for the configured alert_notification_emails recipients. Each channel must be verified in Cloud Monitoring before delivery is active.

Set alert_owner to the accountable on-call group and provide at least one alert_notification_emails address before enabling Cloud Run. The owner label is attached to each policy; notification recipients are explicit configuration, not guessed defaults. Alerts are created only when enable_cloud_run = true.

## Alert response and ownership

**Service owner:** the CoreSignal service owner is accountable for the worker, daily edition outcome, dashboard hygiene, and ensuring that the named on-call recipients remain valid. The configured alert_owner value should name the operational team, not an individual who may rotate out.

**First responder:** the configured on-call recipient acknowledges the incident and checks the worker reliability dashboard. Start with the alert condition and affected Activity label, then inspect Cloud Run revision logs and Temporal Workflow/Activity history for the same time window.

For a readiness or missing-telemetry alert, verify the Cloud Run revision is healthy, the worker has connected to PostgreSQL and Temporal, and the collector sidecar is running. Check the worker startup/fatal logs and the sidecar logs before changing service configuration.

For repeated Activity failures, inspect the failed Activity and its Temporal retry history. Check the corresponding dependency (PostgreSQL, Temporal, OpenAI API, or approved RSS sources), credentials/secret versions, connectivity, and provider quota/rate limits. Fix the dependency or code path first; do not increase retry limits or replay a workflow blindly. Existing ingestion, editorial, and publication operations are designed to be idempotent, but confirm the relevant workflow state before a manual retry.

After mitigation, verify that readiness returns to 1, new Activity samples arrive, the alert incident closes, and the next scheduled edition completes and is publicly readable. Record the cause, customer/product impact, mitigation, and follow-up action in the incident review.

## Alert response and ownership

**Service owner:** the CoreSignal service owner is accountable for the worker, daily edition outcome, dashboard hygiene, and ensuring that the named on-call recipients remain valid. The configured alert_owner value should name the operational team, not an individual who may rotate out.

**First responder:** the configured on-call recipient acknowledges the incident and checks the worker reliability dashboard. Start with the alert condition and affected Activity label, then inspect Cloud Run revision logs and Temporal Workflow/Activity history for the same time window.

For a readiness or missing-telemetry alert, verify the Cloud Run revision is healthy, the worker has connected to PostgreSQL and Temporal, and the collector sidecar is running. Check the worker startup/fatal logs and the sidecar logs before changing service configuration.

For repeated Activity failures, inspect the failed Activity and its Temporal retry history. Check the corresponding dependency (PostgreSQL, Temporal, OpenAI API, or approved RSS sources), credentials/secret versions, connectivity, and provider quota/rate limits. Fix the dependency or code path first; do not increase retry limits or replay a workflow blindly. Existing ingestion, editorial, and publication operations are designed to be idempotent, but confirm the relevant workflow state before a manual retry.

After mitigation, verify that readiness returns to 1, new Activity samples arrive, the alert incident closes, and the next scheduled edition completes and is publicly readable. Record the cause, customer/product impact, mitigation, and follow-up action in the incident review.

## Production acceptance check

The Terraform resources and sidecar wiring are configuration, not proof of live telemetry. After an approved Terraform apply and Cloud Run deployment:

1. Open the **CoreSignal worker reliability** dashboard and confirm the readiness series is present and equals 1.
2. Trigger or wait for a normal daily workflow and confirm the five Activity series are visible, with counters and duration histograms advancing.
3. Verify the email notification channels and perform a controlled alert test in a non-production environment.
4. Confirm that the sidecar's scrape/export logs contain no errors and that the worker's /metrics endpoint remains inaccessible from outside the internal service boundary.

Do not mark M6.5 complete until these checks pass against the deployed GCP project. CI and Terraform validation cannot prove that Cloud Monitoring has received live samples.

## Deployment boundary

Terraform defines the Cloud Run Prometheus sidecar, Cloud Monitoring dashboard, alert policies, and email notification channels. CI validates application code and Terraform configuration, but it does not apply infrastructure or prove that live samples are visible. Do not treat M6.5 as operationally complete until the deployed project's dashboard shows live readiness and Activity series and alert delivery has been tested. Do not make the worker publicly accessible just to scrape metrics.

Distributed traces are not emitted yet. Add trace propagation across Temporal Workflow and Activity boundaries as a separate slice, with an explicit collector/exporter and verified destination.
