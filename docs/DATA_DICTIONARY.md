# Data Dictionary — Indonesia Equity Intelligence

**Authoritative Source:** `MASTER_PROJECT_INSTRUCTION.md` + `Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx` (`SHA-256: f48568e516c51245b5b87a1b89d989661f071ba2b3297a4fa887ed659a662817`)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Source Workbook Mapping (`Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx`)

### Sheet 1: `Universe_Master` (Header Row 15 · Data Rows 16–100 · 85 Records · 40 Columns)
*Note: Rows 1–10 contain title banners, formula KPI summary (`B4=85, D4=74, F4=11, H4=0, J4=0`), and IDX reconciliation controls (`944 / 945 / 951`) imported into `universe_control_snapshots`.*

| Workbook Column | Type (Profiled) | Target Table.Column | Normalization / Sentinel Rule |
|---|---|---|---|
| `IDX Ticker` | Text (85/85 real) | `companies.primary_ticker`, `company_tickers.ticker` | Uppercase, trimmed, 4-char IDX ticker. Unique key. |
| `Official Company Name` | Text (85/85 real) | `companies.official_name` | Trimmed string. |
| `Listing Board` | Text (0/85 real; `"Not captured"`) | `companies.listing_board` | `"Not captured"` → `NULL`. Allowed: `Main`, `Development`, `Acceleration`, `New Economy`, `Watchlist`, `Other`. |
| `Listing Date` | Text (0/85 real; `"Not captured"`) | `companies.listing_date` | `"Not captured"` → `NULL`. ISO `YYYY-MM-DD` once verified. |
| `Listing Status` | Text (85/85 `"Active candidate - verify..."`) | `companies.listing_status`, `listing_status_note` | Maps `"Active candidate..."` → enum `active_candidate` + preserves full note text. |
| `Parent / Controlling Group` | Text (0/85 real) | `companies.parent_group` | `"Not captured"` → `NULL`. |
| `Official Website` | Text (0/85 real) | `companies.official_website` | `"Not captured"` → `NULL`. |
| `Main Business Location` | Text (0/85 real; `"Indonesia (not separately verified)"`) | `companies.main_business_location` | Sentinel → `NULL` (preserves unverified note in provenance if needed). |
| `Latest Financial Period` | Text (0/85 real; `"Not verified"`) | `company_profiles.latest_financial_period_text` | `"Not verified"` → `NULL`. |
| `Principal Business Activity` | Text (85/85 real) | `company_profiles.principal_business_activity` | Trimmed string. |
| `Main Products / Services` | Text (74/85 real; 11 `"Not captured"`) | `company_profiles.main_products_services` | `"Not captured"` → `NULL`. |
| `Operating Segments` | Text (11 `"Multiple / not fully assessed"`, 74 `"Not disclosed in this build"`) | `company_profiles.operating_segments_summary` | `"Not disclosed in this build"` → `NULL`. |
| `Business Model Summary` | Text (85/85 real) | `company_profiles.business_model_summary` | Trimmed string. |
| `Consolidated Revenue (IDR mn)` .. `Segment Assets (IDR mn)` | Numeric/Formula (0/85 populated) | `financial_metrics`, `segment_financials` | Blank remains `NULL` — **never** coerced to `0`. Formula columns recomputed on load when numeric inputs appear. |
| `Fiscal Year Used` / `Latest Interim Period` | Text (0/85 real; `"Not verified"`) | `company_profiles.fiscal_year_used`, `latest_interim_period` | `"Not verified"` → `NULL`. |
| `GICS Sector Code` .. `GICS Sub-Industry Name` | Text (74/85 populated; 11 blank) | `company_classifications.sub_industry_code` (FK validates full 4-level path against `GICS_Taxonomy`) | Zero-padded text (`2/4/6/8` digits). Validated against `gics_sub_industries`. |
| `Primary Classification Rationale` | Text (85/85 real) | `company_classifications.rationale` | Trimmed string. |
| `Confidence` | Enum (58 `Medium`, 16 `Low`, 11 `Pending`) | `company_classifications.confidence_level` | Lowercase enum: `high`, `medium`, `low`, `pending`. |
| `Classification Status` | Enum (74 `Analyst-derived provisional`, 11 `Pending - no primary assignment`) | `company_classifications.classification_status` | Maps to `provisional` / `pending` / `verified` / `under_review` / `historical` / `excluded`. |
| `Official GICS Assignment` | Text (85/85 `"No official..."`) | `company_classifications.is_official_gics`, `official_gics_note` | `"No official..."` → `is_official_gics = 0` + stores full text note. |
| `Financial Evidence Status` | Text (85/85 real) | `company_classifications.financial_evidence_status` | Stored verbatim. |
| `Special Case Flag` | Enum (74 `No`, 11 `Yes - special case / diversification`) | `company_classifications.special_case_flag`, `special_case_note` | `Yes...` → `1` + note; `No` → `0`. |
| `Source Name`, `Source URL`, `Review Status`, `Analyst Notes` | Text (85/85 real) | `company_classifications.*` + `company_source_links` | Stored verbatim for traceability. |
| `Date Accessed` | Native Excel `datetime` (`2026-12-13`) | `company_classifications.date_accessed` | Parsed via `openpyxl` to ISO `2026-12-13`. |

