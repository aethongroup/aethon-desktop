-- CORTEX v5.37: persistent account security alerts.
CREATE TABLE IF NOT EXISTS cortex_security_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('low','medium','high','critical')),
  title TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  acknowledged_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_created
  ON cortex_security_alerts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_open
  ON cortex_security_alerts(user_id, acknowledged_at, created_at DESC);
