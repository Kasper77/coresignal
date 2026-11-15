variable "project_id" {
  description = "Existing Google Cloud project ID. Terraform does not create projects."
  type        = string
  validation {
    condition     = length(trimspace(var.project_id)) > 0
    error_message = "project_id must be set to an existing Google Cloud project."
  }
}
variable "region" {
  description = "Google Cloud region for Cloud Run, Artifact Registry, and Cloud SQL."
  type        = string
  default     = "europe-west1"
}
variable "environment" {
  description = "Short environment name used in resource names and labels."
  type        = string
  default     = "prod"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{0,10}$", var.environment))
    error_message = "environment must be 1-11 lowercase letters, digits, or hyphens and start with a letter."
  }
}
variable "app_name" {
  description = "Short application identifier used in resource names."
  type        = string
  default     = "coresignal"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,14}$", var.app_name))
    error_message = "app_name must be 2-15 lowercase letters, digits, or hyphens and start with a letter."
  }
}
variable "labels" {
  description = "Additional labels applied to supported resources."
  type        = map(string)
  default     = {}
}
variable "enable_database" {
  description = "Create the billable Cloud SQL instance and application database. Keep false until project, region, and budget are approved."
  type        = bool
  default     = false
}
variable "database_name" {
  description = "PostgreSQL database created inside the Cloud SQL instance."
  type        = string
  default     = "coresignal"
}
variable "database_tier" {
  description = "Cloud SQL machine tier. Review regional pricing before enabling the database."
  type        = string
  default     = "db-custom-1-3840"
}
variable "database_disk_size_gb" {
  description = "Initial Cloud SQL SSD size in GiB; automatic storage increase is enabled."
  type        = number
  default     = 20
  validation {
    condition     = var.database_disk_size_gb >= 10
    error_message = "database_disk_size_gb must be at least 10 GiB."
  }
}
variable "database_deletion_protection" {
  description = "Protect the Cloud SQL instance against accidental Terraform deletion."
  type        = bool
  default     = true
}
variable "cloud_run_subnet_cidr" {
  description = "Non-overlapping subnet range used by Cloud Run Direct VPC egress."
  type        = string
  default     = "10.20.0.0/24"
}
variable "enable_cloud_run" {
  description = "Create Cloud Run web and Temporal worker services. Requires the database, pushed images, populated Secret Manager versions, and Temporal Cloud settings."
  type        = bool
  default     = false
  validation {
    condition = !var.enable_cloud_run || (
      var.enable_database &&
      var.web_image != null &&
      try(trimspace(var.web_image) != "", false) &&
      var.worker_image != null &&
      try(trimspace(var.worker_image) != "", false) &&
      length(trimspace(var.temporal_address)) > 0 &&
      length(trimspace(var.temporal_namespace)) > 0 &&
      length(var.alert_notification_emails) > 0
    )
    error_message = "enable_cloud_run requires enable_database=true, non-empty image references and Temporal settings, plus at least one alert_notification_emails recipient."
  }
}
variable "web_image" {
  description = "Immutable Artifact Registry image reference for the web container (prefer a digest)."
  type        = string
  default     = null
  nullable    = true
}
variable "worker_image" {
  description = "Immutable Artifact Registry image reference for the Temporal worker container (prefer a digest)."
  type        = string
  default     = null
  nullable    = true
}
variable "web_public" {
  description = "Allow unauthenticated internet access to the public publication website."
  type        = bool
  default     = true
}
variable "web_min_instances" {
  description = "Minimum number of web instances; zero permits scale-to-zero."
  type        = number
  default     = 0
}
variable "web_max_instances" {
  description = "Maximum number of web instances."
  type        = number
  default     = 5
  validation {
    condition     = var.web_max_instances >= var.web_min_instances && var.web_max_instances >= 1
    error_message = "web_max_instances must be at least web_min_instances and at least 1."
  }
}
variable "worker_min_instances" {
  description = "Keep at least one Temporal worker polling for tasks; this has ongoing compute cost."
  type        = number
  default     = 1
}
variable "worker_max_instances" {
  description = "Maximum number of Temporal worker instances."
  type        = number
  default     = 1
  validation {
    condition     = var.worker_max_instances >= var.worker_min_instances && var.worker_min_instances >= 1
    error_message = "The worker must keep at least one instance and max must be greater than or equal to min."
  }
}
variable "temporal_address" {
  description = "Temporal Cloud gRPC endpoint, without a scheme."
  type        = string
  default     = ""
}
variable "temporal_namespace" {
  description = "Temporal Cloud namespace."
  type        = string
  default     = ""
}
variable "temporal_task_queue" {
  description = "Task queue polled by the CoreSignal Temporal worker."
  type        = string
  default     = "coresignal-daily"
}
variable "temporal_schedule_id" {
  description = "Temporal Schedule identifier."
  type        = string
  default     = "coresignal-daily-edition"
}
variable "temporal_daily_cron" {
  description = "Daily Temporal Schedule cron expression (Temporal evaluates it in UTC by default)."
  type        = string
  default     = "0 6 * * *"
}
variable "openai_model" {
  description = "Editorial generation model name."
  type        = string
  default     = "gpt-6-astra"
}
variable "ranking_minimum_score" {
  description = "Minimum article score required for inclusion in a daily edition."
  type        = number
  default     = 45
}
variable "database_url_web_secret_version" {
  description = "Pinned Secret Manager version for the read-only web DATABASE_URL. Create the version outside Terraform."
  type        = string
  default     = "1"
}
variable "database_url_worker_secret_version" {
  description = "Pinned Secret Manager version for the read/write worker DATABASE_URL. Create the version outside Terraform."
  type        = string
  default     = "1"
}
variable "openai_api_key_secret_version" {
  description = "Pinned Secret Manager version for OPENAI_API_KEY. Create the version outside Terraform."
  type        = string
  default     = "1"
}
variable "temporal_api_key_secret_version" {
  description = "Pinned Secret Manager version for TEMPORAL_API_KEY. Create the version outside Terraform."
  type        = string
  default     = "1"
}


variable "alert_owner" {
  description = "Stable on-call owner label attached to CoreSignal worker alert policies."
  type        = string
  default     = "coresignal-oncall"

  validation {
    condition     = can(regex("^[a-z][a-z0-9_-]{1,62}$", var.alert_owner))
    error_message = "alert_owner must be a lowercase label value containing letters, digits, underscores, or hyphens."
  }
}

variable "alert_notification_emails" {
  description = "Email notification recipients for production worker alerts. Each channel must be verified in Cloud Monitoring after creation."
  type        = list(string)
  default     = []

  validation {
    condition = alltrue([
      for address in var.alert_notification_emails :
      can(regex("^[^@ ]+@[^@ ]+\\.[^@ ]+$", address))
    ])
    error_message = "Each alert_notification_emails entry must be a valid email address."
  }
}
