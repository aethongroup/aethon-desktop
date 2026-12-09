-- CORTEX v5.47: independent auditor identities, memberships, scoped report grants and sessions.
CREATE TABLE IF NOT EXISTS cortex_auditor_users (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE,
 display_name TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 password_salt TEXT NOT NULL,
 password_iterations INTEGER NOT NULL CHECK(password_iterations >= 100000),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at INTEGER NOT NULL,
 last_login_at INTEGER
);
CREATE TABLE IF NOT EXISTS cortex_auditor_invitations (
 id TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
 email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('auditor','reviewer')),
 share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 consumed_at INTEGER,
 revoked_at INTEGER,
 CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_auditor_invites_owner ON cortex_auditor_invitations(owner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auditor_invites_active ON cortex_auditor_invitations(token_hash,consumed_at,revoked_at,expires_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_memberships (
 id TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
 auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 auditor_email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('auditor','reviewer')),
 created_at INTEGER NOT NULL,
 revoked_at INTEGER,
 UNIQUE(owner_user_id,auditor_user_id)
);
CREATE INDEX IF NOT EXISTS idx_auditor_members_owner ON cortex_auditor_memberships(owner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auditor_members_user ON cortex_auditor_memberships(auditor_user_id,revoked_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_report_grants (
 id TEXT PRIMARY KEY,
 membership_id TEXT NOT NULL REFERENCES cortex_auditor_memberships(id) ON DELETE CASCADE,
 share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
 can_view INTEGER NOT NULL DEFAULT 1 CHECK(can_view IN (0,1)),
 created_at INTEGER NOT NULL,
 expires_at INTEGER,
 revoked_at INTEGER,
 UNIQUE(membership_id,share_id)
);
CREATE INDEX IF NOT EXISTS idx_auditor_grants_member ON cortex_auditor_report_grants(membership_id,revoked_at,expires_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_sessions (
 id TEXT PRIMARY KEY,
 auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 revoked_at INTEGER,
 CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_auditor_sessions_auth ON cortex_auditor_sessions(token_hash,revoked_at,expires_at);
CREATE INDEX IF NOT EXISTS idx_auditor_sessions_user ON cortex_auditor_sessions(auditor_user_id,revoked_at,expires_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_activity (
 id TEXT PRIMARY KEY,
 auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 owner_user_id TEXT REFERENCES cortex_users(id) ON DELETE CASCADE,
 action TEXT NOT NULL,
 details_json TEXT NOT NULL DEFAULT '{}',
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auditor_activity_user_time ON cortex_auditor_activity(auditor_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auditor_activity_owner_time ON cortex_auditor_activity(owner_user_id,created_at DESC);
