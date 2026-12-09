CREATE TABLE IF NOT EXISTS cortex_security_policies (
  user_id TEXT PRIMARY KEY REFERENCES cortex_users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'monitor' CHECK(mode IN ('monitor','enforce')),
  alert_on_new_device INTEGER NOT NULL DEFAULT 1 CHECK(alert_on_new_device IN (0,1)),
  alert_on_repeated_failures INTEGER NOT NULL DEFAULT 1 CHECK(alert_on_repeated_failures IN (0,1)),
  repeated_failure_threshold INTEGER NOT NULL DEFAULT 4 CHECK(repeated_failure_threshold BETWEEN 2 AND 20),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cortex_security_policies_updated ON cortex_security_policies(updated_at);
