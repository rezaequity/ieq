"""
Phase 3 Automated Verification Suite — 5-Layer Driver Engine & CSV Ingestion.
Runs strictly in isolated temp SQLite databases (zero test pollution).
"""

from __future__ import annotations

import importlib.util
import sqlite3
import tempfile
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MIGRATION_SQL = PROJECT_ROOT / "database" / "migrations" / "0001_initial_schema.sql"
PHASE3_SEED_SQL = PROJECT_ROOT / "database" / "seeds" / "0002_phase3_drivers_and_sectors.sql"
WORKBOOK_PATH = PROJECT_ROOT / "data" / "input" / "Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx"
WORKBOOK_IMPORTER_PATH = PROJECT_ROOT / "data-pipeline" / "import_workbook.py"
DRIVER_IMPORTER_PATH = PROJECT_ROOT / "data-pipeline" / "import_drivers.py"
TEMPLATE_CSV = PROJECT_ROOT / "data" / "templates" / "driver_observations_template.csv"


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


wb_importer = load_module("import_workbook", WORKBOOK_IMPORTER_PATH)
drv_importer = load_module("import_drivers", DRIVER_IMPORTER_PATH)


class Phase3DriverEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "test_phase3.db"
        self.conn = sqlite3.connect(self.db_path)
        wb_importer.init_database(self.conn, MIGRATION_SQL)
        wb_importer.seed_baseline_reference(self.conn)
        wb_importer.import_research_workbook(self.conn, WORKBOOK_PATH)
        self.conn.executescript(PHASE3_SEED_SQL.read_text(encoding="utf-8"))

    def tearDown(self) -> None:
        self.conn.close()
        self.tmpdir.cleanup()

    def test_phase3_seed_coverage_and_idempotency(self) -> None:
        # Apply Phase 3 seed a second time — must remain 100% idempotent
        self.conn.executescript(PHASE3_SEED_SQL.read_text(encoding="utf-8"))

        sectors_with_def = self.conn.execute(
            "SELECT COUNT(*) FROM gics_sectors WHERE definition IS NOT NULL AND idx_market_notes IS NOT NULL"
        ).fetchone()[0]
        sectors_with_drivers = self.conn.execute(
            "SELECT COUNT(DISTINCT sector_code) FROM sector_drivers"
        ).fetchone()[0]
        drivers = self.conn.execute("SELECT COUNT(*) FROM driver_definitions").fetchone()[0]
        transmissions = self.conn.execute("SELECT COUNT(*) FROM driver_transmission_relationships").fetchone()[0]
        peer_groups = self.conn.execute("SELECT COUNT(*) FROM peer_groups WHERE is_system = 1").fetchone()[0]
        obs = self.conn.execute("SELECT COUNT(*) FROM driver_observations").fetchone()[0]

        self.assertEqual(sectors_with_def, 11)
        self.assertEqual(sectors_with_drivers, 11)
        self.assertEqual(drivers, 35)
        self.assertEqual(transmissions, 20)
        self.assertEqual(peer_groups, 5)
        self.assertEqual(obs, 0)  # Zero fabricated observations in seed

    def test_template_csv_has_zero_fabricated_rows(self) -> None:
        res = drv_importer.import_driver_observations_csv(self.conn, TEMPLATE_CSV)
        self.assertEqual(res["rows_upserted"], 0)
        self.assertEqual(res["rows_rejected"], 0)

    def test_driver_csv_importer_preserves_null_and_rejects_bad_codes(self) -> None:
        fixture = Path(self.tmpdir.name) / "synthetic_driver_fixture.csv"
        fixture.write_text(
            "\n".join(
                [
                    "driver_code,observation_date,value,unit,currency_code,data_type,source_id",
                    "BI_POLICY_RATE,2026-10-31,6.00,%,IDR,reported,S001",
                    "BI_POLICY_RATE,2026-11-30,,%,IDR,not_disclosed,S001",
                    "UNKNOWN_DRIVER,2026-11-30,12.3,%,IDR,reported,S001",
                ]
            ),
            encoding="utf-8",
        )
        res = drv_importer.import_driver_observations_csv(self.conn, fixture)
        self.assertEqual(res["rows_upserted"], 2)
        self.assertEqual(res["rows_rejected"], 1)

        rows = self.conn.execute(
            "SELECT observation_date, value, data_type FROM driver_observations WHERE driver_code='BI_POLICY_RATE' ORDER BY observation_date"
        ).fetchall()
        self.assertEqual(rows, [("2026-10-31", 6.0, "reported"), ("2026-11-30", None, "not_disclosed")])


if __name__ == "__main__":
    unittest.main()
