-- Indonesia Equity Intelligence
-- Migration 0006: Sector-Specific Company Research Workstation (All 11 GICS Sectors)
-- Strictly additive & backward-compatible (zero PRAGMA statements, zero duplicate master tables).

-- 1. Physical assets, concessions, plants, branches, hospitals, towers, projects
CREATE TABLE IF NOT EXISTS company_assets (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    asset_code TEXT NOT NULL,
    asset_name TEXT NOT NULL,
    asset_type TEXT NOT NULL,
    sector_module TEXT NOT NULL DEFAULT 'general',
    commodity_or_focus TEXT,
    status TEXT NOT NULL DEFAULT 'operating' CHECK (status IN ('operating', 'development', 'exploration', 'care_and_maintenance', 'planned', 'divested', 'inactive')),
    province TEXT,
    regency_city TEXT,
    latitude REAL,
    longitude REAL,
    coordinate_precision TEXT NOT NULL DEFAULT 'administrative_only' CHECK (coordinate_precision IN ('verified', 'approximate', 'administrative_only')),
    capacity_value REAL,
    capacity_unit TEXT,
    ownership_pct REAL,
    source_name TEXT,
    source_url TEXT,
    as_of_date TEXT,
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, asset_code)
);
CREATE INDEX IF NOT EXISTS idx_company_assets_company ON company_assets(company_id, is_archived, sector_module);

-- 2. Permits, IUP/IUPK/KK/PSC, spectrum licenses, OJK/BI/BPOM/estate concessions
CREATE TABLE IF NOT EXISTS company_permits (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    asset_id TEXT REFERENCES company_assets(id) ON DELETE SET NULL,
    permit_type TEXT NOT NULL,
    permit_number TEXT NOT NULL,
    issuing_authority TEXT,
    holder_entity TEXT,
    area_value REAL,
    area_unit TEXT,
    issue_date TEXT,
    expiry_date TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'renewal', 'expired', 'suspended', 'pending')),
    source_name TEXT,
    source_url TEXT,
    as_of_date TEXT,
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, permit_number)
);
CREATE INDEX IF NOT EXISTS idx_company_permits_company ON company_permits(company_id, is_archived, status);
CREATE INDEX IF NOT EXISTS idx_company_permits_asset ON company_permits(asset_id);

-- 3. Products, brands, banking credit/DPK/digital suites, services & business lines
CREATE TABLE IF NOT EXISTS company_products (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    segment_id TEXT REFERENCES operating_segments(id) ON DELETE SET NULL,
    product_code TEXT NOT NULL,
    product_name TEXT NOT NULL,
    brand_name TEXT,
    category TEXT NOT NULL,
    sub_category TEXT,
    target_market TEXT,
    revenue_share_pct REAL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pilot', 'discontinued')),
    primary_media_id TEXT,
    source_name TEXT,
    source_url TEXT,
    as_of_date TEXT,
    description TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, product_code)
);
CREATE INDEX IF NOT EXISTS idx_company_products_company ON company_products(company_id, is_archived, category);

-- 4. Multi-period operational KPIs (strict single unit per observation, optional asset/product scope)
CREATE TABLE IF NOT EXISTS company_operating_observations (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    asset_id TEXT REFERENCES company_assets(id) ON DELETE SET NULL,
    product_id TEXT REFERENCES company_products(id) ON DELETE SET NULL,
    sector_module TEXT NOT NULL DEFAULT 'general',
    metric_code TEXT NOT NULL,
    metric_label TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'operating_kpi',
    period_date TEXT NOT NULL,
    period_label TEXT NOT NULL,
    period_type TEXT NOT NULL DEFAULT 'annual' CHECK (period_type IN ('annual', 'quarterly', 'monthly', 'point_in_time')),
    value REAL,
    unit TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'reported' CHECK (data_type IN ('reported', 'estimated', 'derived')),
    source_name TEXT NOT NULL,
    source_url TEXT,
    as_of_date TEXT,
    revision_no INTEGER NOT NULL DEFAULT 1,
    revision_reason TEXT,
    edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    import_batch_id TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_company_op_obs_unique
    ON company_operating_observations(
        company_id,
        COALESCE(asset_id, ''),
        COALESCE(product_id, ''),
        metric_code,
        period_date,
        period_type
    );
CREATE INDEX IF NOT EXISTS idx_company_op_obs_lookup
    ON company_operating_observations(company_id, metric_code, period_date DESC);

-- 5. Immutable revision trail for operational KPI observations
CREATE TABLE IF NOT EXISTS company_operating_observation_revisions (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL REFERENCES company_operating_observations(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    metric_code TEXT NOT NULL,
    period_date TEXT NOT NULL,
    period_type TEXT NOT NULL,
    revision_no INTEGER NOT NULL DEFAULT 1,
    value REAL,
    unit TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'reported',
    source_name TEXT NOT NULL,
    source_url TEXT,
    revision_reason TEXT,
    edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    import_batch_id TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (observation_id, revision_no)
);
CREATE INDEX IF NOT EXISTS idx_company_op_rev_lookup
    ON company_operating_observation_revisions(company_id, metric_code, created_at DESC);

-- 6. R2-backed media assets (product images, facility/site visuals, schematic attachments)
CREATE TABLE IF NOT EXISTS research_media (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('company', 'asset', 'product', 'permit')),
    entity_id TEXT NOT NULL,
    r2_key TEXT NOT NULL UNIQUE,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    original_bytes INTEGER NOT NULL DEFAULT 0,
    optimized_bytes INTEGER NOT NULL DEFAULT 0,
    width INTEGER,
    height INTEGER,
    caption TEXT,
    source_url TEXT,
    usage_rights TEXT NOT NULL DEFAULT 'official_press_kit' CHECK (usage_rights IN ('official_press_kit', 'public_filing', 'licensed', 'internal_research', 'user_uploaded')),
    attribution TEXT,
    uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_research_media_company ON research_media(company_id, entity_type, entity_id);

-- 7. Bulk CSV / Excel / inline import batch log for company research datasets
CREATE TABLE IF NOT EXISTS research_import_batches (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    dataset_type TEXT NOT NULL CHECK (dataset_type IN ('assets', 'permits', 'products', 'operating_kpis')),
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
CREATE INDEX IF NOT EXISTS idx_research_import_batches_company ON research_import_batches(company_id, created_at DESC);
