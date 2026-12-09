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
