# Analytical Methodology — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Parts 5.6, 7, 8)  
**Formula Engine Version:** `v1.0.0` (Greenfield Baseline — fixes all legacy prototype defects)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Core Data & Calculation Invariants

1. **Zero vs. Missing Distinction:** `NULL` / `None` propagates strictly through all calculations. A missing numerator or denominator ALWAYS returns `NULL` (never `0`). Division by `0` returns `NULL` with a structured calculation note.
2. **Observation Versioning & Verification Filter:** Calculations MUST select only the latest `version_no` per `(company_id, period_id, metric_id)` where `verification_status != 'rejected'`, and prefer `is_restated = 1` over original filings for the same fiscal period.
3. **Period Compatibility:** Growth rates and TTM aggregations require contiguous, matching period types:
   - **FY YoY:** `FY(t)` vs. `FY(t-1)`
   - **Quarterly YoY:** `Q(k, t)` vs. `Q(k, t-1)`
   - **TTM:** Sum of **4 strictly consecutive standalone quarters** (`Q_t, Q_{t-1}, Q_{t-2}, Q_{t-3}` — verified contiguous with no gap). TTM growth compares `TTM(t)` vs. `TTM(t-4 quarters)` (NEVER `TTM` vs. overlapping prior `FY`).
   - **Balance-sheet averages:** Use `0.5 * (Ending_t + Ending_{t-1})` when consecutive prior balance sheet exists; flag `basis = 'ending_balance'` explicitly if only single-period ending balance is available.
4. **Currency & FX Normalization (Critical IDX Rule):**
   - Every monetary observation stores its reported `currency_code` (`IDR`, `USD`, etc.) and scale (`IDR_MN` / `USD_MN` normalized internally to base currency units or documented scale).
   - IDX equity market cap is denominated in **IDR**. Before computing any market-to-fundamental ratio (`P/E`, `P/B`, `EV/EBITDA`, `FCF Yield`, `Dividend Yield`), fundamental flows (`Revenue`, `EBITDA`, `Net Income`, `FCF`) are translated using the **period-average FX rate** and balance-sheet stocks (`Cash`, `Debt`, `NCI`, `Equity`) using the **period-end spot FX rate** from `fx_rates`. If a required FX rate is missing, the ratio returns `NULL` with reason `MISSING_FX_RATE` (never divides IDR by USD).

---

## 2. Standardized Financial Formula Engine

### Non-Financial Core Formulas
| Metric Code | Formula | Notes / Guards |
|---|---|---|
| `REV_GROWTH` | `(Revenue_t / Revenue_{t-1}) - 1` | Requires `Revenue_{t-1} > 0` and contiguous prior period. |
| `EBITDA_GROWTH` | `(EBITDA_t / EBITDA_{t-1}) - 1` | Returns `NULL` if `EBITDA_{t-1} <= 0` (flags turnaround/loss). |
| `NI_GROWTH` | `(NetIncome_t / NetIncome_{t-1}) - 1` | Returns `NULL` if `NetIncome_{t-1} <= 0`. |
| `GROSS_MARGIN` | `GrossProfit / Revenue` | Requires `Revenue > 0`; suppressed for `bank`. |
| `EBITDA_MARGIN` | `EBITDA / Revenue` | Suppressed for `bank`. |
| `NET_MARGIN` | `NetIncome / Revenue` | Uses parent-attributable net income (`NET_INCOME_PARENT`) consistently. |
| `ROE` | `NetIncome_Parent / Avg_Equity_Parent` | Requires `Avg_Equity_Parent > 0`. |
| `ROA` | `NetIncome_Total / Avg_Total_Assets` | Uses total net income for total assets consistency. |
| `NOPAT` | `EBIT * (1 - EffectiveTaxRate)` | Uses filing effective tax rate clamped to `[0.0, 0.45]`; fallback Indonesia statutory rate `0.22` flagged explicitly as `tax_basis = 'statutory_22pct'`. |
| `INVESTED_CAPITAL` | `Total_Debt + Total_Equity - Cash_and_Equivalents` | Includes NCI in `Total_Equity` so capital base matches consolidated EBIT. |
| `ROIC` | `NOPAT / Avg_Invested_Capital` | Requires `Avg_Invested_Capital > 0`; suppressed for `bank`. |
| `NET_DEBT` | `Total_Debt - Cash_and_Equivalents` | Suppressed for `bank`. |
| `DER` | `Total_Debt / Total_Equity` | Requires `Total_Equity > 0`; suppressed for `bank`. |
| `NET_DEBT_EBITDA` | `Net_Debt / EBITDA` | Returns `NULL` if `EBITDA <= 0`; negative values labeled `Net Cash`. |
| `FCF` | `CFO - abs(Capex)` | Normalizes cash-outflow sign convention for `CAPEX` during ingestion. |
| `EV` | `MarketCap_IDR + NetDebt_IDR + NCI_IDR + PreferredStock_IDR - Associates_Optional` | Standard institutional EV includes Non-Controlling Interest (`NCI`), critical for Indonesian holding/subsidiary groups. |
| `EV_EBITDA` | `EV / EBITDA_IDR` | Requires `EBITDA_IDR > 0`; suppressed for `bank`. |
| `PE` | `MarketCap_IDR / NetIncome_Parent_IDR` | Requires `NetIncome_Parent_IDR > 0`. |
| `PB` | `MarketCap_IDR / Equity_Parent_IDR` | Requires `Equity_Parent_IDR > 0`. |
| `FCF_YIELD` | `FCF_IDR / MarketCap_IDR` | Suppressed for `bank`. |

