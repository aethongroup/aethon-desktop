-- CORTEX v5.49: owner-scoped temporary suspension of auditor memberships.
ALTER TABLE cortex_auditor_memberships ADD COLUMN suspended_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_auditor_members_active ON cortex_auditor_memberships(owner_user_id,revoked_at,suspended_at);
