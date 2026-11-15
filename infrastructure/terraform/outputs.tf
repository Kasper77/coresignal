output "artifact_registry_repository" {
  description = "Docker repository prefix for immutable web and worker image references."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}
output "database_instance_connection_name" {
  description = "Cloud SQL connection name. Null until enable_database is true."
  value       = try(google_sql_database_instance.core[0].connection_name, null)
}
output "database_url_web_secret_id" {
  description = "Secret Manager resource ID for the read-only web PostgreSQL DATABASE_URL."
  value       = google_secret_manager_secret.runtime["database-url-web"].id
}
output "database_url_worker_secret_id" {
  description = "Secret Manager resource ID for the read/write worker PostgreSQL DATABASE_URL."
  value       = google_secret_manager_secret.runtime["database-url-worker"].id
}
output "openai_api_key_secret_id" {
  description = "Secret Manager resource ID for the OpenAI API key."
  value       = google_secret_manager_secret.runtime["openai-api-key"].id
}
output "temporal_api_key_secret_id" {
  description = "Secret Manager resource ID for the Temporal Cloud API key."
  value       = google_secret_manager_secret.runtime["temporal-api-key"].id
}
output "web_service_url" {
  description = "Public web URL. Null until enable_cloud_run is true."
  value       = try(google_cloud_run_v2_service.web[0].uri, null)
}
output "web_service_account" {
  description = "Service account used by the public web service."
  value       = google_service_account.web.email
}
output "worker_service_account" {
  description = "Service account used by the Temporal worker."
  value       = google_service_account.worker.email
}


output "worker_monitoring_dashboard_name" {
  description = "Cloud Monitoring dashboard for the Temporal worker. Null until Cloud Run is enabled."
  value       = try(google_monitoring_dashboard.worker[0].name, null)
}

output "worker_not_ready_alert_policy_name" {
  description = "Alert policy resource name for sustained worker un-readiness."
  value       = try(google_monitoring_alert_policy.worker_not_ready[0].name, null)
}

output "worker_metrics_missing_alert_policy_name" {
  description = "Alert policy resource name for missing worker telemetry."
  value       = try(google_monitoring_alert_policy.worker_metrics_missing[0].name, null)
}

output "worker_activity_failures_alert_policy_name" {
  description = "Alert policy resource name for repeated Activity failures."
  value       = try(google_monitoring_alert_policy.worker_activity_failures[0].name, null)
}
