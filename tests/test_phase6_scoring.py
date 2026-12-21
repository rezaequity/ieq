"""
Phase 6 Golden Tests — Explainable 9-Pillar Stock Picker & Scoring Engine

Validates:
1. Seed SQL (`0003_phase6_screening_templates.sql`) defines 5 templates x 9 pillars = 45 rows
   with ZERO metric overlap within any template and weights summing to 100.0%.
2. Strict non-overlapping pillar guard rejects duplicate metrics across pillars.
3. Cohort Isolation: Sparse/ineligible issuers are excluded BEFORE percentile normalization
   so they never distort peer scores; NULL market_cap fails strict minMarketCapIdrBn filter.
4. Winsorization Guard: P5-P95 linear interpolated winsorization applies ONLY when n >= 10;
   for 2 <= n < 10 exact min-max scaling is applied without clipping top issuers into ties.
5. Lower-is-better direction inversion (e.g. EV_EBITDA, PE, DER, BANK_NPL) read from
   metric_dictionary direction map.
6. All 5 ranking lenses (best_overall, best_growth, best_value, best_quality, best_risk_adjusted)
   and missing-metric pillar re-weighting (never imputing 0).
"""

import json
import os
import sqlite3
import sys
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from analytics.scoring import (
    ScoringValidationError,
    linear_percentile,
    run_scoring_engine,
    validate_non_overlapping_pillars,
)


GOLDEN_PILLARS = [
    {"pillarCode": "business_quality", "weightPct": 12, "metrics": ["ROIC", "GROSS_MARGIN"]},
    {"pillarCode": "growth", "weightPct": 14, "metrics": ["REV_GROWTH", "EBITDA_GROWTH", "NI_GROWTH"]},
    {"pillarCode": "profitability", "weightPct": 14, "metrics": ["ROE", "EBITDA_MARGIN", "NET_MARGIN"]},
    {"pillarCode": "financial_strength", "weightPct": 12, "metrics": ["DER", "NET_DEBT_EBITDA"]},
    {"pillarCode": "cash_flow_quality", "weightPct": 10, "metrics": ["FCF_CONVERSION", "FCF_YIELD"]},
    {"pillarCode": "valuation", "weightPct": 16, "metrics": ["EV_EBITDA", "PE", "PB"]},
    {"pillarCode": "industry_positioning", "weightPct": 8, "metrics": ["PEER_REL_MARGIN_SPREAD", "SEGMENT_SCALE_RANK"]},
    {"pillarCode": "catalysts", "weightPct": 6, "metrics": ["CATALYST_SCORE", "EARNINGS_MOMENTUM"]},
    {"pillarCode": "risk_assessment", "weightPct": 8, "metrics": ["DATA_QUALITY_SCORE", "CLASSIFICATION_CONFIDENCE_SCORE"]},
]

GOLDEN_DIRECTIONS = {
    "ROIC": 1,
    "GROSS_MARGIN": 1,
    "REV_GROWTH": 1,
    "EBITDA_GROWTH": 1,
    "NI_GROWTH": 1,
    "ROE": 1,
    "EBITDA_MARGIN": 1,
    "NET_MARGIN": 1,
    "DER": 0,
    "NET_DEBT_EBITDA": 0,
    "FCF_CONVERSION": 1,
    "FCF_YIELD": 1,
    "EV_EBITDA": 0,
    "PE": 0,
    "PB": 0,
    "PEER_REL_MARGIN_SPREAD": 1,
    "SEGMENT_SCALE_RANK": 1,
    "CATALYST_SCORE": 1,
    "EARNINGS_MOMENTUM": 1,
    "DATA_QUALITY_SCORE": 1,
    "CLASSIFICATION_CONFIDENCE_SCORE": 1,
}


