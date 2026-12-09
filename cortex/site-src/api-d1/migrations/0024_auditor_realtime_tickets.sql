-- v5.57: one-time, short-lived WebSocket tickets for independent auditor identities.
CREATE TABLE IF NOT EXISTS cortex_auditor_realtime_tickets (
  ticket_hash TEXT PRIMARY KEY,
  auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS cortex_auditor_realtime_ticket_expiry
  ON cortex_auditor_realtime_tickets(expires_at);
