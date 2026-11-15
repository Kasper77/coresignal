locals {
  worker_ready_metric_filter = <<-EOT
    metric.type = "prometheus.googleapis.com/coresignal_worker_ready/gauge"
    AND resource.type = "prometheus_target"
    AND metric.label.service_name = "${local.resource_prefix}-worker"
  EOT

  worker_activity_executions_metric_filter = <<-EOT
    metric.type = "prometheus.googleapis.com/coresignal_temporal_activity_executions_total/counter"
    AND resource.type = "prometheus_target"
    AND metric.label.service_name = "${local.resource_prefix}-worker"
  EOT

  worker_activity_duration_metric_filter = <<-EOT
    metric.type = "prometheus.googleapis.com/coresignal_temporal_activity_duration_seconds/histogram"
    AND resource.type = "prometheus_target"
    AND metric.label.service_name = "${local.resource_prefix}-worker"
  EOT
}

resource "google_project_iam_member" "worker_monitoring_metric_writer" {
  count   = var.enable_cloud_run ? 1 : 0
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_project_iam_member" "worker_logging_log_writer" {
  count   = var.enable_cloud_run ? 1 : 0
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_monitoring_dashboard" "worker" {
  count   = var.enable_cloud_run ? 1 : 0
  project = var.project_id

  dashboard_json = jsonencode({
    displayName = "${local.resource_prefix} — worker operations"
    mosaicLayout = {
      columns = 2
      tiles = [
        {
          xPos   = 0
          yPos   = 0
          width  = 1
          height = 1
          widget = {
            title = "Worker readiness"
            xyChart = {
              dataSets = [{
                plotType = "LINE"
                timeSeriesQuery = {
                  timeSeriesFilter = {
                    filter = local.worker_ready_metric_filter
                    aggregation = {
                      alignmentPeriod  = "60s"
                      perSeriesAligner = "ALIGN_MEAN"
                    }
                  }
                }
              }]
              yAxis = {
                label = "Ready (1 = ready)"
                scale = "LINEAR"
              }
            }
          }
        },
        {
          xPos   = 1
          yPos   = 0
          width  = 1
          height = 1
          widget = {
            title = "Temporal Activity attempts per second"
            xyChart = {
              dataSets = [{
                plotType = "LINE"
                timeSeriesQuery = {
                  timeSeriesFilter = {
                    filter = local.worker_activity_executions_metric_filter
                    aggregation = {
                      alignmentPeriod    = "60s"
                      perSeriesAligner   = "ALIGN_RATE"
                      crossSeriesReducer = "REDUCE_SUM"
                      groupByFields = [
                        "metric.label.activity",
                        "metric.label.outcome"
                      ]
                    }
                  }
                }
              }]
              yAxis = {
                label = "Attempts / second"
                scale = "LINEAR"
              }
            }
          }
        },
        {
          xPos   = 0
          yPos   = 1
          width  = 2
          height = 1
          widget = {
            title = "Temporal Activity p99 duration"
            xyChart = {
              dataSets = [{
                plotType = "LINE"
                timeSeriesQuery = {
                  timeSeriesFilter = {
                    filter = local.worker_activity_duration_metric_filter
                    aggregation = {
                      alignmentPeriod  = "300s"
                      perSeriesAligner = "ALIGN_PERCENTILE_99"
                    }
                  }
                }
              }]
              yAxis = {
                label = "Seconds"
                scale = "LINEAR"
              }
            }
          }
        }
      ]
    }
  })

  depends_on = [google_project_service.required]
}

resource "google_monitoring_alert_policy" "worker_not_ready" {
  count        = var.enable_cloud_run ? 1 : 0
  project      = var.project_id
  display_name = "${local.resource_prefix}: Temporal worker not ready"
  combiner     = "OR"

  conditions {
    display_name = "Worker readiness below 1 or metrics missing"

    condition_threshold {
      filter          = local.worker_ready_metric_filter
      comparison      = "COMPARISON_LT"
      threshold_value = 1
      duration        = "300s"

      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_MIN"
      }

      evaluation_missing_data = "EVALUATION_MISSING_DATA_ACTIVE"
    }
  }

  notification_channels = var.monitoring_notification_channels
  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = "The CoreSignal Temporal worker has reported not-ready or stopped exporting its readiness metric for at least five minutes. Check the Cloud Run revision logs, PostgreSQL connectivity, Temporal Cloud connectivity, and the Prometheus sidecar before restarting the service."
  }

  user_labels = local.common_labels
  depends_on  = [google_project_service.required]
}

resource "google_monitoring_alert_policy" "worker_activity_failure_rate" {
  count        = var.enable_cloud_run ? 1 : 0
  project      = var.project_id
  display_name = "${local.resource_prefix}: Temporal Activity failure rate elevated"
  combiner     = "OR"

  conditions {
    display_name = "More than three failed Activity attempts per minute for five minutes"

    condition_threshold {
      filter          = "${local.worker_activity_executions_metric_filter} AND metric.label.outcome = \"failure\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0.05
      duration        = "300s"

      aggregations {
        alignment_period     = "60s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
      }

      evaluation_missing_data = "EVALUATION_MISSING_DATA_NO_OP"
    }
  }

  notification_channels = var.monitoring_notification_channels
  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = "The worker has sustained more than three failed Temporal Activity attempts per minute for five minutes. Inspect Activity names, Temporal retry history, OpenAI/database dependency health, and Cloud Run logs. This metric counts failed attempts, including attempts that Temporal may later retry successfully."
  }

  user_labels = local.common_labels
  depends_on  = [google_project_service.required]
}
