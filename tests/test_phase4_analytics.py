"""
Phase 4 Institutional Analytics & Financial Ingestion Verification Suite.

Tests strictly in isolated temporary SQLite databases (zero production DB pollution):
- USD/IDR FX normalization (prevents ~16,000x IDX multiple distortion)
- Missing FX rate strict NULL guard
- Banking archetype metric suppression vs. ROE/ROA/PE/PB accuracy
- Contiguous vs. non-contiguous TTM aggregation
- NCI-inclusive Balance Sheet reconciliation (fixes legacy conglomerate false positive)
- Versioned metrics, rejected-row exclusion, restatement priority, segment reconciliation,
  and materialized `company_latest_snapshots` refresh
- Zero fabricated rows in official CSV templates
"""

from __future__ import annotations

import importlib.util
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from analytics.compute_ratios import recompute_all_company_ratios
from analytics.formulas import (
    aggregate_ttm,
    compute_period_ratios,
    validate_balance_sheet,
)

MIGRATION_SQL = PROJECT_ROOT / "database" / "migrations" / "0001_initial_schema.sql"
PHASE3_SEED_SQL = PROJECT_ROOT / "database" / "seeds" / "0002_phase3_drivers_and_sectors.sql"
WORKBOOK_PATH = PROJECT_ROOT / "data" / "input" / "Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx"
TEMPLATES_DIR = PROJECT_ROOT / "data" / "templates"


