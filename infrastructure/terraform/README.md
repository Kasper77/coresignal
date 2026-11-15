# GCP infrastructure (Terraform)

The GCP foundation is intentionally not provisioned yet. The next infrastructure step is to define project/region inputs, required APIs, Artifact Registry, Cloud Run services, Cloud SQL, IAM/service accounts, Secret Manager bindings, and networking.

Do not commit credentials or project-specific secrets. Keep state in a secured remote GCS backend before managing shared environments.


This directory is the parameterised GCP foundation for CoreSignal. It defines the Artifact Registry repository, private networking, secret containers, runtime service accounts, optional Cloud SQL, and optional Cloud Run web and worker services.

Safety defaults:
- enable_database=false and enable_cloud_run=false. No Cloud SQL instance or Cloud Run service is created by the default plan.
- The worker keeps one instance with CPU allocated while idle. That is required for continuous Temporal polling and incurs ongoing compute cost once deployed.
- Secret Manager secret containers are managed by Terraform; secret values and versions are populated separately and never enter Terraform state.
- The database and its password-bearing application user are separated. Terraform creates the database but not a password-bearing user; create the application user through a secured database session and add its URL as a secret.
- Cloud SQL uses private IP. Both Cloud Run services use Direct VPC egress and a Cloud SQL socket mount.

Remote state:
Create a dedicated GCS bucket before initialising Terraform. Enable object versioning, uniform bucket-level access, public access prevention, and restrictive IAM. Then run:

~~~bash
terraform init \
  -backend-config="bucket=YOUR_TERRAFORM_STATE_BUCKET" \
  -backend-config="prefix=coresignal/prod"
~~~

Configure a local terraform.tfvars from terraform.tfvars.example. CI uses terraform init -backend=false for validation and does not authenticate to GCP.

Review the full plan and approve project, region, budget, and operational ownership before applying. Cloud SQL and the always-on worker are billable. See docs/operations-gcp.md for the provisioning sequence and production boundaries.
