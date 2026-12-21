# API Specification — Indonesia Equity Intelligence

**Base Path:** `/api/v1`  
**Runtime:** Cloudflare Workers (Next.js App Router Route Handlers via `vinext`)  
**Validation:** Zod (`validations/`) on every request body and query parameter  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. API Conventions & Security Contract

- **Content-Type:** `application/json; charset=utf-8` (except file streaming uploads to R2 and CSV exports).
- **Pagination Envelope (Mandatory on all collection endpoints to respect D1 50 MB limit):**
  ```json
  {
    "data": [],
    "meta": {
      "page": 1,
      "limit": 25,
      "total": 85,
      "totalPages": 4,
      "coverageStatus": "PARTIAL / PROVISIONAL",
      "asOfDate": "2026-12-13"
    }
  }
  ```
  `limit` defaults to `25`, maximum `100`.
- **Error Envelope (No raw stack traces or internal SQL errors exposed):**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable summary",
      "details": []
    }
  }
  ```
- **Auth & RBAC:**
  - `GET` public research catalog endpoints are accessible to authenticated users (and public preview for read-only discovery where configured), while **never** returning another user's private `research_notes`, `watchlists`, `saved_comparisons`, or personal `ranking_snapshots`.
  - All `POST` / `PUT` / `PATCH` / `DELETE` endpoints require valid Better Auth session (`401 Unauthorized` if unauthenticated, `403 Forbidden` if role lacks permission) plus CSRF / Origin validation.
  - Rate limiting enforced on auth, ingestion, and screening mutation endpoints.

---

## 2. Endpoint Inventory

### Health & Coverage
- `GET /api/v1/health` — Worker & D1 readiness check (`{ status, dbOk, taxonomyVersion }`)
- `GET /api/v1/overview` — Market Overview KPIs (`universe_control_snapshots` + live D1 counts: total issuers, provisional, pending, represented GICS counts, completeness)

### Global Search & GICS Taxonomy
- `GET /api/v1/search?q=&limit=` — Categorized autocomplete across companies (ticker/name), sectors, industry groups, industries, and sub-industries.
- `GET /api/v1/gics/tree?representedOnly=false` — Full 4-level GICS hierarchy (`11 / 25 / 74 / 163`) with live issuer counts per node.
- `GET /api/v1/sectors` — All 11 GICS Sectors with issuer counts, represented industries, coverage stats, and aggregated metrics where available.
- `GET /api/v1/sectors/:sectorCode` — Sector detail: definition, IDX notes, represented industries, sector drivers (Layers 1–2), issuer list, risks & catalysts.
- `GET /api/v1/industries?sector=&representedOnly=&q=&page=&limit=` — Filterable directory of Industries (6-digit) and Sub-Industries (8-digit).
- `GET /api/v1/industries/:code` — Industry / Sub-Industry detail: `industry_profiles`, driver & KPI framework, typical valuation metrics, peer directory.

### Company Intelligence
- `GET /api/v1/companies?q=&sector=&industryGroup=&industry=&subIndustry=&status=&confidence=&specialCase=&board=&hasFinancials=&sort=&order=&page=&limit=` — Indexed query over `company_latest_snapshots`.
- `GET /api/v1/companies/:ticker` — Full overview, GICS classification with evidence/confidence/official status, business profile, segments, subsidiaries, geographic exposure, source links.
- `GET /api/v1/companies/:ticker/financials?frequency=annual&currency=IDR` — Normalized Income Statement, Balance Sheet, Cash Flow, Segment Financials, and derived Ratios (respecting accounting archetype gating and FX normalization).
- `GET /api/v1/companies/:ticker/drivers` — Company operating drivers, linked macro/industry drivers, historical observations, and transmission paths.
- `GET /api/v1/companies/:ticker/valuations` (Auth for private models) & `POST /api/v1/companies/:ticker/valuations` (Auth: `researcher|admin|viewer` own workspace) — Run/save versioned DCF, Comps, Excess Return, NAV/SOTP, or DDM valuation with scenarios & sensitivity matrix.

### Comparison Center & Peer Groups
- `POST /api/v1/compare` — Compare `sector`, `industry`, or `company` entities with explicit `entityIds`, `frequency`, `currency`, and `metricCodes` (returns aligned comparison table, chart series, and null/suppression metadata).
- `GET /api/v1/peer-groups`, `POST /api/v1/peer-groups`, `DELETE /api/v1/peer-groups/:id` (Auth).

### Stock Picker & Screening Engine
- `GET /api/v1/screener/templates` — System & user industry-specific screening templates (`non_financial`, `bank`, `mining_energy`, `retail_consumer`, `telecom`).
- `POST /api/v1/screener/preview` — Stateless explainable ranking calculation (no DB write bloat).
- `POST /api/v1/screener/snapshots` (Auth) — Persist a `ranking_snapshots` + `stock_scores` run to user's workspace.
- `GET /api/v1/screener/snapshots` (Auth — scoped strictly to `user_id`) & `GET /api/v1/screener/snapshots/:id` (Auth — owner check).

### Watchlist & Research Workspace (Auth Required — Strict Owner Isolation)
- `GET/POST /api/v1/watchlists`, `POST/PATCH/DELETE /api/v1/watchlists/:id/items`
- `GET/POST /api/v1/notes?entityType=&entityId=`, `PATCH/DELETE /api/v1/notes/:id`, `GET /api/v1/notes/:id/history`
- `GET/POST/PATCH /api/v1/theses/:ticker`
- `GET/POST/DELETE /api/v1/saved-comparisons`
- `GET /api/v1/export/companies.csv` (Auth / permitted fields only)

### Data Quality, Ingestion & Administration (`admin` / `researcher` RBAC)
- `GET /api/v1/admin/quality` (`researcher|admin`) — Universe reconciliation status, completeness breakdown, `data_quality_logs` (`QA-001`..`QA-016`), live DB anomaly checks.
- `GET /api/v1/admin/sources`, `POST /api/v1/admin/sources` (`researcher|admin`)
- `GET /api/v1/admin/ingestion-runs` (`admin`) & `POST /api/v1/admin/ingestion-runs/upload` (`admin` — streams `.xlsx`/`.csv` directly to R2 with size limit & SHA-256 checksum; triggers pipeline job).
- `GET /api/v1/admin/classification-reviews` (`researcher|admin`), `POST /api/v1/admin/classification-reviews` (`researcher|admin`), `POST /api/v1/admin/classification-reviews/:id/decision` (`admin` only — approve/reject with atomic classification transition + audit log).
- `GET /api/v1/admin/audit-logs` (`admin` only)
- `POST /api/v1/support/tickets` (Auth, rate-limited) & `GET/PATCH /api/v1/admin/support/tickets` (`admin`).
