-- CORTEX v5.46: expiring, revocable, read-only auditor report shares.
CREATE TABLE IF NOT EXISTS cortex_audit_shares (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, auditor_label TEXT NOT NULL, report_json TEXT NOT NULL, key_id TEXT NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, last_access_at INTEGER,
  access_count INTEGER NOT NULL DEFAULT 0 CHECK(access_count >= 0), CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_shares_user_created ON cortex_audit_shares(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_shares_active ON cortex_audit_shares(user_id,revoked_at,expires_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_access_log (
  id TEXT PRIMARY KEY, share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
  accessed_at INTEGER NOT NULL, auditor_label TEXT NOT NULL, ip_hash TEXT NOT NULL, user_agent TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cortex_auditor_access_share_time ON cortex_auditor_access_log(share_id,accessed_at DESC);
