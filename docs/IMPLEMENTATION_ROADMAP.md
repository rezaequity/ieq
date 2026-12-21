# Dependency-Aware Implementation Roadmap — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Part 14 & Part 16)  
**Document Status:** Phase 0 Complete / Phase 1 Initiated (`2026-12-20`)

---

## Milestone Dependency Graph

```mermaid
flowchart LR
    P0["Phase 0\nDiscovery, Audit & Architecture\n(Current)"]
    P1["Phase 1\nDB Schema, Importer & Data Quality Core\n(Recommended First Milestone)"]
    P2["Phase 2\nNext.js/vinext App, Auth Shell & Universe UI"]
    P3["Phase 3\nSector, Industry & Driver Intelligence"]
    P4["Phase 4\nCompany Workstation, Financials & Ratios"]
    P5["Phase 5\nComparison Center & Valuation Engine"]
    P6["Phase 6\nExplainable Stock Picker Engine"]
    P7["Phase 7\nCustomer Workspace, Notes & Export"]
    P8["Phase 8\nFull QA, Browser Audit & Cloudflare Release"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8
```

---

## Phase 0 — Discovery, Audit & Architecture *(Milestone 0)*
- **Technical Tasks:**
  - Audit local toolchain, MCP servers, legacy read-only prototype (`indonesia-equity-intelligence`), and GitHub/Cloudflare readiness.
  - Place `MASTER_PROJECT_INSTRUCTION.md` and profile `data/input/Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx` programmatically via Python `openpyxl`.
  - Author all 13 authoritative `docs/*.md` specifications + `docs/DEVELOPMENT_STATUS.md`.
- **Acceptance Criteria:**
  - Zero fabricated data; exact workbook metrics reconciled (`85` issuers, `74` provisional, `11` pending, `11/25/74/163` GICS, `35` profiles, `16` QA exceptions, `8` sources).
  - Consistent architecture and D1 schema contracts across every document.

## Phase 1 — Foundation, Normalized Database & Workbook Ingestion *(Recommended First Implementation Milestone)*
- **Dependencies:** Phase 0 complete.
- **Technical Tasks:**
  - Create D1-compatible SQL migration `database/migrations/0001_initial_schema.sql` (54 normalized tables, partial unique active-primary GICS index, composite D1 indexes, zero `PRAGMA` statements).
  - Build reference data seed (`database/seeds/`): `GICS_2026_04` + inactive `GICS_2028_PROPOSED`, RBAC `roles`/`permissions`, `metric_dictionary`, initial 5-layer `driver_definitions` & `driver_transmission_relationships`, archetype `screening_templates`.
  - Build Python 3.13 ingestion & QA pipeline (`data-pipeline/`): `openpyxl` workbook parser, sentinel-to-`NULL` normalizer, idempotent `ON CONFLICT DO UPDATE` loader, live validator suite, `company_latest_snapshots` materializer, and JSON/SQL export for D1 (`wrangler d1 execute`).
  - Run automated `pytest` verification proving exact reconciliation, idempotency on double-import, sentinel hygiene, and zero fabricated financials.
  - Initialize local Git repo (and link private GitHub repo `equity-research-intelligence` once `gh auth login` completes).
- **Acceptance Criteria:**
  - Migration executes cleanly with foreign keys enforced.
  - Real workbook ingests deterministically with 100% pass on all 6 data validation assertions (`11/25/74/163`, `85 = 74 + 11`, `35` profiles, `16` QA logs, `8` sources, `0` sentinel strings, `0` fabricated financials).
  - Double-running importer produces zero duplicate rows and preserves stable PKs.

## Phase 2 — Web Platform Scaffold, Auth Shell, Homepage & Research Navigation
- **Dependencies:** Phase 1 DB schema & seeded local D1 verified.
- **Technical Tasks:**
  - Scaffold Next.js + TypeScript + Tailwind CSS + shadcn/ui on Cloudflare Workers (`vinext` + `wrangler.jsonc` with D1/R2 bindings + Logs/Traces enabled) and Drizzle ORM schema (`database/schema.ts`).
  - Implement Better Auth (`better-auth/minimal` + Drizzle SQLite adapter) + RBAC middleware + CSRF/Origin guards.
  - Build Global Design System tokens (`#172B4D`, `#294765`, `#3973B9`, `Inter`, `tabular-nums`), persistent top nav, global command search (`/api/v1/search`), and honest coverage banner.
  - Implement Module 01 (`/`), GICS Explorer (4-level tree), `/sectors`, `/industries`, and server-paginated `/companies` directory over `company_latest_snapshots`.
- **Acceptance Criteria:**
  - Local `vinext`/`wrangler` dev server renders real seeded data from D1 with zero N+1 queries (`<= 3` queries per page).
  - Auth & RBAC integration tests pass; Playwright / Browser QA verifies `1440px` desktop + responsive layout with zero console/network errors.

