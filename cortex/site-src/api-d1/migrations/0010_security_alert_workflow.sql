-- CORTEX v5.38: lifecycle management for security alerts.
ALTER TABLE cortex_security_alerts ADD COLUMN resolved_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_resolved
  ON cortex_security_alerts(user_id, resolved_at, acknowledged_at, created_at DESC);
