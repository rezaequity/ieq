# Database Schema Architecture — Indonesia Equity Intelligence

**Target Engine:** Cloudflare D1 (SQLite 3 dialect) managed via Drizzle ORM (`drizzle-orm/d1`) & Wrangler SQL Migrations (`database/migrations/`)  
**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Parts 4, 6, 7, 8, 11)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. D1 / SQLite Design Rules & Conventions

1. **No `PRAGMA` statements in migrations:** Cloudflare D1 enforces foreign keys natively and rejects file-level `PRAGMA journal_mode` / `busy_timeout` statements in migration SQL.
2. **Idempotent Upserts Only:** Loaders MUST use `INSERT ... ON CONFLICT(...) DO UPDATE SET ...` and NEVER `INSERT OR REPLACE` (which executes `DELETE + INSERT`, rotates integer PKs, breaks `data_provenance.record_id`, and triggers cascades).
3. **Stable Identifiers & ISO Dates:** Use `TEXT` UUID/ULID or natural canonical keys for external/audit-referenced entities where practical, and `INTEGER PRIMARY KEY AUTOINCREMENT` for high-volume observation rows. Store all dates as ISO-8601 `TEXT` (`YYYY-MM-DD`) and timestamps as UTC ISO-8601 (`strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`).
4. **D1 Performance & 50 MB Result Guard:** Every list/filter/time-series access path is backed by composite indexes, and `company_latest_snapshots` materializes latest GICS classification, latest FY/TTM ratios, market cap, and data completeness so directory, sector, comparison, and Stock Picker queries execute in 1–3 indexed SQL reads without N+1 loops.
5. **Sentinel Hygiene:** Placeholders such as `"Not captured"`, `"Not verified"`, or `"Not disclosed in this build"` are NEVER stored in typed metadata columns; they normalize to SQL `NULL` while preserving the original evidence status field (`financial_evidence_status`, `listing_status`).

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    gics_taxonomy_versions ||--o{ gics_sectors : contains
    gics_sectors ||--o{ gics_industry_groups : contains
    gics_industry_groups ||--o{ gics_industries : contains
    gics_industries ||--o{ gics_sub_industries : contains

    companies ||--o{ company_tickers : has
    companies ||--o{ company_classifications : assigned
    gics_sub_industries ||--o{ company_classifications : classifies
    companies ||--o| company_profiles : described_by
    companies ||--o{ operating_segments : operates
    companies ||--o{ financial_periods : reports
    financial_periods ||--o{ financial_metrics : measures
    metric_dictionary ||--o{ financial_metrics : defines
    financial_periods ||--o{ financial_ratios : derives
    companies ||--o| company_latest_snapshots : materializes

    driver_definitions ||--o{ driver_observations : tracks
    driver_definitions ||--o{ sector_drivers : links_sector
    driver_definitions ||--o{ industry_drivers : links_industry
    driver_definitions ||--o{ company_driver_exposures : exposes
    driver_definitions ||--o{ driver_transmission_relationships : transmits

    companies ||--o{ valuation_models : valued_by
    valuation_models ||--o{ valuation_scenarios : models
    screening_templates ||--o{ ranking_snapshots : produces
    ranking_snapshots ||--o{ stock_scores : ranks

    research_sources ||--o{ source_documents : publishes
    research_sources ||--o{ data_provenance : proves
    users ||--o{ watchlists : owns
    users ||--o{ research_notes : authors
```

---

## 3. Normalized Table Inventory (12 Domain Groups — 54 Tables)

### Group A — Identity, Auth (Better Auth Compatible) & RBAC (6 tables)
- `roles` (`code` PK: `admin`, `researcher`, `viewer`; `description`, `tier_code`)
- `permissions` (`code` PK, `module`, `description`)
- `role_permissions` (`role_code` FK, `permission_code` FK; composite PK)
- `users` (`id` TEXT PK, `email` UNIQUE, `name`, `email_verified`, `image`, `role_code` FK → `roles`, `is_active`, `created_at`, `updated_at`)
- `sessions` (`id` TEXT PK, `user_id` FK → `users`, `token` UNIQUE, `expires_at`, `ip_address`, `user_agent`, `created_at`, `updated_at`) — indexed on `(user_id)` and `(expires_at)`
- `accounts` (`id` TEXT PK, `user_id` FK → `users`, `provider_id`, `account_id`, `password_hash`, `created_at`, `updated_at`) — supports Better Auth credentials & future OAuth/SSO

### Group B — Sources, Provenance & Ingestion Governance (7 tables)
- `research_sources` (`source_id` TEXT PK e.g. `S001`, `source_name`, `source_tier` CHECK `1..3`, `source_type`, `publication_date_text`, `date_accessed`, `information_used`, `url`, `reliability_notes`, `is_active`, `created_at`, `updated_at`)
- `source_documents` (`id` TEXT PK, `source_id` FK, `company_id` FK nullable, `title`, `document_type`, `fiscal_period`, `published_at`, `r2_object_key`, `sha256_hash`, `mime_type`, `file_size_bytes`, `source_url`, `created_at`)
- `ingestion_runs` (`id` TEXT PK, `source_filename`, `r2_object_key`, `sha256_hash`, `pipeline_type`, `status` CHECK `running|succeeded|partial|failed`, `started_at`, `finished_at`, `initiated_by` FK nullable, `rows_processed`, `rows_inserted`, `rows_updated`, `rows_rejected`, `error_summary`, `metadata_json`)
- `universe_control_snapshots` (`id` TEXT PK, `cut_off_date`, `workbook_issuer_count`, `provisional_mapped_count`, `pending_count`, `high_confidence_count`, `official_gics_count`, `idx_directory_row_count`, `idx_stock_summary_row_count`, `secondary_csv_row_count`, `reconciliation_status`, `coverage_status`, `notes`, `ingestion_run_id` FK, `created_at`)
- `data_provenance` (`id` INTEGER PK, `table_name`, `record_id` TEXT, `field_name`, `source_id` FK, `source_document_id` FK nullable, `ingestion_run_id` FK nullable, `source_url`, `accessed_at`, `notes`) — indexed on `(table_name, record_id)`
- `data_quality_logs` (`id` TEXT PK, `qa_code` UNIQUE nullable e.g. `QA-001`, `category`, `entity_scope`, `company_id` FK nullable, `issue_observation`, `treatment_impact`, `required_action`, `priority` CHECK `critical|high|medium|low`, `status` CHECK `open|in_progress|pending|monitor|complete|resolved`, `source_reference`, `ingestion_run_id` FK nullable, `detected_at`, `resolved_at`, `resolved_by` FK nullable)
- `audit_logs` (`id` INTEGER PK, `actor_user_id` FK nullable, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, `created_at`) — indexed on `(entity_type, entity_id, created_at DESC)`

### Group C — Official GICS Taxonomy & Classification Governance (7 tables)
- `gics_taxonomy_versions` (`version_code` TEXT PK e.g. `GICS_2026_04`, `label`, `effective_date`, `methodology_date`, `status` CHECK `active|proposed|superseded`, `is_active` INTEGER CHECK `0|1`, `source_id` FK, `notes`)
- `gics_sectors` (`code` TEXT PK len 2, `version_code` FK, `name`, `definition`, `idx_market_notes`)
- `gics_industry_groups` (`code` TEXT PK len 4, `sector_code` FK, `version_code` FK, `name`, `definition`)
- `gics_industries` (`code` TEXT PK len 6, `industry_group_code` FK, `sector_code` FK, `version_code` FK, `name`, `definition`)
- `gics_sub_industries` (`code` TEXT PK len 8, `industry_code` FK, `industry_group_code` FK, `sector_code` FK, `version_code` FK, `name`, `definition`, `accounting_archetype` CHECK `non_financial|bank|insurance|mining_energy|telecom|retail_consumer|property_reit|healthcare`, `effective_status`)
- `company_classifications` (`id` TEXT PK, `company_id` FK, `version_code` FK, `sub_industry_code` FK nullable, `is_primary` INTEGER CHECK `0|1`, `classification_status` CHECK `verified|provisional|pending|under_review|historical|excluded`, `confidence_level` CHECK `high|medium|low|pending`, `is_official_gics` INTEGER CHECK `0|1` DEFAULT 0, `official_gics_note`, `financial_evidence_status`, `special_case_flag` INTEGER CHECK `0|1` DEFAULT 0, `special_case_note`, `rationale`, `review_status`, `analyst_notes`, `source_name`, `source_url`, `date_accessed`, `effective_from`, `effective_to`, `created_at`, `updated_at`)
  - **Partial Unique Index:** `UNIQUE(company_id) WHERE is_primary = 1 AND effective_to IS NULL AND classification_status NOT IN ('historical', 'excluded')` — guarantees at most one active primary GICS classification per legal issuer!
  - Composite index on `(sub_industry_code, classification_status)` and `(company_id, is_primary, effective_to)`
- `classification_reviews` (`id` TEXT PK, `company_id` FK, `current_classification_id` FK nullable, `proposed_sub_industry_code` FK nullable, `proposed_status`, `proposed_confidence`, `evidence_summary`, `source_document_id` FK nullable, `review_decision` CHECK `pending|approved|rejected|needs_info`, `submitted_by` FK, `reviewed_by` FK nullable, `submitted_at`, `reviewed_at`, `reviewer_notes`)

### Group D — IDX Issuer Universe (6 tables)
- `companies` (`id` TEXT PK, `primary_ticker` TEXT UNIQUE, `official_name`, `legal_entity_key` UNIQUE nullable, `listing_board` CHECK `Main|Development|Acceleration|New Economy|Watchlist|Other` nullable, `listing_date` TEXT nullable, `listing_status` CHECK `active|active_candidate|suspended|delisted|excluded`, `listing_status_note`, `parent_group`, `official_website`, `main_business_location`, `reporting_currency` DEFAULT `'IDR'`, `is_operating_equity` INTEGER DEFAULT 1, `is_synthetic` INTEGER DEFAULT 0, `created_at`, `updated_at`)
- `company_tickers` (`id` TEXT PK, `company_id` FK, `exchange_code` DEFAULT `'IDX'`, `ticker`, `share_class`, `is_primary` INTEGER DEFAULT 1, `effective_from`, `effective_to`, UNIQUE(`exchange_code`, `ticker`, `effective_from`))
- `company_identifiers` (`id` TEXT PK, `company_id` FK, `id_type` CHECK `ISIN|LEI|IDX_CODE|OJK_CODE|FIGI`, `id_value`, UNIQUE(`id_type`, `id_value`))
- `listings` (`id` TEXT PK, `company_id` FK, `exchange_code` DEFAULT `'IDX'`, `board`, `listing_date`, `delisting_date`, `status`, `ipo_price`, `source_id` FK)
- `corporate_relationships` (`id` TEXT PK, `parent_company_id` FK nullable, `parent_name`, `child_company_id` FK, `relationship_type` CHECK `ultimate_parent|controlling_shareholder|subsidiary|associate|joint_venture`, `ownership_pct`, `as_of_date`, `source_id` FK)
- `company_source_links` (`id` TEXT PK, `company_id` FK, `source_id` FK, `source_document_id` FK nullable, `link_type`, `url`, `notes`, `date_accessed`)

### Group E — Business Intelligence & Segments (4 tables)
- `company_profiles` (`company_id` TEXT PK FK, `principal_business_activity`, `main_products_services`, `operating_segments_summary`, `business_model_summary`, `pricing_mechanism`, `cost_structure_summary`, `competitive_advantages`, `material_risks`, `latest_financial_period_text`, `fiscal_year_used`, `latest_interim_period`, `updated_at`)
- `operating_segments` (`id` TEXT PK, `company_id` FK, `segment_code`, `segment_name`, `mapped_sub_industry_code` FK nullable, `description`, `is_active` DEFAULT 1, UNIQUE(`company_id`, `segment_code`))
- `subsidiaries` (`id` TEXT PK, `company_id` FK, `subsidiary_name`, `linked_company_id` FK nullable, `ownership_pct`, `principal_activity`, `country`, `is_consolidated` DEFAULT 1, `as_of_date`, `source_id` FK)
- `geographic_exposures` (`id` TEXT PK, `company_id` FK, `fiscal_year`, `region_name`, `country_code`, `revenue_share_pct`, `asset_share_pct`, `source_id` FK, UNIQUE(`company_id`, `fiscal_year`, `region_name`))

### Group F — Normalized Financials, Segments, Ratios & FX (7 tables)
- `metric_dictionary` (`metric_code` TEXT PK, `metric_name`, `category` CHECK `income_statement|balance_sheet|cash_flow|ratio|valuation|operating_kpi|banking_kpi|macro`, `default_unit`, `value_format` CHECK `currency|percent|ratio|multiple|integer|decimal`, `is_higher_better` INTEGER nullable, `applicable_archetypes_json`, `formula_definition`, `description`)
- `fx_rates` (`id` INTEGER PK, `base_currency` DEFAULT `'USD'`, `quote_currency` DEFAULT `'IDR'`, `rate_date`, `rate_type` CHECK `spot_close|period_avg_annual|period_avg_quarterly`, `rate_value` REAL NOT NULL, `source_id` FK, UNIQUE(`base_currency`, `quote_currency`, `rate_date`, `rate_type`))
- `financial_periods` (`id` TEXT PK, `company_id` FK, `reporting_frequency` CHECK `annual|quarterly|semiannual|ttm|ytd`, `fiscal_year` INTEGER NOT NULL, `fiscal_quarter` INTEGER nullable CHECK `1..4`, `period_start`, `period_end` NOT NULL, `currency_code` DEFAULT `'IDR'`, `unit_scale` DEFAULT `'IDR_MN'`, `is_audited` INTEGER DEFAULT 0, `is_restated` INTEGER DEFAULT 0, `publication_date`, `source_id` FK, UNIQUE(`company_id`, `reporting_frequency`, `fiscal_year`, `fiscal_quarter`, `is_restated`)) — indexed on `(company_id, reporting_frequency, is_restated, fiscal_year DESC, fiscal_quarter DESC)`
- `financial_statements` (`id` TEXT PK, `company_id` FK, `period_id` FK, `statement_type` CHECK `IS|BS|CF|NOTES`, `accounting_standard` DEFAULT `'PSAK'`, `source_document_id` FK nullable, `verification_status` CHECK `verified|pending_verification|provisional|rejected`, `collected_at`, UNIQUE(`period_id`, `statement_type`))
- `financial_metrics` (`id` INTEGER PK, `company_id` FK, `period_id` FK, `statement_id` FK nullable, `metric_code` FK → `metric_dictionary`, `value` REAL nullable, `unit`, `currency_code`, `data_type` CHECK `reported|calculated|estimated|forecast|unavailable|not_disclosed|pending_verification`, `version_no` INTEGER DEFAULT 1, `source_id` FK nullable, `verification_status` CHECK `verified|pending_verification|provisional|rejected`, `publication_date`, `collected_at`, UNIQUE(`company_id`, `period_id`, `metric_code`, `version_no`)) — indexed on `(company_id, metric_code, period_id)` and `(period_id, verification_status)`
- `segment_financials` (`id` INTEGER PK, `company_id` FK, `period_id` FK, `segment_id` FK → `operating_segments`, `revenue` REAL nullable, `revenue_share_pct` REAL nullable, `operating_profit` REAL nullable, `profit_share_pct` REAL nullable, `assets` REAL nullable, `currency_code`, `unit`, `data_type`, `source_id` FK nullable, `verification_status`, UNIQUE(`company_id`, `period_id`, `segment_id`))
- `financial_ratios` (`id` INTEGER PK, `company_id` FK, `period_id` FK, `metric_code` FK → `metric_dictionary`, `value` REAL nullable, `normalization_currency` DEFAULT `'IDR'`, `fx_rate_used` REAL nullable, `balance_basis` CHECK `average_balance|ending_balance|na`, `formula_version`, `calc_note`, `computed_at`, UNIQUE(`company_id`, `period_id`, `metric_code`, `formula_version`))

### Group G — Five-Layer Driver Intelligence Engine (6 tables)
- `driver_definitions` (`driver_code` TEXT PK, `driver_name`, `layer` INTEGER CHECK `1..5`, `category`, `unit`, `frequency` CHECK `daily|weekly|monthly|quarterly|annual|event`, `description`, `source_id` FK nullable)
- `driver_observations` (`id` INTEGER PK, `driver_code` FK, `observation_date`, `value` REAL nullable, `unit`, `currency_code`, `data_type`, `source_id` FK nullable, `collected_at`, UNIQUE(`driver_code`, `observation_date`)) — indexed on `(driver_code, observation_date DESC)`
- `sector_drivers` (`id` TEXT PK, `sector_code` FK, `driver_code` FK, `importance` CHECK `primary|secondary|contextual`, `impact_direction` CHECK `positive|negative|mixed`, `analytical_note`, UNIQUE(`sector_code`, `driver_code`))
- `industry_drivers` (`id` TEXT PK, `sub_industry_code` FK, `driver_code` FK, `importance` CHECK `primary|secondary|contextual`, `impact_direction`, `kpi_link_metric_code` FK nullable, `analytical_note`, UNIQUE(`sub_industry_code`, `driver_code`))
- `company_driver_exposures` (`id` TEXT PK, `company_id` FK, `segment_id` FK nullable, `driver_code` FK, `direction` CHECK `positive|negative|mixed`, `lag_quarters` INTEGER DEFAULT 0, `sensitivity_score` REAL nullable, `sensitivity_unit`, `confidence_level` CHECK `high|medium|low`, `evidence_note`, `source_id` FK nullable, UNIQUE(`company_id`, `driver_code`, `segment_id`))
- `driver_transmission_relationships` (`id` TEXT PK, `source_driver_code` FK, `target_driver_code` FK nullable, `target_metric_code` FK nullable, `sector_code` FK nullable, `sub_industry_code` FK nullable, `direction` CHECK `positive|negative|mixed|non_linear`, `typical_lag_quarters` INTEGER DEFAULT 0, `mechanism_description`, `confidence_level`, `source_id` FK nullable)

### Group H — Market Data & Materialized Read Snapshot (6 tables)
- `price_history` (`id` INTEGER PK, `company_id` FK, `trade_date`, `open_price` REAL, `high_price` REAL, `low_price` REAL, `close_price` REAL NOT NULL, `adjusted_close` REAL, `currency_code` DEFAULT `'IDR'`, `source_id` FK nullable, UNIQUE(`company_id`, `trade_date`)) — indexed on `(company_id, trade_date DESC)`
- `trading_volume` (`id` INTEGER PK, `company_id` FK, `trade_date`, `volume_shares` REAL, `turnover_value_idr` REAL, `frequency_trades` INTEGER, `source_id` FK nullable, UNIQUE(`company_id`, `trade_date`))
- `shares_outstanding` (`id` INTEGER PK, `company_id` FK, `as_of_date`, `listed_shares` REAL NOT NULL, `free_float_pct` REAL nullable, `source_id` FK nullable, UNIQUE(`company_id`, `as_of_date`))
- `market_capitalization` (`id` INTEGER PK, `company_id` FK, `as_of_date`, `close_price_idr` REAL, `shares_outstanding` REAL, `market_cap_idr_bn` REAL NOT NULL, `avg_daily_turnover_30d_idr_bn` REAL nullable, `source_id` FK nullable, UNIQUE(`company_id`, `as_of_date`)) — indexed on `(company_id, as_of_date DESC)`
- `corporate_actions` (`id` TEXT PK, `company_id` FK, `action_type` CHECK `dividend|stock_split|reverse_split|rights_issue|spin_off|merger|private_placement|name_change`, `ex_date`, `effective_date`, `ratio_or_amount` REAL nullable, `currency_code`, `description`, `source_id` FK nullable)
- `company_latest_snapshots` (`company_id` TEXT PK FK, `primary_ticker`, `official_name`, `sector_code`, `sector_name`, `industry_group_code`, `industry_code`, `sub_industry_code`, `sub_industry_name`, `accounting_archetype`, `classification_status`, `confidence_level`, `is_official_gics`, `special_case_flag`, `review_status`, `listing_board`, `listing_status`, `latest_period_label`, `latest_period_id`, `reporting_currency`, `market_cap_idr_bn`, `close_price_idr`, `revenue_idr_bn`, `ebitda_idr_bn`, `net_income_idr_bn`, `rev_growth_pct`, `ebitda_margin_pct`, `roe_pct`, `roic_pct`, `der_x`, `pe_x`, `pb_x`, `ev_ebitda_x`, `fcf_yield_pct`, `has_financials` INTEGER DEFAULT 0, `has_segments` INTEGER DEFAULT 0, `has_operating_kpis` INTEGER DEFAULT 0, `data_completeness_pct` REAL DEFAULT 0, `refreshed_at`) — indexed on `(sector_code, market_cap_idr_bn DESC)`, `(sub_industry_code)`, `(classification_status, confidence_level)`

### Group I — Research Content, Industry Profiles & Thesis (6 tables)
- `industry_profiles` (`id` TEXT PK, `sub_industry_code` TEXT UNIQUE FK nullable, `industry_code` TEXT FK nullable, `indonesian_principal_activities`, `key_industry_drivers`, `relevant_operating_kpis`, `typical_financial_metrics`, `peer_differentiation_notes`, `coverage_limitation`, `supply_demand_summary`, `cost_structure_summary`, `regulatory_summary`, `source_id` FK nullable, `updated_at`, CHECK (`sub_industry_code IS NOT NULL OR industry_code IS NOT NULL`))
- `company_research` (`company_id` TEXT PK FK, `executive_summary`, `moat_assessment`, `management_governance_note`, `coverage_status` CHECK `not_started|in_progress|active|archived`, `lead_analyst_id` FK nullable, `updated_at`)
- `investment_theses` (`id` TEXT PK, `company_id` FK, `user_id` FK, `visibility` CHECK `private|team|published`, `stance` CHECK `constructive|neutral|cautious|watch`, `business_quality_note`, `growth_drivers_note`, `competitive_advantages_note`, `valuation_attractiveness_note`, `invalidation_conditions`, `target_price_idr` REAL nullable, `horizon_months` INTEGER nullable, `updated_at`)
- `catalysts` (`id` TEXT PK, `entity_type` CHECK `sector|sub_industry|company`, `entity_id` TEXT NOT NULL, `title`, `description`, `expected_timeframe`, `impact_direction` CHECK `positive|negative|binary`, `probability_level` CHECK `high|medium|low`, `status` CHECK `active|realized|expired`, `source_id` FK nullable, `created_by` FK nullable, `created_at`)
- `risks` (`id` TEXT PK, `entity_type` CHECK `sector|sub_industry|company`, `entity_id` TEXT NOT NULL, `risk_category`, `title`, `description`, `severity` CHECK `critical|high|medium|low`, `mitigant_note`, `source_id` FK nullable, `created_by` FK nullable, `created_at`)
- `research_notes` (`id` TEXT PK, `user_id` FK NOT NULL, `entity_type` CHECK `sector|industry|sub_industry|company|comparison`, `entity_id` TEXT NOT NULL, `title`, `body_markdown`, `visibility` CHECK `private|team` DEFAULT `'private'`, `version_no` INTEGER DEFAULT 1, `created_at`, `updated_at`) + `research_note_history` (`id` INTEGER PK, `note_id` FK, `version_no`, `title`, `body_markdown`, `edited_by` FK, `edited_at`)

### Group J — Valuation Models (4 tables)
- `valuation_models` (`id` TEXT PK, `company_id` FK, `user_id` FK, `method_code` CHECK `DCF|EV_EBITDA|EV_EBIT|PE|PB|PS|NAV|SOTP|DDM|EXCESS_RETURN`, `model_name`, `base_period_id` FK nullable, `currency_code` DEFAULT `'IDR'`, `shares_outstanding` REAL NOT NULL, `current_price_idr` REAL nullable, `is_active` INTEGER DEFAULT 1, `created_at`, `updated_at`)
- `valuation_assumptions` (`id` INTEGER PK, `model_id` FK, `scenario_name` CHECK `bear|base|bull`, `assumption_key`, `assumption_value_json`, `is_analyst_override` INTEGER DEFAULT 1, `note`, UNIQUE(`model_id`, `scenario_name`, `assumption_key`))
- `valuation_scenarios` (`id` TEXT PK, `model_id` FK, `scenario_name` CHECK `bear|base|bull`, `enterprise_value` REAL nullable, `equity_value` REAL nullable, `fair_value_per_share` REAL NOT NULL, `upside_downside_pct` REAL nullable, `probability_weight` REAL nullable, UNIQUE(`model_id`, `scenario_name`))
- `valuation_outputs` (`id` TEXT PK, `model_id` FK UNIQUE, `base_fair_value_per_share` REAL, `bear_fair_value_per_share` REAL, `bull_fair_value_per_share` REAL, `probability_weighted_fv` REAL nullable, `sensitivity_matrix_json`, `formula_version`, `computed_at`)

### Group K — Screening, Peer Groups & Stock Picker (5 tables)
- `peer_groups` (`id` TEXT PK, `user_id` FK nullable, `name`, `description`, `sub_industry_code` FK nullable, `is_system` INTEGER DEFAULT 0, `created_at`, `updated_at`) + `peer_group_members` (`peer_group_id` FK, `company_id` FK, `sort_order`, PRIMARY KEY(`peer_group_id`, `company_id`))
- `screening_templates` (`id` TEXT PK, `code` UNIQUE, `name`, `archetype`, `description`, `default_filters_json`, `min_completeness_pct` DEFAULT 60, `is_system` INTEGER DEFAULT 1, `created_by` FK nullable)
- `scoring_weights` (`id` INTEGER PK, `template_id` FK, `pillar_code`, `weight_pct` REAL NOT NULL, `metrics_json` NOT NULL, UNIQUE(`template_id`, `pillar_code`))
- `ranking_snapshots` (`id` TEXT PK, `user_id` FK nullable, `template_id` FK nullable, `universe_scope`, `filters_json`, `weights_json`, `cohort_count`, `eligible_count`, `ineligible_count`, `formula_version`, `created_at`)
- `stock_scores` (`id` INTEGER PK, `snapshot_id` FK, `company_id` FK, `is_eligible` INTEGER NOT NULL, `eligibility_reason`, `data_coverage_pct` REAL NOT NULL, `overall_score` REAL nullable, `growth_score` REAL nullable, `value_score` REAL nullable, `quality_score` REAL nullable, `risk_adjusted_score` REAL nullable, `overall_rank` INTEGER nullable, `pillar_scores_json`, `metric_contributions_json`, `strengths_json`, `weaknesses_json`, UNIQUE(`snapshot_id`, `company_id`))

### Group L — Customer Workspace & Support (4 tables)
- `watchlists` (`id` TEXT PK, `user_id` FK NOT NULL, `name`, `description`, `created_at`, `updated_at`)
- `watchlist_items` (`id` TEXT PK, `watchlist_id` FK, `entity_type` CHECK `company|sector|industry|sub_industry`, `entity_id` TEXT NOT NULL, `target_price_idr` REAL nullable, `conviction_tag`, `note`, `added_at`, UNIQUE(`watchlist_id`, `entity_type`, `entity_id`))
- `saved_comparisons` (`id` TEXT PK, `user_id` FK NOT NULL, `name`, `comparison_dimension` CHECK `sector|industry|company`, `entity_ids_json` NOT NULL, `metric_codes_json`, `period_config_json`, `created_at`, `updated_at`)
- `support_tickets` (`id` TEXT PK, `user_id` FK nullable, `ticket_type` CHECK `data_issue|coverage_request|bug_report|feedback|support`, `entity_type` nullable, `entity_id` nullable, `subject`, `description`, `status` CHECK `open|triaged|resolved|closed` DEFAULT `'open'`, `created_at`, `updated_at`)
