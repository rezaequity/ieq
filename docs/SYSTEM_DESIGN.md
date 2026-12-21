# System Architecture & Technical Design — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md`  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Architecture Summary & Stack Evaluation

### Reconciling Target Stack with Master Instruction (ADR-001)
Section 10.1 of `MASTER_PROJECT_INSTRUCTION.md` provides a recommended default stack (Next.js, TypeScript, React, Tailwind CSS, shadcn/ui, PostgreSQL/Prisma, Python/Pandas, Recharts, Supabase Auth, Vercel) *when no target stack is specified*. Based on project technical direction, we adopt a **Cloudflare-native + Python hybrid modular monolith** that fulfills every functional, analytical, and governance requirement at low operational overhead:

| Layer | Selected Technology | Rationale & Verified Trade-offs |
|---|---|---|
| **Web & API Framework** | **Next.js (App Router) + TypeScript + React + Tailwind CSS + shadcn/ui** via **Cloudflare `vinext` (`@cloudflare/vite-plugin`)** | Verified via Cloudflare official docs: `vinext` is Cloudflare's current default for greenfield Next.js apps on Workers. Enables direct `import { env } from "cloudflare:workers"` in Server Components and Route Handlers without `getPlatformProxy()`. Trade-off: check Next.js feature parity per feature; keep standard App Router patterns to preserve portability. |
| **JS Runtime & Package Manager** | **Bun (`1.5.0`) + Node.js LTS (`v26.15.1`)** | Bun provides ultra-fast dependency installs, TypeScript script execution, and test running (`bun test` / `vitest`), while Node.js LTS guarantees 100% compatibility with Wrangler, Drizzle Kit, and Vite build tooling on Windows. |
| **Edge Compute** | **Cloudflare Workers** (`observability.enabled = true`, `observability.traces.enabled = true`) | Global low-latency SSR + typed REST APIs, native zero-egress bindings to D1 and R2, built-in structured JSON logs and traces. |
| **Operational Database** | **Cloudflare D1 (SQLite)** + **Drizzle ORM (`drizzle-orm/d1`)** | Zero-ops serverless SQLite with native Worker bindings, typed Drizzle queries, `db.batch()` single-roundtrip execution (counts as 1 subrequest), and Wrangler SQL migrations (`migrations_dir`). Trade-off: 50 MB max query result limit (enforced Nov 4, 2026) and 10 GB max DB size on Workers Paid → mitigated via strict SQL pagination, materialized latest snapshot tables, and storing large raw files/documents in R2. |
| **Object Storage** | **Cloudflare R2** | Stores raw uploaded `.xlsx`/`.csv` workbooks, annual report PDFs, prospectuses, generated exports, and optional archival Parquet/JSON price series with zero egress fees. |
| **Data Processing & Analytical Engine** | **Python 3.13 (`openpyxl`, `pytest`, optional `polars`/`pydantic`)** + **Shared TypeScript Calculation Mirrors (interactive UI only)** | Excel ingestion, schema validation, GICS verification, FX normalization, financial ratio computation, and batch Stock Picker / scoring runs execute cleanly in Python without Workers CPU/memory limits. Interactive valuation sensitivity adjustments run in pure typed TypeScript modules tested against identical golden test vectors so frontend and backend never diverge. |
| **Authentication & RBAC** | **Better Auth (`better-auth/minimal`) + `@better-auth/drizzle-adapter` (`provider: "sqlite"`)** | Verified via Context7: `better-auth/minimal` strips Kysely to stay lean inside Cloudflare Workers bundle limits, stores users/sessions/roles directly in D1 via Drizzle, and avoids the legacy prototype's incompatible `310,000`-iteration PBKDF2 bug (Workers Web Crypto caps PBKDF2 at `100,000`). |
| **Visualization** | **Recharts** (standard time-series/bar/scatter) + custom SVG/accessible wrappers where needed (financial bridges, heatmaps) | Responsive, composable React charts styled strictly with the institutional Design System tokens. |
| **Version Control & CI/CD** | **GitHub (`equity-research-intelligence`, Private)** + GitHub Actions + **Wrangler CLI** | Automated lint, typecheck, Python `pytest`, TypeScript unit/integration tests, D1 migration dry-runs, and gated Wrangler deployments. |

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["Browser Client (Desktop-First 1440px)"]
        UI["Next.js / React App\n(Tailwind + shadcn/ui + Recharts)"]
    end

    subgraph Edge["Cloudflare Edge (Workers)"]
        SSR["vinext App Router\nRSC + Route Handlers (/api/v1/*)"]
        AUTH["Better Auth\n(Sessions + RBAC: Admin / Researcher / Viewer)"]
        VAL["Typed Analytical Services\n(Zod Validation, Valuation Sensitivity, Batch D1 Reads)"]
        SSR --> AUTH
        SSR --> VAL
    end

    subgraph Storage["Cloudflare Data Layer"]
        D1[("Cloudflare D1\nNormalized Relational DB\n+ Materialized Snapshots")]
        R2[("Cloudflare R2\nRaw .xlsx/.csv, PDFs,\nExport Artifacts")]
    end

    subgraph Pipeline["Python 3.13 Data & Analytics Pipeline"]
        ING["Ingestion CLI / Job\n(openpyxl + Sentinel Normalization + Validators)"]
        ENG["Financial & Quantitative Engine\n(FX Normalization, Ratios, Scoring, Backtests)"]
        ING --> ENG
    end

    UI <-->|"HTTPS / JSON"| SSR
    VAL <-->|"Drizzle ORM + db.batch()"| D1
    AUTH <-->|"Drizzle Adapter"| D1
    SSR <-->|"R2 Binding (Streaming Upload/Download)"| R2
    ING -->|"Reads Raw Workbooks / Archives SHA-256"| R2
    ENG -->|"Idempotent Upserts via SQL / D1 HTTP API"| D1
