-- Indonesia Equity Intelligence
-- Migration 0001: Normalized Institutional Research Schema (Cloudflare D1 / SQLite 3)
-- Note: Intentionally omits PRAGMA statements for native Cloudflare D1 compatibility.

-- ============================================================================
-- GROUP A: IDENTITY, AUTH (BETTER AUTH COMPATIBLE) & RBAC
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
    code TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    tier_code TEXT NOT NULL DEFAULT 'standard',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS permissions (
    code TEXT PRIMARY KEY,
    module TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
    permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
    PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
    image TEXT,
    role_code TEXT NOT NULL DEFAULT 'viewer' REFERENCES roles(code),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    password_hash TEXT,
    access_token TEXT,
    refresh_token TEXT,
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (provider_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);

-- ============================================================================
-- GROUP B: SOURCES, PROVENANCE & INGESTION GOVERNANCE
-- ============================================================================

CREATE TABLE IF NOT EXISTS research_sources (
    source_id TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    source_tier INTEGER NOT NULL CHECK (source_tier IN (1, 2, 3)),
    source_type TEXT NOT NULL,
    publication_date_text TEXT,
    date_accessed TEXT,
    information_used TEXT,
    url TEXT,
    reliability_notes TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    id TEXT PRIMARY KEY,
    source_filename TEXT NOT NULL,
    r2_object_key TEXT,
    sha256_hash TEXT NOT NULL,
    pipeline_type TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'partial', 'failed')),
    started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    finished_at TEXT,
    initiated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    rows_processed INTEGER NOT NULL DEFAULT 0,
    rows_inserted INTEGER NOT NULL DEFAULT 0,
    rows_updated INTEGER NOT NULL DEFAULT 0,
    rows_rejected INTEGER NOT NULL DEFAULT 0,
    error_summary TEXT,
    metadata_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_ingestion_runs_started_at ON ingestion_runs(started_at DESC);

