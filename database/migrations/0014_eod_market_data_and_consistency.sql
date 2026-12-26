-- 0014_eod_market_data_and_consistency.sql
-- Additive, non-destructive migration aligning fresh & live D1 schemas:
-- 1. Multi-currency EOD market price fields on market_capitalization (preserving legacy IDR columns)
-- 2. dividend_yield_pct on company_latest_snapshots for complete valuation ratio coverage
-- 3. Ensures market_sector_notes exists on live databases upgraded from early migrations

ALTER TABLE market_capitalization ADD COLUMN close_price REAL;
ALTER TABLE market_capitalization ADD COLUMN market_cap REAL;
ALTER TABLE market_capitalization ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR';
ALTER TABLE market_capitalization ADD COLUMN data_source_name TEXT;
ALTER TABLE market_capitalization ADD COLUMN created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));

CREATE INDEX IF NOT EXISTS idx_mcap_company_date
  ON market_capitalization(company_id, as_of_date DESC);

ALTER TABLE company_latest_snapshots ADD COLUMN dividend_yield_pct REAL;

CREATE TABLE IF NOT EXISTS market_sector_notes (
  sector_code TEXT NOT NULL REFERENCES gics_sectors(code) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  market_notes TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (sector_code, country_code)
);
