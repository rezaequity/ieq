# Global Design System — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Part 9)  
**Design Archetype:** Institutional Equity Research Workstation (Koyfin / FactSet / Capital IQ precision without clutter)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Visual Identity & Design Tokens

### Brand & Semantic Palette
| Token | CSS Variable | Hex | Usage |
|---|---|---|---|
| **Deep Navy** | `--color-navy` | `#172B4D` | Primary top navigation bar, high-emphasis headers, active primary buttons, institutional table header accents |
| **Slate Blue** | `--color-slate` | `#294765` | Secondary headers, active tabs, hovered navy elements, chart secondary series |
| **Accent Blue** | `--color-accent` | `#3973B9` | Interactive links, focus rings, selected GICS nodes, primary chart series |
| **Surface White** | `--color-surface` | `#FFFFFF` | Cards, data tables, drawers, modal surfaces |
| **App Canvas** | `--color-bg` | `#F5F7FA` | Page background canvas |
| **Primary Text** | `--color-text` | `#17202D` | Primary copy, numeric data values, ticker symbols |
| **Secondary Text** | `--color-text-muted` | `#64748B` | Column metadata, labels, source citations, timestamps |
| **Hairline Border** | `--color-border` | `#E2E8F0` | Table gridlines, card dividers, inputs (prefer 1px borders over heavy shadows) |
| **Success / Positive** | `--color-success` | `#23856D` | Verified status badges, positive growth/upside, favorable variance |
| **Warning / Provisional** | `--color-warning` | `#D69B32` | Provisional GICS badges, medium/low confidence indicators, partial coverage warnings |
| **Critical / Negative** | `--color-critical` | `#C65353` | Negative margins/downside, critical QA exceptions, validation errors |

*Strict Color Discipline:* Reserve `#23856D`, `#D69B32`, and `#C65353` strictly for meaningful financial, quality, or classification statuses. Do not paint 11 rainbow colors onto GICS sectors.

---

## 2. Typography & Numeric Precision

- **Primary Font:** `Inter` (`font-sans`), fallback system sans-serif.
- **Numeric Formatting Rule:** ALL tables, KPI cards, ratios, prices, and chart axes MUST use `font-variant-numeric: tabular-nums;` (`tabular-nums` in Tailwind) and right-align numerical columns so decimal points line up vertically.
- **Type Scale:**
  - Page Title: `20px / 28px`, `font-semibold`, tracking `-0.015em`
  - Section Header: `15px / 22px`, `font-semibold`
  - Table Header / Micro Label: `11px / 16px`, `font-semibold`, uppercase, tracking `+0.04em`, `#64748B`
  - Table Body / Dense Data: `13px / 18px`, `font-normal` (Tickers: `font-semibold` `#172B4D`)
  - KPI Primary Value: `22px / 28px`, `font-semibold`, `tabular-nums`
- **Null / Missing Display Standard:** Never render `0`, `0.0%`, or `NaN` for missing values. Render an em-dash `—` (`#94A3B8`) with a subtle tooltip explaining status (`Not disclosed in build` / `Pending verification` / `Not applicable for Banks`).

---

## 3. Layout, Spacing & Density Standards

- **Viewport Target:** Desktop-first optimized for **`1440px`** wide screens (`max-w-[1440px] mx-auto px-6`), cleanly responsive down to `1024px` tablet and `375px` mobile (horizontal scroll wrappers on wide financial tables).
- **8-Point Spacing Grid:** `4px` (micro), `8px` (compact control gap), `16px` (card padding / grid gap), `24px` (section spacing), `32px` (major page bands).
- **Geometry:** Restrained border radius (`4px` inputs/badges, `6px` cards/tables, `8px` modals), `1px solid #E2E8F0` borders, minimal flat elevation (`shadow-xs` only for floating popovers/command search).
- **Table Density:** Default compact row height `36px` (`py-2 px-3`), sticky column headers, sticky left ticker column on horizontal financial tables, keyboard-accessible sorting and pagination bar.

---

## 4. Core Component Standards (Tailwind + shadcn/ui)

1. **Classification & Evidence Badge Pair:** Every company header and table row displays distinct badges for:
   - Status (`Provisional` in subtle amber outline, `Pending` in slate outline, `Verified` in emerald outline)
   - Confidence (`Medium`, `Low`, `High`, `Pending`)
   - Official Attribution note when `is_official_gics = 0` (*"Analyst-derived provisional — not official MSCI/S&P"*)
2. **Honest Coverage Banner:** Persistent dismissible-per-session or compact header indicator summarizing current universe state (`85 issuers in initial build · IDX reconciliation pending`) linking to `/methodology` and `/admin`.
3. **Institutional Data Table:** Built with `@tanstack/react-table` + shadcn `Table` primitives supporting server-side pagination, multi-facet filtering, column visibility selector, density toggle, and CSV export.
4. **Analytical Chart Wrapper (`ChartCard`):** Every Recharts visualization MUST include:
   - Analytical title + subtitle specifying unit & currency (e.g., `IDR bn`, `%`, `USD/tonne`)
   - Period toggle (`Annual`, `Quarterly`, `TTM`) where applicable
   - Explicit source attribution footer (`Source: IDX / Issuer Annual Reports`)
   - Explicit empty state when data has not yet been ingested (never render placeholder fake curves!)
5. **States:** Every page and panel defines explicit **Loading** (structured skeleton matching table/card geometry), **Empty** (clear research guidance + link to ingestion/admin if authorized), **Partial Data** (completeness badge + null dashes), and **Error** (actionable retry without raw stack traces) states.