CREATE TABLE IF NOT EXISTS universe_control_snapshots (
    id TEXT PRIMARY KEY,
    cut_off_date TEXT NOT NULL,
    workbook_issuer_count INTEGER NOT NULL,
    provisional_mapped_count INTEGER NOT NULL,
    pending_count INTEGER NOT NULL,
    high_confidence_count INTEGER NOT NULL DEFAULT 0,
    official_gics_count INTEGER NOT NULL DEFAULT 0,
    idx_directory_row_count INTEGER,
    idx_stock_summary_row_count INTEGER,
    secondary_csv_row_count INTEGER,
    reconciliation_status TEXT NOT NULL,
    coverage_status TEXT NOT NULL,
    notes TEXT,
    ingestion_run_id TEXT REFERENCES ingestion_runs(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    before_json TEXT,
    after_json TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id, created_at DESC);

-- ============================================================================
-- GROUP C: OFFICIAL GICS TAXONOMY
-- ============================================================================

CREATE TABLE IF NOT EXISTS gics_taxonomy_versions (
    version_code TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    effective_date TEXT,
    methodology_date TEXT,
    status TEXT NOT NULL CHECK (status IN ('active', 'proposed', 'superseded')),
    is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS gics_sectors (
    code TEXT PRIMARY KEY CHECK (length(code) = 2),
    version_code TEXT NOT NULL REFERENCES gics_taxonomy_versions(version_code),
    name TEXT NOT NULL,
    definition TEXT,
    idx_market_notes TEXT
);

CREATE TABLE IF NOT EXISTS gics_industry_groups (
    code TEXT PRIMARY KEY CHECK (length(code) = 4),
    sector_code TEXT NOT NULL REFERENCES gics_sectors(code),
    version_code TEXT NOT NULL REFERENCES gics_taxonomy_versions(version_code),
    name TEXT NOT NULL,
    definition TEXT,
    CHECK (substr(code, 1, 2) = sector_code)
);
CREATE INDEX IF NOT EXISTS idx_gics_ig_sector ON gics_industry_groups(sector_code);

CREATE TABLE IF NOT EXISTS gics_industries (
    code TEXT PRIMARY KEY CHECK (length(code) = 6),
    industry_group_code TEXT NOT NULL REFERENCES gics_industry_groups(code),
    sector_code TEXT NOT NULL REFERENCES gics_sectors(code),
    version_code TEXT NOT NULL REFERENCES gics_taxonomy_versions(version_code),
    name TEXT NOT NULL,
    definition TEXT,
    CHECK (substr(code, 1, 4) = industry_group_code),
    CHECK (substr(code, 1, 2) = sector_code)
);
CREATE INDEX IF NOT EXISTS idx_gics_ind_ig ON gics_industries(industry_group_code);
CREATE INDEX IF NOT EXISTS idx_gics_ind_sector ON gics_industries(sector_code);

CREATE TABLE IF NOT EXISTS gics_sub_industries (
    code TEXT PRIMARY KEY CHECK (length(code) = 8),
    industry_code TEXT NOT NULL REFERENCES gics_industries(code),
    industry_group_code TEXT NOT NULL REFERENCES gics_industry_groups(code),
    sector_code TEXT NOT NULL REFERENCES gics_sectors(code),
    version_code TEXT NOT NULL REFERENCES gics_taxonomy_versions(version_code),
    name TEXT NOT NULL,
    definition TEXT,
    accounting_archetype TEXT NOT NULL DEFAULT 'non_financial' CHECK (
        accounting_archetype IN (
            'non_financial', 'bank', 'insurance', 'mining_energy',
            'telecom', 'retail_consumer', 'property_reit', 'healthcare'
        )
    ),
    effective_status TEXT,
    CHECK (substr(code, 1, 6) = industry_code),
    CHECK (substr(code, 1, 4) = industry_group_code),
    CHECK (substr(code, 1, 2) = sector_code)
);
CREATE INDEX IF NOT EXISTS idx_gics_sub_ind ON gics_sub_industries(industry_code);
CREATE INDEX IF NOT EXISTS idx_gics_sub_sector ON gics_sub_industries(sector_code);

-- ============================================================================
-- GROUP D: IDX ISSUER UNIVERSE & SOURCE DOCUMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    primary_ticker TEXT NOT NULL UNIQUE,
    official_name TEXT NOT NULL,
    legal_entity_key TEXT UNIQUE,
    listing_board TEXT CHECK (
        listing_board IS NULL OR listing_board IN (
            'Main', 'Development', 'Acceleration', 'New Economy', 'Watchlist', 'Other'
        )
    ),
    listing_date TEXT,
    listing_status TEXT NOT NULL DEFAULT 'active_candidate' CHECK (
        listing_status IN ('active', 'active_candidate', 'suspended', 'delisted', 'excluded')
    ),
    listing_status_note TEXT,
    parent_group TEXT,
    official_website TEXT,
    main_business_location TEXT,
    reporting_currency TEXT NOT NULL DEFAULT 'IDR',
    is_operating_equity INTEGER NOT NULL DEFAULT 1 CHECK (is_operating_equity IN (0, 1)),
    is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS company_tickers (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    exchange_code TEXT NOT NULL DEFAULT 'IDX',
    ticker TEXT NOT NULL,
    share_class TEXT NOT NULL DEFAULT 'common',
    is_primary INTEGER NOT NULL DEFAULT 1 CHECK (is_primary IN (0, 1)),
    effective_from TEXT NOT NULL DEFAULT '1900-01-01',
    effective_to TEXT,
    UNIQUE (exchange_code, ticker, effective_from)
);
CREATE INDEX IF NOT EXISTS idx_company_tickers_company ON company_tickers(company_id);

CREATE TABLE IF NOT EXISTS company_identifiers (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    id_type TEXT NOT NULL CHECK (id_type IN ('ISIN', 'LEI', 'IDX_CODE', 'OJK_CODE', 'FIGI')),
    id_value TEXT NOT NULL,
    UNIQUE (id_type, id_value)
);

CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    exchange_code TEXT NOT NULL DEFAULT 'IDX',
    board TEXT,
    listing_date TEXT,
    delisting_date TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    ipo_price REAL,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS corporate_relationships (
    id TEXT PRIMARY KEY,
    parent_company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    parent_name TEXT NOT NULL,
    child_company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    relationship_type TEXT NOT NULL CHECK (
        relationship_type IN ('ultimate_parent', 'controlling_shareholder', 'subsidiary', 'associate', 'joint_venture')
    ),
    ownership_pct REAL,
    as_of_date TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS source_documents (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES research_sources(source_id),
    company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    document_type TEXT NOT NULL,
    fiscal_period TEXT,
    published_at TEXT,
    r2_object_key TEXT,
    sha256_hash TEXT,
    mime_type TEXT,
    file_size_bytes INTEGER,
    source_url TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_source_documents_company ON source_documents(company_id);

CREATE TABLE IF NOT EXISTS company_source_links (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    source_document_id TEXT REFERENCES source_documents(id) ON DELETE SET NULL,
    link_type TEXT NOT NULL,
    source_name TEXT,
    url TEXT,
    notes TEXT,
    date_accessed TEXT,
    UNIQUE (company_id, link_type, url)
);

CREATE TABLE IF NOT EXISTS data_provenance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    field_name TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    source_document_id TEXT REFERENCES source_documents(id) ON DELETE SET NULL,
    ingestion_run_id TEXT REFERENCES ingestion_runs(id) ON DELETE SET NULL,
    source_url TEXT,
    accessed_at TEXT,
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_data_provenance_record ON data_provenance(table_name, record_id);

CREATE TABLE IF NOT EXISTS data_quality_logs (
    id TEXT PRIMARY KEY,
    qa_code TEXT UNIQUE,
    category TEXT NOT NULL,
    entity_scope TEXT NOT NULL,
    company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    issue_observation TEXT NOT NULL,
    treatment_impact TEXT,
    required_action TEXT,
    priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
    status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'pending', 'monitor', 'complete', 'resolved')),
    source_reference TEXT,
    ingestion_run_id TEXT REFERENCES ingestion_runs(id) ON DELETE SET NULL,
    detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    resolved_at TEXT,
    resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_dq_logs_status_priority ON data_quality_logs(status, priority);

CREATE TABLE IF NOT EXISTS company_classifications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    version_code TEXT NOT NULL REFERENCES gics_taxonomy_versions(version_code),
    sub_industry_code TEXT REFERENCES gics_sub_industries(code),
    is_primary INTEGER NOT NULL DEFAULT 1 CHECK (is_primary IN (0, 1)),
    classification_status TEXT NOT NULL CHECK (
        classification_status IN ('verified', 'provisional', 'pending', 'under_review', 'historical', 'excluded')
    ),
    confidence_level TEXT NOT NULL CHECK (confidence_level IN ('high', 'medium', 'low', 'pending')),
    is_official_gics INTEGER NOT NULL DEFAULT 0 CHECK (is_official_gics IN (0, 1)),
    official_gics_note TEXT,
    financial_evidence_status TEXT,
    special_case_flag INTEGER NOT NULL DEFAULT 0 CHECK (special_case_flag IN (0, 1)),
    special_case_note TEXT,
    rationale TEXT,
    review_status TEXT,
    analyst_notes TEXT,
    source_name TEXT,
    source_url TEXT,
    date_accessed TEXT,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_primary_gics
    ON company_classifications(company_id)
    WHERE is_primary = 1 AND effective_to IS NULL AND classification_status NOT IN ('historical', 'excluded');
CREATE INDEX IF NOT EXISTS idx_cc_sub_industry_status ON company_classifications(sub_industry_code, classification_status);
CREATE INDEX IF NOT EXISTS idx_cc_company_active ON company_classifications(company_id, is_primary, effective_to);

CREATE TABLE IF NOT EXISTS classification_reviews (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    current_classification_id TEXT REFERENCES company_classifications(id) ON DELETE SET NULL,
    proposed_sub_industry_code TEXT REFERENCES gics_sub_industries(code),
    proposed_status TEXT NOT NULL CHECK (proposed_status IN ('verified', 'provisional', 'pending', 'under_review', 'excluded')),
    proposed_confidence TEXT NOT NULL CHECK (proposed_confidence IN ('high', 'medium', 'low', 'pending')),
    evidence_summary TEXT NOT NULL,
    source_document_id TEXT REFERENCES source_documents(id) ON DELETE SET NULL,
    review_decision TEXT NOT NULL DEFAULT 'pending' CHECK (review_decision IN ('pending', 'approved', 'rejected', 'needs_info')),
    submitted_by TEXT NOT NULL REFERENCES users(id),
    reviewed_by TEXT REFERENCES users(id),
    submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    reviewed_at TEXT,
    reviewer_notes TEXT
);

-- ============================================================================
-- GROUP E: BUSINESS INTELLIGENCE & SEGMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS company_profiles (
    company_id TEXT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    principal_business_activity TEXT,
    main_products_services TEXT,
    operating_segments_summary TEXT,
    business_model_summary TEXT,
    pricing_mechanism TEXT,
    cost_structure_summary TEXT,
    competitive_advantages TEXT,
    material_risks TEXT,
    latest_financial_period_text TEXT,
    fiscal_year_used TEXT,
    latest_interim_period TEXT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS operating_segments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    segment_code TEXT NOT NULL,
    segment_name TEXT NOT NULL,
    mapped_sub_industry_code TEXT REFERENCES gics_sub_industries(code),
    description TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    UNIQUE (company_id, segment_code)
);

CREATE TABLE IF NOT EXISTS subsidiaries (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    subsidiary_name TEXT NOT NULL,
    linked_company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
    ownership_pct REAL,
    principal_activity TEXT,
    country TEXT DEFAULT 'Indonesia',
    is_consolidated INTEGER NOT NULL DEFAULT 1 CHECK (is_consolidated IN (0, 1)),
    as_of_date TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS geographic_exposures (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    fiscal_year INTEGER NOT NULL,
    region_name TEXT NOT NULL,
    country_code TEXT,
    revenue_share_pct REAL,
    asset_share_pct REAL,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, fiscal_year, region_name)
);

-- ============================================================================
-- GROUP F: NORMALIZED FINANCIALS, SEGMENTS, RATIOS & FX
-- ============================================================================

CREATE TABLE IF NOT EXISTS metric_dictionary (
    metric_code TEXT PRIMARY KEY,
    metric_name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (
        category IN (
            'income_statement', 'balance_sheet', 'cash_flow',
            'ratio', 'valuation', 'operating_kpi', 'banking_kpi', 'macro'
        )
    ),
    default_unit TEXT NOT NULL,
    value_format TEXT NOT NULL CHECK (value_format IN ('currency', 'percent', 'ratio', 'multiple', 'integer', 'decimal')),
    is_higher_better INTEGER CHECK (is_higher_better IS NULL OR is_higher_better IN (0, 1)),
    applicable_archetypes_json TEXT,
    formula_definition TEXT,
    description TEXT
);

CREATE TABLE IF NOT EXISTS fx_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    base_currency TEXT NOT NULL DEFAULT 'USD',
    quote_currency TEXT NOT NULL DEFAULT 'IDR',
    rate_date TEXT NOT NULL,
    rate_type TEXT NOT NULL CHECK (rate_type IN ('spot_close', 'period_avg_annual', 'period_avg_quarterly')),
    rate_value REAL NOT NULL CHECK (rate_value > 0),
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (base_currency, quote_currency, rate_date, rate_type)
);

CREATE TABLE IF NOT EXISTS financial_periods (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    reporting_frequency TEXT NOT NULL CHECK (reporting_frequency IN ('annual', 'quarterly', 'semiannual', 'ttm', 'ytd')),
    fiscal_year INTEGER NOT NULL,
    fiscal_quarter INTEGER CHECK (fiscal_quarter IS NULL OR fiscal_quarter BETWEEN 1 AND 4),
    period_start TEXT,
    period_end TEXT NOT NULL,
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    unit_scale TEXT NOT NULL DEFAULT 'IDR_MN',
    is_audited INTEGER NOT NULL DEFAULT 0 CHECK (is_audited IN (0, 1)),
    is_restated INTEGER NOT NULL DEFAULT 0 CHECK (is_restated IN (0, 1)),
    publication_date TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, reporting_frequency, fiscal_year, fiscal_quarter, is_restated)
);
CREATE INDEX IF NOT EXISTS idx_fp_company_lookup
    ON financial_periods(company_id, reporting_frequency, is_restated, fiscal_year DESC, fiscal_quarter DESC);

CREATE TABLE IF NOT EXISTS financial_statements (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    statement_type TEXT NOT NULL CHECK (statement_type IN ('IS', 'BS', 'CF', 'NOTES')),
    accounting_standard TEXT NOT NULL DEFAULT 'PSAK',
    source_document_id TEXT REFERENCES source_documents(id) ON DELETE SET NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (
        verification_status IN ('verified', 'pending_verification', 'provisional', 'rejected')
    ),
    collected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (period_id, statement_type)
);

CREATE TABLE IF NOT EXISTS financial_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    statement_id TEXT REFERENCES financial_statements(id) ON DELETE SET NULL,
    metric_code TEXT NOT NULL REFERENCES metric_dictionary(metric_code),
    value REAL,
    unit TEXT NOT NULL,
    currency_code TEXT,
    data_type TEXT NOT NULL CHECK (
        data_type IN (
            'reported', 'calculated', 'estimated', 'forecast',
            'unavailable', 'not_disclosed', 'pending_verification'
        )
    ),
    version_no INTEGER NOT NULL DEFAULT 1,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (
        verification_status IN ('verified', 'pending_verification', 'provisional', 'rejected')
    ),
    publication_date TEXT,
    collected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, period_id, metric_code, version_no)
);
CREATE INDEX IF NOT EXISTS idx_fm_company_metric ON financial_metrics(company_id, metric_code, period_id);
CREATE INDEX IF NOT EXISTS idx_fm_period_status ON financial_metrics(period_id, verification_status);