### Banking & Multifinance Core Metrics (`archetype = 'bank'`)
Stored directly from regulatory/audited disclosures or derived where components exist:
- `BANK_NIM` (Net Interest Margin %), `BANK_CASA` (Current + Savings Account / Total Deposits %), `BANK_COF` (Cost of Funds % — **lower is better**), `BANK_COC` (Cost of Credit % — **lower is better**), `BANK_NPL` (Gross Non-Performing Loan % — **lower is better**), `BANK_LDR` (Loan-to-Deposit Ratio %), `BANK_CAR` (Capital Adequacy Ratio %), `BANK_LOAN_GROWTH` (YoY %), `ROE`, `ROA`, `PB`, `PE`.

---

## 3. Valuation Engine Specifications

Every valuation run stores an immutable `valuation_models` record + `valuation_assumptions` + `valuation_scenarios` (`bear`, `base`, `bull`) + `valuation_outputs` (fair value per share, implied upside/downside vs. latest price, 2D sensitivity matrix).

1. **Discounted Cash Flow (DCF — FCFF):**
   - Projects explicit FCF over `N` years (`5–10` yrs) from explicit revenue growth, EBITDA margin, tax, capex, and working capital assumptions (or direct FCF trajectory when positive; guards against compounding negative base FCF).
   - Terminal value supports Gordon Growth (`FCF_N * (1 + g) / (WACC - g)`, requiring `WACC > g + 0.005`) and Exit EV/EBITDA multiple.
   - **True Scenario Evaluation:** `Bear`, `Base`, and `Bull` scenarios execute the full DCF formula with distinct growth, margin, and WACC parameters (NEVER hardcoded percentage multipliers).
   - **Strict Share Count Guard:** Requires explicit `shares_outstanding` from DB or user input; raises validation error if absent (never silently divides by `1.0`).
   - **2D Sensitivity Matrix:** `WACC` ($\pm 100$ bps step `50` bps) $\times$ `Terminal Growth` ($\pm 100$ bps step `50` bps) computed from unrounded projected cash flows.
2. **Trading Comparables (`EV/EBITDA`, `EV/EBIT`, `P/E`, `P/B`, `P/S`):**
   - Applies peer median / 25th / 75th percentile multiples (with FX normalization) to company forward or TTM metric, plus sensitivity across multiple range and metric $\pm 10\%$.
3. **Excess Return / Residual Income Model (Banks):**
   - $P/B_{\text{justified}} = \frac{\text{Sustainable ROE} - g}{\text{CoE} - g}$ applied to Book Value Per Share, with 2D sensitivity (`ROE` $\times$ `CoE`).
4. **Sum-of-the-Parts (SOTP) & Net Asset Value (NAV / RNAV):**
   - Aggregates segment-level EV or property/resource NAV less holding-company net debt, minority interest, and explicit conglomerate/RNAV discount (%), with sensitivity across discount rate and key segment multiples.
