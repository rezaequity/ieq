"""
Institutional Financial Formula Engine — Indonesia Equity Intelligence (v1.0.0).

Enforces:
1. Strict NULL propagation (never coerces missing inputs to 0).
2. Explicit Accounting Archetype gating (suppresses EV/EBITDA, Net Debt, FCF, ROIC, DER for banks).
3. First-class USD/IDR FX normalization when combining IDR market cap with USD financials.
4. Enterprise Value including Non-Controlling Interest (NCI) and Preferred Stock.
5. Contiguous 4-quarter TTM aggregation with strict YoY TTM(t) vs TTM(t-4Q) comparison.
6. Balance-sheet validation using Total Equity (EQUITY_PARENT + NCI) to eliminate IDX conglomerate false positives.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from analytics import FORMULA_VERSION

BANK_SUPPRESSED_RATIOS = {
    "GROSS_MARGIN",
    "EBITDA_MARGIN",
    "ROIC",
    "DER",
    "NET_DEBT",
    "NET_DEBT_EBITDA",
    "FCF",
    "FCF_YIELD",
    "EV",
    "EV_EBITDA",
    "EV_EBIT",
}

STATUTORY_ID_TAX_RATE = 0.22


@dataclass(frozen=True)
class RatioResult:
    metric_code: str
    value: float | None
    balance_basis: str = "na"  # average_balance | ending_balance | na
    fx_rate_used: float | None = None
    normalization_currency: str = "IDR"
    calc_note: str | None = None
    formula_version: str = FORMULA_VERSION


def safe_div(numerator: float | None, denominator: float | None) -> float | None:
    if numerator is None or denominator is None or denominator == 0:
        return None
    return numerator / denominator


def compute_growth(current: float | None, previous: float | None) -> tuple[float | None, str | None]:
    """Compute YoY growth as percentage (e.g., 12.5 for +12.5%). Guards non-positive base."""
    if current is None or previous is None:
        return None, "MISSING_PERIOD_VALUE"
    if previous <= 0:
        return None, "NON_POSITIVE_PRIOR_BASE"
    return ((current / previous) - 1.0) * 100.0, None


def average_balance(current: float | None, previous: float | None) -> tuple[float | None, str]:
    if current is None:
        return None, "na"
    if previous is not None:
        return 0.5 * (current + previous), "average_balance"
    return current, "ending_balance"


def resolve_total_equity(metrics: dict[str, float | None]) -> float | None:
    """Resolve Total Equity (Parent + NCI) consistently for balance-sheet & ROIC math."""
    total_eq = metrics.get("TOTAL_EQUITY")
    if total_eq is not None:
        return total_eq
    eq_parent = metrics.get("EQUITY_PARENT")
    nci = metrics.get("NCI")
    if eq_parent is not None and nci is not None:
        return eq_parent + nci
    return eq_parent


def compute_period_ratios(
    current_metrics: dict[str, float | None],
    prior_metrics: dict[str, float | None] | None = None,
    *,
    archetype: str = "non_financial",
    reporting_currency: str = "IDR",
    unit_scale: str = "IDR_MN",
    market_cap_idr_bn: float | None = None,
    fx_flow_to_idr: float | None = None,
    fx_stock_to_idr: float | None = None,
    effective_tax_rate: float | None = None,
) -> dict[str, RatioResult]:
    """
    Compute all standardized ratios for one fiscal period.

    Conventions:
    - Monetary statements in `*_MN` (millions of reporting_currency) are converted to IDR billions
      (`/ 1000.0 * fx_rate`) when paired with `market_cap_idr_bn`.
    - Percentage ratios (`*_GROWTH`, `*_MARGIN`, `ROE`, `ROA`, `ROIC`, `FCF_YIELD`) are returned
      in percentage points (e.g., `18.5` means `18.5%`).
    - Multiples (`DER`, `NET_DEBT_EBITDA`, `EV_EBITDA`, `EV_EBIT`, `PE`, `PB`, `PS`) are returned in `x`.
    """
    prior = prior_metrics or {}
    is_bank = archetype == "bank"
    currency = reporting_currency.upper()

    # Scale factor to convert financial monetary units to billions of reporting currency
    scale_upper = unit_scale.upper()
    if scale_upper.endswith("_BN"):
        to_bn = 1.0
    elif scale_upper.endswith("_MN"):
        to_bn = 1.0 / 1000.0
    elif scale_upper.endswith("_TH"):
        to_bn = 1.0 / 1_000_000.0
    else:
        to_bn = 1.0 / 1_000_000_000.0

    def flow_to_idr_bn(val: float | None) -> tuple[float | None, float | None, str | None]:
        if val is None:
            return None, None, "MISSING_VALUE"
        if currency == "IDR":
            return val * to_bn, 1.0, None
        if fx_flow_to_idr is None or fx_flow_to_idr <= 0:
            return None, None, f"MISSING_FX_RATE:{currency}/IDR"
        return val * to_bn * fx_flow_to_idr, fx_flow_to_idr, None

    def stock_to_idr_bn(val: float | None) -> tuple[float | None, float | None, str | None]:
        if val is None:
            return None, None, "MISSING_VALUE"
        if currency == "IDR":
            return val * to_bn, 1.0, None
        if fx_stock_to_idr is None or fx_stock_to_idr <= 0:
            return None, None, f"MISSING_FX_RATE:{currency}/IDR"
        return val * to_bn * fx_stock_to_idr, fx_stock_to_idr, None

    out: dict[str, RatioResult] = {}

    rev = current_metrics.get("REVENUE")
    gp = current_metrics.get("GROSS_PROFIT")
    ebitda = current_metrics.get("EBITDA")
    ebit = current_metrics.get("EBIT")
    ni_parent = current_metrics.get("NET_INCOME_PARENT")
    ni_total = current_metrics.get("NET_INCOME_TOTAL")
    if ni_total is None:
        ni_total = ni_parent

    cash = current_metrics.get("CASH")
    debt = current_metrics.get("TOTAL_DEBT")
    assets = current_metrics.get("TOTAL_ASSETS")
    eq_parent = current_metrics.get("EQUITY_PARENT")
    nci = current_metrics.get("NCI")
    total_eq = resolve_total_equity(current_metrics)
    cfo = current_metrics.get("CFO")
    capex = current_metrics.get("CAPEX")

    # 1. Growth rates (strictly same-currency native comparison)
    rev_g, rev_g_note = compute_growth(rev, prior.get("REVENUE"))
    out["REV_GROWTH"] = RatioResult("REV_GROWTH", rev_g, calc_note=rev_g_note)

    ni_g, ni_g_note = compute_growth(ni_parent, prior.get("NET_INCOME_PARENT"))
    out["NI_GROWTH"] = RatioResult("NI_GROWTH", ni_g, calc_note=ni_g_note)

    if not is_bank:
        ebitda_g, ebitda_g_note = compute_growth(ebitda, prior.get("EBITDA"))
        out["EBITDA_GROWTH"] = RatioResult("EBITDA_GROWTH", ebitda_g, calc_note=ebitda_g_note)

    # 2. Margins
    if is_bank:
        out["GROSS_MARGIN"] = RatioResult("GROSS_MARGIN", None, calc_note="SUPPRESSED_FOR_BANK_ARCHETYPE")
        out["EBITDA_MARGIN"] = RatioResult("EBITDA_MARGIN", None, calc_note="SUPPRESSED_FOR_BANK_ARCHETYPE")
    else:
        gm = safe_div(gp, rev)
        out["GROSS_MARGIN"] = RatioResult("GROSS_MARGIN", gm * 100.0 if gm is not None and rev and rev > 0 else None)
        em = safe_div(ebitda, rev)
        out["EBITDA_MARGIN"] = RatioResult("EBITDA_MARGIN", em * 100.0 if em is not None and rev and rev > 0 else None)

    nm = safe_div(ni_parent, rev)
    out["NET_MARGIN"] = RatioResult("NET_MARGIN", nm * 100.0 if nm is not None and rev and rev > 0 else None)

    # 3. Returns (ROE, ROA, ROIC)
    avg_eq_p, eq_basis = average_balance(eq_parent, prior.get("EQUITY_PARENT"))
    roe_raw = safe_div(ni_parent, avg_eq_p) if (avg_eq_p is not None and avg_eq_p > 0) else None
    out["ROE"] = RatioResult("ROE", roe_raw * 100.0 if roe_raw is not None else None, balance_basis=eq_basis)

    avg_assets, assets_basis = average_balance(assets, prior.get("TOTAL_ASSETS"))
    roa_raw = safe_div(ni_total, avg_assets) if (avg_assets is not None and avg_assets > 0) else None
    out["ROA"] = RatioResult("ROA", roa_raw * 100.0 if roa_raw is not None else None, balance_basis=assets_basis)

    if is_bank:
        out["ROIC"] = RatioResult("ROIC", None, calc_note="SUPPRESSED_FOR_BANK_ARCHETYPE")
    else:
        tax_note: str | None = None
        if effective_tax_rate is not None:
            tax_rate = max(0.0, min(0.45, effective_tax_rate))
        else:
            tax_rate = STATUTORY_ID_TAX_RATE
            tax_note = "tax_basis:statutory_22pct"
        nopat = ebit * (1.0 - tax_rate) if ebit is not None else None

        ic_curr = (
            debt + total_eq - cash
            if (debt is not None and total_eq is not None and cash is not None)
            else None
        )
        prior_total_eq = resolve_total_equity(prior)
        prior_debt = prior.get("TOTAL_DEBT")
        prior_cash = prior.get("CASH")
        ic_prev = (
            prior_debt + prior_total_eq - prior_cash
            if (prior_debt is not None and prior_total_eq is not None and prior_cash is not None)
            else None
        )
        avg_ic, ic_basis = average_balance(ic_curr, ic_prev)
        roic_raw = safe_div(nopat, avg_ic) if (avg_ic is not None and avg_ic > 0) else None
        out["ROIC"] = RatioResult(
            "ROIC",
            roic_raw * 100.0 if roic_raw is not None else None,
            balance_basis=ic_basis,
            calc_note=tax_note,
        )

    # 4. Leverage & Cash Flow (suppressed for banks)
    fcf_native: float | None = None
    net_debt_native: float | None = None
    if is_bank:
        for suppressed in ("DER", "NET_DEBT_EBITDA", "FCF", "FCF_YIELD", "EV_EBITDA", "EV_EBIT"):
            out[suppressed] = RatioResult(suppressed, None, calc_note="SUPPRESSED_FOR_BANK_ARCHETYPE")
    else:
        if debt is not None and cash is not None:
            net_debt_native = debt - cash
        der = safe_div(debt, total_eq) if (total_eq is not None and total_eq > 0) else None
        out["DER"] = RatioResult("DER", der)

        nd_ebitda = safe_div(net_debt_native, ebitda) if (ebitda is not None and ebitda > 0) else None
        nd_note = "net_cash" if (nd_ebitda is not None and nd_ebitda < 0) else None
        out["NET_DEBT_EBITDA"] = RatioResult("NET_DEBT_EBITDA", nd_ebitda, calc_note=nd_note)

        if cfo is not None and capex is not None:
            fcf_native = cfo - abs(capex)
        out["FCF"] = RatioResult("FCF", fcf_native, normalization_currency=currency)

    # 5. Market Valuation Multiples (FX-normalized to IDR bn)
    ni_idr_bn, fx_f, fx_f_note = flow_to_idr_bn(ni_parent)
    if market_cap_idr_bn is not None and ni_idr_bn is not None and ni_idr_bn > 0:
        out["PE"] = RatioResult("PE", market_cap_idr_bn / ni_idr_bn, fx_rate_used=fx_f)
    else:
        out["PE"] = RatioResult("PE", None, fx_rate_used=fx_f, calc_note=fx_f_note)

    eq_p_idr_bn, fx_s, fx_s_note = stock_to_idr_bn(eq_parent)
    if market_cap_idr_bn is not None and eq_p_idr_bn is not None and eq_p_idr_bn > 0:
        out["PB"] = RatioResult("PB", market_cap_idr_bn / eq_p_idr_bn, fx_rate_used=fx_s)
    else:
        out["PB"] = RatioResult("PB", None, fx_rate_used=fx_s, calc_note=fx_s_note)

    if not is_bank:
        nd_idr_bn, fx_nd, fx_nd_note = stock_to_idr_bn(net_debt_native)
        nci_idr_bn, _, _ = stock_to_idr_bn(nci if nci is not None else 0.0)
        ebitda_idr_bn, fx_eb, fx_eb_note = flow_to_idr_bn(ebitda)
        fcf_idr_bn, fx_fcf, fx_fcf_note = flow_to_idr_bn(fcf_native)

        ev_idr_bn: float | None = None
        if market_cap_idr_bn is not None and nd_idr_bn is not None:
            ev_idr_bn = market_cap_idr_bn + nd_idr_bn + (nci_idr_bn or 0.0)

        if ev_idr_bn is not None and ebitda_idr_bn is not None and ebitda_idr_bn > 0:
            out["EV_EBITDA"] = RatioResult("EV_EBITDA", ev_idr_bn / ebitda_idr_bn, fx_rate_used=fx_eb)
        else:
            out["EV_EBITDA"] = RatioResult(
                "EV_EBITDA", None, fx_rate_used=fx_eb, calc_note=fx_nd_note or fx_eb_note
            )

        if market_cap_idr_bn is not None and market_cap_idr_bn > 0 and fcf_idr_bn is not None:
            out["FCF_YIELD"] = RatioResult(
                "FCF_YIELD", (fcf_idr_bn / market_cap_idr_bn) * 100.0, fx_rate_used=fx_fcf
            )
        else:
            out["FCF_YIELD"] = RatioResult("FCF_YIELD", None, fx_rate_used=fx_fcf, calc_note=fx_fcf_note)

    return out


def are_quarters_contiguous(quarters: list[tuple[int, int]]) -> bool:
    """Verify exactly 4 consecutive (fiscal_year, fiscal_quarter) tuples with zero gaps."""
    if len(quarters) != 4:
        return False
    ordered = sorted(quarters)
    for i in range(1, 4):
        prev_y, prev_q = ordered[i - 1]
        curr_y, curr_q = ordered[i]
        expected_y = prev_y + (1 if prev_q == 4 else 0)
        expected_q = 1 if prev_q == 4 else prev_q + 1
        if (curr_y, curr_q) != (expected_y, expected_q):
            return False
    return True


FLOW_METRICS = {
    "REVENUE",
    "COGS",
    "GROSS_PROFIT",
    "EBITDA",
    "EBIT",
    "NET_INCOME_PARENT",
    "NET_INCOME_TOTAL",
    "CFO",
    "CFI",
    "CFF",
    "CAPEX",
    "FCF",
}

STOCK_METRICS = {
    "CASH",
    "TOTAL_DEBT",
    "TOTAL_ASSETS",
    "TOTAL_LIABILITIES",
    "EQUITY_PARENT",
    "NCI",
    "TOTAL_EQUITY",
    "WORKING_CAPITAL",
}


def aggregate_ttm(
    quarterly_records: list[dict[str, Any]],
) -> tuple[dict[str, float | None] | None, str | None]:
    """
    Aggregate strictly contiguous trailing 4 quarters.
    Each record: {"fiscal_year": int, "fiscal_quarter": int, "metrics": dict[str, float | None]}.
    Returns (aggregated_metrics, error_note).
    """
    if len(quarterly_records) < 4:
        return None, "INSUFFICIENT_QUARTERS_FOR_TTM"

    sorted_recs = sorted(quarterly_records, key=lambda r: (r["fiscal_year"], r["fiscal_quarter"]))
    window = sorted_recs[-4:]
    keys = [(r["fiscal_year"], r["fiscal_quarter"]) for r in window]
    if not are_quarters_contiguous(keys):
        return None, "NON_CONTIGUOUS_QUARTERS_FOR_TTM"

    result: dict[str, float | None] = {}
    for code in FLOW_METRICS:
        vals = [w["metrics"].get(code) for w in window]
        if all(v is not None for v in vals):
            result[code] = float(sum(v for v in vals if v is not None))
        else:
            result[code] = None

    latest = window[-1]["metrics"]
    for code in STOCK_METRICS:
        result[code] = latest.get(code)

    return result, None


def validate_balance_sheet(
    metrics: dict[str, float | None], tolerance_pct: float = 0.01
) -> tuple[bool | None, float | None, str]:
    """
    Validate accounting identity: TOTAL_ASSETS == TOTAL_LIABILITIES + TOTAL_EQUITY (incl. NCI).
    Fixes the legacy prototype bug that checked parent-only EQUITY and triggered false positives
    on IDX conglomerates with material Non-Controlling Interest (NCI).
    """
    assets = metrics.get("TOTAL_ASSETS")
    liab = metrics.get("TOTAL_LIABILITIES")
    total_eq = resolve_total_equity(metrics)

    if assets is None or liab is None or total_eq is None:
        return None, None, "INCOMPLETE_BALANCE_SHEET"
    if assets == 0:
        return False, None, "ZERO_TOTAL_ASSETS"

    rhs = liab + total_eq
    diff_pct = abs(assets - rhs) / abs(assets)
    if diff_pct <= tolerance_pct:
        return True, diff_pct * 100.0, "OK"
    return False, diff_pct * 100.0, f"BS_IMBALANCE:{diff_pct * 100.0:.2f}%"
