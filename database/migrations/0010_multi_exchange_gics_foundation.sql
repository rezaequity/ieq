-- Fase 0: Multi-Exchange GICS Foundation (IDX + NSE, NASDAQ, NYSE, BSE, SET, MYX)
-- 100% additive & backward-compatible with all existing IDX data and routes.

CREATE TABLE IF NOT EXISTS exchanges (
  code TEXT PRIMARY KEY,
  mic_code TEXT NOT NULL,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  region TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  timezone TEXT NOT NULL,
  default_accounting_standard TEXT NOT NULL,
  default_fy_end_month INTEGER NOT NULL DEFAULT 12,
  yahoo_suffix TEXT NOT NULL DEFAULT '',
  priority_order INTEGER NOT NULL DEFAULT 50,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO exchanges (
  code, mic_code, name, country_code, country_name, region, currency_code,
  timezone, default_accounting_standard, default_fy_end_month, yahoo_suffix, priority_order, is_active, created_at
) VALUES
  ('IDX',    'XIDX', 'Indonesia Stock Exchange',           'ID', 'Indonesia',     'ASEAN',         'IDR', 'Asia/Jakarta',      'PSAK',    12, '.JK', 1, 1, '2026-12-25T00:00:00Z'),
  ('NSE',    'XNSE', 'National Stock Exchange of India',   'IN', 'India',         'SOUTH_ASIA',    'INR', 'Asia/Kolkata',      'IND_AS',   3, '.NS', 2, 1, '2026-12-25T00:00:00Z'),
  ('NASDAQ', 'XNAS', 'Nasdaq Stock Market',                'US', 'United States', 'NORTH_AMERICA', 'USD', 'America/New_York',  'US_GAAP', 12, '',    3, 1, '2026-12-25T00:00:00Z'),
  ('NYSE',   'XNYS', 'New York Stock Exchange',            'US', 'United States', 'NORTH_AMERICA', 'USD', 'America/New_York',  'US_GAAP', 12, '',    4, 1, '2026-12-25T00:00:00Z'),
  ('BSE',    'XBOM', 'BSE India (Bombay Stock Exchange)',  'IN', 'India',         'SOUTH_ASIA',    'INR', 'Asia/Kolkata',      'IND_AS',   3, '.BO', 5, 1, '2026-12-25T00:00:00Z'),
  ('SET',    'XBKK', 'Stock Exchange of Thailand',         'TH', 'Thailand',      'ASEAN',         'THB', 'Asia/Bangkok',      'TFRS',    12, '.BK', 6, 1, '2026-12-25T00:00:00Z'),
  ('MYX',    'XKLS', 'Bursa Malaysia',                     'MY', 'Malaysia',      'ASEAN',         'MYR', 'Asia/Kuala_Lumpur', 'MFRS',    12, '.KL', 7, 1, '2026-12-25T00:00:00Z');

CREATE TABLE IF NOT EXISTS market_indices (
  code TEXT PRIMARY KEY,
  exchange_code TEXT NOT NULL REFERENCES exchanges(code),
  name TEXT NOT NULL,
  description TEXT,
  target_constituents INTEGER,
  priority_order INTEGER NOT NULL DEFAULT 50,
  is_active INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO market_indices (
  code, exchange_code, name, description, target_constituents, priority_order, is_active
) VALUES
  ('LQ45',     'IDX',    'IDX LQ45',          '45 saham paling likuid & berkapitalisasi besar di BEI', 45,   1, 1),
  ('IDX80',    'IDX',    'IDX80',             '80 emiten utama likuid di Bursa Efek Indonesia',        80,   2, 1),
  ('NIFTY50',  'NSE',    'NIFTY 50',          '50 emiten unggulan utama di NSE India',                 50,   3, 1),
  ('NIFTY500', 'NSE',    'NIFTY 500',         '500 emiten representatif pasar luas NSE India',         500,  4, 1),
  ('NDX100',   'NASDAQ', 'NASDAQ-100',        '100 emiten non-keuangan terbesar di Nasdaq',            100,  5, 1),
  ('SP500',    'NYSE',   'S&P 500',           '500 emiten utama pasar ekuitas Amerika Serikat',        500,  6, 1),
  ('SENSEX',   'BSE',    'BSE SENSEX 30',     '30 emiten blue-chip utama di BSE India',                30,   7, 1),
  ('SET50',    'SET',    'SET50',             '50 saham berkapitalisasi besar di Thailand',            50,   8, 1),
  ('SET100',   'SET',    'SET100',            '100 saham likuid utama di Stock Exchange of Thailand',  100,  9, 1),
  ('KLCI',     'MYX',    'FTSE Bursa KLCI',   '30 emiten utama di Bursa Malaysia',                     30,  10, 1);

CREATE TABLE IF NOT EXISTS company_listings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  exchange_code TEXT NOT NULL REFERENCES exchanges(code),
  ticker TEXT NOT NULL,
  security_type TEXT NOT NULL DEFAULT 'common_equity',
  listing_board TEXT,
  listing_status TEXT NOT NULL DEFAULT 'active',
  currency_code TEXT NOT NULL DEFAULT 'IDR',
  is_primary_listing INTEGER NOT NULL DEFAULT 1,
  isin TEXT,
  external_symbol TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(exchange_code, ticker)
);

CREATE TABLE IF NOT EXISTS index_constituents (
  index_code TEXT NOT NULL REFERENCES market_indices(code) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  weight_pct REAL,
  as_of_date TEXT,
  source_name TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (index_code, company_id)
);

CREATE TABLE IF NOT EXISTS exchange_taxonomy_crosswalk (
  id TEXT PRIMARY KEY,
  exchange_code TEXT NOT NULL REFERENCES exchanges(code),
  local_sector_name TEXT,
  local_industry_name TEXT NOT NULL,
  target_sub_industry_code TEXT NOT NULL REFERENCES gics_sub_industries(code),
  mapping_confidence TEXT NOT NULL DEFAULT 'medium',
  mapping_notes TEXT,
  source_name TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_sector_notes (
  sector_code TEXT NOT NULL REFERENCES gics_sectors(code) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  market_notes TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (sector_code, country_code)
);

-- Additive columns on companies (safe defaults for all existing IDX records)
ALTER TABLE companies ADD COLUMN canonical_symbol TEXT;
ALTER TABLE companies ADD COLUMN isin TEXT;
ALTER TABLE companies ADD COLUMN country_code TEXT NOT NULL DEFAULT 'ID';
ALTER TABLE companies ADD COLUMN accounting_standard TEXT NOT NULL DEFAULT 'PSAK';
ALTER TABLE companies ADD COLUMN fiscal_year_end_month INTEGER NOT NULL DEFAULT 12;

-- Additive columns on company_latest_snapshots
ALTER TABLE company_latest_snapshots ADD COLUMN canonical_symbol TEXT;
ALTER TABLE company_latest_snapshots ADD COLUMN isin TEXT;
ALTER TABLE company_latest_snapshots ADD COLUMN country_code TEXT NOT NULL DEFAULT 'ID';
ALTER TABLE company_latest_snapshots ADD COLUMN accounting_standard TEXT NOT NULL DEFAULT 'PSAK';
ALTER TABLE company_latest_snapshots ADD COLUMN fiscal_year_end_month INTEGER NOT NULL DEFAULT 12;
ALTER TABLE company_latest_snapshots ADD COLUMN index_memberships_csv TEXT;
ALTER TABLE company_latest_snapshots ADD COLUMN revenue_usd_mn REAL;
ALTER TABLE company_latest_snapshots ADD COLUMN net_income_usd_mn REAL;
ALTER TABLE company_latest_snapshots ADD COLUMN market_cap_usd_mn REAL;

-- Additive geography dimension on driver_definitions
ALTER TABLE driver_definitions ADD COLUMN geography_code TEXT NOT NULL DEFAULT 'ID';

-- Backfill existing IDX companies cleanly (zero disruption)
UPDATE companies
SET canonical_symbol = COALESCE(canonical_symbol, UPPER(COALESCE(exchange_code, 'IDX')) || ':' || UPPER(primary_ticker)),
    country_code = CASE WHEN UPPER(COALESCE(exchange_code, 'IDX')) = 'IDX' THEN 'ID' ELSE country_code END
WHERE canonical_symbol IS NULL;

UPDATE company_latest_snapshots
SET canonical_symbol = COALESCE(canonical_symbol, UPPER(COALESCE(exchange_code, 'IDX')) || ':' || UPPER(primary_ticker)),
    country_code = CASE WHEN UPPER(COALESCE(exchange_code, 'IDX')) = 'IDX' THEN 'ID' ELSE country_code END
WHERE canonical_symbol IS NULL;

INSERT OR IGNORE INTO company_listings (
  id, company_id, exchange_code, ticker, security_type, listing_board,
  listing_status, currency_code, is_primary_listing, isin, external_symbol, created_at, updated_at
)
SELECT
  'lst_' || lower(COALESCE(exchange_code, 'idx')) || '_' || lower(primary_ticker),
  id,
  UPPER(COALESCE(exchange_code, 'IDX')),
  UPPER(primary_ticker),
  'common_equity',
  listing_board,
  COALESCE(listing_status, 'active'),
  COALESCE(reporting_currency, 'IDR'),
  1,
  isin,
  CASE WHEN UPPER(COALESCE(exchange_code, 'IDX')) = 'IDX' THEN UPPER(primary_ticker) || '.JK' ELSE UPPER(primary_ticker) END,
  COALESCE(created_at, '2026-12-25T00:00:00Z'),
  COALESCE(updated_at, '2026-12-25T00:00:00Z')
FROM companies;

INSERT OR IGNORE INTO market_sector_notes (sector_code, country_code, market_notes, updated_at)
SELECT code, 'ID', idx_market_notes, '2026-12-25T00:00:00Z'
FROM gics_sectors
WHERE idx_market_notes IS NOT NULL AND TRIM(idx_market_notes) != '';

-- Seed practical initial crosswalks for NSE & NASDAQ/NYSE local industry names -> GICS 8-digit
INSERT OR IGNORE INTO exchange_taxonomy_crosswalk (
  id, exchange_code, local_sector_name, local_industry_name, target_sub_industry_code, mapping_confidence, mapping_notes, source_name, updated_at
) VALUES
  ('xw_nse_banks',      'NSE',    'Financial Services',        'Private Sector Bank',         '40101010', 'medium', 'NSE Banks -> Diversified Banks', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_psu_bank',   'NSE',    'Financial Services',        'Public Sector Bank',          '40101010', 'medium', 'NSE PSU Banks -> Diversified Banks', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_it',         'NSE',    'Information Technology',    'Computers - Software & Consulting', '45102010', 'medium', 'NSE IT Services -> IT Consulting & Other Services', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_oilgas',     'NSE',    'Oil Gas & Consumable Fuels','Integrated Oil & Gas',        '10102010', 'medium', 'NSE Integrated O&G -> Integrated Oil & Gas', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_fmcg',       'NSE',    'Fast Moving Consumer Goods','Diversified FMCG',            '30301010', 'medium', 'NSE FMCG -> Household Products', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_pharma',     'NSE',    'Healthcare',                'Pharmaceuticals',             '35202010', 'medium', 'NSE Pharma -> Pharmaceuticals', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_auto',       'NSE',    'Automobile and Auto Components', 'Passenger Cars & Utility Vehicles', '25102010', 'medium', 'NSE Auto -> Automobile Manufacturers', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nse_telecom',    'NSE',    'Telecommunication',         'Telecom - Cellular & Fixed line services', '50102010', 'medium', 'NSE Telecom -> Wireless Telecommunication Services', 'NSE Industry Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_semi',    'NASDAQ', 'Technology',                'Semiconductors',              '45301020', 'medium', 'Nasdaq Semiconductors -> Semiconductors', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_soft',    'NASDAQ', 'Technology',                'Computer Software: Prepackaged Software', '45103020', 'medium', 'Nasdaq Software -> Systems Software', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_app',     'NASDAQ', 'Technology',                'Application Software',        '45103010', 'medium', 'Nasdaq App Software -> Application Software', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_hard',    'NASDAQ', 'Technology',                'Computer Manufacturing',      '45202030', 'medium', 'Nasdaq Hardware -> Technology Hardware, Storage & Peripherals', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_media',   'NASDAQ', 'Technology',                'Interactive Media & Services','50203010', 'medium', 'Nasdaq Interactive Media -> Interactive Media & Services', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nasdaq_biotech', 'NASDAQ', 'Health Care',               'Biotechnology',               '35201010', 'medium', 'Nasdaq Biotech -> Biotechnology', 'Nasdaq Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nyse_banks',     'NYSE',   'Finance',                   'Major Banks',                 '40101010', 'medium', 'NYSE Major Banks -> Diversified Banks', 'NYSE Screener Crosswalk Seed', '2026-12-25T00:00:00Z'),
  ('xw_nyse_oilgas',    'NYSE',   'Energy',                    'Integrated oil Companies',    '10102010', 'medium', 'NYSE Integrated Oil -> Integrated Oil & Gas', 'NYSE Screener Crosswalk Seed', '2026-12-25T00:00:00Z');

-- Composite indexes for scalable multi-exchange querying (~12,000+ issuers)
CREATE INDEX IF NOT EXISTS idx_company_listings_company ON company_listings(company_id);
CREATE INDEX IF NOT EXISTS idx_company_listings_isin ON company_listings(isin);
CREATE INDEX IF NOT EXISTS idx_company_listings_exchange ON company_listings(exchange_code, ticker);
CREATE INDEX IF NOT EXISTS idx_companies_isin ON companies(isin);
CREATE INDEX IF NOT EXISTS idx_companies_canonical ON companies(canonical_symbol);
CREATE INDEX IF NOT EXISTS idx_snapshots_exchange_sector ON company_latest_snapshots(exchange_code, sector_code);
CREATE INDEX IF NOT EXISTS idx_snapshots_country_sub ON company_latest_snapshots(country_code, sub_industry_code);
CREATE INDEX IF NOT EXISTS idx_index_constituents_company ON index_constituents(company_id);
CREATE INDEX IF NOT EXISTS idx_crosswalk_exchange ON exchange_taxonomy_crosswalk(exchange_code, local_industry_name);
