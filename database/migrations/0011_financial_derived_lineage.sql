-- 0011_financial_derived_lineage.sql
-- Non-destructive metadata table tracking derived financial periods (Derived YTD, Derived 4Q Annual, TTM)
-- without ever mutating or overwriting official reported filings.

CREATE TABLE IF NOT EXISTS financial_derived_periods (
  period_id TEXT PRIMARY KEY REFERENCES financial_periods(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  origin_type TEXT NOT NULL CHECK (
    origin_type IN (
      'derived_from_ytd',
      'derived_4q',
      'derived_from_ytd_12m',
      'derived_ttm',
      'derived_ytd'
    )
  ),
  origin_badge TEXT NOT NULL,
  derivation_method TEXT NOT NULL,
  source_period_ids_json TEXT NOT NULL,
  source_labels_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_fdp_company ON financial_derived_periods(company_id);
