locals {
  resource_prefix = "${var.app_name}-${var.environment}"
  common_labels = merge(
    {
      app         = var.app_name
      environment = var.environment
      managed_by  = "terraform"
    },
    var.labels
  )
}
resource "google_project_service" "required" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "compute.googleapis.com",
    "iam.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "servicenetworking.googleapis.com",
    "serviceusage.googleapis.com",
    "sqladmin.googleapis.com"
  ])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}
resource "google_compute_network" "core" {
  name                    = "${local.resource_prefix}-vpc"
  auto_create_subnetworks = false
  routing_mode            = "REGIONAL"
  depends_on              = [google_project_service.required]
}
resource "google_compute_subnetwork" "cloud_run" {
  name                     = "${local.resource_prefix}-cloud-run"
  region                   = var.region
  network                  = google_compute_network.core.id
  ip_cidr_range            = var.cloud_run_subnet_cidr
  private_ip_google_access = true
}
resource "google_compute_global_address" "private_services" {
  name          = "${local.resource_prefix}-private-services"
  address_type  = "INTERNAL"
  purpose       = "VPC_PEERING"
  prefix_length = 16
  network       = google_compute_network.core.id
}
resource "google_service_networking_connection" "private_services" {
  network                 = google_compute_network.core.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_services.name]
  depends_on              = [google_project_service.required]
}
resource "google_artifact_registry_repository" "images" {
  location      = var.region
  repository_id = "${local.resource_prefix}-images"
  description   = "CoreSignal production web and worker container images"
  format        = "DOCKER"
  labels        = local.common_labels
  depends_on    = [google_project_service.required]
}
resource "google_secret_manager_secret" "runtime" {
  for_each = toset([
    "database-url-web",
    "database-url-worker",
    "openai-api-key",
    "temporal-api-key"
  ])
  secret_id = "${local.resource_prefix}-${each.key}"
  replication {
    auto {}
  }
  labels     = local.common_labels
  depends_on = [google_project_service.required]
}
resource "google_service_account" "web" {
  account_id   = "${local.resource_prefix}-web"
  display_name = "CoreSignal web runtime"
  depends_on   = [google_project_service.required]
}
resource "google_service_account" "worker" {
  account_id   = "${local.resource_prefix}-worker"
  display_name = "CoreSignal Temporal worker runtime"
  depends_on   = [google_project_service.required]
}
resource "google_project_iam_member" "web_cloud_sql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.web.email}"
}
resource "google_project_iam_member" "worker_cloud_sql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_project_iam_member" "worker_monitoring_metric_writer" {
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_project_iam_member" "worker_logging_log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_secret_manager_secret_iam_member" "web_database_url" {
  secret_id = google_secret_manager_secret.runtime["database-url-web"].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.web.email}"
}
resource "google_secret_manager_secret_iam_member" "worker_database_url" {
  secret_id = google_secret_manager_secret.runtime["database-url-worker"].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_secret_manager_secret_iam_member" "worker_openai_api_key" {
  secret_id = google_secret_manager_secret.runtime["openai-api-key"].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_secret_manager_secret_iam_member" "worker_temporal_api_key" {
  secret_id = google_secret_manager_secret.runtime["temporal-api-key"].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}
