# Product Requirements Document (PRD) — Indonesia Equity Intelligence

**Product Name:** Indonesia Equity Intelligence  
**Tagline:** *Discover. Analyze. Compare. Select.*  
**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md`  
**Document Status:** Phase 0 Baseline (`2026-12-20`)  
**Repository:** `equity-research-intelligence` (Private)

---

## 1. Executive Summary & Product Vision

**Indonesia Equity Intelligence** is an institutional-grade equity research and stock-selection intelligence platform for publicly listed companies on the Indonesia Stock Exchange (IDX).

Rather than functioning as a generic stock screener, static chart dashboard, or company directory, the platform integrates **standardized GICS taxonomy**, **IDX issuer universe governance**, **five-layer economic and operating drivers**, **normalized financial statements**, **industry-specific valuation models**, **structured peer benchmarking**, and **explainable stock selection** inside a single traceable research repository.

### Core Research Hierarchy

```text
GICS → Sector → Industry Group → Industry → Sub-Industry → Listed Issuer
  → Business Drivers → Financial Performance → Valuation → Investment Selection
```

### Analytical Transmission Chain

```text
Macroeconomic Conditions → Sector Dynamics → Industry Economics
  → Company Operating Drivers → Revenue & Cost Structure
  → Financial Performance → Valuation → Investment Decision
