-- CORTEX v5.48: encrypted auditor TOTP, one-time recovery codes and session controls.
ALTER TABLE cortex_auditor_users ADD COLUMN mfa_secret_enc TEXT;
ALTER TABLE cortex_auditor_users ADD COLUMN mfa_pending_secret_enc TEXT;
ALTER TABLE cortex_auditor_users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK(mfa_enabled IN (0,1));
ALTER TABLE cortex_auditor_users ADD COLUMN mfa_enabled_at INTEGER;
CREATE TABLE IF NOT EXISTS cortex_auditor_recovery_codes (
 auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 code_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(auditor_user_id,code_hash)
);
CREATE TABLE IF NOT EXISTS cortex_auditor_security_events (
 id TEXT PRIMARY KEY, auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 event TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auditor_security_events_user_time ON cortex_auditor_security_events(auditor_user_id,created_at DESC);
