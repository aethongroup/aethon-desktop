-- CORTEX v5.30 device registry migration
CREATE TABLE IF NOT EXISTS cortex_devices (
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  label TEXT NOT NULL, platform TEXT NOT NULL, created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL, revoked_at INTEGER,
  PRIMARY KEY(user_id, id)
);
CREATE INDEX IF NOT EXISTS cortex_devices_user_active ON cortex_devices(user_id, revoked_at, last_seen_at);
