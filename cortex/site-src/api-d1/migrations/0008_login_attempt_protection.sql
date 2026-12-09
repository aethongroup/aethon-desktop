-- Persistent per-email/per-IP failed-login throttling.
-- Both identifiers are SHA-256 digests; raw email/IP values are never stored here.
CREATE TABLE IF NOT EXISTS cortex_login_attempts (
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cortex_login_attempts_pair_time
  ON cortex_login_attempts(email_hash, ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_cortex_login_attempts_created
  ON cortex_login_attempts(created_at);
