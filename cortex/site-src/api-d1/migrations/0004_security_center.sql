-- CORTEX v5.32: accelerate per-account security event timelines.
CREATE INDEX IF NOT EXISTS cortex_audit_user_action_created
ON cortex_audit(user_id, action, created_at DESC);
