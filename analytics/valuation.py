"""
Institutional Multi-Method Valuation Engine (Formula Engine v1.0.0)
Indonesia Equity Intelligence — Phase 5

Implements mathematically rigorous, auditable valuation models:
1. DCF (FCFF — Explicit Operating Driver Build & Direct Positive FCF Build)
2. Trading Comparables (EV/EBITDA, EV/EBIT, P/E, P/B, P/S)
3. Excess Return / Justified P/B Model (Banks & Multifinance)
4. Sum-of-the-Parts (SOTP) & Net Asset Value (NAV / RNAV)
5. Dividend Discount Model (DDM — Gordon Growth & Two-Stage)

Core Invariants:
- Strict share count guard: shares_outstanding MUST be > 0 (never defaults to 1.0).
- True Bear / Base / Bull recalculation using full model formulas (never hardcoded multipliers).
- Strict Gordon Growth denominator guard: discount_rate > terminal_growth + 0.005 (50 bps).
- Guards against compounding negative base FCF.
- Full unrounded 2D sensitivity matrices computed from underlying model parameters.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

FORMULA_VERSION = "v1.0.0"
MIN_TERMINAL_SPREAD = 0.005  # 50 bps minimum spread between WACC/CoE and terminal g


class ValuationValidationError(ValueError):
    """Raised when required valuation inputs violate financial or mathematical guards."""


def _require_positive(value: Optional[float], field_name: str) -> float:
    if value is None or value <= 0:
        raise ValuationValidationError(f"'{field_name}' must be a strictly positive number (> 0).")
    return float(value)


def _compute_upside(fair_value: float, current_price: Optional[float]) -> Optional[float]:
    if current_price is None or current_price <= 0:
        return None
    return (fair_value / current_price) - 1.0


def _weighted_fair_value(scenarios: Dict[str, Dict[str, Any]]) -> Optional[float]:
    total_w = 0.0
    weighted_sum = 0.0
    for key in ("bear", "base", "bull"):
        sc = scenarios.get(key)
        if not sc:
            continue
        w = sc.get("probabilityWeight")
        fv = sc.get("fairValuePerShare")
        if w is not None and fv is not None:
            total_w += float(w)
            weighted_sum += float(w) * float(fv)
    if total_w <= 0:
        return None
    return weighted_sum / total_w


# ============================================================================
# 1. DISCOUNTED CASH FLOW (FCFF DCF)
# ============================================================================

def _evaluate_dcf_single(
    *,
    shares_outstanding: float,
    net_debt: float,
    minority_interest: float,
    preferred_stock: float,
    associates_value: float,
    projection_years: int,
    wacc: float,
    terminal_method: str,
    terminal_growth: Optional[float],
    exit_ev_ebitda: Optional[float],
    mode: str,
    # Operating driver mode
    base_revenue: Optional[float] = None,
    revenue_growth_rates: Optional[Sequence[float]] = None,
    ebitda_margin: Optional[float] = None,
    da_pct_revenue: float = 0.0,
    tax_rate: float = 0.22,
    capex_pct_revenue: float = 0.0,
    nwc_pct_delta_rev: float = 0.0,
    # Direct FCF mode
    base_fcf: Optional[float] = None,
    fcf_growth_rates: Optional[Sequence[float]] = None,
    current_price: Optional[float] = None,
    probability_weight: Optional[float] = None,
) -> Dict[str, Any]:
    _require_positive(shares_outstanding, "shares_outstanding")
    _require_positive(wacc, "wacc")
    if projection_years < 3 or projection_years > 15:
        raise ValuationValidationError("projection_years must be between 3 and 15.")
    if tax_rate < 0.0 or tax_rate > 0.60:
        raise ValuationValidationError("tax_rate must be between 0.0 and 0.60.")

    projections: List[Dict[str, float]] = []
    pv_fcf_sum = 0.0

    if mode == "operating_drivers":
        rev_prev = _require_positive(base_revenue, "base_revenue")
        if ebitda_margin is None:
            raise ValuationValidationError("ebitda_margin is required for operating_drivers DCF mode.")
        if not revenue_growth_rates:
            raise ValuationValidationError("revenue_growth_rates is required for operating_drivers DCF mode.")

        for yr in range(1, projection_years + 1):
            g = float(revenue_growth_rates[yr - 1] if yr - 1 < len(revenue_growth_rates) else revenue_growth_rates[-1])
            rev = rev_prev * (1.0 + g)
            delta_rev = rev - rev_prev
            ebitda = rev * float(ebitda_margin)
            da = rev * float(da_pct_revenue)
            ebit = ebitda - da
            nopat = ebit * (1.0 - float(tax_rate)) if ebit > 0 else ebit
            capex = rev * float(capex_pct_revenue)
            delta_nwc = delta_rev * float(nwc_pct_delta_rev)
            fcff = nopat + da - capex - delta_nwc
            df = 1.0 / ((1.0 + wacc) ** yr)
            pv_fcff = fcff * df
            pv_fcf_sum += pv_fcff
            projections.append(
                {
                    "year": yr,
                    "revenue": rev,
                    "ebitda": ebitda,
                    "ebit": ebit,
                    "nopat": nopat,
                    "fcff": fcff,
                    "discountFactor": df,
                    "pvFcff": pv_fcff,
                }
            )
            rev_prev = rev

    elif mode == "direct_fcf":
        if base_fcf is None or base_fcf <= 0:
            raise ValuationValidationError(
                "Direct FCF DCF requires strictly positive base_fcf (> 0); negative base FCF cannot be compounded. Use operating_drivers mode for turnaround profiles."
            )
        if not fcf_growth_rates:
            raise ValuationValidationError("fcf_growth_rates is required for direct_fcf DCF mode.")
        fcf_prev = float(base_fcf)
        for yr in range(1, projection_years + 1):
            g = float(fcf_growth_rates[yr - 1] if yr - 1 < len(fcf_growth_rates) else fcf_growth_rates[-1])
            fcff = fcf_prev * (1.0 + g)
            df = 1.0 / ((1.0 + wacc) ** yr)
            pv_fcff = fcff * df
            pv_fcf_sum += pv_fcff
            projections.append(
                {
                    "year": yr,
                    "revenue": 0.0,
                    "ebitda": 0.0,
                    "ebit": 0.0,
                    "nopat": 0.0,
                    "fcff": fcff,
                    "discountFactor": df,
                    "pvFcff": pv_fcff,
                }
            )
            fcf_prev = fcff
    else:
        raise ValuationValidationError(f"Unsupported DCF mode: {mode}")

    last_proj = projections[-1]
    last_fcf = last_proj["fcff"]
    terminal_df = 1.0 / ((1.0 + wacc) ** projection_years)

    if terminal_method == "gordon_growth":
        if terminal_growth is None:
            raise ValuationValidationError("terminal_growth is required for gordon_growth terminal method.")
        if wacc <= float(terminal_growth) + MIN_TERMINAL_SPREAD:
            raise ValuationValidationError(
                f"WACC ({wacc:.4f}) must exceed terminal_growth ({float(terminal_growth):.4f}) by at least {MIN_TERMINAL_SPREAD:.3f} (50 bps)."
            )
        if last_fcf <= 0:
            raise ValuationValidationError("Terminal year FCFF must be positive for Gordon Growth terminal value.")
        terminal_value = (last_fcf * (1.0 + float(terminal_growth))) / (wacc - float(terminal_growth))
    elif terminal_method == "exit_multiple":
        if exit_ev_ebitda is None or exit_ev_ebitda <= 0:
            raise ValuationValidationError("exit_ev_ebitda must be positive for exit_multiple terminal method.")
        if mode != "operating_drivers" or last_proj["ebitda"] <= 0:
            raise ValuationValidationError("exit_multiple requires operating_drivers mode with positive terminal EBITDA.")
        terminal_value = last_proj["ebitda"] * float(exit_ev_ebitda)
    else:
        raise ValuationValidationError(f"Unsupported terminal_method: {terminal_method}")

    pv_terminal = terminal_value * terminal_df
    enterprise_value = pv_fcf_sum + pv_terminal
    equity_value = enterprise_value - float(net_debt) - float(minority_interest) - float(preferred_stock) + float(associates_value)
    fair_value_per_share = equity_value / shares_outstanding

    return {
        "pvExplicitFcff": pv_fcf_sum,
        "terminalValue": terminal_value,
        "pvTerminalValue": pv_terminal,
        "terminalShareOfEv": (pv_terminal / enterprise_value) if enterprise_value > 0 else None,
        "enterpriseValue": enterprise_value,
        "equityValue": equity_value,
        "fairValuePerShare": fair_value_per_share,
        "upsideDownsidePct": _compute_upside(fair_value_per_share, current_price),
        "probabilityWeight": probability_weight,
        "projections": projections,
    }


def run_dcf_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    shares = _require_positive(payload.get("sharesOutstanding"), "sharesOutstanding")
    current_price = payload.get("currentPrice")
    net_debt = float(payload.get("netDebt", 0.0) or 0.0)
    minority_interest = float(payload.get("minorityInterest", 0.0) or 0.0)
    preferred_stock = float(payload.get("preferredStock", 0.0) or 0.0)
    associates_value = float(payload.get("associatesValue", 0.0) or 0.0)
    projection_years = int(payload.get("projectionYears", 5))
    mode = str(payload.get("mode", "operating_drivers"))
    terminal_method = str(payload.get("terminalMethod", "gordon_growth"))

    scenario_inputs = payload.get("scenarios") or {}
    if "base" not in scenario_inputs:
        raise ValuationValidationError("DCF scenarios must include at least a 'base' scenario.")

    scenarios_out: Dict[str, Dict[str, Any]] = {}
    for sc_name in ("bear", "base", "bull"):
        sc = scenario_inputs.get(sc_name)
        if not sc:
            continue
        scenarios_out[sc_name] = _evaluate_dcf_single(
            shares_outstanding=shares,
            net_debt=net_debt,
            minority_interest=minority_interest,
            preferred_stock=preferred_stock,
            associates_value=associates_value,
            projection_years=projection_years,
            wacc=float(sc["wacc"]),
            terminal_method=terminal_method,
            terminal_growth=sc.get("terminalGrowth"),
            exit_ev_ebitda=sc.get("exitEvEbitda"),
            mode=mode,
            base_revenue=payload.get("baseRevenue"),
            revenue_growth_rates=sc.get("revenueGrowthRates"),
            ebitda_margin=sc.get("ebitdaMargin"),
            da_pct_revenue=float(sc.get("daPctRevenue", payload.get("daPctRevenue", 0.0)) or 0.0),
            tax_rate=float(sc.get("taxRate", payload.get("taxRate", 0.22)) or 0.22),
            capex_pct_revenue=float(sc.get("capexPctRevenue", payload.get("capexPctRevenue", 0.0)) or 0.0),
            nwc_pct_delta_rev=float(sc.get("nwcPctDeltaRev", payload.get("nwcPctDeltaRev", 0.0)) or 0.0),
            base_fcf=payload.get("baseFcf"),
            fcf_growth_rates=sc.get("fcfGrowthRates"),
            current_price=current_price,
            probability_weight=sc.get("probabilityWeight"),
        )

    base_sc = scenario_inputs["base"]
    base_wacc = float(base_sc["wacc"])
    wacc_steps = [base_wacc + d for d in (-0.010, -0.005, 0.0, 0.005, 0.010)]

    if terminal_method == "gordon_growth":
        base_g = float(base_sc["terminalGrowth"])
        col_values = [base_g + d for d in (-0.010, -0.005, 0.0, 0.005, 0.010)]
        col_label = "Terminal Growth"
    else:
        base_mult = float(base_sc["exitEvEbitda"])
        col_values = [base_mult + d for d in (-2.0, -1.0, 0.0, 1.0, 2.0)]
        col_label = "Exit EV/EBITDA (x)"

    cells: List[List[Optional[float]]] = []
    for r_wacc in wacc_steps:
        row_cells: List[Optional[float]] = []
        for c_val in col_values:
            try:
                res = _evaluate_dcf_single(
                    shares_outstanding=shares,
                    net_debt=net_debt,
                    minority_interest=minority_interest,
                    preferred_stock=preferred_stock,
                    associates_value=associates_value,
                    projection_years=projection_years,
                    wacc=r_wacc,
                    terminal_method=terminal_method,
                    terminal_growth=c_val if terminal_method == "gordon_growth" else None,
                    exit_ev_ebitda=c_val if terminal_method == "exit_multiple" else None,
                    mode=mode,
                    base_revenue=payload.get("baseRevenue"),
                    revenue_growth_rates=base_sc.get("revenueGrowthRates"),
                    ebitda_margin=base_sc.get("ebitdaMargin"),
                    da_pct_revenue=float(base_sc.get("daPctRevenue", payload.get("daPctRevenue", 0.0)) or 0.0),
                    tax_rate=float(base_sc.get("taxRate", payload.get("taxRate", 0.22)) or 0.22),
                    capex_pct_revenue=float(base_sc.get("capexPctRevenue", payload.get("capexPctRevenue", 0.0)) or 0.0),
                    nwc_pct_delta_rev=float(base_sc.get("nwcPctDeltaRev", payload.get("nwcPctDeltaRev", 0.0)) or 0.0),
                    base_fcf=payload.get("baseFcf"),
                    fcf_growth_rates=base_sc.get("fcfGrowthRates"),
                    current_price=current_price,
                )
                row_cells.append(res["fairValuePerShare"])
            except ValuationValidationError:
                row_cells.append(None)
        cells.append(row_cells)

    return {
        "methodCode": "DCF",
        "formulaVersion": FORMULA_VERSION,
        "scenarios": scenarios_out,
        "baseFairValuePerShare": scenarios_out["base"]["fairValuePerShare"],
        "bearFairValuePerShare": scenarios_out.get("bear", {}).get("fairValuePerShare"),
        "bullFairValuePerShare": scenarios_out.get("bull", {}).get("fairValuePerShare"),
        "probabilityWeightedFairValue": _weighted_fair_value(scenarios_out),
        "sensitivityMatrix": {
            "rowLabel": "WACC",
            "colLabel": col_label,
            "rowValues": wacc_steps,
            "colValues": col_values,
            "cells": cells,
        },
        "warnings": [],
    }


# ============================================================================
# 2. TRADING COMPARABLES (EV/EBITDA, EV/EBIT, P/E, P/B, P/S)
# ============================================================================

def _evaluate_comps_single(
    *,
    method_code: str,
    shares_outstanding: float,
    metric_value: float,
    target_multiple: float,
    net_debt: float,
    minority_interest: float,
    preferred_stock: float,
    associates_value: float,
    current_price: Optional[float],
    probability_weight: Optional[float] = None,
) -> Dict[str, Any]:
    _require_positive(shares_outstanding, "sharesOutstanding")
    _require_positive(metric_value, "metricValue")
    _require_positive(target_multiple, "targetMultiple")

    if method_code in ("EV_EBITDA", "EV_EBIT"):
        enterprise_value = metric_value * target_multiple
        equity_value = enterprise_value - net_debt - minority_interest - preferred_stock + associates_value
    elif method_code in ("PE", "PB", "PS"):
        enterprise_value = None
        equity_value = metric_value * target_multiple
    else:
        raise ValuationValidationError(f"Unsupported comparables method: {method_code}")

    fv = equity_value / shares_outstanding
    return {
        "enterpriseValue": enterprise_value,
        "equityValue": equity_value,
        "fairValuePerShare": fv,
        "upsideDownsidePct": _compute_upside(fv, current_price),
        "probabilityWeight": probability_weight,
    }


def run_comps_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    method_code = str(payload.get("methodCode", "EV_EBITDA")).upper()
    shares = _require_positive(payload.get("sharesOutstanding"), "sharesOutstanding")
    base_metric = _require_positive(payload.get("metricValue"), "metricValue")
    current_price = payload.get("currentPrice")
    net_debt = float(payload.get("netDebt", 0.0) or 0.0)
    minority_interest = float(payload.get("minorityInterest", 0.0) or 0.0)
    preferred_stock = float(payload.get("preferredStock", 0.0) or 0.0)
    associates_value = float(payload.get("associatesValue", 0.0) or 0.0)

    scenario_inputs = payload.get("scenarios") or {}
    if "base" not in scenario_inputs:
        raise ValuationValidationError("Comparables scenarios must include 'base'.")

    scenarios_out: Dict[str, Dict[str, Any]] = {}
    for sc_name in ("bear", "base", "bull"):
        sc = scenario_inputs.get(sc_name)
        if not sc:
            continue
        sc_metric = float(sc.get("metricValue", base_metric))
        scenarios_out[sc_name] = _evaluate_comps_single(
            method_code=method_code,
            shares_outstanding=shares,
            metric_value=sc_metric,
            target_multiple=float(sc["targetMultiple"]),
            net_debt=net_debt,
            minority_interest=minority_interest,
            preferred_stock=preferred_stock,
            associates_value=associates_value,
            current_price=current_price,
            probability_weight=sc.get("probabilityWeight"),
        )

    base_mult = float(scenario_inputs["base"]["targetMultiple"])
    mult_factors = [0.80, 0.90, 1.00, 1.10, 1.20]
    metric_factors = [0.85, 0.925, 1.00, 1.075, 1.15]
    row_values = [base_mult * f for f in mult_factors]
    col_values = [base_metric * f for f in metric_factors]

    cells: List[List[Optional[float]]] = []
    for r_mult in row_values:
        row: List[Optional[float]] = []
        for c_metric in col_values:
            res = _evaluate_comps_single(
                method_code=method_code,
                shares_outstanding=shares,
                metric_value=c_metric,
                target_multiple=r_mult,
                net_debt=net_debt,
                minority_interest=minority_interest,
                preferred_stock=preferred_stock,
                associates_value=associates_value,
                current_price=current_price,
            )
            row.append(res["fairValuePerShare"])
        cells.append(row)

    return {
        "methodCode": method_code,
        "formulaVersion": FORMULA_VERSION,
        "scenarios": scenarios_out,
        "baseFairValuePerShare": scenarios_out["base"]["fairValuePerShare"],
        "bearFairValuePerShare": scenarios_out.get("bear", {}).get("fairValuePerShare"),
        "bullFairValuePerShare": scenarios_out.get("bull", {}).get("fairValuePerShare"),
        "probabilityWeightedFairValue": _weighted_fair_value(scenarios_out),
        "sensitivityMatrix": {
            "rowLabel": f"Target {method_code.replace('_', '/')} (x)",
            "colLabel": "Subject Metric Value",
            "rowValues": row_values,
            "colValues": col_values,
            "cells": cells,
        },
        "warnings": [],
    }


# ============================================================================
# 3. EXCESS RETURN / JUSTIFIED P/B (BANKS & MULTIFINANCE)
# ============================================================================

def _evaluate_excess_return_single(
    *,
    shares_outstanding: float,
    book_value_per_share: float,
    sustainable_roe: float,
    cost_of_equity: float,
    terminal_growth: float,
    current_price: Optional[float],
    probability_weight: Optional[float] = None,
) -> Dict[str, Any]:
    _require_positive(shares_outstanding, "sharesOutstanding")
    _require_positive(book_value_per_share, "bookValuePerShare")
    _require_positive(cost_of_equity, "costOfEquity")
    if cost_of_equity <= terminal_growth + MIN_TERMINAL_SPREAD:
        raise ValuationValidationError(
            f"Cost of Equity ({cost_of_equity:.4f}) must exceed terminal growth ({terminal_growth:.4f}) by at least {MIN_TERMINAL_SPREAD:.3f}."
        )
    justified_pb = (sustainable_roe - terminal_growth) / (cost_of_equity - terminal_growth)
    fair_value_per_share = justified_pb * book_value_per_share
    equity_value = fair_value_per_share * shares_outstanding
    return {
        "justifiedPb": justified_pb,
        "enterpriseValue": None,
        "equityValue": equity_value,
        "fairValuePerShare": fair_value_per_share,
        "upsideDownsidePct": _compute_upside(fair_value_per_share, current_price),
        "probabilityWeight": probability_weight,
    }


def run_excess_return_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    shares = _require_positive(payload.get("sharesOutstanding"), "sharesOutstanding")
    bvps = _require_positive(payload.get("bookValuePerShare"), "bookValuePerShare")
    current_price = payload.get("currentPrice")

    scenario_inputs = payload.get("scenarios") or {}
    if "base" not in scenario_inputs:
        raise ValuationValidationError("Excess Return scenarios must include 'base'.")

    scenarios_out: Dict[str, Dict[str, Any]] = {}
    for sc_name in ("bear", "base", "bull"):
        sc = scenario_inputs.get(sc_name)
        if not sc:
            continue
        scenarios_out[sc_name] = _evaluate_excess_return_single(
            shares_outstanding=shares,
            book_value_per_share=float(sc.get("bookValuePerShare", bvps)),
            sustainable_roe=float(sc["sustainableRoe"]),
            cost_of_equity=float(sc["costOfEquity"]),
            terminal_growth=float(sc["terminalGrowth"]),
            current_price=current_price,
            probability_weight=sc.get("probabilityWeight"),
        )

    base_sc = scenario_inputs["base"]
    base_roe = float(base_sc["sustainableRoe"])
    base_coe = float(base_sc["costOfEquity"])
    base_g = float(base_sc["terminalGrowth"])

    roe_steps = [base_roe + d for d in (-0.02, -0.01, 0.0, 0.01, 0.02)]
    coe_steps = [base_coe + d for d in (-0.01, -0.005, 0.0, 0.005, 0.01)]

    cells: List[List[Optional[float]]] = []
    for r_roe in roe_steps:
        row: List[Optional[float]] = []
        for c_coe in coe_steps:
            try:
                res = _evaluate_excess_return_single(
                    shares_outstanding=shares,
                    book_value_per_share=bvps,
                    sustainable_roe=r_roe,
                    cost_of_equity=c_coe,
                    terminal_growth=base_g,
                    current_price=current_price,
                )
                row.append(res["fairValuePerShare"])
            except ValuationValidationError:
                row.append(None)
        cells.append(row)

    return {
        "methodCode": "EXCESS_RETURN",
        "formulaVersion": FORMULA_VERSION,
        "scenarios": scenarios_out,
        "baseFairValuePerShare": scenarios_out["base"]["fairValuePerShare"],
        "bearFairValuePerShare": scenarios_out.get("bear", {}).get("fairValuePerShare"),
        "bullFairValuePerShare": scenarios_out.get("bull", {}).get("fairValuePerShare"),
        "probabilityWeightedFairValue": _weighted_fair_value(scenarios_out),
        "sensitivityMatrix": {
            "rowLabel": "Sustainable ROE",
            "colLabel": "Cost of Equity",
            "rowValues": roe_steps,
            "colValues": coe_steps,
            "cells": cells,
        },
        "warnings": [],
    }


# ============================================================================
# 4. SUM-OF-THE-PARTS (SOTP) & NET ASSET VALUE (NAV / RNAV)
# ============================================================================

def _evaluate_sotp_single(
    *,
    shares_outstanding: float,
    segments: Sequence[Dict[str, Any]],
    holding_net_debt: float,
    minority_interest: float,
    conglomerate_discount_pct: float,
    segment_value_multiplier: float,
    current_price: Optional[float],
    probability_weight: Optional[float] = None,
) -> Dict[str, Any]:
    _require_positive(shares_outstanding, "sharesOutstanding")
    if not segments:
        raise ValuationValidationError("At least one segment or asset leg is required for SOTP / NAV.")
    if conglomerate_discount_pct < 0.0 or conglomerate_discount_pct > 0.80:
        raise ValuationValidationError("conglomerateDiscountPct must be between 0.0 and 0.80.")

    gross_attributable_ev = 0.0
    segment_breakdown: List[Dict[str, Any]] = []
    for seg in segments:
        base_val = float(seg["metricOrAssetValue"])
        mult = float(seg.get("multipleOrFactor", 1.0))
        ownership = float(seg.get("ownershipPct", 1.0))
        if ownership <= 0 or ownership > 1.0:
            raise ValuationValidationError(f"Segment '{seg.get('name')}' ownershipPct must be in (0, 1].")
        seg_val = base_val * mult * ownership * segment_value_multiplier
        gross_attributable_ev += seg_val
        segment_breakdown.append({"name": seg["name"], "attributableValue": seg_val})

    pre_discount_equity = gross_attributable_ev - holding_net_debt - minority_interest
    equity_value = pre_discount_equity * (1.0 - conglomerate_discount_pct)
    fair_value_per_share = equity_value / shares_outstanding

    return {
        "grossAttributableValue": gross_attributable_ev,
        "preDiscountEquityValue": pre_discount_equity,
        "enterpriseValue": gross_attributable_ev,
        "equityValue": equity_value,
        "fairValuePerShare": fair_value_per_share,
        "upsideDownsidePct": _compute_upside(fair_value_per_share, current_price),
        "probabilityWeight": probability_weight,
        "segmentBreakdown": segment_breakdown,
    }


def run_sotp_nav_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    method_code = str(payload.get("methodCode", "SOTP")).upper()
    if method_code not in ("SOTP", "NAV"):
        raise ValuationValidationError("methodCode must be SOTP or NAV.")

    shares = _require_positive(payload.get("sharesOutstanding"), "sharesOutstanding")
    segments = payload.get("segments") or []
    holding_net_debt = float(payload.get("holdingNetDebt", 0.0) or 0.0)
    minority_interest = float(payload.get("minorityInterest", 0.0) or 0.0)
    current_price = payload.get("currentPrice")

    scenario_inputs = payload.get("scenarios") or {}
    if "base" not in scenario_inputs:
        raise ValuationValidationError("SOTP / NAV scenarios must include 'base'.")

    scenarios_out: Dict[str, Dict[str, Any]] = {}
    for sc_name in ("bear", "base", "bull"):
        sc = scenario_inputs.get(sc_name)
        if not sc:
            continue
        scenarios_out[sc_name] = _evaluate_sotp_single(
            shares_outstanding=shares,
            segments=segments,
            holding_net_debt=holding_net_debt,
            minority_interest=minority_interest,
            conglomerate_discount_pct=float(sc["conglomerateDiscountPct"]),
            segment_value_multiplier=float(sc.get("segmentValueMultiplier", 1.0)),
            current_price=current_price,
            probability_weight=sc.get("probabilityWeight"),
        )

    base_sc = scenario_inputs["base"]
    base_disc = float(base_sc["conglomerateDiscountPct"])
    disc_steps = [max(0.0, min(0.80, base_disc + d)) for d in (-0.10, -0.05, 0.0, 0.05, 0.10)]
    seg_scale_steps = [0.85, 0.925, 1.00, 1.075, 1.15]

    cells: List[List[Optional[float]]] = []
    for r_disc in disc_steps:
        row: List[Optional[float]] = []
        for c_scale in seg_scale_steps:
            res = _evaluate_sotp_single(
                shares_outstanding=shares,
                segments=segments,
                holding_net_debt=holding_net_debt,
                minority_interest=minority_interest,
                conglomerate_discount_pct=r_disc,
                segment_value_multiplier=c_scale,
                current_price=current_price,
            )
            row.append(res["fairValuePerShare"])
        cells.append(row)

    return {
        "methodCode": method_code,
        "formulaVersion": FORMULA_VERSION,
        "scenarios": scenarios_out,
        "baseFairValuePerShare": scenarios_out["base"]["fairValuePerShare"],
        "bearFairValuePerShare": scenarios_out.get("bear", {}).get("fairValuePerShare"),
        "bullFairValuePerShare": scenarios_out.get("bull", {}).get("fairValuePerShare"),
        "probabilityWeightedFairValue": _weighted_fair_value(scenarios_out),
        "sensitivityMatrix": {
            "rowLabel": "Conglomerate / RNAV Discount",
            "colLabel": "Segment Value Scaling",
            "rowValues": disc_steps,
            "colValues": seg_scale_steps,
            "cells": cells,
        },
        "warnings": [],
    }


# ============================================================================
# 5. DIVIDEND DISCOUNT MODEL (DDM — GORDON & TWO-STAGE)
# ============================================================================

def _evaluate_ddm_single(
    *,
    shares_outstanding: float,
    dps0: float,
    cost_of_equity: float,
    terminal_growth: float,
    stage1_years: int,
    stage1_growth: Optional[float],
    current_price: Optional[float],
    probability_weight: Optional[float] = None,
) -> Dict[str, Any]:
    _require_positive(shares_outstanding, "sharesOutstanding")
    _require_positive(dps0, "dps0")
    _require_positive(cost_of_equity, "costOfEquity")
    if cost_of_equity <= terminal_growth + MIN_TERMINAL_SPREAD:
        raise ValuationValidationError(
            f"Cost of Equity ({cost_of_equity:.4f}) must exceed terminal growth ({terminal_growth:.4f}) by at least {MIN_TERMINAL_SPREAD:.3f}."
        )

    if stage1_years <= 0:
        dps1 = dps0 * (1.0 + terminal_growth)
        fair_value_per_share = dps1 / (cost_of_equity - terminal_growth)
    else:
        g1 = float(stage1_growth if stage1_growth is not None else terminal_growth)
        pv_divs = 0.0
        dps = dps0
        for yr in range(1, stage1_years + 1):
            dps = dps * (1.0 + g1)
            pv_divs += dps / ((1.0 + cost_of_equity) ** yr)
        terminal_dps = dps * (1.0 + terminal_growth)
        terminal_val = terminal_dps / (cost_of_equity - terminal_growth)
        pv_terminal = terminal_val / ((1.0 + cost_of_equity) ** stage1_years)
        fair_value_per_share = pv_divs + pv_terminal

    return {
        "enterpriseValue": None,
        "equityValue": fair_value_per_share * shares_outstanding,
        "fairValuePerShare": fair_value_per_share,
        "upsideDownsidePct": _compute_upside(fair_value_per_share, current_price),
        "probabilityWeight": probability_weight,
    }


def run_ddm_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    shares = _require_positive(payload.get("sharesOutstanding"), "sharesOutstanding")
    dps0 = _require_positive(payload.get("dps0"), "dps0")
    stage1_years = int(payload.get("stage1Years", 0) or 0)
    current_price = payload.get("currentPrice")

    scenario_inputs = payload.get("scenarios") or {}
    if "base" not in scenario_inputs:
        raise ValuationValidationError("DDM scenarios must include 'base'.")

    scenarios_out: Dict[str, Dict[str, Any]] = {}
    for sc_name in ("bear", "base", "bull"):
        sc = scenario_inputs.get(sc_name)
        if not sc:
            continue
        scenarios_out[sc_name] = _evaluate_ddm_single(
            shares_outstanding=shares,
            dps0=float(sc.get("dps0", dps0)),
            cost_of_equity=float(sc["costOfEquity"]),
            terminal_growth=float(sc["terminalGrowth"]),
            stage1_years=stage1_years,
            stage1_growth=sc.get("stage1Growth"),
            current_price=current_price,
            probability_weight=sc.get("probabilityWeight"),
        )

    base_sc = scenario_inputs["base"]
    base_coe = float(base_sc["costOfEquity"])
    base_g = float(base_sc["terminalGrowth"])
    coe_steps = [base_coe + d for d in (-0.01, -0.005, 0.0, 0.005, 0.01)]
    g_steps = [base_g + d for d in (-0.01, -0.005, 0.0, 0.005, 0.01)]

    cells: List[List[Optional[float]]] = []
    for r_coe in coe_steps:
        row: List[Optional[float]] = []
        for c_g in g_steps:
            try:
                res = _evaluate_ddm_single(
                    shares_outstanding=shares,
                    dps0=dps0,
                    cost_of_equity=r_coe,
                    terminal_growth=c_g,
                    stage1_years=stage1_years,
                    stage1_growth=base_sc.get("stage1Growth"),
                    current_price=current_price,
                )
                row.append(res["fairValuePerShare"])
            except ValuationValidationError:
                row.append(None)
        cells.append(row)

    return {
        "methodCode": "DDM",
        "formulaVersion": FORMULA_VERSION,
        "scenarios": scenarios_out,
        "baseFairValuePerShare": scenarios_out["base"]["fairValuePerShare"],
        "bearFairValuePerShare": scenarios_out.get("bear", {}).get("fairValuePerShare"),
        "bullFairValuePerShare": scenarios_out.get("bull", {}).get("fairValuePerShare"),
        "probabilityWeightedFairValue": _weighted_fair_value(scenarios_out),
        "sensitivityMatrix": {
            "rowLabel": "Cost of Equity",
            "colLabel": "Terminal Dividend Growth",
            "rowValues": coe_steps,
            "colValues": g_steps,
            "cells": cells,
        },
        "warnings": [],
    }


def run_valuation(payload: Dict[str, Any]) -> Dict[str, Any]:
    method = str(payload.get("methodCode", "")).upper()
    if method == "DCF":
        return run_dcf_valuation(payload)
    if method in ("EV_EBITDA", "EV_EBIT", "PE", "PB", "PS"):
        return run_comps_valuation(payload)
    if method == "EXCESS_RETURN":
        return run_excess_return_valuation(payload)
    if method in ("SOTP", "NAV"):
        return run_sotp_nav_valuation(payload)
    if method == "DDM":
        return run_ddm_valuation(payload)
    raise ValuationValidationError(f"Unknown valuation methodCode: '{method}'.")