CREATE TABLE IF NOT EXISTS segment_financials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    segment_id TEXT NOT NULL REFERENCES operating_segments(id) ON DELETE CASCADE,
    revenue REAL,
    revenue_share_pct REAL,
    operating_profit REAL,
    profit_share_pct REAL,
    assets REAL,
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    unit TEXT NOT NULL DEFAULT 'IDR_MN',
    data_type TEXT NOT NULL DEFAULT 'reported',
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending_verification',
    UNIQUE (company_id, period_id, segment_id)
);
CREATE INDEX IF NOT EXISTS idx_seg_fin_company_period ON segment_financials(company_id, period_id);

CREATE TABLE IF NOT EXISTS financial_ratios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    metric_code TEXT NOT NULL REFERENCES metric_dictionary(metric_code),
    value REAL,
    normalization_currency TEXT NOT NULL DEFAULT 'IDR',
    fx_rate_used REAL,
    balance_basis TEXT NOT NULL DEFAULT 'na' CHECK (balance_basis IN ('average_balance', 'ending_balance', 'na')),
    formula_version TEXT NOT NULL DEFAULT 'v1.0.0',
    calc_note TEXT,
    computed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, period_id, metric_code, formula_version)
);
CREATE INDEX IF NOT EXISTS idx_fr_company_period ON financial_ratios(company_id, period_id);

