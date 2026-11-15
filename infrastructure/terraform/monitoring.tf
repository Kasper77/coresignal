locals {
  worker_notification_channels = [
    for channel in google_monitoring_notification_channel.worker_email : channel.name
  ]
}

resource "google_monitoring_notification_channel" "worker_email" {
  for_each = var.enable_cloud_run ? toset(var.alert_notification_emails) : toset([])

  display_name = "CoreSignal worker on-call (${each.value})"
  type         = "email"
  labels = {
    email_address = each.value
  }
  enabled = true

  depends_on = [google_project_service.required]
}

resource "google_monitoring_dashboard" "worker" {
  count = var.enable_cloud_run ? 1 : 0

  dashboard_json = jsonencode({
    displayName = "CoreSignal worker reliability"
    gridLayout = {
      columns = 2
      widgets = [
        {
          title = "Worker readiness (1 = ready)"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                prometheusQuery = "coresignal_worker_ready"
                unitOverride    = "1"
              }
              plotType = "LINE"
            }]
            yAxis = {
              label = "Ready"
              scale = "LINEAR"
            }
          }
        },
        {
          title = "Activity attempts per second"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                prometheusQuery = "sum by (activity, outcome) (rate(coresignal_temporal_activity_executions_total[5m]))"
                unitOverride    = "1/s"
              }
              plotType = "LINE"
            }]
            yAxis = {
              label = "Attempts / second"
              scale = "LINEAR"
            }
          }
        },
        {
          title = "Failed Activity attempts (1h)"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                prometheusQuery = "sum by (activity) (increase(coresignal_temporal_activity_executions_total{outcome=\"failure\"}[1h]))"
                unitOverride    = "1"
              }
              plotType = "STACKED_BAR"
            }]
            yAxis = {
              label = "Failed attempts"
              scale = "LINEAR"
            }
          }
        },
        {
          title = "Activity duration p95"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                prometheusQuery = "histogram_quantile(0.95, sum by (le, activity) (rate(coresignal_temporal_activity_duration_seconds_bucket[15m])))"
                unitOverride    = "s"
              }
              plotType = "LINE"
            }]
            yAxis = {
              label = "Seconds"
              scale = "LINEAR"
            }
          }
        }
      ]
    }
  })

  depends_on = [google_project_service.required]
}

resource "google_monitoring_alert_policy" "worker_not_ready" {
  count = var.enable_cloud_run ? 1 : 0

  display_name          = "CoreSignal worker not ready"
  combiner              = "OR"
  enabled               = true
  severity              = "CRITICAL"
  notification_channels = local.worker_notification_channels
  user_labels = {
    owner   = var.alert_owner
    service = "coresignal-worker"
  }

  conditions {
    display_name = "Worker readiness below 1 for five minutes"
    condition_prometheus_query_language {
      query                     = "coresignal_worker_ready < 1"
      duration                  = "300s"
      evaluation_interval       = "60s"
      disable_metric_validation = true
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "The Temporal worker has been unready for five minutes. Check the CoreSignal worker reliability dashboard, Cloud Run worker and collector logs, PostgreSQL connectivity, Temporal Cloud connectivity, and worker startup events. The CoreSignal on-call owner is responsible for restoring readiness and verifying the next daily workflow."
  }

  depends_on = [google_project_service.required]
}

resource "google_monitoring_alert_policy" "worker_metrics_missing" {
  count = var.enable_cloud_run ? 1 : 0

  display_name          = "CoreSignal worker metrics missing"
  combiner              = "OR"
  enabled               = true
  severity              = "CRITICAL"
  notification_channels = local.worker_notification_channels
  user_labels = {
    owner   = var.alert_owner
    service = "coresignal-worker"
  }

  conditions {
    display_name = "No worker readiness samples for ten minutes"
    condition_prometheus_query_language {
      query                     = "absent_over_time(coresignal_worker_ready[10m])"
      duration                  = "0s"
      evaluation_interval       = "60s"
      disable_metric_validation = true
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "No worker readiness samples have reached Managed Service for Prometheus for ten minutes. Check the Cloud Run revision, Managed Prometheus sidecar logs, the worker /metrics endpoint, and the worker service account monitoring.metricWriter permission. Do not expose /metrics publicly as a workaround."
  }

  depends_on = [google_project_service.required]
}

resource "google_monitoring_alert_policy" "worker_activity_failures" {
  count = var.enable_cloud_run ? 1 : 0

  display_name          = "CoreSignal repeated Activity failures"
  combiner              = "OR"
  enabled               = true
  severity              = "WARNING"
  notification_channels = local.worker_notification_channels
  user_labels = {
    owner   = var.alert_owner
    service = "coresignal-worker"
  }

  conditions {
    display_name = "Three or more failures for an Activity in fifteen minutes"
    condition_prometheus_query_language {
      query                     = "sum by (activity) (increase(coresignal_temporal_activity_executions_total{outcome=\"failure\"}[15m])) >= 3"
      duration                  = "0s"
      evaluation_interval       = "60s"
      disable_metric_validation = true
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "A Temporal Activity has failed at least three times in fifteen minutes. Inspect the activity label and Temporal retry history, then check PostgreSQL, Temporal Cloud, OpenAI API, approved RSS sources, credentials, and provider quotas. Resolve the dependency or code failure before retrying; verify idempotent state and the next daily publication after recovery."
  }

  depends_on = [google_project_service.required]
}
