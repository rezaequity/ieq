# Product Architecture & Information Architecture — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md`  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Domain & Module Dependency Graph

All 8 product modules operate over a **single normalized relational data core** so taxonomy, provenance, financials, and drivers are never duplicated or out of sync.

```mermaid
flowchart TD
    M0["Foundation Layer\nGICS Taxonomy + Source Registry + Ingestion + QA"]
    M8["Module 08: Data Quality & Admin\nIngestion, Classification Review, Audit"]
    M1["Module 01: Home & Issuer Universe\nSearch, GICS Explorer, Directory"]
    M2["Module 02: Sector Intelligence\n11 Sectors + Macro/Sector Drivers"]
    M3["Module 03: Industry Intelligence\n74 Industries / 163 Sub-Industries + Industry KPIs"]
    M4["Module 04: Company Intelligence\nProfiles, Segments, Drivers, Financials, Valuation, Thesis"]
    M5["Module 05: Comparison Center\nSector / Industry / Company Benchmarking"]
    M6["Module 06: Stock Picker Engine\nIndustry-Aware 9-Pillar Explainable Ranking"]
    M7["Module 07: Watchlist & Workspace\nSaved Lists, Notes, Target Prices, Saved Screens"]

    M0 --> M8
    M0 --> M1
    M1 --> M2
    M2 --> M3
    M3 --> M4
    M2 --> M5
    M3 --> M5
    M4 --> M5
    M3 --> M6
    M4 --> M6
    M1 --> M7
    M4 --> M7
    M5 --> M7
    M6 --> M7
    M8 -. "Governs quality & approvals" .-> M1
    M8 -. "Validates evidence" .-> M4
```

### Critical Cross-Module Dependencies
1. **GICS Taxonomy & Issuer Master (Phase 1)** must exist before any discovery, sector, industry, or company route can render real data.
2. **Metric Dictionary & Provenance Model (Phase 1)** must exist before financial statements, operating KPIs, or driver observations are ingested so every value carries units, currency, frequency, and source lineage.
3. **Driver Definitions & Transmission Graph (Phase 3)** must align with `operating_segments` and `metric_dictionary` so company operating KPIs connect upward to industry/sector drivers and downward to financial statements.
4. **Precomputed Financial Ratios & Materialized Latest Snapshots (Phase 4)** are required by Comparison Center (Module 05) and Stock Picker (Module 06) so cross-universe queries execute in bounded SQL reads on Cloudflare D1 without N+1 loops.
5. **Authentication & RBAC (Phase 1/7 foundation)** gates all write mutations, personal workspace data (Module 07), and administrative workflows (Module 08) from day one.

---

## 2. Information Architecture & Global Navigation

### Primary Navigation Bar (Persistent Top Header — Desktop 1440px Optimized)
1. **Brand Mark:** `Indonesia Equity Intelligence` (links to `/`)
2. **Global Command Search (`Cmd/Ctrl + K`):** Unified search across Tickers, Companies, Sectors, Industry Groups, Industries, and Sub-Industries
3. **Primary Nav Links:**
   - `Home` (`/`)
   - `Sectors` (`/sectors`)
   - `Industries` (`/industries`)
   - `Companies` (`/companies`)
   - `Compare` (`/compare`)
   - `Stock Picker` (`/stock-picker`)
   - `Watchlist` (`/watchlist`)
   - `Workspace` (`/workspace`)
4. **Utility Controls (Right):**
   - `Admin` (`/admin`) — visible only to `admin` and `researcher` (scoped capabilities)
   - Coverage Status Indicator Pill (e.g., `85 Issuers · Provisional Build`) linking to `/admin/coverage` or public methodology/coverage modal
   - User Account Menu (`Sign In` / Role Badge / Profile / Report Data Issue / Sign Out)

### Contextual Breadcrumb Trail
Every analytical page reinforces the core hierarchy:
`Home / Sectors / 10 Energy / 101020 Oil, Gas & Consumable Fuels / 10102050 Coal & Consumable Fuels / PTBA`

---

## 3. Complete Page & Route Inventory

