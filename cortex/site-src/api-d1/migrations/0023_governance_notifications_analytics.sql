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
