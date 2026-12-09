-- CORTEX v5.40: auditable, non-executing security response simulations.
CREATE TABLE IF NOT EXISTS cortex_security_response_actions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  alert_id TEXT NOT NULL REFERENCES cortex_security_alerts(id) ON DELETE CASCADE,
  recommended_action TEXT NOT NULL CHECK (recommended_action IN ('review_new_device','temporary_login_cooldown','manual_session_review')),
  status TEXT NOT NULL DEFAULT 'simulated' CHECK (status IN ('simulated')),
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_security_response_user_created
  ON cortex_security_response_actions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_response_alert
  ON cortex_security_response_actions(user_id, alert_id, created_at DESC);
