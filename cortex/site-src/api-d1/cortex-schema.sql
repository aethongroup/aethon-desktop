-- CORTEX Cloud API schema (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS cortex_users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL, password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL, password_iterations INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cortex_sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER,
  session_id TEXT, device_id TEXT
);
CREATE INDEX IF NOT EXISTS cortex_sessions_user ON cortex_sessions(user_id, expires_at);
CREATE TABLE IF NOT EXISTS cortex_changes (
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, entity_id TEXT NOT NULL, operation TEXT NOT NULL CHECK(operation IN ('upsert','delete')),
  payload_json TEXT, client_queued_at INTEGER NOT NULL, server_updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, id), UNIQUE(user_id, type, entity_id)
);
CREATE INDEX IF NOT EXISTS cortex_changes_user_updated ON cortex_changes(user_id, server_updated_at);
CREATE TABLE IF NOT EXISTS cortex_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, action TEXT NOT NULL,
  created_at INTEGER NOT NULL, metadata_json TEXT, chain_seq INTEGER, prev_hash TEXT, event_hash TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cortex_audit_user_chain_seq ON cortex_audit(user_id,chain_seq);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_user_created ON cortex_audit(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS cortex_audit_chain_heads (
  user_id TEXT PRIMARY KEY, seq INTEGER NOT NULL CHECK(seq >= 0), hash TEXT NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cortex_realtime_tickets (
  ticket_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER, device_id TEXT
);
CREATE INDEX IF NOT EXISTS cortex_realtime_ticket_expiry ON cortex_realtime_tickets(expires_at);


-- Per-account device registry. Device IDs are client-generated random UUIDs.
CREATE TABLE IF NOT EXISTS cortex_devices (
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  label TEXT NOT NULL, platform TEXT NOT NULL, created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL, revoked_at INTEGER,
  PRIMARY KEY(user_id, id)
);
CREATE INDEX IF NOT EXISTS cortex_devices_user_active ON cortex_devices(user_id, revoked_at, last_seen_at);

-- CORTEX v5.34: encrypted TOTP authenticator enrollment.
-- Encryption key is supplied as the Worker secret MFA_ENCRYPTION_KEY.


-- CORTEX v5.37: account-scoped security alerts.
CREATE TABLE IF NOT EXISTS cortex_security_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('low','medium','high','critical')),
  title TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_created ON cortex_security_alerts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_open ON cortex_security_alerts(user_id, acknowledged_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cortex_security_alerts_user_resolved ON cortex_security_alerts(user_id, resolved_at, acknowledged_at, created_at DESC);

-- CORTEX v5.39: account-scoped security detection policies.
CREATE TABLE IF NOT EXISTS cortex_security_policies (
  user_id TEXT PRIMARY KEY REFERENCES cortex_users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'monitor' CHECK(mode IN ('monitor','enforce')),
  alert_on_new_device INTEGER NOT NULL DEFAULT 1 CHECK(alert_on_new_device IN (0,1)),
  alert_on_repeated_failures INTEGER NOT NULL DEFAULT 1 CHECK(alert_on_repeated_failures IN (0,1)),
  repeated_failure_threshold INTEGER NOT NULL DEFAULT 4 CHECK(repeated_failure_threshold BETWEEN 2 AND 20),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cortex_security_policies_updated ON cortex_security_policies(updated_at);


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
  execution_state TEXT NOT NULL DEFAULT 'not_started' CHECK(execution_state IN ('not_started','running','succeeded','failed')),
  execution_started_at INTEGER,
  execution_attempts INTEGER NOT NULL DEFAULT 0 CHECK(execution_attempts >= 0),
  executed_at INTEGER,
  execution_result_json TEXT,
  CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_security_approvals_user_created ON cortex_security_approvals(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_approvals_pending ON cortex_security_approvals(user_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_security_approvals_recovery ON cortex_security_approvals(user_id,status,execution_state,execution_started_at);


-- CORTEX v5.46: expiring, revocable, read-only auditor report shares.
CREATE TABLE IF NOT EXISTS cortex_audit_shares (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  auditor_label TEXT NOT NULL,
  report_json TEXT NOT NULL,
  key_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  last_access_at INTEGER,
  access_count INTEGER NOT NULL DEFAULT 0 CHECK(access_count >= 0),
  CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_shares_user_created ON cortex_audit_shares(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_shares_active ON cortex_audit_shares(user_id,revoked_at,expires_at);
CREATE TABLE IF NOT EXISTS cortex_auditor_access_log (
  id TEXT PRIMARY KEY,
  share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
  accessed_at INTEGER NOT NULL,
  auditor_label TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_agent TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cortex_auditor_access_share_time ON cortex_auditor_access_log(share_id,accessed_at DESC);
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

-- v5.49: owner-scoped auditor membership suspension.
ALTER TABLE cortex_auditor_memberships ADD COLUMN suspended_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_auditor_members_active ON cortex_auditor_memberships(owner_user_id,revoked_at,suspended_at);

-- CORTEX v5.50: owner-scoped auditor organizations and team assignments.
CREATE TABLE IF NOT EXISTS cortex_auditor_organizations (
 id TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 description TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 UNIQUE(owner_user_id,name)
);
CREATE INDEX IF NOT EXISTS idx_auditor_org_owner ON cortex_auditor_organizations(owner_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS cortex_auditor_organization_members (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 membership_id TEXT NOT NULL REFERENCES cortex_auditor_memberships(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER,
 UNIQUE(organization_id,membership_id)
);
CREATE INDEX IF NOT EXISTS idx_auditor_org_members_active ON cortex_auditor_organization_members(organization_id,revoked_at,created_at DESC);

-- CORTEX v5.52: optional organization-scoped report access boundary.
CREATE TABLE IF NOT EXISTS cortex_auditor_org_report_policies (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER,
 UNIQUE(organization_id,share_id)
);
CREATE INDEX IF NOT EXISTS idx_auditor_org_report_policy_share ON cortex_auditor_org_report_policies(share_id,revoked_at,organization_id);
CREATE INDEX IF NOT EXISTS idx_auditor_org_report_policy_org ON cortex_auditor_org_report_policies(organization_id,revoked_at,created_at DESC);
-- CORTEX v5.53: independent reviewer quorum for organization report access.
CREATE TABLE IF NOT EXISTS cortex_auditor_org_approvals (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
 requester_owner_id TEXT NOT NULL REFERENCES cortex_users(id) ON DELETE CASCADE,
 required_approvals INTEGER NOT NULL CHECK(required_approvals BETWEEN 1 AND 5),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','expired')),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 decided_at INTEGER,
 CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_org_approvals_org_status ON cortex_auditor_org_approvals(organization_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_approvals_share ON cortex_auditor_org_approvals(share_id,status);
CREATE TABLE IF NOT EXISTS cortex_auditor_org_approval_votes (
 id TEXT PRIMARY KEY,
 approval_id TEXT NOT NULL REFERENCES cortex_auditor_org_approvals(id) ON DELETE CASCADE,
 auditor_user_id TEXT NOT NULL REFERENCES cortex_auditor_users(id) ON DELETE CASCADE,
 decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
 comment TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 UNIQUE(approval_id,auditor_user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_approval_votes_approval ON cortex_auditor_org_approval_votes(approval_id,decision,created_at);

-- CORTEX v5.55: persistent governance notifications and approval analytics.
CREATE TABLE IF NOT EXISTS cortex_governance_notifications (
 id TEXT PRIMARY KEY, recipient_type TEXT NOT NULL CHECK(recipient_type IN ('owner','auditor')), recipient_id TEXT NOT NULL,
 organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 approval_id TEXT NOT NULL REFERENCES cortex_auditor_org_approvals(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('approval_requested','approval_vote_received','approval_approved','approval_rejected')),
 payload_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, read_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_governance_notifications_recipient ON cortex_governance_notifications(recipient_type,recipient_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_governance_notifications_approval ON cortex_governance_notifications(approval_id,created_at);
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

-- CORTEX v5.59: configurable organization risk thresholds and durable alert history.
CREATE TABLE IF NOT EXISTS cortex_org_risk_settings (
 organization_id TEXT PRIMARY KEY REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 stale_pending INTEGER NOT NULL DEFAULT 3 CHECK(stale_pending BETWEEN 1 AND 1000),
 expiring_soon INTEGER NOT NULL DEFAULT 1 CHECK(expiring_soon BETWEEN 1 AND 1000),
 rejection_rate_percent INTEGER NOT NULL DEFAULT 25 CHECK(rejection_rate_percent BETWEEN 1 AND 100),
 expiry_rate_percent INTEGER NOT NULL DEFAULT 20 CHECK(expiry_rate_percent BETWEEN 1 AND 100),
 decision_minutes INTEGER NOT NULL DEFAULT 1440 CHECK(decision_minutes BETWEEN 1 AND 10080),
 min_sample_size INTEGER NOT NULL DEFAULT 5 CHECK(min_sample_size BETWEEN 1 AND 10000),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cortex_org_risk_alerts (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 fingerprint TEXT NOT NULL, code TEXT NOT NULL, severity TEXT NOT NULL CHECK(severity IN ('low','medium','high')),
 metric_value REAL NOT NULL, threshold_value REAL NOT NULL, message TEXT NOT NULL,
 first_seen_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, occurrences INTEGER NOT NULL DEFAULT 1, resolved_at INTEGER,
 UNIQUE(organization_id,fingerprint,resolved_at)
);
CREATE INDEX IF NOT EXISTS idx_org_risk_alerts_active ON cortex_org_risk_alerts(organization_id,resolved_at,last_seen_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ux_org_risk_alerts_unresolved ON cortex_org_risk_alerts(organization_id,fingerprint) WHERE resolved_at IS NULL;
