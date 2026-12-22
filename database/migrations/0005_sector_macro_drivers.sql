-- Indonesia Equity Intelligence
-- Migration 0005: Sector Macro Driver Intelligence Workspace
-- Strictly additive & backward-compatible with existing 35 drivers, 20 transmissions,
-- 10 peer cohorts, and data-pipeline/import_drivers.py (zero PRAGMA statements).

-- 1. Extend driver_definitions with geography, default chart type, source metadata & archive support
ALTER TABLE driver_definitions ADD COLUMN geography TEXT NOT NULL DEFAULT 'Indonesia';
ALTER TABLE driver_definitions ADD COLUMN default_chart_type TEXT NOT NULL DEFAULT 'line';
ALTER TABLE driver_definitions ADD COLUMN source_name TEXT;
ALTER TABLE driver_definitions ADD COLUMN source_url TEXT;
ALTER TABLE driver_definitions ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
ALTER TABLE driver_definitions ADD COLUMN updated_at TEXT;

-- 2. Extend driver_observations with publication date, explicit revision tracking & batch provenance
ALTER TABLE driver_observations ADD COLUMN publication_date TEXT;
ALTER TABLE driver_observations ADD COLUMN revision_no INTEGER NOT NULL DEFAULT 1;
ALTER TABLE driver_observations ADD COLUMN revision_reason TEXT;
ALTER TABLE driver_observations ADD COLUMN source_name TEXT;
ALTER TABLE driver_observations ADD COLUMN edited_by TEXT;
ALTER TABLE driver_observations ADD COLUMN import_batch_id TEXT;

-- 3. Extend sector_drivers with structured scenario, target, optional lag, evidence & review status
ALTER TABLE sector_drivers ADD COLUMN scenario_text TEXT;
ALTER TABLE sector_drivers ADD COLUMN target_metric_text TEXT;
ALTER TABLE sector_drivers ADD COLUMN lag_text TEXT;
ALTER TABLE sector_drivers ADD COLUMN evidence_note TEXT;
ALTER TABLE sector_drivers ADD COLUMN review_status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE sector_drivers ADD COLUMN recommended_chart_type TEXT;
ALTER TABLE sector_drivers ADD COLUMN updated_at TEXT;

-- Preserve existing Phase 3 curated sector_drivers as reviewed so new draft candidates stay clearly separated
UPDATE sector_drivers
SET review_status = 'reviewed',
    updated_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
WHERE review_status = 'draft';

-- 4. Immutable observation revision history (never overwrites prior values without audit trail)
CREATE TABLE IF NOT EXISTS driver_observation_revisions (
    id TEXT PRIMARY KEY,
    driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    observation_date TEXT NOT NULL,
    revision_no INTEGER NOT NULL DEFAULT 1,
    value REAL,
    unit TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'reported',
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    source_name TEXT,
    publication_date TEXT,
    revision_reason TEXT,
    edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    import_batch_id TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (driver_code, observation_date, revision_no)
);
CREATE INDEX IF NOT EXISTS idx_driver_obs_rev_lookup
    ON driver_observation_revisions(driver_code, observation_date DESC, revision_no DESC);

-- 5. Bulk CSV / Excel / inline batch import history log
CREATE TABLE IF NOT EXISTS driver_import_batches (
    id TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    filename TEXT,
    conflict_policy TEXT NOT NULL DEFAULT 'skip' CHECK (conflict_policy IN ('skip', 'revise')),
    total_rows INTEGER NOT NULL DEFAULT 0,
    inserted_rows INTEGER NOT NULL DEFAULT 0,
    revised_rows INTEGER NOT NULL DEFAULT 0,
    skipped_rows INTEGER NOT NULL DEFAULT 0,
    failed_rows INTEGER NOT NULL DEFAULT 0,
    error_summary_json TEXT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_driver_import_batches_created
    ON driver_import_batches(created_at DESC);
