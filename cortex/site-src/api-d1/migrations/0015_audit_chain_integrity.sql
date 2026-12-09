-- CORTEX v5.43: append-only, account-scoped audit hash chain.
ALTER TABLE cortex_audit ADD COLUMN chain_seq INTEGER;
ALTER TABLE cortex_audit ADD COLUMN prev_hash TEXT;
ALTER TABLE cortex_audit ADD COLUMN event_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cortex_audit_user_chain_seq ON cortex_audit(user_id,chain_seq);
CREATE INDEX IF NOT EXISTS idx_cortex_audit_user_created ON cortex_audit(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS cortex_audit_chain_heads (
  user_id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL CHECK(seq >= 0),
  hash TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
-- Existing rows are deliberately left unchained: SQL migration cannot authenticate
-- historical content. API integrity reports them as legacyUnchained, not verified.
