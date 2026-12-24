-- 0012_driver_equity_blueprint.sql
-- Non-destructive metadata & soft-deactivation upgrade for 11-sector Equity Driver Blueprint.
-- Preserves all legacy driver IDs, historical observations, revisions, and audit lineage.

ALTER TABLE driver_definitions ADD COLUMN scope_type TEXT NOT NULL DEFAULT 'macro';
ALTER TABLE driver_definitions ADD COLUMN transformation TEXT NOT NULL DEFAULT 'level';
ALTER TABLE driver_definitions ADD COLUMN data_status TEXT NOT NULL DEFAULT 'unavailable';
ALTER TABLE driver_definitions ADD COLUMN ingestion_mode TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE driver_definitions ADD COLUMN replaced_by_codes_json TEXT;
ALTER TABLE driver_definitions ADD COLUMN deprecation_reason TEXT;

ALTER TABLE sector_drivers ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sector_drivers ADD COLUMN deactivated_reason TEXT;
ALTER TABLE sector_drivers ADD COLUMN impact_channels_json TEXT;
ALTER TABLE sector_drivers ADD COLUMN sub_industry_scope TEXT;

CREATE TABLE IF NOT EXISTS driver_rebalance_runs (
  id TEXT PRIMARY KEY,
  blueprint_version TEXT NOT NULL DEFAULT 'blueprint-v2026-11s',
  mode TEXT NOT NULL CHECK (mode IN ('preview', 'apply')),
  drivers_added INTEGER NOT NULL DEFAULT 0,
  drivers_enriched INTEGER NOT NULL DEFAULT 0,
  links_kept INTEGER NOT NULL DEFAULT 0,
  links_moved INTEGER NOT NULL DEFAULT 0,
  links_added INTEGER NOT NULL DEFAULT 0,
  links_deactivated INTEGER NOT NULL DEFAULT 0,
  sub_industry_links_upserted INTEGER NOT NULL DEFAULT 0,
  conflicts_count INTEGER NOT NULL DEFAULT 0,
  high_corr_pairs_count INTEGER NOT NULL DEFAULT 0,
  report_json TEXT NOT NULL,
  actor_user_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sd_sector_active ON sector_drivers(sector_code, is_active);
CREATE INDEX IF NOT EXISTS idx_drr_created ON driver_rebalance_runs(created_at DESC);