-- ============================================================================
-- GROUP G: FIVE-LAYER DRIVER INTELLIGENCE ENGINE
-- ============================================================================

CREATE TABLE IF NOT EXISTS driver_definitions (
    driver_code TEXT PRIMARY KEY,
    driver_name TEXT NOT NULL,
    layer INTEGER NOT NULL CHECK (layer BETWEEN 1 AND 5),
    category TEXT NOT NULL,
    unit TEXT NOT NULL,
    frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'annual', 'event')),
    description TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS driver_observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    observation_date TEXT NOT NULL,
    value REAL,
    unit TEXT NOT NULL,
    currency_code TEXT,
    data_type TEXT NOT NULL DEFAULT 'reported',
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    collected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (driver_code, observation_date)
);
CREATE INDEX IF NOT EXISTS idx_driver_obs_lookup ON driver_observations(driver_code, observation_date DESC);

CREATE TABLE IF NOT EXISTS sector_drivers (
    id TEXT PRIMARY KEY,
    sector_code TEXT NOT NULL REFERENCES gics_sectors(code) ON DELETE CASCADE,
    driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    importance TEXT NOT NULL DEFAULT 'primary' CHECK (importance IN ('primary', 'secondary', 'contextual')),
    impact_direction TEXT NOT NULL DEFAULT 'mixed' CHECK (impact_direction IN ('positive', 'negative', 'mixed')),
    analytical_note TEXT,
    UNIQUE (sector_code, driver_code)
);

