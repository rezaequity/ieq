# Equity Research Framework — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Parts 1, 4, 6, 7)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Analytical Philosophy & Research Hierarchy

Every feature in **Indonesia Equity Intelligence** enforces a single top-down and bottom-up connected research logic:

```text
GICS Taxonomy (4 Levels)
  → Sector Dynamics (11 Sectors)
    → Industry Economics (74 Industries / 163 Sub-Industries)
      → Listed IDX Issuer (Legal Entity + Tickers)
        → Business Model & Operating Segments
          → Five-Layer Operating & Macro Drivers
            → Normalized Financial Performance (5+ FYs + Quarterly/TTM)
              → Industry-Appropriate Valuation (Scenarios & Sensitivity)
                → Explainable Investment Selection & Ongoing Monitoring
```

---

## 2. GICS Classification Governance

### Active Taxonomy Standard
- **Effective Structure:** Official GICS **April 2026 structure / October 2026 methodology confirmation** (`11 Sectors / 25 Industry Groups / 74 Industries / 163 Sub-Industries`), verified at cut-off `2026-12-13`.
- **2028 Structural Revisions (Announced 30-Nov-2026):** Tracked in `gics_taxonomy_versions` with `status = 'proposed'` and `is_active = 0`. Never pre-applied prior to official effective date (`2028`).
- **Code Integrity:** All GICS codes are stored as zero-padded text strings (`2`, `4`, `6`, `8` digits) with strict prefix parent-child validation (`sub_industry[0:6] == industry`, `industry[0:4] == industry_group`, `industry_group[0:2] == sector`).

### Primary Assignment Rules (S&P DJI / MSCI Methodology)
1. **60% Revenue Rule:** Assign to the Sub-Industry generating $\ge 60\%$ of consolidated revenue.
2. **50% Revenue & Earnings Rule:** If no single Sub-Industry reaches $60\%$ of revenue, assign to a Sub-Industry contributing $> 50\%$ of **both** revenue and operating earnings.
3. **Largest Combined Contribution / Conglomerate Rules:** If neither threshold is met, evaluate combined revenue/earnings/assets contribution and assess `Industrial Conglomerates (20105010)` vs. `Multi-Sector Holdings (40201030)` criteria.
4. **One Active Primary Assignment:** Each eligible operating issuer holds **at most one** active primary GICS classification (`is_primary = 1 AND effective_to IS NULL AND classification_status NOT IN ('historical', 'excluded')`).
5. **Explicit Special-Case Holdback:** Diversified groups lacking audited segment evidence (initial 11 issuers: `ASII, DSSA, BRPT, EMTK, BHIT, MLPL, INDY, AKRA, DNET, IMAS, TPIA`) remain **`pending`** with `sub_industry_code = NULL` until audited segment revenue/earnings tests are completed.

### Mandatory Separation of Status, Confidence, and Official Attribution
- **`classification_status`:** `verified` | `provisional` | `pending` | `under_review` | `historical` | `excluded`
- **`confidence_level`:** `high` | `medium` | `low` | `pending` *(measures evidence strength, NOT investment quality)*
- **`is_official_gics`:** Boolean (`0` for all 85 issuers in the initial research workbook). UI MUST clearly distinguish *Analyst-Derived Provisional* from *Official MSCI/S&P Assignment*.

---

## 3. Five-Layer Driver Intelligence Engine

| Layer | Name | Scope & IDX Examples |
|---|---|---|
| **Layer 1** | **Macroeconomic Drivers** | BI Rate, Indonesia CPI inflation, USD/IDR exchange rate, Indonesia GDP growth, Newcastle thermal coal, ICE Brent crude, LME Nickel/Copper, LBMA Gold, CPO benchmark. |
| **Layer 2** | **Sector Drivers** | Energy DMO & RKAB production quotas, mineral downstreaming/smelter policy, OJK/BI credit & reserve regulations, household purchasing power, fiscal infrastructure capex. |
| **Layer 3** | **Industry Drivers** | Coal stripping ratio & hauling availability, cement capacity utilization, bank industry LDR & CoF cycle, telecom spectrum & pricing rationality, hospital BPJS vs. private mix, property mortgage rates & presales. |
| **Layer 4** | **Company Operating Drivers** | Coal production/sales tonnage, realized ASP, cash cost/t, ore grade & recovery rate, AISC, bank loan growth / CASA / NIM / CoC / NPL, telecom ARPU & churn, retail SSSG & sales/sqm, property presales & NLA occupancy. |
| **Layer 5** | **Financial & Valuation Outcomes** | Consolidated Revenue, Gross Profit, EBITDA, EBIT, Net Income, CFO, FCF, ROE, ROIC, Fair Value, Target Multiple (`EV/EBITDA`, `P/B`, `P/E`, `RNAV`). |

### Structured Transmission Relationships
Transmission links are modeled explicitly as directed graph edges (`driver_transmission_relationships`) with:
- `source_driver_id` → `target_driver_id` (or target `metric_id`)
- `direction`: `positive` | `negative` | `mixed` | `non_linear`
- `typical_lag_quarters`: integer (e.g., `1–2` quarters for BI Rate → Bank Cost of Funds)
- `elasticity_note` / `sensitivity_formula`: documented analytical rationale
- `confidence_level` & `source_id`: traceable evidence (never assuming universal positive/negative polarity).

