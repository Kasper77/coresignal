variable "monitoring_notification_channels" {
  description = "Existing Cloud Monitoring notification channel resource names for worker alert policies. Leave empty to create console-visible incidents without sending notifications."
  type        = list(string)
  default     = []
}
