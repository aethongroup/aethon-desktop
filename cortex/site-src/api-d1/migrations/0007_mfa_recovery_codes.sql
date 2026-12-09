-- CORTEX v5.35: one-time MFA recovery codes; only SHA-256 digests are stored.
CREATE TABLE IF NOT EXISTS cortex_mfa_recovery_codes (
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, code_hash)
);
CREATE INDEX IF NOT EXISTS cortex_mfa_recovery_user ON cortex_mfa_recovery_codes(user_id, created_at);
