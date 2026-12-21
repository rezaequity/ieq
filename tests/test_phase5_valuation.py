"""
Phase 5 Golden Tests — Multi-Method Valuation Engine (Python authoritative parity)

Validates:
1. FCFF DCF (Operating Driver Build & Direct Positive FCF Build) with NCI-inclusive EV->Equity bridge
2. Strict mathematical guards (shares_outstanding <= 0, WACC <= g + 50bps, negative base FCF compounding)
3. True Bear / Base / Bull recalculation (distinct parameters, non-uniform ratios)
4. 2D sensitivity matrix monotonicity and center-cell identity with Base Case
5. Trading Comparables (EV/EBITDA with NCI bridge vs P/E equity multiple)
6. Banking Excess Return / Justified P/B model
7. Sum-of-the-Parts (SOTP) / NAV with ownership %, holding net debt, minority interest & HoldCo discount
8. Dividend Discount Model (DDM — Gordon Growth & Two-Stage)
"""

import os
import sys
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from analytics.valuation import (
    FORMULA_VERSION,
    ValuationValidationError,
    run_valuation,
)


class TestPhase5ValuationEngine(unittest.TestCase):
    def test_01_dcf_operating_drivers_and_sensitivity_monotonicity(self):
        payload = {
            "methodCode": "DCF",
            "sharesOutstanding": 1000.0,
            "currentPrice": 5000.0,
            "netDebt": 500000.0,
            "minorityInterest": 200000.0,
            "projectionYears": 5,
            "mode": "operating_drivers",
            "terminalMethod": "gordon_growth",
            "baseRevenue": 2000000.0,
            "daPctRevenue": 0.04,
            "taxRate": 0.22,
            "capexPctRevenue": 0.06,
            "nwcPctDeltaRev": 0.02,
            "scenarios": {
                "bear": {
                    "wacc": 0.115,
                    "terminalGrowth": 0.025,
                    "revenueGrowthRates": [0.04],
                    "ebitdaMargin": 0.24,
                    "probabilityWeight": 0.25,
                },
                "base": {
                    "wacc": 0.10,
                    "terminalGrowth": 0.03,
                    "revenueGrowthRates": [0.08],
                    "ebitdaMargin": 0.28,
                    "probabilityWeight": 0.50,
                },
                "bull": {
                    "wacc": 0.09,
                    "terminalGrowth": 0.035,
                    "revenueGrowthRates": [0.12],
                    "ebitdaMargin": 0.32,
                    "probabilityWeight": 0.25,
                },
            },
        }
        res = run_valuation(payload)
        self.assertEqual(res["formulaVersion"], FORMULA_VERSION)
        bear_fv = res["bearFairValuePerShare"]
        base_fv = res["baseFairValuePerShare"]
        bull_fv = res["bullFairValuePerShare"]
        self.assertLess(bear_fv, base_fv)
        self.assertLess(base_fv, bull_fv)

        # Verify true recalculation: bear/base and bull/base are NOT symmetric fixed multipliers
        self.assertNotAlmostEqual((base_fv - bear_fv) / base_fv, (bull_fv - base_fv) / base_fv, places=2)

        # Center cell [2][2] of 5x5 sensitivity matrix equals Base Case Fair Value exactly
        matrix = res["sensitivityMatrix"]
        self.assertEqual(len(matrix["cells"]), 5)
        self.assertEqual(len(matrix["cells"][0]), 5)
        self.assertAlmostEqual(matrix["cells"][2][2], base_fv, places=6)

        # Monotonicity: Higher WACC -> Lower FV; Higher Terminal g -> Higher FV
        for r in range(4):
            self.assertGreater(matrix["cells"][r][2], matrix["cells"][r + 1][2])
        for c in range(4):
            self.assertLess(matrix["cells"][2][c], matrix["cells"][2][c + 1])

    def test_02_dcf_strict_guards(self):
        # Guard 1: sharesOutstanding <= 0
        with self.assertRaises(ValuationValidationError):
            run_valuation(
                {
                    "methodCode": "DCF",
                    "sharesOutstanding": 0,
                    "mode": "direct_fcf",
                    "baseFcf": 1000.0,
                    "scenarios": {"base": {"wacc": 0.10, "terminalGrowth": 0.03, "fcfGrowthRates": [0.05]}},
                }
            )

        # Guard 2: Negative base FCF in direct_fcf mode cannot be compounded
        with self.assertRaises(ValuationValidationError):
            run_valuation(
                {
                    "methodCode": "DCF",
                    "sharesOutstanding": 100.0,
                    "mode": "direct_fcf",
                    "baseFcf": -500.0,
                    "scenarios": {"base": {"wacc": 0.10, "terminalGrowth": 0.03, "fcfGrowthRates": [0.05]}},
                }
            )

        # Guard 3: WACC <= terminalGrowth + 50 bps
        with self.assertRaises(ValuationValidationError):
            run_valuation(
                {
                    "methodCode": "DCF",
                    "sharesOutstanding": 100.0,
                    "mode": "direct_fcf",
                    "baseFcf": 1000.0,
                    "scenarios": {"base": {"wacc": 0.052, "terminalGrowth": 0.05, "fcfGrowthRates": [0.05]}},
                }
            )

    def test_03_excess_return_justified_pb_golden_vector(self):
        # Golden vector: BVPS = 2000, ROE = 20%, CoE = 11%, g = 5%
        # Justified P/B = (0.20 - 0.05) / (0.11 - 0.05) = 0.15 / 0.06 = 2.50x
        # Fair Value / Share = 2.50 * 2000 = 5000.00
        res = run_valuation(
            {
                "methodCode": "EXCESS_RETURN",
                "sharesOutstanding": 10000.0,
                "bookValuePerShare": 2000.0,
                "currentPrice": 4000.0,
                "scenarios": {
                    "bear": {"sustainableRoe": 0.17, "costOfEquity": 0.12, "terminalGrowth": 0.04, "probabilityWeight": 0.25},
                    "base": {"sustainableRoe": 0.20, "costOfEquity": 0.11, "terminalGrowth": 0.05, "probabilityWeight": 0.50},
                    "bull": {"sustainableRoe": 0.23, "costOfEquity": 0.10, "terminalGrowth": 0.055, "probabilityWeight": 0.25},
                },
            }
        )
        self.assertAlmostEqual(res["scenarios"]["base"]["justifiedPb"], 2.50, places=6)
        self.assertAlmostEqual(res["baseFairValuePerShare"], 5000.0, places=4)
        self.assertAlmostEqual(res["scenarios"]["base"]["upsideDownsidePct"], 0.25, places=6)
        self.assertAlmostEqual(res["sensitivityMatrix"]["cells"][2][2], 5000.0, places=4)

    def test_04_comps_ev_ebitda_with_nci_bridge(self):
        # EBITDA = 10,000, Multiple = 8.0x -> EV = 80,000
        # Net Debt = 12,000, NCI = 8,000 -> Equity = 60,000
        # Shares = 10 -> FV/Share = 6,000.0
        res = run_valuation(
            {
                "methodCode": "EV_EBITDA",
                "sharesOutstanding": 10.0,
                "metricValue": 10000.0,
                "netDebt": 12000.0,
                "minorityInterest": 8000.0,
                "currentPrice": 5000.0,
                "scenarios": {
                    "bear": {"targetMultiple": 6.5, "probabilityWeight": 0.25},
                    "base": {"targetMultiple": 8.0, "probabilityWeight": 0.50},
                    "bull": {"targetMultiple": 9.5, "probabilityWeight": 0.25},
                },
            }
        )
        self.assertAlmostEqual(res["scenarios"]["base"]["enterpriseValue"], 80000.0, places=4)
        self.assertAlmostEqual(res["scenarios"]["base"]["equityValue"], 60000.0, places=4)
        self.assertAlmostEqual(res["baseFairValuePerShare"], 6000.0, places=4)
        self.assertAlmostEqual(res["scenarios"]["base"]["upsideDownsidePct"], 0.20, places=6)

    def test_05_sotp_conglomerate_discount_and_ownership(self):
        # Seg 1: 50,000 * 1.0 * 100% = 50,000
        # Seg 2: 30,000 * 1.0 * 60%  = 18,000
        # Gross Attributable = 68,000; HoldCo Net Debt = 8,000 -> Pre-Discount = 60,000
        # Base Discount 20% -> Equity = 48,000; Shares = 12 -> FV/Share = 4,000.0
        res = run_valuation(
            {
                "methodCode": "SOTP",
                "sharesOutstanding": 12.0,
                "holdingNetDebt": 8000.0,
                "minorityInterest": 0.0,
                "segments": [
                    {"name": "Auto", "metricOrAssetValue": 50000.0, "multipleOrFactor": 1.0, "ownershipPct": 1.0},
                    {"name": "Heavy Equipment", "metricOrAssetValue": 30000.0, "multipleOrFactor": 1.0, "ownershipPct": 0.6},
                ],
                "scenarios": {
                    "bear": {"conglomerateDiscountPct": 0.30, "segmentValueMultiplier": 0.90, "probabilityWeight": 0.25},
                    "base": {"conglomerateDiscountPct": 0.20, "segmentValueMultiplier": 1.00, "probabilityWeight": 0.50},
                    "bull": {"conglomerateDiscountPct": 0.10, "segmentValueMultiplier": 1.10, "probabilityWeight": 0.25},
                },
            }
        )
        self.assertAlmostEqual(res["baseFairValuePerShare"], 4000.0, places=4)
        self.assertLess(res["bearFairValuePerShare"], res["baseFairValuePerShare"])
        self.assertGreater(res["bullFairValuePerShare"], res["baseFairValuePerShare"])

    def test_06_ddm_gordon_and_two_stage(self):
        # Gordon: DPS0 = 200, g = 5%, CoE = 10% -> DPS1 = 210 / 0.05 = 4,200.0
        res_gordon = run_valuation(
            {
                "methodCode": "DDM",
                "sharesOutstanding": 100.0,
                "dps0": 200.0,
                "stage1Years": 0,
                "scenarios": {
                    "base": {"costOfEquity": 0.10, "terminalGrowth": 0.05, "probabilityWeight": 1.0}
                },
            }
        )
        self.assertAlmostEqual(res_gordon["baseFairValuePerShare"], 4200.0, places=4)

        # Two-stage (3 years at 10%, then 5% perpetual, CoE 11%)
        res_two_stage = run_valuation(
            {
                "methodCode": "DDM",
                "sharesOutstanding": 100.0,
                "dps0": 200.0,
                "stage1Years": 3,
                "scenarios": {
                    "base": {"costOfEquity": 0.11, "terminalGrowth": 0.05, "stage1Growth": 0.10, "probabilityWeight": 1.0}
                },
            }
        )
        # D1=220, D2=242, D3=266.2; PV(D1..D3) = 589.253973
        # TV3 = (266.2*1.05)/(0.11-0.05) = 4658.5; PV(TV3) = 4658.5/1.11^3 = 3406.255050 -> Total = 3995.509023
        self.assertAlmostEqual(res_two_stage["baseFairValuePerShare"], 3995.509023, places=4)


if __name__ == "__main__":
    unittest.main()
