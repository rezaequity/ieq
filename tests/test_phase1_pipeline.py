"""
Phase 1 Automated Verification Suite — Indonesia Equity Intelligence.
Tests D1-compatible migration SQL, real workbook ingestion, double-import idempotency,
sentinel-to-NULL hygiene, active-primary GICS uniqueness, and zero fabricated financials.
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
IMPORTER_PATH = PROJECT_ROOT / "data-pipeline" / "import_workbook.py"

spec = importlib.util.spec_from_file_location("import_workbook", IMPORTER_PATH)
importer = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(importer)


class Phase1FoundationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "test_ieq.db"
        self.conn = sqlite3.connect(self.db_path)
        importer.init_database(self.conn, MIGRATION_SQL)
        importer.seed_baseline_reference(self.conn)

    def tearDown(self) -> None:
        self.conn.close()
        self.tmpdir.cleanup()

    def test_migration_has_no_pragmas_for_d1_compatibility(self) -> None:
        ddl = MIGRATION_SQL.read_text(encoding="utf-8")
        sql_lines = [line.strip().upper() for line in ddl.splitlines() if line.strip() and not line.strip().startswith("--")]
        self.assertFalse(any(line.startswith("PRAGMA") for line in sql_lines))

    def test_real_workbook_import_and_idempotency(self) -> None:
        self.assertTrue(WORKBOOK_PATH.exists(), f"Missing workbook at {WORKBOOK_PATH}")

        # First import
        res1 = importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        checks1 = importer.validate_database_invariants(self.conn)

        self.assertEqual(checks1["gics_sectors"], 11)
        self.assertEqual(checks1["gics_industry_groups"], 25)
        self.assertEqual(checks1["gics_industries"], 74)
        self.assertEqual(checks1["gics_sub_industries"], 163)
        self.assertEqual(checks1["active_taxonomy_versions"], 1)
        self.assertEqual(checks1["companies"], 85)
        self.assertEqual(checks1["provisional_classifications"], 74)
        self.assertEqual(checks1["pending_classifications"], 11)
        self.assertEqual(checks1["official_gics_count"], 0)
        self.assertEqual(checks1["total_classification_rows"], 85)
        self.assertEqual(checks1["industry_profiles"], 35)
        self.assertEqual(checks1["qa_logs"], 16)
        self.assertEqual(checks1["research_sources"], 8)
        self.assertEqual(checks1["latest_snapshots"], 85)
        self.assertEqual(checks1["financial_metric_rows"], 0)
        self.assertEqual(checks1["sentinel_leaks_listing_board"], 0)
        self.assertEqual(checks1["sentinel_leaks_fiscal_year"], 0)

        # Second import must be 100% idempotent (zero duplicate classifications / QA rows)
        res2 = importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        checks2 = importer.validate_database_invariants(self.conn)
        self.assertEqual(checks1, checks2)
        self.assertNotEqual(res1["run_id"], res2["run_id"])

    def test_partial_unique_index_blocks_duplicate_active_primary_gics(self) -> None:
        importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        with self.assertRaises(sqlite3.IntegrityError):
            self.conn.execute(
                """
                INSERT INTO company_classifications(
                    id, company_id, version_code, sub_industry_code, is_primary,
                    classification_status, confidence_level, effective_from
                ) VALUES ('cls_dup', 'idx_bbca', 'GICS_2026_04', '40101010', 1, 'provisional', 'medium', '2026-12-20')
                """
            )

    def test_accounting_archetype_assignment(self) -> None:
        importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        bbca = self.conn.execute(
            "SELECT accounting_archetype FROM company_latest_snapshots WHERE primary_ticker='BBCA'"
        ).fetchone()[0]
        ptba = self.conn.execute(
            "SELECT accounting_archetype FROM company_latest_snapshots WHERE primary_ticker='PTBA'"
        ).fetchone()[0]
        asii = self.conn.execute(
            "SELECT classification_status, sub_industry_code FROM company_latest_snapshots WHERE primary_ticker='ASII'"
        ).fetchone()
        self.assertEqual(bbca, "bank")
        self.assertEqual(ptba, "mining_energy")
        self.assertEqual(asii, ("pending", None))


if __name__ == "__main__":
    unittest.main()