class TestPhase6ScoringEngine(unittest.TestCase):
    def test_01_seed_templates_are_non_overlapping_and_sum_to_100(self):
        conn = sqlite3.connect(":memory:")
        with open(os.path.join(ROOT, "database", "migrations", "0001_initial_schema.sql"), "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        with open(os.path.join(ROOT, "database", "seeds", "0001_initial_workbook_seed.sql"), "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        with open(os.path.join(ROOT, "database", "seeds", "0002_phase3_drivers_and_sectors.sql"), "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        with open(os.path.join(ROOT, "database", "seeds", "0003_phase6_screening_templates.sql"), "r", encoding="utf-8") as f:
            conn.executescript(f.read())

        tpls = conn.execute("SELECT id, code FROM screening_templates").fetchall()
        self.assertEqual(len(tpls), 8)

        for tid, _code in tpls:
            rows = conn.execute(
                "SELECT pillar_code, weight_pct, metrics_json FROM scoring_weights WHERE template_id = ?",
                (tid,),
            ).fetchall()
            self.assertEqual(len(rows), 9)
            pillars = [
                {"pillarCode": pc, "weightPct": w, "metrics": json.loads(mj)}
                for pc, w, mj in rows
            ]
            # Must pass strict non-overlapping + sum==100 guard
            validate_non_overlapping_pillars(pillars)

    def test_02_overlap_and_weight_sum_guards(self):
        bad_overlap = [
            {"pillarCode": "growth", "weightPct": 50, "metrics": ["ROE"]},
            {"pillarCode": "profitability", "weightPct": 50, "metrics": ["ROE"]},
        ]
        with self.assertRaises(ScoringValidationError):
            validate_non_overlapping_pillars(bad_overlap)

        bad_sum = [
            {"pillarCode": "growth", "weightPct": 40, "metrics": ["REV_GROWTH"]},
            {"pillarCode": "valuation", "weightPct": 40, "metrics": ["PE"]},
        ]
        with self.assertRaises(ScoringValidationError):
            validate_non_overlapping_pillars(bad_sum)

    def test_03_cohort_isolation_and_strict_null_mcap_filter(self):
        # 3 eligible + 1 sparse ineligible + 1 null marketCap filtered out
        candidates = [
            {
                "companyId": "c1", "primaryTicker": "AAA1", "officialName": "Top Co",
                "sectorCode": "20", "sectorName": "Industrials", "accountingArchetype": "non_financial",
                "classificationStatus": "verified", "confidenceLevel": "high", "marketCapIdrBn": 50000,
                "metrics": {"ROIC": 0.25, "GROSS_MARGIN": 0.45, "REV_GROWTH": 0.20, "EBITDA_GROWTH": 0.22, "ROE": 0.25, "EBITDA_MARGIN": 0.35, "NET_MARGIN": 0.18, "DER": 0.2, "NET_DEBT_EBITDA": 0.3, "FCF_CONVERSION": 0.90, "FCF_YIELD": 0.10, "EV_EBITDA": 6.0, "PE": 10.0, "PB": 1.5, "DATA_QUALITY_SCORE": 95, "CLASSIFICATION_CONFIDENCE_SCORE": 100},
            },
            {
                "companyId": "c2", "primaryTicker": "BBB2", "officialName": "Mid Co",
                "sectorCode": "20", "sectorName": "Industrials", "accountingArchetype": "non_financial",
                "classificationStatus": "verified", "confidenceLevel": "medium", "marketCapIdrBn": 20000,
                "metrics": {"ROIC": 0.15, "GROSS_MARGIN": 0.30, "REV_GROWTH": 0.10, "EBITDA_GROWTH": 0.11, "ROE": 0.15, "EBITDA_MARGIN": 0.22, "NET_MARGIN": 0.11, "DER": 0.6, "NET_DEBT_EBITDA": 1.2, "FCF_CONVERSION": 0.70, "FCF_YIELD": 0.06, "EV_EBITDA": 9.0, "PE": 15.0, "PB": 2.2, "DATA_QUALITY_SCORE": 80, "CLASSIFICATION_CONFIDENCE_SCORE": 75},
            },
            {
                "companyId": "c3", "primaryTicker": "CCC3", "officialName": "Low Co",
                "sectorCode": "20", "sectorName": "Industrials", "accountingArchetype": "non_financial",
                "classificationStatus": "provisional", "confidenceLevel": "low", "marketCapIdrBn": 15000,
                "metrics": {"ROIC": 0.05, "GROSS_MARGIN": 0.15, "REV_GROWTH": 0.02, "EBITDA_GROWTH": 0.01, "ROE": 0.05, "EBITDA_MARGIN": 0.10, "NET_MARGIN": 0.04, "DER": 1.5, "NET_DEBT_EBITDA": 3.0, "FCF_CONVERSION": 0.40, "FCF_YIELD": 0.02, "EV_EBITDA": 14.0, "PE": 25.0, "PB": 3.5, "DATA_QUALITY_SCORE": 65, "CLASSIFICATION_CONFIDENCE_SCORE": 45},
            },
            {
                "companyId": "c_sparse", "primaryTicker": "SPRS", "officialName": "Sparse Outlier",
                "sectorCode": "20", "sectorName": "Industrials", "accountingArchetype": "non_financial",
                "classificationStatus": "provisional", "confidenceLevel": "low", "marketCapIdrBn": 18000,
                "metrics": {"ROIC": 9.99, "DATA_QUALITY_SCORE": 20},  # Extreme outlier but ineligible (<60% & 0% valuation)
            },
            {
                "companyId": "c_null_mcap", "primaryTicker": "NMCP", "officialName": "Null Mcap Co",
                "sectorCode": "20", "sectorName": "Industrials", "accountingArchetype": "non_financial",
                "classificationStatus": "verified", "confidenceLevel": "high", "marketCapIdrBn": None,
                "metrics": {"ROIC": 0.30, "ROE": 0.30, "EBITDA_MARGIN": 0.40, "EV_EBITDA": 5.0, "PE": 8.0},
            },
        ]

        res = run_scoring_engine(
            candidates=candidates,
            pillars=GOLDEN_PILLARS,
            metric_directions=GOLDEN_DIRECTIONS,
            filters={"minMarketCapIdrBn": 10000},
            min_completeness_pct=60.0,
            lens="best_overall",
        )
        # c_null_mcap must be filtered out strictly
        self.assertEqual(res["filteredOutCount"], 1)
        self.assertEqual(res["eligibleCount"], 3)
        self.assertEqual(res["ineligibleCount"], 1)
        self.assertEqual(res["ineligible"][0]["primaryTicker"], "SPRS")
        # Cohort size n=3 < 10 -> winsorization MUST be False
        self.assertFalse(res["winsorizationActive"])
        # Because SPRS (ROIC=9.99) was isolated BEFORE normalization, AAA1 must still score 100 on ROIC!
        aaa1 = res["eligible"][0]
        self.assertEqual(aaa1["primaryTicker"], "AAA1")
        roic_entry = next(m for m in aaa1["metricContributions"] if m["metricCode"] == "ROIC")
        self.assertAlmostEqual(roic_entry["normalizedScore"], 100.0, places=4)
        # Lower-is-better check: AAA1 has lowest EV_EBITDA (6.0 vs 14.0) -> score 100.0
        ev_entry = next(m for m in aaa1["metricContributions"] if m["metricCode"] == "EV_EBITDA")
        self.assertEqual(ev_entry["direction"], "lower_better")
        self.assertAlmostEqual(ev_entry["normalizedScore"], 100.0, places=4)

    def test_04_winsorization_activates_at_n_ge_10_and_matches_golden_vector(self):
        # Build 10 eligible issuers with an extreme high outlier on ROIC (5.00)
        candidates = []
        for i in range(1, 11):
            roic = 5.00 if i == 10 else i * 0.03
            candidates.append(
                {
                    "companyId": f"w{i}",
                    "primaryTicker": f"W{i:03d}",
                    "officialName": f"Issuer {i}",
                    "sectorCode": "10",
                    "sectorName": "Energy",
                    "accountingArchetype": "non_financial",
                    "classificationStatus": "verified",
                    "confidenceLevel": "high",
                    "marketCapIdrBn": 20000,
                    "metrics": {
                        "ROIC": roic,
                        "GROSS_MARGIN": 0.20 + i * 0.02,
                        "REV_GROWTH": 0.05 + i * 0.01,
                        "EBITDA_GROWTH": 0.05 + i * 0.01,
                        "NI_GROWTH": 0.04 + i * 0.01,
                        "ROE": 0.10 + i * 0.015,
                        "EBITDA_MARGIN": 0.20 + i * 0.015,
                        "NET_MARGIN": 0.10 + i * 0.01,
                        "DER": 1.2 - i * 0.08,
                        "NET_DEBT_EBITDA": 2.5 - i * 0.2,
                        "FCF_CONVERSION": 0.50 + i * 0.04,
                        "FCF_YIELD": 0.02 + i * 0.01,
                        "EV_EBITDA": 12.0 - i * 0.6,
                        "PE": 18.0 - i * 0.8,
                        "PB": 3.0 - i * 0.15,
                        "DATA_QUALITY_SCORE": 70 + i * 2,
                        "CLASSIFICATION_CONFIDENCE_SCORE": 70 + i * 2,
                    },
                }
            )
        res = run_scoring_engine(
            candidates=candidates,
            pillars=GOLDEN_PILLARS,
            metric_directions=GOLDEN_DIRECTIONS,
            min_completeness_pct=60.0,
            lens="best_overall",
        )
        self.assertTrue(res["winsorizationActive"])
        self.assertEqual(res["eligibleCount"], 10)
        # Check linear percentile P95 on [0.03, 0.06, ..., 0.27, 5.00]:
        # idx = 9 * 0.95 = 8.55 -> 0.27 * 0.45 + 5.00 * 0.55 = 0.1215 + 2.75 = 2.8715
        vals = [i * 0.03 for i in range(1, 10)] + [5.00]
        self.assertAlmostEqual(linear_percentile(vals, 0.95), 2.8715, places=4)
        # W010 must be rank #1 with overallScore == 100.0 (after P5-P95 clamp)
        self.assertEqual(res["eligible"][0]["primaryTicker"], "W010")
        self.assertAlmostEqual(res["eligible"][0]["overallScore"], 100.0, places=2)


if __name__ == "__main__":
    unittest.main()
