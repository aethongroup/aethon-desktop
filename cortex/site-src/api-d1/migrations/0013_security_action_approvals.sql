-- CORTEX v5.41: account-scoped, expiring approvals for sensitive security actions.
CREATE TABLE IF NOT EXISTS cortex_security_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK(action_type IN ('revoke_session')),
  target_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','expired','failed')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  decided_at INTEGER,
  CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_security_approvals_user_created ON cortex_security_approvals(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_approvals_pending ON cortex_security_approvals(user_id,status,expires_at);
