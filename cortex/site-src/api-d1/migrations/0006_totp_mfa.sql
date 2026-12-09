-- CORTEX v5.34: encrypted TOTP authenticator enrollment.
ALTER TABLE cortex_users ADD COLUMN mfa_secret_enc TEXT;
ALTER TABLE cortex_users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cortex_users ADD COLUMN mfa_enabled_at INTEGER;
CREATE INDEX IF NOT EXISTS cortex_users_mfa_enabled ON cortex_users(mfa_enabled, status);
