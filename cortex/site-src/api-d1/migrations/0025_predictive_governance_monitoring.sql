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