```

---

## 3. Architectural Risk Assessment & Mitigations

| Risk / Limitation | Impact | Concrete Mitigation |
|---|---|---|
| **Cloudflare D1 N+1 Query Trap** (observed in legacy prototype: ~3,600 queries for 900 issuers) | Exceeds Worker subrequest budget and causes multi-second latency. | Maintain precomputed `company_latest_snapshots` and `financial_ratios` materialized tables refreshed on ingestion/analytics runs; enforce SQL `LIMIT`/`OFFSET` pagination and `db.batch()` everywhere. |
| **D1 50 MB Query Result Limit & 10 GB Storage Cap** | Unbounded exports or decades of daily OHLCV tick history could hit D1 limits. | Never issue `SELECT *` on large tables; project required columns only; paginate all APIs (`max limit = 100`); store raw PDFs/workbooks and bulk historical exports in R2. If multi-year tick data later exceeds D1, add Cloudflare Hyperdrive + managed PostgreSQL as a read/analytical store without changing UI contracts. |
| **Workers CPU & Body Size Limits on `.xlsx` Parsing** | Base64 JSON upload of multi-MB Excel workbooks crashes or times out inside a Worker (legacy prototype flaw). | Stream raw uploads from admin UI directly into **R2** via Worker streaming PUT or presigned URL; run heavy `openpyxl` parsing and validation via Python pipeline (CLI / CI / container worker), logging job state in `ingestion_runs`. |
| **Workers Web Crypto PBKDF2 100k Iteration Cap** | Legacy prototype's `310,000` PBKDF2 iterations fail at runtime on Cloudflare Workers. | Use Better Auth with Workers-compatible password hashing (`scrypt`/PBKDF2 $\le 100{,}000$ or Web Crypto compliant handler) and short-lived HTTP-only `Secure` `SameSite=Lax` session cookies. |
| **IDX Multi-Currency Reporting (USD vs. IDR)** | Indonesian energy/mining issuers (`ADRO, ITMG, INCO, MEDC`, etc.) report financials in USD while IDX market caps are in IDR; naive division creates ~16,000x multiple distortion. | Add dedicated `fx_rates` table and explicit `currency_code` on every financial/market observation; convert valuation numerators/denominators to a common normalization currency (`IDR` or `USD` at period-end / period-average spot rate) before calculating multiples. |
| **Excel Sentinel Placeholders & Formula Cells** | Real workbook (`Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx`) uses `"Not captured"`, `"Not verified"`, `"Not disclosed in this build"`, merged banner rows (headers on row 4 or 15), and native Excel `datetime` cells. | Python `openpyxl` parser locates headers explicitly by worksheet contract, reads `data_only=True` for cached values while verifying formulas separately, converts native dates to ISO-8601 `YYYY-MM-DD`, and maps all sentinel strings to SQL `NULL` while preserving raw provenance in R2. |
| **Missing External Integrations (GitHub Auth, Cloudflare MCP Scopes, Licensed GICS / IDX Feeds)** | Cannot yet push to remote repo or auto-provision Cloudflare resources via MCP. | Local Git repo + local SQLite/Miniflare D1 development proceed immediately. External feeds use clean adapter interfaces marked `NOT_CONNECTED` with manual `.xlsx`/`.csv` fallback. |

---

## 4. Modular Monolith Codebase Structure

Aligned with `MASTER_PROJECT_INSTRUCTION.md` Part 10.2:

```text
equity-research-intelligence/
├── app/                     # Next.js App Router pages & /api/v1/* Route Handlers
├── components/              # Shared UI primitives (shadcn/ui, institutional tables, KPI cards, charts)
├── features/                # Domain UI modules (universe, sectors, industries, company, compare, picker, workspace, admin)
├── services/                # Server-side domain query & command services (Drizzle + D1 batching)
├── database/                # Drizzle TypeScript schema, SQL migrations (migrations/), and reference seed data
├── lib/                     # Shared utilities (formatting, auth helpers, FX helpers, error types, logging)
├── types/                   # Shared TypeScript domain contracts and DTOs
├── validations/             # Zod schemas for API inputs, workbook rows, valuation & screening requests
├── analytics/               # Python 3.13 analytical engine (formulas, fx, drivers, valuation, scoring) + TS interactive mirror
├── data-pipeline/           # Python 3.13 ingestion pipeline (openpyxl reader, normalizer, QA validators, D1/SQLite loader)
├── data/
│   ├── input/               # Authoritative input workbooks (tracked/referenced)
│   └── raw/                 # Local dev mirror of R2 raw uploads (gitignored)
├── tests/                   # Unit (pytest + vitest), integration, golden math vectors, and E2E Playwright tests
└── docs/                    # Authoritative architecture, PRD, schema, methodology, and roadmap documentation
```

---

## 5. Architecture Decision Records (ADRs)

| ADR | Decision | Status | Consequence |
|---|---|---|---|
| **ADR-001** | Adopt **Cloudflare Workers (`vinext`) + D1 + Drizzle ORM + R2 + Better Auth + Python 3.13** instead of Vercel + PostgreSQL + Prisma + Supabase. | Accepted | Unified edge hosting, zero R2 egress, minimal ops; requires D1 query discipline (`db.batch()`, materialized snapshots, pagination) and Python for heavy Excel/quant ingestion. |
| **ADR-002** | Replace legacy custom XML `.xlsx` reader with Python `openpyxl` (`>=3.1.5`) + strict sentinel-to-`NULL` normalization. | Accepted | Fixes leading-slash XML target bug, native Excel date parsing, formula/error cell safety, and blank vs. placeholder separation. |
| **ADR-003** | Enforce **Idempotent Upserts (`ON CONFLICT DO UPDATE`)** instead of `INSERT OR REPLACE` across all D1/SQLite loaders. | Accepted | Preserves stable primary keys, foreign-key references, `data_provenance` pointers, and prevents duplicate historical classification rows on re-import. |
| **ADR-004** | Materialize `company_latest_snapshots` and `financial_ratios` tables during ingestion/analytics runs. | Accepted | Eliminates N+1 queries on D1; Issuer Directory, Sector aggregation, Comparison, and Stock Picker read pre-aligned metrics in 1–3 indexed SQL queries. |
| **ADR-005** | First-class **FX Normalization (`fx_rates`)** and **Sector Accounting Archetypes (`non_financial`, `bank`, `insurance`, `reit_property`)**. | Accepted | Prevents USD/IDR multiple corruption and suppresses non-applicable metrics (e.g., EV/EBITDA for banks) consistently across backend, API, and UI. |
| **ADR-006** | Strict separation between `classification_status`, `confidence_level`, and `is_official_gics`. | Accepted | Guarantees analyst-derived provisional GICS codes (`74/85` initial rows) are never misrepresented as official MSCI/S&P assignments. |
