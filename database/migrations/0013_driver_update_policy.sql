-- 0013_driver_update_policy.sql
-- Strict AUTO / MANUAL / UNAVAILABLE update policy, per-driver sync status tracking,
-- manual-verified priority protection, and auditable MANUAL <-> AUTO promotion transitions.

ALTER TABLE driver_definitions ADD COLUMN update_policy TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE driver_definitions ADD COLUMN policy_reason TEXT;
ALTER TABLE driver_definitions ADD COLUMN verified_connector_id TEXT;
ALTER TABLE driver_definitions ADD COLUMN sync_schedule TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE driver_definitions ADD COLUMN connection_status TEXT NOT NULL DEFAULT 'manual_only';
ALTER TABLE driver_definitions ADD COLUMN last_sync_at TEXT;
ALTER TABLE driver_definitions ADD COLUMN last_sync_status TEXT;
ALTER TABLE driver_definitions ADD COLUMN last_sync_error TEXT;

ALTER TABLE driver_observations ADD COLUMN entry_origin TEXT NOT NULL DEFAULT 'manual_verified';

CREATE TABLE IF NOT EXISTS driver_policy_transitions (
  id TEXT PRIMARY KEY,
  driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
  from_policy TEXT NOT NULL CHECK (from_policy IN ('AUTO', 'MANUAL', 'UNAVAILABLE')),
  to_policy TEXT NOT NULL CHECK (to_policy IN ('AUTO', 'MANUAL', 'UNAVAILABLE')),
  verified_connector_id TEXT,
  reason TEXT NOT NULL,
  verified_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_dpt_driver ON driver_policy_transitions(driver_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dd_update_policy ON driver_definitions(update_policy, connection_status);
