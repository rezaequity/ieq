# Development Status Ledger — Indonesia Equity Intelligence

**Last Updated:** `2026-12-21`  
**Allowed Status Labels:** `Not Started` | `In Progress` | `Implemented` | `Tested` | `Verified` | `Blocked`

---

## Module & Phase Status

| Phase / Module | Status | Notes & Evidence |
|---|---|---|
| **Phase 0 — Discovery, Audit & Architecture** | **Verified** | Toolchain installed (`git`, `node`, `gh`, `bun`, `python 3.13.7`, `openpyxl 3.1.5`); legacy prototype audited read-only; source workbook profiled programmatically; all 13 `docs/*.md` authored. |
| **Phase 1 — Foundation DB, Seed & Workbook Importer** | **Verified** | D1-compatible `0001_initial_schema.sql` (54 tables, 0 `PRAGMA` statements), Python `openpyxl` idempotent importer (`data-pipeline/import_workbook.py`), local SQLite verification DB (`data/ieq_dev.db`), and automated test suite (`tests/test_phase1_pipeline.py`) all passing 100%. |
| **Phase 2 — Web Scaffold, Auth Shell & Module 01 (Home/Universe)** | **Verified** | Next.js/vinext + Vite 8 + `@cloudflare/vite-plugin@2.2.0` (`cloudflare.config.ts`) + Tailwind v4 + Drizzle ORM + Better Auth + local D1 seeded (`85` issuers, `163` Sub-Industries, `35` profiles, `16` QA logs, `8` sources). Verified: `tsc --noEmit` (0 errors), `vitest` (3/3 pass), Python Phase 1 suite (4/4 pass), `vite build` (5/5 stages pass), and live Cloudflare Workers dev server smoke test (`21/21` routes HTTP 200). |
| **Phase 3 — Modules 02 & 03 (Sectors, Industries & Drivers)** | **Verified** | All 11 GICS Sectors enriched with definitions & IDX market notes; 35 5-layer drivers, 35 sector links, 22 sub-industry links, 20 structured transmission paths, 5 catalysts, 5 risks, and 5 system peer cohorts seeded to D1 (`0` fabricated observations); Recharts `SectorDistributionChart` & `DriverTrendChart`, interactive `PeerDiscoveryPanel`, `/drivers` & `/drivers/[code]`, new `/api/v1/drivers*`, `/api/v1/sectors/[sectorCode]`, `/api/v1/industries/[code]`, `/api/v1/peer-groups`, and CSV importer (`data-pipeline/import_drivers.py`). Verified: `7/7` Python tests, `3/3` Vitest, `0` `tsc` errors, `vite build` (29 routes), and live smoke test (`17/17` HTTP 200). |
| **Phase 4 — Module 04 (Company Workstation & Financials Engine)** | **Verified** | Python analytical engine (`analytics/fx.py`, `analytics/formulas.py` `v1.0.0`, `analytics/compute_ratios.py`) with USD/IDR FX normalization (`MISSING_FX_RATE` guard, period-avg flow vs spot stock), contiguous 4-quarter TTM aggregation, `NCI`-inclusive Enterprise Value & Balance Sheet validation, `bank` archetype metric suppression (11 non-bank ratios suppressed), and restatement/version priority; CSV ingestion pipeline (`data-pipeline/import_financials.py`) + 3 zero-fabrication templates (`financial_statements`, `segment_financials`, `fx_rates`); archetype registry (`lib/archetypes.ts`), Zod schemas (`validations/financials.ts`), Drizzle schema expansion (`database/schema.ts`), `services/company-intelligence-service.ts`, `/api/v1/companies/[ticker]/financials` & `/api/v1/companies/[ticker]/drivers`; 6-tab Company Workstation UI (`Overview`, `Business & Segments`, `Drivers & Transmission`, `Financials & Ratios`, `Valuation`, `Thesis & Notes`). Verified: `14/14` Python tests (`test_phase1_pipeline`, `test_phase3_drivers`, `test_phase4_analytics`), `6/6` Vitest, `0` `tsc` errors, `vite build` (`5/5` stages, `31` routes), and live Cloudflare Workers dev server smoke test (`10/10` HTTP 200). |
| **Phase 5 — Module 05 (Comparison Center & Valuation Engine)** | **Not Started** | Depends on Phase 4. |
| **Phase 6 — Module 06 (Explainable Stock Picker)** | **Not Started** | Depends on Phase 4 & 5. |
| **Phase 7 — Modules 07 & 08 (Workspace & Admin)** | **Not Started** | Depends on Phases 2–6. |
| **Phase 8 — QA, Browser Audit & Production Release** | **Not Started** | Depends on Phases 1–7. |

---

## Pending External Dependencies & Blockers

1. **GitHub CLI Authentication (`gh auth login`):** Not logged in yet; private repo `equity-research-intelligence` remote cannot be checked or pushed until authenticated. Local Git initialization can proceed independently.
2. **Cloudflare MCP / Wrangler Provisioning Scopes:** Cloudflare MCP account (`53880195aa88598c3c1fbaa748168345`) lacks `workers-scripts`, `d1`, and `workers-r2` scopes; provisioning remote D1/R2 requires either re-authorizing those MCP scopes or running `bunx wrangler login` locally.
3. **Full IDX Issuer Reconciliation (`QA-001`..`QA-004`):** Current workbook holds `85` research-subset issuers vs. `944` (IDX Daftar Saham) / `945` (IDX Stock Summary) / `951` (secondary CSV). Financial statements and segment revenue/earnings are `0/85` populated in this initial build.
4. **External Market / Filing APIs:** Not connected; manual `.xlsx`/`.csv` upload pipeline is the authoritative ingestion path.
