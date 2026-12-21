-- Indonesia Equity Intelligence
-- Migration 0004: GICS Database Management (Exchange, Country, Persistent Logo Metadata, Active Status, Sync History)
-- Cloudflare D1 compatible (zero PRAGMA statements, strictly additive / non-destructive).

ALTER TABLE companies ADD COLUMN exchange_code TEXT NOT NULL DEFAULT 'IDX';
ALTER TABLE companies ADD COLUMN country_name TEXT NOT NULL DEFAULT 'Indonesia';
ALTER TABLE companies ADD COLUMN logo_r2_key TEXT;
ALTER TABLE companies ADD COLUMN logo_url TEXT;
ALTER TABLE companies ADD COLUMN logo_mime_type TEXT;
ALTER TABLE companies ADD COLUMN logo_original_bytes INTEGER;
ALTER TABLE companies ADD COLUMN logo_compressed_bytes INTEGER;
ALTER TABLE companies ADD COLUMN logo_width INTEGER;
ALTER TABLE companies ADD COLUMN logo_height INTEGER;
ALTER TABLE companies ADD COLUMN data_source_label TEXT DEFAULT 'IDX Daftar Saham (2026-12-22)';
ALTER TABLE companies ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

ALTER TABLE company_latest_snapshots ADD COLUMN exchange_code TEXT NOT NULL DEFAULT 'IDX';
ALTER TABLE company_latest_snapshots ADD COLUMN country_name TEXT NOT NULL DEFAULT 'Indonesia';
ALTER TABLE company_latest_snapshots ADD COLUMN official_website TEXT;
ALTER TABLE company_latest_snapshots ADD COLUMN logo_url TEXT;
ALTER TABLE company_latest_snapshots ADD COLUMN data_source_label TEXT DEFAULT 'IDX Daftar Saham (2026-12-22)';
ALTER TABLE company_latest_snapshots ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE company_latest_snapshots ADD COLUMN updated_at TEXT;

UPDATE company_latest_snapshots
SET official_website = (SELECT c.official_website FROM companies c WHERE c.id = company_latest_snapshots.company_id),
    updated_at = COALESCE(
      (SELECT c.updated_at FROM companies c WHERE c.id = company_latest_snapshots.company_id),
      refreshed_at
    );

CREATE TABLE IF NOT EXISTS gics_update_runs (
    id TEXT PRIMARY KEY,
    run_mode TEXT NOT NULL CHECK (run_mode IN ('manual_crud', 'bulk_import', 'update_now', 'scheduled_sync', 'logo_update')),
    source_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('succeeded', 'partial', 'failed', 'skipped')),
    records_scanned INTEGER NOT NULL DEFAULT 0,
    records_inserted INTEGER NOT NULL DEFAULT 0,
    records_updated INTEGER NOT NULL DEFAULT 0,
    records_deleted INTEGER NOT NULL DEFAULT 0,
    records_failed INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    details_json TEXT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_gics_update_runs_created ON gics_update_runs(created_at DESC);

INSERT OR IGNORE INTO platform_settings(key, value_json)
VALUES (
  'gics_sync_config',
  '{"schedule":"manual","enabled":false,"sourceName":"IDX Official Registry + MSCI GICS Methodology Apr-2026 (Manual / Internal Sync)","sourceUrl":"","lastRunAt":null,"lastRunStatus":"never","nextRunAt":null}'
);
