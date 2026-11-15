# GCP infrastructure (Terraform)

This directory defines the parameterised GCP foundation for CoreSignal. It manages required APIs, private networking, Artifact Registry, Secret Manager secret containers, separate runtime service accounts, and optional Cloud SQL and Cloud Run services.

## Safety defaults

- enable_database and enable_cloud_run both default to false. The default plan does not create a Cloud SQL instance or Cloud Run services.
- Cloud SQL is billable once enabled. Review the tier, region, disk growth, and backup configuration before applying.
- The Temporal worker keeps one instance with CPU allocated while idle. That is required for continuous polling and incurs ongoing compute cost once deployed.
- Terraform creates Secret Manager containers and IAM bindings, but not secret values or versions. Database/API credentials stay outside Terraform state.
- Terraform creates the PostgreSQL database but not a password-bearing user. Create the restricted application user through a secured database session, then add its connection URI as a Secret Manager version.
- Cloud SQL uses private IP. Both Cloud Run services use Direct VPC egress and a Cloud SQL socket mount.

## Remote state

Create a dedicated GCS bucket before initialising Terraform. Enable object versioning, uniform bucket-level access, public access prevention, and restrictive IAM. Do not store state in the application bucket.

The backend is declared as GCS without a hard-coded bucket. Initialise it with:

~~~bash
cd infrastructure/terraform
terraform init \
  -backend-config="bucket=YOUR_TERRAFORM_STATE_BUCKET" \
  -backend-config="prefix=coresignal/prod"
~~~

Configure a local terraform.tfvars from terraform.tfvars.example. The local file is ignored by Git. CI uses terraform init -backend=false for validation and does not authenticate to GCP.

## Configure and inspect

~~~bash
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars and set an existing project_id and approved region.

terraform fmt -recursive
terraform validate
terraform plan -var-file=terraform.tfvars
~~~

Apply only after reviewing the complete plan and confirming the project, region, budget, and approvals:

~~~bash
terraform apply -var-file=terraform.tfvars
~~~

The baseline plan enables required APIs and creates the network, Artifact Registry, service accounts, IAM grants, and empty Secret Manager secrets. It does not create the billable database or Cloud Run services while their flags remain false.

## Database and runtime secrets

After the GCP foundation has been approved and applied:

1. Set enable_database = true, review the Cloud SQL tier, disk, backups, and region in the plan, then apply.
2. Create a dedicated least-privilege PostgreSQL application user in a secured database administration session.
3. Build a DATABASE_URL using the Cloud SQL Unix socket path:

   postgresql://DB_USER:URL_ENCODED_PASSWORD@/DATABASE_NAME?host=/cloudsql/PROJECT_ID:REGION:INSTANCE_NAME

4. Add the database URL, OpenAI key, and Temporal Cloud API key as new Secret Manager versions. Do this outside Terraform; never commit the values.
5. Pin the secret version numbers in terraform.tfvars for repeatable Cloud Run revisions.

Before setting enable_cloud_run = true, publish both images to the Artifact Registry repository and set web_image, worker_image, temporal_address, and temporal_namespace. Use immutable image digests, not mutable tags. The referenced Secret Manager versions must already exist.

The worker defaults to one minimum and one maximum instance with CPU always allocated. This matches the current long-running Temporal polling model; do not scale it to zero. Review its always-on cost before deployment.

## Deployment boundary

This Terraform module describes the resources; it does not run terraform apply, push container images, create a Temporal Cloud namespace, run database migrations, or deploy anything by itself. CI validates Terraform syntax only and uses no GCP credentials. Image publishing, migration execution, controlled service rollout, rollback, dashboards, alerts, and budget alerts remain separate deployment/operations work.

Do not provision production infrastructure until the GCP project, region, budget, and operational ownership are agreed. See [GCP deployment and operations](../../docs/operations-gcp.md).
