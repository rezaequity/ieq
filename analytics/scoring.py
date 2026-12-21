"""
Explainable 9-Pillar Stock Picker & Scoring Engine (Formula Engine v1.0.0)
Indonesia Equity Intelligence — Phase 6

Authoritative Python reference matching `lib/scoring-engine.ts` on identical golden test vectors.

Core Institutional Invariants:
1. Strict Non-Overlapping Pillars: Validates each metric maps to at most ONE pillar per template.
2. Cohort Isolation: Only issuers passing hard filters AND meeting the eligibility gate enter
   normalization cohorts (sparse issuers never distort peer percentiles).
3. Strict Null Handling: Missing metrics are NEVER coerced to 0; missing market_cap fails
   strict `minMarketCapIdrBn` filters; missing metrics inside an eligible pillar re-normalize
   remaining weights inside that pillar.
4. Winsorization Guard: Linear interpolated P5-P95 winsorization is applied ONLY when
   cohort size n >= 10; for 2 <= n < 10 exact min-max scaling is used without clipping ties.
5. Direction from Metric Dictionary: `is_higher_better` (0 or 1) is supplied from
   `metric_dictionary` rather than hardcoded ad-hoc dictionaries.
6. Five Ranking Lenses: best_overall, best_growth, best_value, best_quality, best_risk_adjusted.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

FORMULA_VERSION = "v1.0.0"

PILLAR_ORDER = [
    "business_quality",
    "growth",
    "profitability",
    "financial_strength",
    "cash_flow_quality",
    "valuation",
    "industry_positioning",
    "catalysts",
    "risk_assessment",
]

BANK_SUPPRESSED_METRICS = {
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


class ScoringValidationError(ValueError):
    """Raised when scoring templates or weights violate methodological invariants."""


def validate_non_overlapping_pillars(pillars: Sequence[Dict[str, Any]]) -> None:
    seen: Dict[str, str] = {}
    total_weight = 0.0
    for p in pillars:
        code = str(p["pillarCode"])
        w = float(p["weightPct"])
        if w < 0 or w > 100:
            raise ScoringValidationError(f"Pillar '{code}' weight must be between 0 and 100.")
        total_weight += w
        for m in p.get("metrics", []):
            mc = str(m).upper()
            if mc in seen:
                raise ScoringValidationError(
                    f"Metric '{mc}' overlaps between pillars '{seen[mc]}' and '{code}'. Each metric must map to exactly one pillar."
                )
            seen[mc] = code
    if abs(total_weight - 100.0) > 0.05:
        raise ScoringValidationError(f"Pillar weights must sum to 100% (got {total_weight:.2f}%).")


def linear_percentile(sorted_values: Sequence[float], p: float) -> float:
    n = len(sorted_values)
    if n == 0:
        raise ValueError("Cannot compute percentile of empty sequence.")
    if n == 1:
        return float(sorted_values[0])
    idx = (n - 1) * p
    lo = math.floor(idx)
    hi = math.ceil(idx)
    frac = idx - lo
    return float(sorted_values[lo]) * (1.0 - frac) + float(sorted_values[hi]) * frac


def _median(values: Sequence[float]) -> Optional[float]:
    if not values:
        return None
    s = sorted(values)
    mid = len(s) // 2
    if len(s) % 2 == 0:
        return (s[mid - 1] + s[mid]) / 2.0
    return float(s[mid])


def normalize_metric_group(
    values_by_id: Dict[str, float],
    is_higher_better: int,
) -> Tuple[Dict[str, float], bool, Optional[float]]:
    """
    Normalizes a single metric across eligible cohort members to [0, 100].
    Returns (scores_by_id, winsorized_applied, peer_median).
    """
    n = len(values_by_id)
    if n == 0:
        return {}, False, None
    sorted_vals = sorted(values_by_id.values())
    med = _median(sorted_vals)
    if n == 1:
        only_id = next(iter(values_by_id.keys()))
        return {only_id: 50.0}, False, med

    if n >= 10:
        low = linear_percentile(sorted_vals, 0.05)
        high = linear_percentile(sorted_vals, 0.95)
        winsorized = True
    else:
        low = sorted_vals[0]
        high = sorted_vals[-1]
        winsorized = False

    scores: Dict[str, float] = {}
    span = high - low
    for cid, raw in values_by_id.items():
        if span <= 1e-12:
            scores[cid] = 50.0
            continue
        clamped = min(max(raw, low), high)
        scaled = ((clamped - low) / span) * 100.0
        scores[cid] = (100.0 - scaled) if is_higher_better == 0 else scaled
    return scores, winsorized, med


def _weighted_avg(pairs: Sequence[Tuple[Optional[float], float]]) -> Optional[float]:
    num = 0.0
    den = 0.0
    for val, w in pairs:
        if val is not None and w > 0:
            num += val * w
            den += w
    if den <= 0:
        return None
    return num / den


def run_scoring_engine(
    *,
    candidates: Sequence[Dict[str, Any]],
    pillars: Sequence[Dict[str, Any]],
    metric_directions: Dict[str, int],
    filters: Optional[Dict[str, Any]] = None,
    min_completeness_pct: float = 60.0,
    lens: str = "best_overall",
    peer_relative: bool = True,
) -> Dict[str, Any]:
    validate_non_overlapping_pillars(pillars)
    f = filters or {}

    sector_filter = set(f.get("sectorCodes") or [])
    sub_filter = set(f.get("subIndustryCodes") or [])
    arch_filter = set(f.get("archetypes") or [])
    status_filter = set(f.get("classificationStatuses") or [])
    conf_filter = set(f.get("confidenceLevels") or [])
    exclude_pending = bool(f.get("excludePending", False))
    min_mcap = f.get("minMarketCapIdrBn")

    # 1. Hard Filters (strict: NULL market_cap fails when minMarketCapIdrBn is set)
    filtered_candidates: List[Dict[str, Any]] = []
    filtered_out_count = 0
    for c in candidates:
        if sector_filter and c.get("sectorCode") not in sector_filter:
            filtered_out_count += 1
            continue
        if sub_filter and c.get("subIndustryCode") not in sub_filter:
            filtered_out_count += 1
            continue
        if arch_filter and c.get("accountingArchetype") not in arch_filter:
            filtered_out_count += 1
            continue
        if status_filter and c.get("classificationStatus") not in status_filter:
            filtered_out_count += 1
            continue
        if conf_filter and c.get("confidenceLevel") not in conf_filter:
            filtered_out_count += 1
            continue
        if exclude_pending and c.get("classificationStatus") == "pending":
            filtered_out_count += 1
            continue
        if min_mcap is not None:
            mc = c.get("marketCapIdrBn")
            if mc is None or float(mc) < float(min_mcap):
                filtered_out_count += 1
                continue
        filtered_candidates.append(c)

    # 2. Eligibility Gate (BEFORE normalization -> Cohort Isolation)
    eligible: List[Dict[str, Any]] = []
    ineligible: List[Dict[str, Any]] = []
    coverage_by_id: Dict[str, float] = {}
    valid_metrics_by_id: Dict[str, Dict[str, float]] = {}

    total_template_weight = sum(float(p["weightPct"]) for p in pillars)

    for c in filtered_candidates:
        cid = str(c["companyId"])
        archetype = str(c.get("accountingArchetype") or "non_financial")
        raw_metrics: Dict[str, Optional[float]] = c.get("metrics") or {}

        usable: Dict[str, float] = {}
        for k, v in raw_metrics.items():
            ku = str(k).upper()
            if archetype == "bank" and ku in BANK_SUPPRESSED_METRICS:
                continue
            if v is not None and not math.isnan(float(v)) and math.isfinite(float(v)):
                usable[ku] = float(v)
        valid_metrics_by_id[cid] = usable

        pillar_cov: Dict[str, float] = {}
        weighted_cov_sum = 0.0
        for p in pillars:
            pcode = str(p["pillarCode"])
            m_list = [str(m).upper() for m in p.get("metrics", [])]
            if not m_list:
                pillar_cov[pcode] = 0.0
                continue
            avail = sum(1 for m in m_list if m in usable)
            cov = avail / len(m_list)
            pillar_cov[pcode] = cov
            weighted_cov_sum += float(p["weightPct"]) * cov

        overall_cov_pct = (weighted_cov_sum / total_template_weight) * 100.0 if total_template_weight > 0 else 0.0
        coverage_by_id[cid] = overall_cov_pct

        reasons: List[str] = []
        if c.get("classificationStatus") == "excluded":
            reasons.append("Classification status is excluded")
        if overall_cov_pct < min_completeness_pct - 1e-9:
            reasons.append(f"Coverage {overall_cov_pct:.1f}% < {min_completeness_pct:.0f}% minimum")
        if "valuation" in pillar_cov and pillar_cov["valuation"] < 0.50 - 1e-9:
            reasons.append(f"Valuation pillar {pillar_cov['valuation']*100:.0f}% < 50% required")
        if "profitability" in pillar_cov and pillar_cov["profitability"] < 0.50 - 1e-9:
            reasons.append(f"Profitability pillar {pillar_cov['profitability']*100:.0f}% < 50% required")

        if reasons:
            ineligible.append(
                {
                    "companyId": cid,
                    "primaryTicker": c["primaryTicker"],
                    "officialName": c["officialName"],
                    "sectorCode": c.get("sectorCode"),
                    "sectorName": c.get("sectorName"),
                    "accountingArchetype": archetype,
                    "classificationStatus": c.get("classificationStatus"),
                    "confidenceLevel": c.get("confidenceLevel"),
                    "isEligible": False,
                    "eligibilityReason": "; ".join(reasons),
                    "dataCoveragePct": round(overall_cov_pct, 2),
                    "overallScore": None,
                    "growthScore": None,
                    "valueScore": None,
                    "qualityScore": None,
                    "riskAdjustedScore": None,
                    "activeLensScore": None,
                    "overallRank": None,
                    "pillarScores": {},
                    "metricContributions": [],
                    "strengths": [],
                    "weaknesses": reasons[:3],
                    "cohortSize": 0,
                    "normalizationScope": "ineligible",
                }
            )
        else:
            eligible.append(c)

    # 3. Peer-Relative Normalization strictly over Eligible Cohort
    distinct_sectors = {c.get("sectorCode") for c in eligible if c.get("sectorCode")}
    use_sector_groups = peer_relative and len(distinct_sectors) > 1

    group_members: Dict[str, List[str]] = {}
    scope_by_id: Dict[str, str] = {}
    if use_sector_groups:
        sector_buckets: Dict[str, List[str]] = {}
        for c in eligible:
            key = str(c.get("sectorCode") or c.get("accountingArchetype") or "other")
            sector_buckets.setdefault(key, []).append(str(c["companyId"]))

        all_eligible_ids = [str(c["companyId"]) for c in eligible]
        for key, ids in sector_buckets.items():
            if len(ids) >= 5:
                group_members[f"sector:{key}"] = ids
                for cid in ids:
                    scope_by_id[cid] = "sector_peer_group"
            else:
                group_members["overall_fallback"] = all_eligible_ids
                for cid in ids:
                    scope_by_id[cid] = "overall_cohort_fallback"
    else:
        all_eligible_ids = [str(c["companyId"]) for c in eligible]
        if all_eligible_ids:
            group_members["overall"] = all_eligible_ids
            for cid in all_eligible_ids:
                scope_by_id[cid] = "eligible_cohort"

    all_template_metrics = [str(m).upper() for p in pillars for m in p.get("metrics", [])]
    norm_scores: Dict[str, Dict[str, float]] = {str(c["companyId"]): {} for c in eligible}
    peer_medians: Dict[str, Dict[str, Optional[float]]] = {str(c["companyId"]): {} for c in eligible}
    winsorized_flags: Dict[str, Dict[str, bool]] = {str(c["companyId"]): {} for c in eligible}
    cohort_size_by_id: Dict[str, int] = {}

    for gkey, gids in group_members.items():
        for mcode in all_template_metrics:
            vals = {cid: valid_metrics_by_id[cid][mcode] for cid in gids if mcode in valid_metrics_by_id[cid]}
            direction = int(metric_directions.get(mcode, 1))
            sc_map, wins, med = normalize_metric_group(vals, direction)
            for cid in gids:
                # Avoid overwriting a true sector_peer_group score if this id also appears in overall_fallback
                if gkey == "overall_fallback" and scope_by_id.get(cid) == "sector_peer_group":
                    continue
                cohort_size_by_id[cid] = len(gids)
                if cid in sc_map:
                    norm_scores[cid][mcode] = sc_map[cid]
                    peer_medians[cid][mcode] = med
                    winsorized_flags[cid][mcode] = wins

    # 4. Pillar Scores, 5 Lenses, Strengths & Weaknesses
    scored_eligible: List[Dict[str, Any]] = []
    for c in eligible:
        cid = str(c["companyId"])
        p_scores: Dict[str, Dict[str, Any]] = {}
        contributions: List[Dict[str, Any]] = []
        p_numeric: Dict[str, Optional[float]] = {}

        for p in pillars:
            pcode = str(p["pillarCode"])
            weight_pct = float(p["weightPct"])
            m_list = [str(m).upper() for m in p.get("metrics", [])]
            avail_scores: List[float] = []
            missing_codes: List[str] = []

            for mcode in m_list:
                raw_val = valid_metrics_by_id[cid].get(mcode)
                sc_val = norm_scores[cid].get(mcode)
                direction = int(metric_directions.get(mcode, 1))
                if sc_val is not None:
                    avail_scores.append(sc_val)
                else:
                    missing_codes.append(mcode)

                contributions.append(
                    {
                        "pillarCode": pcode,
                        "metricCode": mcode,
                        "rawValue": raw_val,
                        "peerMedian": peer_medians[cid].get(mcode),
                        "normalizedScore": round(sc_val, 2) if sc_val is not None else None,
                        "direction": "lower_better" if direction == 0 else "higher_better",
                        "winsorized": winsorized_flags[cid].get(mcode, False),
                    }
                )

            p_val = (sum(avail_scores) / len(avail_scores)) if avail_scores else None
            p_numeric[pcode] = p_val
            reweight_note = (
                f"Re-weighted across {len(avail_scores)}/{len(m_list)} metrics (missing: {', '.join(missing_codes)})"
                if missing_codes and avail_scores
                else ("No available metrics in pillar" if not avail_scores else None)
            )
            p_scores[pcode] = {
                "score": round(p_val, 2) if p_val is not None else None,
                "weightPct": weight_pct,
                "availableMetrics": len(avail_scores),
                "totalMetrics": len(m_list),
                "reweightedNote": reweight_note,
            }

        overall_score = _weighted_avg([(p_numeric[str(p["pillarCode"])], float(p["weightPct"])) for p in pillars])
        growth_score = _weighted_avg(
            [
                (p_numeric.get("growth"), 50.0),
                (p_numeric.get("business_quality"), 30.0),
                (p_numeric.get("catalysts"), 20.0),
            ]
        )
        value_score = _weighted_avg(
            [
                (p_numeric.get("valuation"), 65.0),
                (p_numeric.get("cash_flow_quality"), 35.0),
            ]
        )
        quality_score = _weighted_avg(
            [
                (p_numeric.get("business_quality"), 30.0),
                (p_numeric.get("profitability"), 30.0),
                (p_numeric.get("financial_strength"), 20.0),
                (p_numeric.get("cash_flow_quality"), 20.0),
            ]
        )
        risk_adj_score = _weighted_avg(
            [
                (overall_score, 70.0),
                (p_numeric.get("financial_strength"), 15.0),
                (p_numeric.get("risk_assessment"), 15.0),
            ]
        )

        lens_map = {
            "best_overall": overall_score,
            "best_growth": growth_score,
            "best_value": value_score,
            "best_quality": quality_score,
            "best_risk_adjusted": risk_adj_score,
        }
        active_score = lens_map.get(lens, overall_score)

        # Strengths & Weaknesses from pillar scores
        ranked_pillars = sorted(
            [(pc, sc) for pc, sc in p_numeric.items() if sc is not None],
            key=lambda x: x[1],
            reverse=True,
        )
        strengths = [
            f"{pc.replace('_', ' ').title()} ({sc:.1f}/100)"
            for pc, sc in ranked_pillars[:3]
            if sc >= 60.0
        ]
        weaknesses = [
            f"{pc.replace('_', ' ').title()} ({sc:.1f}/100)"
            for pc, sc in reversed(ranked_pillars[-3:])
            if sc <= 45.0
        ]

        scored_eligible.append(
            {
                "companyId": cid,
                "primaryTicker": c["primaryTicker"],
                "officialName": c["officialName"],
                "sectorCode": c.get("sectorCode"),
                "sectorName": c.get("sectorName"),
                "accountingArchetype": str(c.get("accountingArchetype") or "non_financial"),
                "classificationStatus": c.get("classificationStatus"),
                "confidenceLevel": c.get("confidenceLevel"),
                "isEligible": True,
                "eligibilityReason": None,
                "dataCoveragePct": round(coverage_by_id[cid], 2),
                "overallScore": round(overall_score, 2) if overall_score is not None else None,
                "growthScore": round(growth_score, 2) if growth_score is not None else None,
                "valueScore": round(value_score, 2) if value_score is not None else None,
                "qualityScore": round(quality_score, 2) if quality_score is not None else None,
                "riskAdjustedScore": round(risk_adj_score, 2) if risk_adj_score is not None else None,
                "activeLensScore": round(active_score, 2) if active_score is not None else None,
                "overallRank": None,
                "pillarScores": p_scores,
                "metricContributions": contributions,
                "strengths": strengths,
                "weaknesses": weaknesses,
                "cohortSize": cohort_size_by_id.get(cid, len(eligible)),
                "normalizationScope": scope_by_id.get(cid, "eligible_cohort"),
            }
        )

    scored_eligible.sort(
        key=lambda row: (
            -(row["activeLensScore"] if row["activeLensScore"] is not None else -1.0),
            -(row["overallScore"] if row["overallScore"] is not None else -1.0),
            row["primaryTicker"],
        )
    )
    for idx, row in enumerate(scored_eligible, start=1):
        row["overallRank"] = idx

    ineligible.sort(key=lambda row: (-row["dataCoveragePct"], row["primaryTicker"]))

    return {
        "formulaVersion": FORMULA_VERSION,
        "lens": lens,
        "cohortCount": len(filtered_candidates),
        "filteredOutCount": filtered_out_count,
        "eligibleCount": len(scored_eligible),
        "ineligibleCount": len(ineligible),
        "winsorizationActive": len(scored_eligible) >= 10,
        "eligible": scored_eligible,
        "ineligible": ineligible,
    }
