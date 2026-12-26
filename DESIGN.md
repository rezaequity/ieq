# IEQ Intelligence — Design System (`Opsi E · Nordic Fintech Canvas`)

This document is the permanent UI/UX contract for **Indonesia Equity Intelligence (IEQ Intelligence)**, combining the approved **Opsi E — Nordic Fintech Canvas** visual language with **Emil Kowalski's Design Engineering** craft standards (curated skills installed in `.agents/skills/`).

---

## 1. Visual Direction & Color Tokens

| Role | Token | Hex | Usage |
|---|---|---|---|
| **Page Canvas** | `--color-canvas` | `#F6F8FC` | Cool Porcelain Mist main background |
| **Elevated Surface** | `--color-surface` | `#FFFFFF` | Sidebar, primary cards, tables, modals |
| **Subtle Surface** | `--color-surface-subtle` | `#F8FAFD` | Table headers, secondary chips, segmented containers |
| **Hairline Border** | `--color-hairline` | `#E6ECF5` | 1px subtle card & layout boundaries |
| **Primary Ink** | `--color-ink` | `#0B1221` | Headings, primary financial figures, active labels |
| **Secondary Ink** | `--color-ink-secondary` | `#334155` | Body prose, standard table cells |
| **Muted Ink** | `--color-ink-muted` | `#64748B` | Captions, dates, units, N/A placeholders |
| **Primary Accent** | `--color-accent` | `#2563EB` | Active sidebar state, primary CTAs, links |
| **Soft Accent Fill** | `--color-accent-soft` | `#EFF6FF` | Active nav item fill, selected filter highlight |
| **Positive / Verified** | `--color-success` | `#059669` | Verified LK (`✓ TTM`), positive deltas, high ROE |
| **Negative / Alert** | `--color-critical` | `#E11D48` | Negative deltas, blocking validation errors |
| **Warning / Provisional** | `--color-warning` | `#D97706` | Provisional GICS, pending evidence notices |

---

## 2. Typography System (Varian E1)

- **Display / Headings (`--font-display`):** `Manrope` (`600`, `700`, `800`), tight tracking (`-0.02em` to `-0.03em`).
- **UI & Body (`--font-sans`):** `DM Sans` (`400`, `500`, `600`, `700`).
- **Financial Numbers, Ratios & Tickers (`--font-mono`):** `Geist Mono` (`400`, `500`, `600`, `700`) with mandatory `font-variant-numeric: tabular-nums`.
- **Rule:** Never use `DM Mono` in production financial tables (lacks native `600`/`700` weights). Always use `Geist Mono` so subtotal rows stay razor-sharp.

---

## 3. Surfaces, Radius & Elevation

- **Cards:** `rounded-xl` (`12px`), `border border-[#E6ECF5]`, `bg-white`, diffuse soft shadow `shadow-[0_2px_8px_rgba(15,23,42,0.035)]`.
- **Controls & Inputs:** `rounded-lg` (`8px`–`10px`), crisp focus ring `outline: 2px solid #2563EB; outline-offset: 2px`.
- **Segmented Controls:** Soft `#EFF3F9` pill rail with elevated pure-white active tab (`shadow-xs`).
- **Data Visualizations:** Full-bleed SVG sparklines inside top macro cards, SVG circular coverage rings (`20px`–`22px`), 11-sector SVG Donut ring chart with ranked legend, zero-baseline bar charts.

---

## 4. Design Engineering Craft Rules (Emil Kowalski Standards)

1. **Zero Motion on High-Frequency Actions:** Never animate `Ctrl+K` command palette open/close, financial statement tab switches, table sort clicks, or quick filter chips. They must feel instantaneous.
2. **Composite-Only Transitions:** Never write `transition-all`. Specify exact properties (`transition-colors`, `transition-transform`). Keep decorative transitions under `220ms` using `ease-out`.
3. **Tactile Feedback:** Interactive primary/secondary buttons use subtle press confirmation (`active:scale-[0.98]`).
4. **Zero Layout Shift (CLS = 0):**
   - Fixed desktop sidebar (`236px`) and reserved sparkline/chart container heights.
   - `shrink-0` on all logos, icons, and badges so avatars never squish.
   - `tabular-nums` on every numeric KPI and table column so digits never jitter horizontally.
5. **Mobile-Native Hygiene (`390px` & `768px`):**
   - `16px` font size on mobile text inputs (`text-[16px] sm:text-[13px]`) to prevent iOS Safari zoom.
   - Interruptible mobile left drawer (ESC key, backdrop tap, instant close on route click).
   - Zero horizontal page overflow; wide tables scroll cleanly inside bounded wrappers with `.ieq-sticky-col`.
6. **Data Integrity First:** Never fabricate prices, returns, or financial values. Missing data renders cleanly as `—` or `N/A` with contextual explanation.
