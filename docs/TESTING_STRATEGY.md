# Testing & Quality Assurance Strategy — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Part 12)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Testing Pyramid & Tooling

| Layer | Runner & Tooling | Scope & Mandatory Coverage |
|---|---|---|
| **Python Unit Tests** | `pytest` (Python 3.13) | Financial formulas, USD/IDR FX normalization, banking vs. non-financial metric gating, TTM contiguity checks, DCF/Comps/Excess-Return/NAV/DDM valuation math, Stock Picker normalization & eligibility gating, sentinel-to-`NULL` normalization, GICS prefix hierarchy checks. |
| **TypeScript Unit Tests** | `vitest` / `bun test` | Zod validation schemas, formatting utilities (null `—` vs `0` formatting), interactive TypeScript valuation mirror verified against shared JSON golden test vectors from Python. |
| **Database & Pipeline Integration Tests** | `pytest` + isolated temp SQLite / Miniflare D1 | Full migration execution (`0001_initial_schema.sql`), real workbook import (`Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx`), **idempotency test** (importing twice produces identical row counts, stable PKs, zero duplicate classifications, zero duplicate QA logs), partial unique index enforcement (rejects two active primary GICS rows for one issuer). |
| **API Integration Tests** | `vitest` + Cloudflare Workers runtime (`@cloudflare/vitest-pool-workers` / Miniflare) | Pagination bounds, auth `401`/`403` RBAC matrix, strict private note isolation, screener preview vs. authenticated snapshot persistence, error envelope sanitization. |
| **End-to-End & Browser Visual QA** | Playwright + Antigravity Browser Subagent | Complete user workflow: `Home → GICS Explorer → Sector → Industry → Company → Compare → Stock Picker → Watchlist / Workspace → Admin`. Verify zero console errors, zero failed network requests, desktop `1440px` + mobile responsiveness, real screenshot inspection. |

---

## 2. Mandatory Data Validation Assertions (Phase 1+ Gate)

Every ingestion run and CI test suite verifies these invariants:
1. **Exact GICS Hierarchy:** `11` Sectors, `25` Industry Groups, `74` Industries, `163` Sub-Industries; `0` duplicate codes; `0` parent-child prefix mismatches; `GICS_2028_PROPOSED` remains inactive (`is_active = 0`).
2. **Exact Initial Workbook Reconciliation:** `85` unique IDX tickers (`0` duplicates), `74` `provisional` mapped across `11` Sectors / `16` Industry Groups / `25` Industries / `35` Sub-Industries, `11` `pending` special-case conglomerates (`sub_industry_code IS NULL`), `0` `official` GICS flags, `35` `industry_profiles`, `16` `data_quality_logs` (`QA-001`..`QA-016`), `8` `research_sources` (`S001`..`S008`).
3. **Sentinel Cleanliness:** Zero rows in typed metadata columns contain `"Not captured"`, `"Not verified"`, or `"Not disclosed in this build"`.
4. **Zero Financial Fabrication:** `0` financial numeric observations created from the initial workbook (`has_financials = 0` for all 85 issuers until real audited filings are ingested).
5. **Balance Sheet Reconciliation Rule (Once Financials Ingested):** Validate `TOTAL_ASSETS ≈ TOTAL_LIABILITIES + TOTAL_EQUITY` (including `NCI` — NOT parent-only equity!) within documented tolerance (`1%` rounding threshold) and persist findings to `data_quality_logs`.
6. **Zero Test Pollution:** Tests MUST write only to ephemeral temp directories or isolated Miniflare/in-memory databases — never polluting `data/raw/` or production/dev databases.
