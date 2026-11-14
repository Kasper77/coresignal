# ADR 0005: Run applications on Google Cloud Run

- Status: Accepted

## Context

The product needs managed application hosting on GCP without adopting Kubernetes operations.

## Decision

Deploy the web and worker applications to Cloud Run and PostgreSQL to Cloud SQL. Provision infrastructure with Terraform.

## Consequences

- Web and worker have independent deployment and scaling controls.
- Worker minimum instances and instance-based billing must be configured so Temporal polling is not interrupted by scale-to-zero.
- Cloud SQL connectivity, secrets, IAM, and networking are explicit infrastructure concerns.