| Route | Module | Access | Primary Purpose |
|---|---|---|---|
| `/` | Module 01 | Public / Auth | Market overview KPIs, reconciliation banner, 11-sector grid, expandable 4-level GICS Explorer, issuer directory preview, research discovery links. |
| `/sectors` | Module 02 | Public / Auth | Overview table & heatmap of all 11 GICS Sectors with issuer counts, represented industries, coverage, and aggregate metrics where available. |
| `/sectors/[sectorCode]` | Module 02 | Public / Auth | Dedicated sector workstation: definition, IDX structure, sector macro/structural drivers, industry breakdown, valuation/financials, risks & catalysts. |
| `/industries` | Module 03 | Public / Auth | Filterable directory of all 74 Industries & 163 Sub-Industries with represented filter (`35` initial profiles), issuer counts, and KPI framework preview. |
| `/industries/[code]` | Module 03 | Public / Auth | Industry (6-digit) or Sub-Industry (8-digit) intelligence page: Indonesian activities, driver framework, operating KPIs, typical valuation metrics, peer directory, custom peer builder. |
| `/companies` | Module 01 / 04 | Public / Auth | Full server-paginated IDX Issuer Directory with multi-level GICS filter, board/status/confidence/special-case filters, sorting, column toggle, CSV export. |
| `/companies/[ticker]` | Module 04 | Public / Auth | Tabbed Company Intelligence Workstation (`Overview`, `Business & Segments`, `Drivers`, `Financials & Ratios`, `Valuation`, `Thesis & Notes`). |
| `/compare` | Module 05 | Public / Auth | Multi-dimension Comparison Center (`Sector vs Sector`, `Industry vs Industry`, `Company vs Company`) with period/currency alignment, charts, scatter plots, and export. |
| `/stock-picker` | Module 06 | Public / Auth (Save requires Auth) | Explainable Stock Picker: universe selector, hard filters, industry template selector, 9-pillar weight sliders, ranked candidate table, 5 ranking lenses, explainability breakdown drawer. |
| `/watchlist` | Module 07 | Auth | Personal watchlists for companies, sectors, and industries with target prices, status alerts, and quick launch to Compare / Company pages. |
| `/workspace` | Module 07 | Auth | Personal Research Workspace: versioned research notes, investment theses, saved comparisons, saved screening snapshots, personal valuation models, and exports. |
| `/admin` | Module 08 | Admin / Researcher | Data Quality & Administration hub: coverage reconciliation (`85` vs. `944/945`), completeness matrix, QA exceptions (`QA-001`..`QA-016`), live validation alerts. |
| `/admin/ingestion` | Module 08 | Admin | Workbook & CSV upload (direct to R2), ingestion run history, dry-run validation preview, error reports, template download. |
| `/admin/reviews` | Module 08 | Admin / Researcher | Classification review queue (e.g., 11 pending conglomerates + 74 provisional issuers), approve/reject workflow with mandatory evidence links. |
| `/admin/sources` | Module 08 | Admin / Researcher | Tier 1–3 Source Registry (`S001`..`S008`+) and attached source documents in R2. |
| `/admin/audit` | Module 08 | Admin | Immutable audit log viewer, user/role administration, and customer support / data issue ticket triage. |
| `/auth/sign-in`, `/auth/sign-up` | Security | Public | Authentication & guided onboarding flow. |
| `/methodology` | Governance | Public | Transparent documentation of GICS rules, coverage limitations, financial formulas, FX treatment, and Stock Picker disclaimer. |

---

## 4. End-to-End Customer User Journeys

### Journey A — Top-Down Market Discovery to Deep Company Research
1. User enters `/` → sees honest coverage header (`85` issuers in workbook, `74` provisional, `11` pending, IDX reconciliation pending).
2. Clicks **Energy (`10`)** in Sector Grid → lands on `/sectors/10` → reviews Indonesian energy structure and coal/O&G macro drivers.
3. Drills into **Coal & Consumable Fuels (`10102050`)** → lands on `/industries/10102050` → reviews Indonesian principal activities, key drivers (thermal coal benchmark, stripping ratio, DMO, hauling), operating KPIs, typical financial metrics, and the 12 mapped coal issuers.
4. Clicks **`PTBA`** → lands on `/companies/PTBA` → inspects GICS badge (`Analyst-derived provisional · Medium confidence`), business summary, financial availability state (clearly marked when not yet ingested), drivers, valuation workspace, and saves to Watchlist.

### Journey B — Peer Comparison & Explainable Stock Selection
1. From `/industries/40101010` (Diversified Banks: `BBCA, BBRI, BMRI, BBNI, BBTN`), user clicks **Compare Peers**.
2. Lands on `/compare?mode=company&tickers=BBCA,BBRI,BMRI,BBNI,BBTN` → banking template automatically highlights `NIM, CASA, CoF, CoC, NPL, LDR, CAR, ROE, P/B, P/E` and suppresses `EV/EBITDA` and `Net Debt`.
3. User opens `/stock-picker`, selects Sub-Industry `40101010` with the **Banking** scoring template, adjusts pillar weights, and runs screening.
4. Eligible issuers (meeting minimum data-completeness threshold) receive ranked scores with full metric contribution breakdowns; sparse issuers appear in an explicit **Ineligible / Insufficient Data** section rather than receiving distorted scores.

### Journey C — Research Administration & Classification Upgrade
1. Admin uploads an updated workbook or audited segment dataset at `/admin/ingestion`.
2. Pipeline archives raw `.xlsx` to R2 with SHA-256 hash, runs schema/GICS/balance-sheet/placeholder validators, writes idempotent upserts into D1, and logs an `ingestion_runs` record.
3. Researcher reviews a pending conglomerate (`ASII`) at `/admin/reviews`, attaches FY2025 audited segment revenue/earnings evidence (`source_documents`), proposes primary GICS Sub-Industry, and Admin approves → previous classification archives cleanly with full `audit_logs` trace.