CREATE TABLE IF NOT EXISTS industry_drivers (
    id TEXT PRIMARY KEY,
    sub_industry_code TEXT NOT NULL REFERENCES gics_sub_industries(code) ON DELETE CASCADE,
    driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    importance TEXT NOT NULL DEFAULT 'primary' CHECK (importance IN ('primary', 'secondary', 'contextual')),
    impact_direction TEXT NOT NULL DEFAULT 'mixed' CHECK (impact_direction IN ('positive', 'negative', 'mixed')),
    kpi_link_metric_code TEXT REFERENCES metric_dictionary(metric_code) ON DELETE SET NULL,
    analytical_note TEXT,
    UNIQUE (sub_industry_code, driver_code)
);

CREATE TABLE IF NOT EXISTS company_driver_exposures (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    segment_id TEXT REFERENCES operating_segments(id) ON DELETE SET NULL,
    driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    direction TEXT NOT NULL CHECK (direction IN ('positive', 'negative', 'mixed')),
    lag_quarters INTEGER NOT NULL DEFAULT 0,
    sensitivity_score REAL,
    sensitivity_unit TEXT,
    confidence_level TEXT NOT NULL DEFAULT 'medium' CHECK (confidence_level IN ('high', 'medium', 'low')),
    evidence_note TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, driver_code, segment_id)
);