```

---

## 2. Core Problems Solved

| # | Problem Statement | Platform Solution |
|---|---|---|
| 1 | **Fragmented Information:** Company, sector, macro, financial, and filing data live across disconnected portals and spreadsheets. | Centralized, versioned, source-traceable relational database (Cloudflare D1) backed by immutable document/workbook archival (Cloudflare R2). |
| 2 | **Inconsistent Classification:** IDX issuers are grouped using informal labels that break cross-market comparability. | Official four-level GICS taxonomy (11 Sectors / 25 Industry Groups / 74 Industries / 163 Sub-Industries) with strict separation between official assignments and analyst-derived provisional classifications. |
| 3 | **Disconnected Research Drivers:** Macro indicators and operating KPIs are rarely linked quantitatively or structurally to P&L and valuation outcomes. | Five-layer Driver Intelligence Engine modeling directional impact, lag quarters, company exposures, sensitivity, and evidence links. |
| 4 | **Inefficient Peer Analysis:** Building apples-to-apples IDX peer sets requires manual unit, period, currency, and accounting alignment. | GICS Sub-Industry peer discovery plus customizable peer groups with standardized units, period alignment, and USD/IDR FX normalization. |
| 5 | **Black-Box Generic Stock Screening:** Generic screeners apply identical ratios (e.g., EV/EBITDA) to banks, miners, and retailers and treat missing values as zero. | Industry-aware, configurable 9-pillar Stock Picker with explicit data-sufficiency gating, peer-relative normalization, null preservation, and full metric contribution audit trails. |

---

## 3. Target Users & Roles

### Personas
1. **Equity Research Analysts (Primary):** Deep fundamental research, business model analysis, segment tracking, driver linkage, financial modeling, valuation scenarios, and thesis maintenance.
2. **Investment Analysts & Portfolio Managers:** Top-down sector allocation, sub-industry screening, relative peer attractiveness, risk/catalyst review, and candidate watchlists.
3. **Professional & Individual Investors:** Company discovery, verified financial tracking, industry learning, and transparent investment idea generation.

### Role-Based Access Control (RBAC)
- **Admin:** Full system administration, workbook/data ingestion, GICS classification approval/rejection, user/role management, QA exception triage, and audit log review.
- **Researcher:** Full research read access, classification review proposals, company/industry research notes, valuation scenario authoring, custom peer groups, and data issue submission.
- **Viewer:** Guided market/sector/industry/company discovery, peer comparison, permitted screening, personal watchlists, and permitted exports (extensible to future subscription tiers).

---

## 4. Non-Negotiable Product Principles

1. **Data integrity over visual completeness:** Never fabricate financial values, company rows, or source URLs. Missing values remain explicitly `NULL` / `"Not Disclosed"` / `"Pending Verification"` and are never coerced to `0`.
2. **Research depth over decorative dashboards:** Every chart, card, and table must support a real research workflow and display units, period scope, and source attribution.
3. **Industry relevance over generic metrics:** Suppress structurally invalid metrics (e.g., EV/EBITDA and Net Debt for Banks; mining AISC for Retail).
4. **Evidence-based conclusions:** Separate `classification_status` from `confidence_level` and never represent analyst-derived provisional mappings as official MSCI/S&P assignments.
5. **Reusable centralized calculations:** Financial formulas, FX normalization, scoring, and valuation models live in a single tested analytical layer—never duplicated ad hoc in UI components.
6. **Explainability over black boxes:** Every stock ranking exposes pillar scores, metric weights, normalized percentiles, coverage ratio, eligibility decision, strengths, weaknesses, and calculation version.
7. **Progressive scalability:** Start as a clean modular monolith on Cloudflare Workers + D1 + R2 + Python offline/batch ingestion, avoiding premature microservices.

---

## 5. Initial Dataset Baseline & Honest Coverage Contract

Profiled from `data/input/Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx` (`SHA-256: f48568e516c51245b5b87a1b89d989661f071ba2b3297a4fa887ed659a662817`, cut-off `2026-12-13`):

- **GICS Taxonomy (`GICS_Taxonomy`):** Complete current hierarchy — **11 Sectors, 25 Industry Groups, 74 Industries, 163 Sub-Industries** (`Apr-2026 structure / Oct-2026 methodology confirmation`). Nov-2026 GICS structural revisions take effect in **2028** and are explicitly **not pre-applied**.
- **Issuer Universe (`Universe_Master`):** **85 unique IDX tickers** (`74` analyst-derived provisional across 11 Sectors / 16 Industry Groups / 25 Industries / 35 Sub-Industries; `11` pending multi-sector/conglomerate special cases with no primary GICS code: `ASII, DSSA, BRPT, EMTK, BHIT, MLPL, INDY, AKRA, DNET, IMAS, TPIA`).
- **Confidence & Evidence:** `0` High, `58` Medium, `16` Low, `11` Pending; `0` official MSCI/S&P assignments; `0/85` issuers have consolidated/segment financial figures populated in this build.
- **Universe Reconciliation Control:** External references report `944` rows (IDX Daftar Saham), `945` rows (IDX Stock Summary), and `951` rows (secondary GitHub CSV) — **not yet reconciled** to unique active legal equity issuers. The application MUST prominently surface this partial/provisional coverage status (`85 / ~944+`) and never claim complete IDX coverage until reconciliation is verified.
- **Industry Profiles (`Industry_Profiles`):** `35` represented Sub-Industry analytical profiles (exact 1:1 match with the 35 mapped Sub-Industries).
- **QA & Provenance (`Exceptions_QA`, `Sources_Log`):** `16` tracked QA exceptions (`QA-001`..`QA-016`) and `8` registered sources (`S001`..`S008`, 7 Tier 1 + 1 Tier 2).

---

## 6. Functional Module Requirements

### Module 01 — Home / Issuer Universe (`/`)
- Global navigation bar (`Home`, `Sectors`, `Industries`, `Companies`, `Compare`, `Stock Picker`, `Watchlist`, `Research Workspace`, plus `Admin` for authorized roles).
- Instant global search with categorized autocomplete across tickers, company names, sectors, industry groups, industries, and sub-industries.
- Market Overview KPI ribbon derived strictly from live database counts (Identified Issuers, Provisional/Verified Classified Issuers, Pending Issuers, Represented GICS levels, Data Completeness, plus explicit IDX reconciliation banner).
- Interactive 11-Sector Discovery Grid and expandable 4-level GICS Explorer (`Sector → Industry Group → Industry → Sub-Industry → Companies`).
- Server-paginated, filterable, sortable, column-customizable, CSV-exportable Issuer Directory displaying only verified/sourced values.
- Research Discovery filters (by classification status, confidence, financial history availability, segment disclosure, operating KPI coverage) and Data Coverage monitor.

### Module 02 — Sector Intelligence (`/sectors`, `/sectors/[code]`)
- Dedicated research page for each of the 11 GICS Sectors.
- Displays official definition, Indonesian market structure, represented industries/sub-industries, issuer composition, aggregated financials/market cap where available, sector-specific macro & structural drivers (no irrelevant indicators forced), historical trends, valuation bands, and key risks/catalysts.

### Module 03 — Industry & Sub-Industry Intelligence (`/industries`, `/industries/[code]`)
- Dedicated research pages for GICS Industries (6-digit) and Sub-Industries (8-digit).
- Displays GICS definition, Indonesian principal activities, industry economics, supply-demand/cost structure, industry-specific KPI templates (Coal Mining, Metals/Gold, Banking, Telecom, Retail, Property, etc.), typical valuation metrics, peer directory, and customizable peer-group builder.

### Module 04 — Company Intelligence (`/companies`, `/companies/[ticker]`)
- Tabbed institutional research workstation per issuer:
  1. **Overview & Business Model:** Official identity, GICS hierarchy with status/confidence/evidence badges, listing metadata, parent/subsidiaries, geographic exposure, principal business activities, risks.
  2. **Segment Intelligence:** Segment revenue, contribution %, segment profit, segment assets, historical mix shifts, transformation flags.
  3. **Operating & Macro Drivers:** Company-specific operating KPIs linked to segments and macro/industry drivers via transmission paths.
  4. **Financial Statements & Ratios:** Annual, quarterly/interim, TTM, and YTD statements (target 5+ FYs as ingested), standardized ratios with FX normalization and industry-appropriate gating (e.g., banking ratios vs. non-financial ratios).
  5. **Valuation Workspace:** Industry-appropriate models (DCF, EV/EBITDA, EV/EBIT, P/E, P/B, P/S, NAV, SOTP, DDM) with editable versioned assumptions, bear/base/bull scenarios, 2D sensitivity matrices, and transparent separation of reported inputs vs. analyst forecasts.
  6. **Investment Thesis & Notes:** Structured thesis fields (quality, growth, moat, catalysts, risks, invalidation triggers) and timestamped, version-controlled research notes.

### Module 05 — Comparison Center (`/compare`)
- Three analytical comparison modes: **Sector vs. Sector**, **Industry vs. Industry**, and **Company vs. Company**.
- Enforces identical period alignment, unit alignment, and reporting currency normalization before rendering side-by-side tables, multi-series trend charts, scatter plots, relative rankings, and CSV/JSON exports.
- Supports saving reusable comparison configurations into the user's workspace.

### Module 06 — Stock Picker & Best Candidate Engine (`/stock-picker`)
- Configurable screening universe (All Issuers, GICS Sector/Industry/Sub-Industry, Custom Peer Group, Watchlist).
- Hard filters (market cap, liquidity, horizon, risk tolerance, classification status, minimum data completeness).
- 9 configurable scoring pillars (Business Quality, Growth, Profitability, Financial Strength, Cash Flow Quality, Valuation Attractiveness, Industry Positioning, Catalysts, Risk Assessment) with non-overlapping default metric assignments and industry-specific templates (Banking, Mining, Retail, Telecom, General Non-Financial).
- Strict methodological safeguards: no zero-imputation of nulls, peer-relative normalization, minimum cohort winsorization rules, minimum data-sufficiency eligibility gate, and 5 ranking lenses (Best Overall, Growth, Value, Quality, Risk-Adjusted).
- Full explainability drawer per ranked issuer plus persisted `ranking_snapshots` history.
- Explicit disclaimer: decision-support analytics only, not automated trading or investment advice.

### Module 07 — Watchlist & Research Workspace (`/watchlist`, `/workspace`)
- Personal watchlists for companies, sectors, and industries.
- Target prices, conviction tags, personal assumptions, saved comparisons, saved screening runs, and versioned research notes with full edit history (`research_note_history`).
- Strict user-level isolation (private notes and watchlists are never exposed to other users or unauthenticated endpoints).

### Module 08 — Data Quality & Administration (`/admin`)
- Universe reconciliation tracker (`85` vs. `944/945` IDX control counts), completeness matrix, workbook ingestion console (streaming raw `.xlsx`/`.csv` to R2 with SHA-256 checksum & job status), classification review approval queue (`provisional` → `verified` / `under_review` / `excluded`), automated validation rules dashboard (`Exceptions_QA` + live DB checks), source registry manager, user/role manager, support/issue reports, and immutable audit log viewer.

---

## 7. Release Acceptance Criteria Summary

Initial customer release requires all Part 16 conditions in `MASTER_PROJECT_INSTRUCTION.md`:
- Source-reconciled issuer counts with transparent coverage caveats.
- Validated 11/25/74/163 GICS hierarchy and max-one active primary GICS classification per issuer.
- Zero fabricated financial figures; strict null-vs-zero semantics across ingestion, API, and UI.
- Tested financial formula, FX normalization, valuation, and stock-scoring engines (unit + integration + E2E + browser visual QA).
- Authenticated RBAC, private workspace isolation, audit logging, and zero committed secrets.
