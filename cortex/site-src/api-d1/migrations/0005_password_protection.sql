-- CORTEX v5.33: index account password-change audit events.
CREATE INDEX IF NOT EXISTS cortex_audit_password_changes
ON cortex_audit(user_id, created_at DESC)
WHERE action IN ('password_changed','password_change_failed');