Example Chains:
- `Newcastle Coal Benchmark (L1) → Coal Realized ASP (L4) → Revenue (L5) → EBITDA (L5) → FCF (L5) → EV/EBITDA & DCF Fair Value (L5)`
- `BI Policy Rate (L1) → Industry Funding Cost (L2/L3) → Bank Cost of Funds (L4) → NIM (L4/L5) → Net Interest Income (L5) → ROE (L5) → P/B Valuation (L5)`

---

## 4. Industry-Specific Analytical Archetypes & KPI Frameworks

The platform assigns each GICS Sub-Industry an **Accounting & Analytical Archetype** so ratios, drivers, valuation models, and Stock Picker templates remain economically valid:

| Archetype | Applicable IDX Sub-Industries (Examples) | Core Operating KPIs | Primary Valuation Methods | Suppressed / Flagged Metrics |
|---|---|---|---|---|
| **Bank / Multifinance (`bank`)** | `40101010` Diversified Banks, `40101015` Regional Banks, `40202010` Consumer Finance | Loan/Receivable Growth, NIM, CASA, CoF, CoC, NPL/NPF, LDR, CAR, Fee-Income Share | P/B vs. ROE (Excess Return / Residual Income), P/E, DDM | Suppress `EV/EBITDA`, `EV/EBIT`, `Net Debt/EBITDA`, `FCF Yield`, `Gross Margin`, `Working Capital` |
| **Upstream Mining & Energy (`mining_energy`)** | `10102050` Coal, `10102020` O&G E&P, `15104020` Diversified Metals, `15104030` Gold | Production & Sales Volume, Realized ASP, Cash Cost / AISC, Stripping Ratio, Ore Grade, Reserve Life, Sustaining Capex | EV/EBITDA, NAV / Life-of-Mine DCF, EV/Tonne or EV/Resource, FCF Yield | Require **USD/IDR FX normalization** for USD reporters |
| **Telecom & Digital Infra (`telecom`)** | `50101020` Integrated Telecom, `50102010` Wireless Telecom | ARPU, Subscribers, Churn, Data Traffic, Capex/Revenue, Network Coverage | EV/EBITDA, DCF, FCF Yield, EV/Subscriber | Adjust lease liabilities (`PSAK 73 / IFRS 16`) |
| **Consumer & Retail (`retail_consumer`)** | `25504020/30/40` Specialty Retail, `25301040` Restaurants, `30202030` Packaged Foods | SSSG, Store Count, Sales/sqm, Avg Transaction Value, Gross Margin, Inventory Days, Brand/Volume Mix | P/E, EV/EBITDA, DCF, ROIC | Track lease-adjusted leverage |
| **Property & Real Estate (`property_reit`)** | `60201030` Real Estate Development, `60201020` Real Estate Operating Cos | Presales, Landbank, Handover Schedule, NLA, Occupancy, WALE, Rental Reversion, Cap Rate | RNAV / NAV Discount, P/B, Cap-Rate Valuation, EV/EBITDA | Distinguish presales from recognized revenue |
| **Healthcare (`healthcare`)** | `35102020` Health Care Facilities, `35202010` Pharmaceuticals | Bed Occupancy, ARPOB, Inpatient/Outpatient Visits, BPJS vs. Private Mix, Rx/OTC Mix | EV/EBITDA, EV/Bed, P/E, DCF | Track BPJS receivable days |
| **General Industrials / Utilities / Other (`non_financial`)** | Construction & Engineering, Cement, Pulp & Paper, Renewables, Distributors | Order Book, Book-to-Bill, Capacity Utilization, Installed MW & Capacity Factor, Spreads | EV/EBITDA, P/E, DCF, SOTP, EV/MW | Standard non-financial framework |

---

## 5. Source Credibility & Evidence Traceability Policy

| Tier | Authorized Source Classes | Examples from Initial Workbook (`Sources_Log`) |
|---|---|---|
| **Tier 1 (Primary / Authoritative)** | IDX official disclosures, audited annual reports, interim financial statements, prospectuses, OJK/BI/BPS government releases, official S&P DJI & MSCI GICS methodology documents. | `S001` IDX Daftar Saham, `S002` IDX Stock Summary, `S003` S&P DJI GICS Methodology (Oct 2026), `S004` MSCI GICS Structure (Apr 2026), `S005` 2028 GICS Revisions Notice, `S006` MSCI Dec-2026 Notice, `S008` Issuer Annual/Interim Reports. |
| **Tier 2 (Cross-Check / Market Data)** | Industry associations, reputable market-data providers, vetted machine-readable mirrors (cross-check only, never definitive alone). | `S007` IDX-derived GitHub CSV (cross-check only; row count 951 differs from IDX 944/945). |
| **Tier 3 (Supporting Context)** | Reputable financial news and secondary commentary (context/catalyst tracking only; never sole basis for financial figures or GICS verification). | News/catalyst links appended with explicit Tier 3 tag. |
