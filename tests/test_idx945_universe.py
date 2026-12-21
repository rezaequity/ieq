"""
Automated Verification Suite for Full IDX 945-Company Universe & Core GICS Ingestion.
"""

from __future__ import annotations

import importlib.util
import sqlite3
import tempfile
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MIGRATION_SQL = PROJECT_ROOT / "database" / "migrations" / "0001_initial_schema.sql"
WORKBOOK_PATH = PROJECT_ROOT / "data" / "input" / "Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx"
IDX_XLSX_PATH = PROJECT_ROOT / "data" / "input" / "IDX_Daftar_Saham_2026-12-22.xlsx"
CORE_MAP_PATH = PROJECT_ROOT / "data-pipeline" / "idx_core_gics_map.json"
MSCI_PDF_PATH = PROJECT_ROOT / "data" / "input" / "MSCI_GICS_Methodology_April_2026.pdf"
SEED_945_PATH = PROJECT_ROOT / "database" / "seeds" / "0004_idx_full_universe_945.sql"


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


wb_importer = load_module("import_workbook", PROJECT_ROOT / "data-pipeline" / "import_workbook.py")
idx_importer = load_module("import_idx_universe", PROJECT_ROOT / "data-pipeline" / "import_idx_universe.py")


class Idx945UniverseTests(unittest.TestCase):
    def test_seed_file_has_zero_pragmas(self) -> None:
        self.assertTrue(SEED_945_PATH.exists(), "Missing 0004_idx_full_universe_945.sql")
        text = SEED_945_PATH.read_text(encoding="utf-8")
        lines = [l.strip().upper() for l in text.splitlines() if l.strip() and not l.strip().startswith("--")]
        self.assertFalse(any(l.startswith("PRAGMA") for l in lines))

    def test_full_945_ingestion_idempotency_and_zero_fabrication(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "test_idx945.db"
            conn = sqlite3.connect(db_path)
            wb_importer.init_database(conn, MIGRATION_SQL)
            wb_importer.seed_baseline_reference(conn)
            wb_importer.import_research_workbook(conn, WORKBOOK_PATH)
            conn.close()

            res1 = idx_importer.run_ingestion(
                db_path=db_path,
                idx_xlsx_path=IDX_XLSX_PATH,
                core_map_path=CORE_MAP_PATH,
                msci_pdf_path=MSCI_PDF_PATH,
                seed_out_path=None,
            )
            self.assertEqual(res1["total_issuers"], 945)
            self.assertEqual(res1["main_board_issuers"], 255)
            self.assertGreaterEqual(res1["mapped_gics_issuers"], 340)
            self.assertEqual(res1["mapped_gics_issuers"] + res1["pending_issuers"], 945)
            self.assertEqual(res1["epoch_date_anomalies"], ["BWPT", "INKP"])

            # Verify idempotent second run inserts 0 duplicates
            res2 = idx_importer.run_ingestion(
                db_path=db_path,
                idx_xlsx_path=IDX_XLSX_PATH,
                core_map_path=CORE_MAP_PATH,
                msci_pdf_path=MSCI_PDF_PATH,
                seed_out_path=None,
            )
            self.assertEqual(res2["companies_inserted"], 0)
            self.assertEqual(res2["curated_gics_added"], 0)
            self.assertEqual(res2["total_issuers"], 945)

            conn = sqlite3.connect(db_path)
            # Zero 1970-01-01 epoch leaks
            epoch_leaks = conn.execute(
                "SELECT COUNT(*) FROM companies WHERE listing_date = '1970-01-01'"
            ).fetchone()[0]
            self.assertEqual(epoch_leaks, 0)

            # Zero fabricated financial metrics
            fin_rows = conn.execute("SELECT COUNT(*) FROM financial_metrics").fetchone()[0]
            self.assertEqual(fin_rows, 0)

            # Verify MSCI Apr-2026 rules on flagship Main Board additions
            mtel = conn.execute(
                "SELECT sub_industry_code, accounting_archetype, listing_board FROM company_latest_snapshots WHERE primary_ticker='MTEL'"
            ).fetchone()
            self.assertEqual(mtel, ("50101020", "telecom", "Main"))

            admr = conn.execute(
                "SELECT sub_industry_code, listing_board FROM company_latest_snapshots WHERE primary_ticker='ADMR'"
            ).fetchone()
            self.assertEqual(admr, ("15104050", "Main"))

            bjbr = conn.execute(
                "SELECT sub_industry_code, accounting_archetype FROM company_latest_snapshots WHERE primary_ticker='BJBR'"
            ).fetchone()
            self.assertEqual(bjbr, ("40101015", "bank"))

            # Verify peer-ready unclassified issuer exists & is searchable
            buat = conn.execute(
                "SELECT listing_status, classification_status, sub_industry_code FROM company_latest_snapshots WHERE primary_ticker='BUAT'"
            ).fetchone()
            self.assertEqual(buat, ("active", "pending", None))
            conn.close()


if __name__ == "__main__":
    unittest.main()
