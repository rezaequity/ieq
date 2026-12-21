"""
Indonesia Equity Intelligence — Phase 3 Driver Observation CSV Importer.

Validates and idempotently upserts real historical time-series observations
into `driver_observations` (strictly preserving NULL vs. 0 and validating
foreign keys against `driver_definitions` and `research_sources`).
"""

from __future__ import annotations

import argparse
import csv
import json
import sqlite3
from pathlib import Path
from typing import Any

ALLOWED_DATA_TYPES = {
    "reported",
    "calculated",
    "estimated",
    "forecast",
    "unavailable",
    "not_disclosed",
    "pending_verification",
}


def parse_optional_float(raw: str | None) -> float | None:
    if raw is None:
        return None
    s = raw.strip()
    if s == "" or s.lower() in {"na", "n/a", "null", "none", "-", "—"}:
        return None
    return float(s)


def import_driver_observations_csv(conn: sqlite3.Connection, csv_path: Path) -> dict[str, Any]:
    conn.execute("PRAGMA foreign_keys = ON;")
    valid_drivers = {
        r[0] for r in conn.execute("SELECT driver_code FROM driver_definitions").fetchall()
    }
    inserted_or_updated = 0
    skipped_comments = 0
    rejected: list[dict[str, Any]] = []

    raw_lines = [
        line
        for line in csv_path.read_text(encoding="utf-8-sig").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    if not raw_lines:
        return {"rows_upserted": 0, "rows_rejected": 0, "rejected": []}

    reader = csv.DictReader(raw_lines)
    with conn:
        for idx, row in enumerate(reader, start=2):
            code = (row.get("driver_code") or "").strip().upper()
            obs_date = (row.get("observation_date") or "").strip()
            unit = (row.get("unit") or "").strip()
            currency = (row.get("currency_code") or "").strip() or None
            data_type = (row.get("data_type") or "reported").strip().lower()
            source_id = (row.get("source_id") or "").strip() or None

            if not code or code not in valid_drivers:
                rejected.append({"row": idx, "reason": f"Unknown driver_code: {code!r}"})
                continue
            if len(obs_date) != 10 or obs_date[4] != "-" or obs_date[7] != "-":
                rejected.append({"row": idx, "reason": f"Invalid ISO observation_date: {obs_date!r}"})
                continue
            if data_type not in ALLOWED_DATA_TYPES:
                rejected.append({"row": idx, "reason": f"Invalid data_type: {data_type!r}"})
                continue
            try:
                val = parse_optional_float(row.get("value"))
            except ValueError:
                rejected.append({"row": idx, "reason": f"Invalid numeric value: {row.get('value')!r}"})
                continue

            conn.execute(
                """
                INSERT INTO driver_observations(
                    driver_code, observation_date, value, unit, currency_code,
                    data_type, source_id, collected_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                ON CONFLICT(driver_code, observation_date) DO UPDATE SET
                    value=excluded.value,
                    unit=excluded.unit,
                    currency_code=excluded.currency_code,
                    data_type=excluded.data_type,
                    source_id=excluded.source_id,
                    collected_at=excluded.collected_at
                """,
                (code, obs_date, val, unit, currency, data_type, source_id),
            )
            inserted_or_updated += 1

    return {
        "rows_upserted": inserted_or_updated,
        "rows_rejected": len(rejected),
        "skipped_comments": skipped_comments,
        "rejected": rejected,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Import verified driver observations CSV into SQLite.")
    parser.add_argument("--db", required=True)
    parser.add_argument("--csv", required=True)
    args = parser.parse_args()

    conn = sqlite3.connect(Path(args.db))
    try:
        res = import_driver_observations_csv(conn, Path(args.csv))
        print(json.dumps(res, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
