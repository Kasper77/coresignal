# Terraform

The GCP foundation is intentionally not provisioned yet. The next infrastructure step is to define project/region inputs, required APIs, Artifact Registry, Cloud Run services, Cloud SQL, IAM/service accounts, Secret Manager bindings, and networking.

Do not commit credentials or project-specific secrets. Keep state in a secured remote GCS backend before managing shared environments.