### Sheet 2: `GICS_Taxonomy` (Header Row 4 · 163 Records · 13 Columns)
- Exact hierarchy verified: `11` Sectors (`Sector Code`), `25` Industry Groups (`Industry Group Code`), `74` Industries (`Industry Code`), `163` Sub-Industries (`Sub-Industry Code`).
- `Taxonomy Version`: `"Apr-2026 structure / Oct-2026 methodology confirmation"` → `gics_taxonomy_versions.version_code = 'GICS_2026_04'` (`is_active = 1`).
- `Effective Status`: `"Current at 13-Dec-2026"`.

### Sheet 3: `Industry_Profiles` (Header Row 4 · 35 Records · 16 Columns)
- Maps 1:1 to `industry_profiles` keyed by `sub_industry_code` (exact match to the 35 mapped Sub-Industries in `Universe_Master`).
- `Issuer Count (Workbook)` is a live Excel `COUNTIF` formula; runtime issuer counts are ALWAYS computed dynamically from D1 rather than trusted as static cached integers.

### Sheet 4: `Exceptions_QA` (Header Row 4 · 16 Records · 9 Columns)
- Maps `QA-001`..`QA-016` directly to `data_quality_logs` (`qa_code`, `category`, `entity_scope`, `issue_observation`, `treatment_impact`, `required_action`, `priority`, `status`, `source_reference`).

### Sheet 5: `Sources_Log` (Header Row 4 · 8 Records · 9 Columns)
- Maps `S001`..`S008` directly to `research_sources` (`Tier 1` → `1`, `Tier 2 / cross-check only` → `2`).

---

## 2. Canonical Enumerations

| Field | Allowed Values | Semantic Rule |
|---|---|---|
| `classification_status` | `verified`, `provisional`, `pending`, `under_review`, `historical`, `excluded` | Separate from confidence and official attribution. |
| `confidence_level` | `high`, `medium`, `low`, `pending` | Evidence strength only — never investment quality. |
| `data_type` | `reported`, `calculated`, `estimated`, `forecast`, `unavailable`, `not_disclosed`, `pending_verification` | Distinguishes primary disclosures from derived/missing items. |
| `verification_status` | `verified`, `pending_verification`, `provisional`, `rejected` | `rejected` rows are excluded from all analytics & displays. |
| `reporting_frequency` | `annual`, `quarterly`, `semiannual`, `ttm`, `ytd` | Enforces period compatibility in formulas. |
| `accounting_archetype` | `non_financial`, `bank`, `insurance`, `mining_energy`, `telecom`, `retail_consumer`, `property_reit`, `healthcare` | Drives metric gating, valuation models, and Stock Picker templates. |