resource "google_sql_database_instance" "core" {
  count               = var.enable_database ? 1 : 0
  name                = "${local.resource_prefix}-postgres"
  region              = var.region
  database_version    = "POSTGRES_16"
  deletion_protection = var.database_deletion_protection
  settings {
    tier              = var.database_tier
    disk_type         = "PD_SSD"
    disk_size         = var.database_disk_size_gb
    disk_autoresize   = true
    availability_type = "ZONAL"
    user_labels       = local.common_labels
    backup_configuration {
      enabled                        = true
      start_time                     = "03:00"
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      backup_retention_settings {
        retained_backups = 7
        retention_unit   = "COUNT"
      }
    }
    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.core.id
    }
    maintenance_window {
      day          = 7
      hour         = 3
      update_track = "stable"
    }
  }
  depends_on = [google_service_networking_connection.private_services]
}
resource "google_sql_database" "core" {
  count    = var.enable_database ? 1 : 0
  name     = var.database_name
  instance = google_sql_database_instance.core[0].name
}
resource "google_cloud_run_v2_service" "web" {
  count               = var.enable_cloud_run ? 1 : 0
  name                = "${local.resource_prefix}-web"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = true
  template {
    service_account                  = google_service_account.web.email
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    max_instance_request_concurrency = 80
    scaling {
      min_instance_count = var.web_min_instances
      max_instance_count = var.web_max_instances
    }
    vpc_access {
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.core.name
        subnetwork = google_compute_subnetwork.cloud_run.name
      }
    }
    containers {
      image = var.web_image
      ports {
        container_port = 8080
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "PORT"
        value = "8080"
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.runtime["database-url-web"].secret_id
            version = var.database_url_web_secret_version
          }
        }
      }
      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
      startup_probe {
        initial_delay_seconds = 5
        period_seconds        = 10
        timeout_seconds       = 5
        failure_threshold     = 12
        http_get {
          path = "/healthz"
          port = 8080
        }
      }
      liveness_probe {
        period_seconds    = 30
        timeout_seconds   = 5
        failure_threshold = 3
        http_get {
          path = "/healthz"
          port = 8080
        }
      }
      readiness_probe {
        period_seconds    = 10
        timeout_seconds   = 5
        failure_threshold = 3
        http_get {
          path = "/readyz"
          port = 8080
        }
      }
      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }
    }
    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.core[0].connection_name]
      }
    }
  }
  depends_on = [
    google_project_service.required,
    google_sql_database.core,
    google_project_iam_member.web_cloud_sql_client,
    google_secret_manager_secret_iam_member.web_database_url
  ]
}
resource "google_cloud_run_v2_service" "worker" {
  count               = var.enable_cloud_run ? 1 : 0
  name                = "${local.resource_prefix}-worker"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  deletion_protection = true
  annotations = {
    "run.googleapis.com/launch-stage"   = "ALPHA"
    "run.googleapis.com/cpu-throttling" = "false"
  }
  template {
    service_account       = google_service_account.worker.email
    execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
    annotations = {
      "run.googleapis.com/container-dependencies" = jsonencode({
        collector = ["worker"]
      })
    }
    scaling {
      min_instance_count = var.worker_min_instances
      max_instance_count = var.worker_max_instances
    }
    vpc_access {
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.core.name
        subnetwork = google_compute_subnetwork.cloud_run.name
      }
    }
    containers {
      name  = "worker"
      image = var.worker_image
      ports {
        container_port = 8080
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "PORT"
        value = "8080"
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.runtime["database-url-worker"].secret_id
            version = var.database_url_worker_secret_version
          }
        }
      }
      env {
        name = "OPENAI_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.runtime["openai-api-key"].secret_id
            version = var.openai_api_key_secret_version
          }
        }
      }
      env {
        name = "TEMPORAL_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.runtime["temporal-api-key"].secret_id
            version = var.temporal_api_key_secret_version
          }
        }
      }
      env {
        name  = "TEMPORAL_ADDRESS"
        value = var.temporal_address
      }
      env {
        name  = "TEMPORAL_NAMESPACE"
        value = var.temporal_namespace
      }
      env {
        name  = "TEMPORAL_TASK_QUEUE"
        value = var.temporal_task_queue
      }
      env {
        name  = "TEMPORAL_SCHEDULE_ID"
        value = var.temporal_schedule_id
      }
      env {
        name  = "TEMPORAL_DAILY_CRON"
        value = var.temporal_daily_cron
      }
      env {
        name  = "OPENAI_MODEL"
        value = var.openai_model
      }
      env {
        name  = "RANKING_MINIMUM_SCORE"
        value = tostring(var.ranking_minimum_score)
      }
      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        # A Temporal worker must keep polling while idle.
        cpu_idle = false
      }
      startup_probe {
        initial_delay_seconds = 5
        period_seconds        = 10
        timeout_seconds       = 5
        failure_threshold     = 18
        http_get {
          path = "/healthz"
          port = 8080
        }
      }
      liveness_probe {
        period_seconds    = 30
        timeout_seconds   = 5
        failure_threshold = 3
        http_get {
          path = "/healthz"
          port = 8080
        }
      }
      readiness_probe {
        period_seconds    = 10
        timeout_seconds   = 5
        failure_threshold = 3
        http_get {
          path = "/readyz"
          port = 8080
        }
      }
      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }
    }
    containers {
      name  = "collector"
      image = "us-docker.pkg.dev/cloud-ops-agents-artifacts/cloud-run-gmp-sidecar/cloud-run-gmp-sidecar:1.2.0"
      resources {
        limits = {
          cpu    = "0.25"
          memory = "256Mi"
        }
        cpu_idle = false
      }
    }
    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.core[0].connection_name]
      }
    }
  }
  depends_on = [
    google_project_service.required,
    google_sql_database.core,
    google_project_iam_member.worker_cloud_sql_client,
    google_project_iam_member.worker_monitoring_metric_writer,
    google_project_iam_member.worker_logging_log_writer,
    google_secret_manager_secret_iam_member.worker_database_url,
    google_secret_manager_secret_iam_member.worker_openai_api_key,
    google_secret_manager_secret_iam_member.worker_temporal_api_key
  ]
}
resource "google_cloud_run_v2_service_iam_member" "web_public" {
  count    = var.enable_cloud_run && var.web_public ? 1 : 0
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.web[0].name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
