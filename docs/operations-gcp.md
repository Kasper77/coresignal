# GCP deployment and operations

## Deployment model

CoreSignal is designed to run as two Cloud Run services in one Google Cloud region:

- **Web:** public Next.js publication service. It can scale to zero by default and checks PostgreSQL through /readyz.
- **Worker:** internal-ingress Temporal worker. It must keep at least one instance and receive CPU while idle so it can continue polling the Temporal task queue.

PostgreSQL runs on Cloud SQL with private IP. Both Cloud Run services use Direct VPC egress and the Cloud SQL connection volume mounted at /cloudsql. Application access is mediated by separate service accounts and Secret Manager IAM grants.

Container images are stored in Artifact Registry. Production deployments should reference immutable image digests.

## Provisioning sequence

1. Agree the existing GCP project, region, budget, ownership, and environment separation.
2. Create a dedicated GCS Terraform state bucket with object versioning, uniform bucket-level access, public access prevention, and restrictive IAM.
3. Initialise and validate the Terraform configuration using the instructions in the Terraform README.
4. Apply the baseline foundation only after reviewing the plan.
5. Enable and create Cloud SQL only after approving its ongoing cost. Apply the PostgreSQL schema migrations before routing application traffic.
6. Create a read-only PostgreSQL user for the web service and a separate read/write user for the worker. Add their connection URLs to database-url-web and database-url-worker, then add the OpenAI and Temporal Cloud API keys to their own Secret Manager versions. Keep all secret values outside Terraform.
7. Publish both containers to Artifact Registry and configure Temporal Cloud endpoint and namespace.
8. Deploy the web and worker services only after the schema, secrets, and immutable image references are ready.
9. Register the daily Temporal Schedule and verify a complete workflow execution before considering the service operational.

Terraform defaults enable_database and enable_cloud_run to false. The deployment flags are deliberate safety gates, not a claim that the infrastructure is already live.

## Runtime and cost constraints

- Cloud SQL uses private IP, automated backups, and point-in-time recovery. Review database tier, disk growth, backup retention, and regional pricing before provisioning.
- The worker uses one minimum instance by default and has CPU allocated while idle. It is intentionally not configured to scale to zero.
- The worker runs Google's Managed Service for Prometheus sidecar (0.25 vCPU / 256 MiB) alongside the 1 vCPU / 1 GiB worker container. This raises the configured worker instance allocation to 1.25 vCPU / 1.25 GiB; include that additional always-on capacity in the approved budget.
- The web service can scale to zero and is public only when the web_public flag is true.
- Keep database and API credentials in Secret Manager. Terraform creates secret containers and IAM bindings but never stores secret values or database passwords in state.
- Keep Terraform state in a restricted, versioned GCS bucket.
- Configure GCP budget alerts before provisioning billable services. Budget alerts notify; they do not cap spend.
- Enable the Cloud Monitoring API and grant the worker service account roles/monitoring.metricWriter. Terraform adds both and runs the official Cloud Run Managed Prometheus sidecar to scrape port 8080 at /metrics every 30 seconds. The sidecar uses the documented Alpha multi-container configuration and explicit container-dependency annotation.
- Set alert_notification_emails and alert_owner before enabling Cloud Run; verify the email channels after Terraform creates them.

## Operational checks still required

Terraform creates the worker reliability dashboard and readiness, missing-telemetry, and repeated-Activity-failure alert policies when Cloud Run is enabled. The configured email notification channels must be verified, and live metric ingestion and alert delivery must be tested before production traffic. SLOs, log-based metrics, and deployment automation remain separate work. Verify Cloud Run revision and collector health, the worker reliability dashboard, live Managed Prometheus samples, notification delivery, Temporal workflow history, PostgreSQL backups, restore procedures, and the daily publication result.