## Phase 3 — Sector Intelligence, Industry Intelligence & Driver Repository
- **Dependencies:** Phase 2 routes + Phase 1 reference drivers & `industry_profiles`.
- **Technical Tasks:**
  - Build `/sectors/[sectorCode]` with IDX sector structure, relevant Layer 1–2 drivers, industry breakdowns, and sector risks/catalysts.
  - Build `/industries/[code]` for all 74 Industries and 163 Sub-Industries surfacing the 35 initial profiles, Indonesian activities, KPI frameworks, typical financial metrics, and peer directories.
  - Build Driver Intelligence API & Recharts historical trend visualizations with units, frequency, lag metadata, and transmission graph viewer.
- **Acceptance Criteria:**
  - Every Sector (`11`) and represented Sub-Industry (`35`) renders accurate, source-attributed profiles and links cleanly to constituent issuers; unpopulated driver time series render honest empty states.

## Phase 4 — Company Intelligence, Financial Statements & Formula Engine
- **Dependencies:** Phase 3 + Python `analytics/` formula & FX normalization engine.
- **Technical Tasks:**
  - Implement Python `analytics/formulas.py` & `analytics/fx.py` (USD/IDR translation, banking vs. non-financial archetype gating, strict TTM contiguity, `EV` with NCI, `None` propagation) + golden test suite.
  - Implement structured financial statement & operating KPI CSV/XLSX ingestion templates for real IDX filings (Phase 4 ingestion extension).
  - Build tabbed `/companies/[ticker]` workstation (`Overview`, `Business & Segments`, `Drivers`, `Financials & Ratios`, `Valuation`, `Thesis & Notes`).
- **Acceptance Criteria:**
  - 100% unit test pass on FX normalization, bank ratio suppression, null propagation, and balance sheet reconciliation (`TOTAL_ASSETS ≈ TOTAL_LIABILITIES + TOTAL_EQUITY`).
  - Company pages clearly distinguish provisional vs. verified GICS, official vs. analyst attribution, and populated vs. uncaptured financials.

## Phase 5 — Comparison Center & Multi-Method Valuation Workspace
- **Dependencies:** Phase 4 financials, ratios, and `company_latest_snapshots`.
- **Technical Tasks:**
  - Build `/compare` (`Sector vs Sector`, `Industry vs Industry`, `Company vs Company`) with strict period/currency/archetype alignment, scatter plots, trend overlays, and CSV export.
  - Implement Valuation Engine (`DCF`, `Trading Comps`, `Excess Return`, `NAV/SOTP`, `DDM`) in Python + verified TypeScript interactive mirror: true bear/base/bull recomputation, explicit `shares_outstanding` validation, and 2D sensitivity matrices across all methods.
  - Persist versioned valuation models (`valuation_models`, `valuation_assumptions`, `valuation_scenarios`, `valuation_outputs`).
- **Acceptance Criteria:**
  - Golden vector tests verify 100% parity between Python and TypeScript valuation outputs; no hardcoded bear/bull multipliers or silent `1.0` share fallbacks.

## Phase 6 — Explainable Stock Picker & Best Candidate Engine
- **Dependencies:** Phase 4 snapshots + Phase 5 valuation upside inputs.
- **Technical Tasks:**
  - Implement non-overlapping 9-pillar Stock Picker engine with industry templates (`non_financial`, `bank`, `mining_energy`, `retail_consumer`, `telecom`), cohort isolation, `n >= 10` interpolated winsorization, data-sufficiency eligibility gate, and 5 ranking lenses.
  - Build `/stock-picker` UI with weight sliders, hard filters (strict `NULL` exclusion on min filters), eligible vs. ineligible tables, explainability contribution drawer, and authenticated snapshot history.
- **Acceptance Criteria:**
  - Unit tests prove zero null-to-zero imputation, proper `BANK_COF`/`DER`/`NPL` lower-is-better polarity, zero top-rank clipping on small cohorts, and transparent calculation audit trails.

## Phase 7 — Watchlist, Research Workspace & Administration Center
- **Dependencies:** Phase 2 Auth + Phases 4–6 entities.
- **Technical Tasks:**
  - Build `/watchlist` and `/workspace` (watchlists with target prices, versioned `research_notes` + `research_note_history`, `investment_theses`, `saved_comparisons`, `ranking_snapshots`, permitted CSV exports).
  - Build `/admin` suite: Universe Reconciliation Dashboard (`85` vs `944/945`), R2 streaming `.xlsx` upload & ingestion run monitor, GICS Classification Review approve/reject workflow with atomic history archiving, Source Registry manager, Support/Data Issue tickets, and Audit Log viewer.
- **Acceptance Criteria:**
  - Strict owner isolation verified by automated security tests (User A cannot read/modify User B's private notes, watchlists, or snapshots).
  - Admin approval workflow preserves single-active-primary GICS constraint and records `before_json`/`after_json` audit entries.

## Phase 8 — Full QA, Security Review, Browser Audit & Cloudflare Deployment
- **Dependencies:** Phases 1–7 implemented and tested.
- **Technical Tasks:**
  - Complete E2E Playwright journey across all 8 modules + live Antigravity Browser visual QA at `1440px` and mobile viewports.
  - Provision Cloudflare Staging & Production D1 databases, R2 buckets, secrets, and CI/CD GitHub Actions deployment workflow.
  - Execute final security checklist, performance/D1 row-read audit, and publish release notes.
- **Acceptance Criteria:**
  - All Part 16 Final Acceptance Criteria satisfied, all test suites green, staging & production health checks verified.