---

## 3. Core Metric Dictionary Seed (`metric_dictionary`)

| Code | Name | Category | Unit | Format | Higher Better? |
|---|---|---|---|---|---|
| `REVENUE` | Consolidated Revenue | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `COGS` | Cost of Goods Sold | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `0` |
| `GROSS_PROFIT` | Gross Profit | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `EBITDA` | EBITDA | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `EBIT` | Operating Profit (EBIT) | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `NET_INCOME_PARENT` | Net Income Attributable to Parent | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `NET_INCOME_TOTAL` | Consolidated Net Income (incl. NCI) | `income_statement` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `EPS` | Diluted Earnings Per Share | `income_statement` | `IDR` / `USD` | `currency` | `1` |
| `CASH` | Cash & Cash Equivalents | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `TOTAL_DEBT` | Total Interest-Bearing Debt | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `0` |
| `TOTAL_ASSETS` | Total Assets | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `TOTAL_LIABILITIES` | Total Liabilities | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `EQUITY_PARENT` | Equity Attributable to Parent | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `NCI` | Non-Controlling Interest | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `TOTAL_EQUITY` | Total Equity (`EQUITY_PARENT + NCI`) | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `WORKING_CAPITAL` | Net Working Capital | `balance_sheet` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `CFO` | Cash Flow from Operations | `cash_flow` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `CFI` | Cash Flow from Investing | `cash_flow` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `CFF` | Cash Flow from Financing | `cash_flow` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `CAPEX` | Capital Expenditure (absolute outflow) | `cash_flow` | `IDR_MN` / `USD_MN` | `currency` | `NULL` |
| `FCF` | Free Cash Flow (`CFO - CAPEX`) | `cash_flow` | `IDR_MN` / `USD_MN` | `currency` | `1` |
| `REV_GROWTH`, `EBITDA_GROWTH`, `NI_GROWTH` | YoY Growth Rates | `ratio` | `%` | `percent` | `1` |
| `GROSS_MARGIN`, `EBITDA_MARGIN`, `NET_MARGIN` | Profitability Margins | `ratio` | `%` | `percent` | `1` |
| `ROE`, `ROA`, `ROIC` | Return on Capital Ratios | `ratio` | `%` | `percent` | `1` |
| `DER`, `NET_DEBT_EBITDA` | Leverage Ratios | `ratio` | `x` | `multiple` | `0` |
| `EV_EBITDA`, `EV_EBIT`, `PE`, `PB`, `PS` | Valuation Multiples | `valuation` | `x` | `multiple` | `0` |
| `FCF_YIELD`, `DIV_YIELD` | Cash / Dividend Yields | `valuation` | `%` | `percent` | `1` |
| `BANK_NIM`, `BANK_CASA`, `BANK_CAR`, `BANK_LOAN_GROWTH` | Banking Quality / Growth KPIs | `banking_kpi` | `%` | `percent` | `1` |
| `BANK_COF`, `BANK_COC`, `BANK_NPL` | Banking Cost & Risk KPIs | `banking_kpi` | `%` | `percent` | `0` |
| `BANK_LDR` | Loan-to-Deposit Ratio | `banking_kpi` | `%` | `percent` | `NULL` *(optimal band 78–92%)* |
| `COAL_PROD_MT`, `COAL_ASP_USD`, `COAL_STRIP_RATIO`, `COAL_CASH_COST_USD` | Coal Mining Operating KPIs | `operating_kpi` | `Mt` / `USD/t` / `x` | `decimal` | Volume/ASP `1`; Strip/Cost `0` |
| `GOLD_AISC_USD`, `TELECOM_ARPU_IDR`, `RETAIL_SSSG_PCT`, `PROP_PRESALES_IDR_BN` | Sector Operating KPIs | `operating_kpi` | Varies | Varies | AISC `0`; others `1` |
