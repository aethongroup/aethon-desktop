-- CORTEX v5.31: bind sessions and realtime tickets to registered devices.
ALTER TABLE cortex_sessions ADD COLUMN session_id TEXT;
ALTER TABLE cortex_sessions ADD COLUMN device_id TEXT;
UPDATE cortex_sessions SET session_id=lower(substr(hex(randomblob(16)),1,8)||'-'||substr(hex(randomblob(16)),1,4)||'-4'||substr(hex(randomblob(16)),1,3)||'-8'||substr(hex(randomblob(16)),1,3)||'-'||substr(hex(randomblob(16)),1,12)) WHERE session_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cortex_sessions_session_id ON cortex_sessions(session_id);
CREATE INDEX IF NOT EXISTS cortex_sessions_user_device ON cortex_sessions(user_id,device_id,revoked_at);
ALTER TABLE cortex_realtime_tickets ADD COLUMN device_id TEXT;