CREATE TABLE IF NOT EXISTS driver_transmission_relationships (
    id TEXT PRIMARY KEY,
    source_driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    target_driver_code TEXT REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
    target_metric_code TEXT REFERENCES metric_dictionary(metric_code) ON DELETE SET NULL,
    sector_code TEXT REFERENCES gics_sectors(code) ON DELETE SET NULL,
    sub_industry_code TEXT REFERENCES gics_sub_industries(code) ON DELETE SET NULL,
    direction TEXT NOT NULL CHECK (direction IN ('positive', 'negative', 'mixed', 'non_linear')),
    typical_lag_quarters INTEGER NOT NULL DEFAULT 0,
    mechanism_description TEXT NOT NULL,
    confidence_level TEXT NOT NULL DEFAULT 'medium' CHECK (confidence_level IN ('high', 'medium', 'low')),
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    CHECK (target_driver_code IS NOT NULL OR target_metric_code IS NOT NULL)
);

-- ============================================================================
-- GROUP H: MARKET DATA & MATERIALIZED READ SNAPSHOT
-- ============================================================================

CREATE TABLE IF NOT EXISTS price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    trade_date TEXT NOT NULL,
    open_price REAL,
    high_price REAL,
    low_price REAL,
    close_price REAL NOT NULL,
    adjusted_close REAL,
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, trade_date)
);
CREATE INDEX IF NOT EXISTS idx_price_history_lookup ON price_history(company_id, trade_date DESC);

CREATE TABLE IF NOT EXISTS trading_volume (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    trade_date TEXT NOT NULL,
    volume_shares REAL,
    turnover_value_idr REAL,
    frequency_trades INTEGER,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, trade_date)
);

CREATE TABLE IF NOT EXISTS shares_outstanding (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    as_of_date TEXT NOT NULL,
    listed_shares REAL NOT NULL CHECK (listed_shares > 0),
    free_float_pct REAL,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, as_of_date)
);

CREATE TABLE IF NOT EXISTS market_capitalization (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    as_of_date TEXT NOT NULL,
    close_price_idr REAL,
    shares_outstanding REAL,
    market_cap_idr_bn REAL NOT NULL,
    avg_daily_turnover_30d_idr_bn REAL,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    UNIQUE (company_id, as_of_date)
);
CREATE INDEX IF NOT EXISTS idx_mcap_company_date ON market_capitalization(company_id, as_of_date DESC);

