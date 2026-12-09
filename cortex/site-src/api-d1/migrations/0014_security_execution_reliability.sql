-- CORTEX v5.42: durable execution receipts and lease-based recovery for approved actions.
ALTER TABLE cortex_security_approvals ADD COLUMN execution_state TEXT NOT NULL DEFAULT 'not_started'
  CHECK(execution_state IN ('not_started','running','succeeded','failed'));
ALTER TABLE cortex_security_approvals ADD COLUMN execution_started_at INTEGER;
ALTER TABLE cortex_security_approvals ADD COLUMN execution_attempts INTEGER NOT NULL DEFAULT 0 CHECK(execution_attempts >= 0);
ALTER TABLE cortex_security_approvals ADD COLUMN executed_at INTEGER;
ALTER TABLE cortex_security_approvals ADD COLUMN execution_result_json TEXT;
-- v5.41 completed approved actions synchronously; preserve their completed state.
UPDATE cortex_security_approvals SET execution_state='succeeded', executed_at=decided_at,
  execution_result_json='{"migratedFrom":"v5.41","receipt":"legacy-approved"}'
WHERE status='approved';
CREATE INDEX IF NOT EXISTS idx_security_approvals_recovery
  ON cortex_security_approvals(user_id,status,execution_state,execution_started_at);