def _load_mod(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


wb_importer = _load_mod("import_workbook", PROJECT_ROOT / "data-pipeline" / "import_workbook.py")
fin_importer = _load_mod("import_financials", PROJECT_ROOT / "data-pipeline" / "import_financials.py")


class Phase4FormulaUnitTests(unittest.TestCase):
    def test_usd_miner_fx_normalization_and_nci_ev(self) -> None:
        # Synthetic USD-reporting IDX coal/metals issuer (values in USD_MN)
        curr = {
            "REVENUE": 2000.0,
            "GROSS_PROFIT": 950.0,
            "EBITDA": 800.0,
            "EBIT": 680.0,
            "NET_INCOME_PARENT": 500.0,
            "NET_INCOME_TOTAL": 540.0,
            "CASH": 700.0,
            "TOTAL_DEBT": 300.0,
            "TOTAL_ASSETS": 3100.0,
            "TOTAL_LIABILITIES": 1000.0,
            "EQUITY_PARENT": 2000.0,
            "NCI": 100.0,
            "CFO": 720.0,
            "CAPEX": 120.0,
        }
        prior = {
            "REVENUE": 1600.0,
            "EBITDA": 640.0,
            "NET_INCOME_PARENT": 400.0,
            "EQUITY_PARENT": 1800.0,
            "TOTAL_ASSETS": 2900.0,
            "TOTAL_DEBT": 350.0,
            "CASH": 550.0,
            "NCI": 100.0,
        }

        ratios = compute_period_ratios(
            curr,
            prior,
            archetype="mining_energy",
            reporting_currency="USD",
            unit_scale="USD_MN",
            market_cap_idr_bn=100_000.0,
            fx_flow_to_idr=16_000.0,
            fx_stock_to_idr=16_200.0,
        )

        # Native growth & margins
        self.assertAlmostEqual(ratios["REV_GROWTH"].value, 25.0, places=4)
        self.assertAlmostEqual(ratios["EBITDA_MARGIN"].value, 40.0, places=4)
        self.assertAlmostEqual(ratios["ROE"].value, (500.0 / 1900.0) * 100.0, places=4)
        self.assertEqual(ratios["ROE"].balance_basis, "average_balance")

        # FX-normalized EV/EBITDA including NCI:
        # NetDebt = -400 USD mn = -6,480 IDR bn; NCI = 100 USD mn = 1,620 IDR bn
        # EV = 100,000 - 6,480 + 1,620 = 95,140 IDR bn; EBITDA = 12,800 IDR bn
        self.assertAlmostEqual(ratios["EV_EBITDA"].value, 95_140.0 / 12_800.0, places=4)
        self.assertAlmostEqual(ratios["PE"].value, 100_000.0 / 8_000.0, places=4)
        self.assertAlmostEqual(ratios["PB"].value, 100_000.0 / 32_400.0, places=4)
        self.assertAlmostEqual(ratios["FCF_YIELD"].value, (600.0 * 0.001 * 16_000.0 / 100_000.0) * 100.0, places=4)
        self.assertEqual(ratios["NET_DEBT_EBITDA"].calc_note, "net_cash")

    def test_missing_fx_rate_returns_none_never_corrupts_multiples(self) -> None:
        curr = {"REVENUE": 1000.0, "EBITDA": 400.0, "NET_INCOME_PARENT": 250.0, "EQUITY_PARENT": 1200.0, "CASH": 200.0, "TOTAL_DEBT": 100.0}
        ratios = compute_period_ratios(
            curr,
            archetype="mining_energy",
            reporting_currency="USD",
            unit_scale="USD_MN",
            market_cap_idr_bn=50_000.0,
            fx_flow_to_idr=None,
            fx_stock_to_idr=None,
        )
        self.assertIsNone(ratios["PE"].value)
        self.assertIn("MISSING_FX_RATE", ratios["PE"].calc_note or "")
        self.assertIsNone(ratios["PB"].value)
        self.assertIsNone(ratios["EV_EBITDA"].value)

    def test_bank_archetype_suppresses_non_financial_ratios(self) -> None:
        bank_curr = {
            "REVENUE": 100_000_000.0,
            "NET_INCOME_PARENT": 50_000_000.0,
            "NET_INCOME_TOTAL": 50_500_000.0,
            "TOTAL_ASSETS": 1_400_000_000.0,
            "EQUITY_PARENT": 250_000_000.0,
            "TOTAL_DEBT": 80_000_000.0,
            "CASH": 120_000_000.0,
        }
        ratios = compute_period_ratios(
            bank_curr,
            archetype="bank",
            reporting_currency="IDR",
            unit_scale="IDR_MN",
            market_cap_idr_bn=1_200_000.0,
        )
        for suppressed in ("GROSS_MARGIN", "EBITDA_MARGIN", "ROIC", "DER", "NET_DEBT_EBITDA", "FCF", "FCF_YIELD", "EV_EBITDA"):
            self.assertIsNone(ratios[suppressed].value)
            self.assertEqual(ratios[suppressed].calc_note, "SUPPRESSED_FOR_BANK_ARCHETYPE")

        self.assertAlmostEqual(ratios["ROE"].value, 20.0, places=4)
        self.assertEqual(ratios["ROE"].balance_basis, "ending_balance")
        self.assertAlmostEqual(ratios["PE"].value, 24.0, places=4)
        self.assertAlmostEqual(ratios["PB"].value, 4.8, places=4)

    def test_ttm_requires_contiguous_quarters(self) -> None:
        good = [
            {"fiscal_year": 2025, "fiscal_quarter": 2, "metrics": {"REVENUE": 100.0, "CASH": 10.0}},
            {"fiscal_year": 2025, "fiscal_quarter": 3, "metrics": {"REVENUE": 110.0, "CASH": 12.0}},
            {"fiscal_year": 2025, "fiscal_quarter": 4, "metrics": {"REVENUE": 120.0, "CASH": 14.0}},
            {"fiscal_year": 2026, "fiscal_quarter": 1, "metrics": {"REVENUE": 130.0, "CASH": 18.0}},
        ]
        agg, err = aggregate_ttm(good)
        self.assertIsNone(err)
        assert agg is not None
        self.assertAlmostEqual(agg["REVENUE"], 460.0)
        self.assertAlmostEqual(agg["CASH"], 18.0)

        gapped = [good[0], good[2], good[3], {"fiscal_year": 2025, "fiscal_quarter": 1, "metrics": {"REVENUE": 95.0}}]
        agg_bad, err_bad = aggregate_ttm(gapped)
        self.assertIsNone(agg_bad)
        self.assertEqual(err_bad, "NON_CONTIGUOUS_QUARTERS_FOR_TTM")

    def test_balance_sheet_validation_includes_nci(self) -> None:
        ok, diff, msg = validate_balance_sheet(
            {"TOTAL_ASSETS": 100_000.0, "TOTAL_LIABILITIES": 50_000.0, "EQUITY_PARENT": 35_000.0, "NCI": 15_000.0}
        )
        self.assertTrue(ok)
        self.assertEqual(msg, "OK")
        self.assertAlmostEqual(diff, 0.0, places=4)

        bad, _, bad_msg = validate_balance_sheet(
            {"TOTAL_ASSETS": 100_000.0, "TOTAL_LIABILITIES": 50_000.0, "EQUITY_PARENT": 35_000.0, "NCI": 5_000.0}
        )
        self.assertFalse(bad)
        self.assertTrue(bad_msg.startswith("BS_IMBALANCE:"))


class Phase4PipelineIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "test_phase4.db"
        self.conn = sqlite3.connect(self.db_path)
        wb_importer.init_database(self.conn, MIGRATION_SQL)
        wb_importer.seed_baseline_reference(self.conn)
        wb_importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        self.conn.executescript(PHASE3_SEED_SQL.read_text(encoding="utf-8"))

    def tearDown(self) -> None:
        self.conn.close()
        self.tmpdir.cleanup()

    def test_official_templates_contain_zero_fabricated_rows(self) -> None:
        r_fx = fin_importer.import_fx_rates_csv(self.conn, TEMPLATES_DIR / "fx_rates_template.csv")
        r_fin = fin_importer.import_financial_metrics_csv(self.conn, TEMPLATES_DIR / "financial_statements_template.csv")
        r_seg = fin_importer.import_segment_financials_csv(self.conn, TEMPLATES_DIR / "segment_financials_template.csv")
        self.assertEqual(r_fx["fx_upserted"], 0)
        self.assertEqual(r_fin["metrics_upserted"], 0)
        self.assertEqual(r_seg["segments_upserted"], 0)

    def test_end_to_end_csv_import_versioning_and_snapshot_materialization(self) -> None:
        fx_csv = Path(self.tmpdir.name) / "fx.csv"
        fx_csv.write_text(
            "\n".join(
                [
                    "base_currency,quote_currency,rate_date,rate_type,rate_value,source_id",
                    "USD,IDR,2025-12-31,spot_close,16000,S001",
                    "USD,IDR,2025-12-31,period_avg_annual,15800,S001",
                ]
            ),
            encoding="utf-8",
        )
        fin_csv = Path(self.tmpdir.name) / "fin.csv"
        fin_csv.write_text(
            "\n".join(
                [
                    "ticker,reporting_frequency,fiscal_year,fiscal_quarter,period_start,period_end,currency_code,unit_scale,is_audited,is_restated,metric_code,value,unit,data_type,version_no,verification_status,publication_date,source_id",
                    # Version 1 vs Version 2 override + rejected version 3 ignored
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,REVENUE,1800,USD_MN,reported,1,verified,2026-03-01,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,REVENUE,2000,USD_MN,reported,2,verified,2026-03-10,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,REVENUE,9999,USD_MN,reported,3,rejected,2026-03-11,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,EBITDA,800,USD_MN,reported,1,verified,2026-03-10,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,NET_INCOME_PARENT,500,USD_MN,reported,1,verified,2026-03-10,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,EQUITY_PARENT,2000,USD_MN,reported,1,verified,2026-03-10,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,CASH,500,USD_MN,reported,1,verified,2026-03-10,S008",
                    "ADRO,annual,2025,,2025-01-01,2025-12-31,USD,USD_MN,1,0,TOTAL_DEBT,200,USD_MN,reported,1,verified,2026-03-10,S008",
                ]
            ),
            encoding="utf-8",
        )
        seg_csv = Path(self.tmpdir.name) / "seg.csv"
        seg_csv.write_text(
            "\n".join(
                [
                    "ticker,reporting_frequency,fiscal_year,fiscal_quarter,period_end,segment_code,segment_name,mapped_sub_industry_code,revenue,operating_profit,assets,currency_code,unit,data_type,verification_status,source_id",
                    "ADRO,annual,2025,,2025-12-31,COAL,Thermal Coal,10102050,1500,550,2200,USD,USD_MN,reported,verified,S008",
                    "ADRO,annual,2025,,2025-12-31,MIN,Minerals & Services,15104020,500,150,900,USD,USD_MN,reported,verified,S008",
                ]
            ),
            encoding="utf-8",
        )

        # Add market cap for ADRO (IDR 79,000 bn)
        self.conn.execute(
            "INSERT INTO market_capitalization(company_id, as_of_date, close_price_idr, market_cap_idr_bn, source_id) VALUES ('idx_adro', '2025-12-31', 2500, 79000, 'S002')"
        )
        self.conn.commit()

        fin_importer.import_fx_rates_csv(self.conn, fx_csv)
        fin_res = fin_importer.import_financial_metrics_csv(self.conn, fin_csv)
        seg_res = fin_importer.import_segment_financials_csv(self.conn, seg_csv)
        ratio_res = recompute_all_company_ratios(self.conn)

        self.assertEqual(fin_res["metrics_upserted"], 8)
        self.assertEqual(seg_res["segments_upserted"], 2)
        self.assertEqual(seg_res["reconcile_warnings"], 0)  # 1500 + 500 == 2000 (v2), ignoring rejected v3=9999!
        self.assertEqual(ratio_res["companies_with_financials"], 1)

        snap = self.conn.execute(
            """
            SELECT has_financials, has_segments, revenue_idr_bn, ebitda_margin_pct, pe_x, reporting_currency
            FROM company_latest_snapshots WHERE primary_ticker = 'ADRO'
            """
        ).fetchone()
        self.assertEqual(snap[0], 1)
        self.assertEqual(snap[1], 1)
        self.assertAlmostEqual(snap[2], 2000.0 * 0.001 * 15800.0, places=2)  # 31,600 IDR bn
        self.assertAlmostEqual(snap[3], 40.0, places=2)
        self.assertAlmostEqual(snap[4], 79000.0 / (500.0 * 0.001 * 15800.0), places=2)  # 10.0x PE
        self.assertEqual(snap[5], "USD")


if __name__ == "__main__":
    unittest.main()