CREATE TABLE IF NOT EXISTS corporate_actions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL CHECK (
        action_type IN ('dividend', 'stock_split', 'reverse_split', 'rights_issue', 'spin_off', 'merger', 'private_placement', 'name_change')
    ),
    ex_date TEXT,
    effective_date TEXT NOT NULL,
    ratio_or_amount REAL,
    currency_code TEXT,
    description TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS company_latest_snapshots (
    company_id TEXT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    primary_ticker TEXT NOT NULL UNIQUE,
    official_name TEXT NOT NULL,
    sector_code TEXT REFERENCES gics_sectors(code),
    sector_name TEXT,
    industry_group_code TEXT REFERENCES gics_industry_groups(code),
    industry_code TEXT REFERENCES gics_industries(code),
    sub_industry_code TEXT REFERENCES gics_sub_industries(code),
    sub_industry_name TEXT,
    accounting_archetype TEXT NOT NULL DEFAULT 'non_financial',
    classification_status TEXT NOT NULL,
    confidence_level TEXT NOT NULL,
    is_official_gics INTEGER NOT NULL DEFAULT 0,
    special_case_flag INTEGER NOT NULL DEFAULT 0,
    review_status TEXT,
    listing_board TEXT,
    listing_status TEXT NOT NULL,
    latest_period_label TEXT,
    latest_period_id TEXT REFERENCES financial_periods(id) ON DELETE SET NULL,
    reporting_currency TEXT NOT NULL DEFAULT 'IDR',
    market_cap_idr_bn REAL,
    close_price_idr REAL,
    revenue_idr_bn REAL,
    ebitda_idr_bn REAL,
    net_income_idr_bn REAL,
    rev_growth_pct REAL,
    ebitda_margin_pct REAL,
    roe_pct REAL,
    roic_pct REAL,
    der_x REAL,
    pe_x REAL,
    pb_x REAL,
    ev_ebitda_x REAL,
    fcf_yield_pct REAL,
    has_financials INTEGER NOT NULL DEFAULT 0 CHECK (has_financials IN (0, 1)),
    has_segments INTEGER NOT NULL DEFAULT 0 CHECK (has_segments IN (0, 1)),
    has_operating_kpis INTEGER NOT NULL DEFAULT 0 CHECK (has_operating_kpis IN (0, 1)),
    data_completeness_pct REAL NOT NULL DEFAULT 0,
    refreshed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_cls_sector_mcap ON company_latest_snapshots(sector_code, market_cap_idr_bn DESC);
CREATE INDEX IF NOT EXISTS idx_cls_sub_industry ON company_latest_snapshots(sub_industry_code);
CREATE INDEX IF NOT EXISTS idx_cls_status_conf ON company_latest_snapshots(classification_status, confidence_level);

-- ============================================================================
-- GROUP I: RESEARCH CONTENT, INDUSTRY PROFILES & THESIS
-- ============================================================================

CREATE TABLE IF NOT EXISTS industry_profiles (
    id TEXT PRIMARY KEY,
    sub_industry_code TEXT UNIQUE REFERENCES gics_sub_industries(code) ON DELETE CASCADE,
    industry_code TEXT REFERENCES gics_industries(code) ON DELETE CASCADE,
    indonesian_principal_activities TEXT,
    key_industry_drivers TEXT,
    relevant_operating_kpis TEXT,
    typical_financial_metrics TEXT,
    peer_differentiation_notes TEXT,
    coverage_limitation TEXT,
    supply_demand_summary TEXT,
    cost_structure_summary TEXT,
    regulatory_summary TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    CHECK (sub_industry_code IS NOT NULL OR industry_code IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS company_research (
    company_id TEXT PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    executive_summary TEXT,
    moat_assessment TEXT,
    management_governance_note TEXT,
    coverage_status TEXT NOT NULL DEFAULT 'not_started' CHECK (coverage_status IN ('not_started', 'in_progress', 'active', 'archived')),
    lead_analyst_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS investment_theses (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'team', 'published')),
    stance TEXT CHECK (stance IS NULL OR stance IN ('constructive', 'neutral', 'cautious', 'watch')),
    business_quality_note TEXT,
    growth_drivers_note TEXT,
    competitive_advantages_note TEXT,
    valuation_attractiveness_note TEXT,
    invalidation_conditions TEXT,
    target_price_idr REAL,
    horizon_months INTEGER,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, user_id)
);

CREATE TABLE IF NOT EXISTS catalysts (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('sector', 'sub_industry', 'company')),
    entity_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    expected_timeframe TEXT,
    impact_direction TEXT NOT NULL DEFAULT 'positive' CHECK (impact_direction IN ('positive', 'negative', 'binary')),
    probability_level TEXT NOT NULL DEFAULT 'medium' CHECK (probability_level IN ('high', 'medium', 'low')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'realized', 'expired')),
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_catalysts_entity ON catalysts(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS risks (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('sector', 'sub_industry', 'company')),
    entity_id TEXT NOT NULL,
    risk_category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    mitigant_note TEXT,
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_risks_entity ON risks(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS research_notes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('sector', 'industry', 'sub_industry', 'company', 'comparison')),
    entity_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body_markdown TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'team')),
    version_no INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON research_notes(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_entity ON research_notes(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS research_note_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id TEXT NOT NULL REFERENCES research_notes(id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    title TEXT NOT NULL,
    body_markdown TEXT NOT NULL,
    edited_by TEXT NOT NULL REFERENCES users(id),
    edited_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- ============================================================================
-- GROUP J: VALUATION MODELS
-- ============================================================================

CREATE TABLE IF NOT EXISTS valuation_models (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    method_code TEXT NOT NULL CHECK (
        method_code IN ('DCF', 'EV_EBITDA', 'EV_EBIT', 'PE', 'PB', 'PS', 'NAV', 'SOTP', 'DDM', 'EXCESS_RETURN')
    ),
    model_name TEXT NOT NULL,
    base_period_id TEXT REFERENCES financial_periods(id) ON DELETE SET NULL,
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    shares_outstanding REAL NOT NULL CHECK (shares_outstanding > 0),
    current_price_idr REAL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_val_models_company ON valuation_models(company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS valuation_assumptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id TEXT NOT NULL REFERENCES valuation_models(id) ON DELETE CASCADE,
    scenario_name TEXT NOT NULL CHECK (scenario_name IN ('bear', 'base', 'bull')),
    assumption_key TEXT NOT NULL,
    assumption_value_json TEXT NOT NULL,
    is_analyst_override INTEGER NOT NULL DEFAULT 1 CHECK (is_analyst_override IN (0, 1)),
    note TEXT,
    UNIQUE (model_id, scenario_name, assumption_key)
);

CREATE TABLE IF NOT EXISTS valuation_scenarios (
    id TEXT PRIMARY KEY,
    model_id TEXT NOT NULL REFERENCES valuation_models(id) ON DELETE CASCADE,
    scenario_name TEXT NOT NULL CHECK (scenario_name IN ('bear', 'base', 'bull')),
    enterprise_value REAL,
    equity_value REAL,
    fair_value_per_share REAL NOT NULL,
    upside_downside_pct REAL,
    probability_weight REAL,
    UNIQUE (model_id, scenario_name)
);

CREATE TABLE IF NOT EXISTS valuation_outputs (
    id TEXT PRIMARY KEY,
    model_id TEXT NOT NULL UNIQUE REFERENCES valuation_models(id) ON DELETE CASCADE,
    base_fair_value_per_share REAL,
    bear_fair_value_per_share REAL,
    bull_fair_value_per_share REAL,
    probability_weighted_fv REAL,
    sensitivity_matrix_json TEXT,
    formula_version TEXT NOT NULL DEFAULT 'v1.0.0',
    computed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- ============================================================================
-- GROUP K: SCREENING, PEER GROUPS & STOCK PICKER
-- ============================================================================

CREATE TABLE IF NOT EXISTS peer_groups (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    sub_industry_code TEXT REFERENCES gics_sub_industries(code) ON DELETE SET NULL,
    is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS peer_group_members (
    peer_group_id TEXT NOT NULL REFERENCES peer_groups(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (peer_group_id, company_id)
);

CREATE TABLE IF NOT EXISTS screening_templates (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    archetype TEXT NOT NULL DEFAULT 'non_financial',
    description TEXT,
    default_filters_json TEXT,
    min_completeness_pct REAL NOT NULL DEFAULT 60.0,
    is_system INTEGER NOT NULL DEFAULT 1 CHECK (is_system IN (0, 1)),
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS scoring_weights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id TEXT NOT NULL REFERENCES screening_templates(id) ON DELETE CASCADE,
    pillar_code TEXT NOT NULL,
    weight_pct REAL NOT NULL CHECK (weight_pct >= 0 AND weight_pct <= 100),
    metrics_json TEXT NOT NULL,
    UNIQUE (template_id, pillar_code)
);

CREATE TABLE IF NOT EXISTS ranking_snapshots (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    template_id TEXT REFERENCES screening_templates(id) ON DELETE SET NULL,
    universe_scope TEXT NOT NULL,
    filters_json TEXT NOT NULL,
    weights_json TEXT NOT NULL,
    cohort_count INTEGER NOT NULL,
    eligible_count INTEGER NOT NULL,
    ineligible_count INTEGER NOT NULL,
    formula_version TEXT NOT NULL DEFAULT 'v1.0.0',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_ranking_snapshots_user ON ranking_snapshots(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS stock_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id TEXT NOT NULL REFERENCES ranking_snapshots(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    is_eligible INTEGER NOT NULL CHECK (is_eligible IN (0, 1)),
    eligibility_reason TEXT,
    data_coverage_pct REAL NOT NULL,
    overall_score REAL,
    growth_score REAL,
    value_score REAL,
    quality_score REAL,
    risk_adjusted_score REAL,
    overall_rank INTEGER,
    pillar_scores_json TEXT,
    metric_contributions_json TEXT,
    strengths_json TEXT,
    weaknesses_json TEXT,
    UNIQUE (snapshot_id, company_id)
);

-- ============================================================================
-- GROUP L: CUSTOMER WORKSPACE & SUPPORT
-- ============================================================================

CREATE TABLE IF NOT EXISTS watchlists (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_watchlists_user ON watchlists(user_id);

CREATE TABLE IF NOT EXISTS watchlist_items (
    id TEXT PRIMARY KEY,
    watchlist_id TEXT NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('company', 'sector', 'industry', 'sub_industry')),
    entity_id TEXT NOT NULL,
    target_price_idr REAL,
    conviction_tag TEXT,
    note TEXT,
    added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (watchlist_id, entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS saved_comparisons (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    comparison_dimension TEXT NOT NULL CHECK (comparison_dimension IN ('sector', 'industry', 'company')),
    entity_ids_json TEXT NOT NULL,
    metric_codes_json TEXT,
    period_config_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    ticket_type TEXT NOT NULL CHECK (ticket_type IN ('data_issue', 'coverage_request', 'bug_report', 'feedback', 'support')),
    entity_type TEXT,
    entity_id TEXT,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'triaged', 'resolved', 'closed')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
