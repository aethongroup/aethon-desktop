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
