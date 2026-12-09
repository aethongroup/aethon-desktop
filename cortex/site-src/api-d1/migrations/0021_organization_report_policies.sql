-- CORTEX v5.52: optional organization-scoped report access boundary.
-- Existing direct auditor grants remain valid unless a report is explicitly
-- placed under one or more active organization policies.
CREATE TABLE IF NOT EXISTS cortex_auditor_org_report_policies (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES cortex_auditor_organizations(id) ON DELETE CASCADE,
 share_id TEXT NOT NULL REFERENCES cortex_audit_shares(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER,
 UNIQUE(organization_id,share_id)
);
CREATE INDEX IF NOT EXISTS idx_auditor_org_report_policy_share
 ON cortex_auditor_org_report_policies(share_id,revoked_at,organization_id);
CREATE INDEX IF NOT EXISTS idx_auditor_org_report_policy_org
 ON cortex_auditor_org_report_policies(organization_id,revoked_at,created_at DESC);