5. **Dividend Discount Model (DDM — Gordon / Two-Stage):**
   - For mature dividend-paying issuers (`DPS_1 / (CoE - g)`), with 2D sensitivity (`CoE` $\times$ `g`).

---

## 4. Stock Picker & Explainable Scoring Methodology

### Non-Overlapping 9-Pillar Default Framework
Unlike the legacy prototype (which double-counted 7 metrics across pillars), each metric maps to **exactly one** pillar per scoring template:

| # | Pillar | Default Weight (Non-Financial) | Default Metrics (Non-Financial) | Banking Template Overrides |
|---|---|---|---|---|
| 1 | **Business Quality** | 12% | `ROIC`, `GROSS_MARGIN` | `BANK_CASA`, `FEE_INCOME_SHARE` |
| 2 | **Growth** | 14% | `REV_GROWTH`, `EBITDA_GROWTH`, `NI_GROWTH` | `BANK_LOAN_GROWTH`, `NI_GROWTH` |
| 3 | **Profitability** | 14% | `ROE`, `EBITDA_MARGIN`, `NET_MARGIN` | `ROE`, `BANK_NIM`, `ROA` |
| 4 | **Financial Strength** | 12% | `DER` (↓), `NET_DEBT_EBITDA` (↓) | `BANK_CAR`, `BANK_LDR` (band) |
| 5 | **Cash Flow Quality** | 10% | `FCF_CONVERSION` (`FCF/NI`), `FCF_YIELD` | `DIVIDEND_PAYOUT_SUSTAINABILITY` / `DIV_YIELD` |
| 6 | **Valuation Attractiveness** | 16% | `EV_EBITDA` (↓), `PE` (↓), `PB` (↓) | `PB` (↓), `PE` (↓), `VALUATION_UPSIDE_PCT` |
| 7 | **Industry Positioning** | 8% | `PEER_REL_MARGIN_SPREAD`, `SEGMENT_SCALE_RANK` | `LOAN_MARKET_SHARE_PROXY`, `BANK_COF` (↓) |
| 8 | **Catalysts** | 6% | `CATALYST_SCORE` (research-tagged), `EARNINGS_MOMENTUM` | Same |
| 9 | **Risk Assessment** | 8% | `DATA_QUALITY_SCORE`, `CLASSIFICATION_CONFIDENCE_SCORE` | `BANK_NPL` (↓), `BANK_COC` (↓), `DATA_QUALITY_SCORE` |

*(Metric direction `is_higher_better` is read strictly from `metric_dictionary` — never hardcoded in ad-hoc dictionaries.)*

### Normalization, Outlier Handling & Eligibility Rules
1. **Cohort Isolation:** Only issuers passing hard filters (including strict `market_cap >= min_market_cap` where `NULL` fails when a min filter is set) AND meeting the **eligibility gate** enter normalization cohorts so sparse issuers never distort peer percentiles.
2. **Peer-Relative Normalization:** When screening across multiple sectors, metrics are normalized within each issuer's **GICS Sector / Archetype peer group** (falling back to overall cohort only when group $n < 5$, flagged in output).
3. **Outlier Winsorization:** Applied **only when cohort size $n \ge 10$** using linear interpolated 5th and 95th percentiles (`P5`–`P95`) before min-max scaling to `[0, 100]`. For $2 \le n < 10$, exact min-max rank/linear scaling is used without clipping top issuers into ties.
4. **Eligibility Gate:** An issuer receives a definitive rank only if:
   - Overall weighted metric coverage $\ge \text{min\_completeness}$ (default `60%`), AND
   - At least `50%` of metrics in the Valuation and Profitability pillars are available, AND
   - Classification status is not `excluded`.
   - Missing metrics within an eligible pillar re-normalize the remaining weights inside that pillar (documented in the score breakdown) — missing values are NEVER imputed as `0`.
5. **Five Ranking Lenses:** `Best Overall` (user weights), `Best Growth`, `Best Value`, `Best Quality`, `Best Risk-Adjusted` (penalizes leverage/NPL/low confidence).
6. **Audit Trail:** Every run persists a `ranking_snapshots` record and per-issuer `stock_scores` JSON contribution ledger (`pillar_scores`, `metric_contributions`, `coverage_pct`, `eligibility_reasons`, `cohort_size`, `formula_version`).
