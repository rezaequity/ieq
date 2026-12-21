"""
Export verified SQLite tables from `data/ieq_dev.db` into a deterministic,
Cloudflare D1-compatible SQL seed file (`database/seeds/0001_initial_workbook_seed.sql`).
Omits PRAGMA and explicit BEGIN/COMMIT transactions per Wrangler D1 requirements.
"""

from __future__ import annotations

import argparse
import sqlite3
from pathlib import Path

TABLES_IN_FK_ORDER = [
    ("roles", ["code"]),
    ("research_sources", ["source_id"]),
    ("ingestion_runs", ["id"]),
    ("gics_taxonomy_versions", ["version_code"]),
    ("gics_sectors", ["code"]),
    ("gics_industry_groups", ["code"]),
    ("gics_industries", ["code"]),
    ("gics_sub_industries", ["code"]),
    ("metric_dictionary", ["metric_code"]),
    ("companies", ["primary_ticker"]),
    ("company_tickers", ["exchange_code", "ticker", "effective_from"]),
    ("company_profiles", ["company_id"]),
    ("company_classifications", ["id"]),
    ("company_source_links", ["company_id", "link_type", "url"]),
    ("industry_profiles", ["sub_industry_code"]),
    ("data_quality_logs", ["qa_code"]),
    ("universe_control_snapshots", ["id"]),
    ("company_latest_snapshots", ["company_id"]),
]


def sql_literal(val: object) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, bool):
        return "1" if val else "0"
    if isinstance(val, (int, float)):
        return str(val)
    text = str(val).replace("'", "''")
    return f"'{text}'"


def export_seed_sql(db_path: Path, output_path: Path) -> int:
    conn = sqlite3.connect(db_path)
    lines: list[str] = [
        "-- Indonesia Equity Intelligence — Authoritative Initial Workbook Seed (D1 Compatible)",
        "-- Generated deterministically from Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx",
        "-- Zero fabricated company or financial rows.",
        "",
    ]
    total_stmts = 0
    try:
        for table, conflict_cols in TABLES_IN_FK_ORDER:
            cols = [row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()]
            rows = conn.execute(f"SELECT {', '.join(cols)} FROM {table}").fetchall()
            if not rows:
                continue
            lines.append(f"-- Table: {table} ({len(rows)} rows)")
            non_conflict = [c for c in cols if c not in conflict_cols]
            update_clause = ", ".join(f"{c}=excluded.{c}" for c in non_conflict) if non_conflict else ""
            conflict_target = ", ".join(conflict_cols)
            for row in rows:
                vals = ", ".join(sql_literal(v) for v in row)
                if update_clause:
                    stmt = (
                        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({vals}) "
                        f"ON CONFLICT({conflict_target}) DO UPDATE SET {update_clause};"
                    )
                else:
                    stmt = f"INSERT OR IGNORE INTO {table} ({', '.join(cols)}) VALUES ({vals});"
                lines.append(stmt)
                total_stmts += 1
            lines.append("")
    finally:
        conn.close()

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return total_stmts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    count = export_seed_sql(Path(args.db), Path(args.out))
    print(f"Exported {count} D1-compatible seed statements to {args.out}")


if __name__ == "__main__":
    main()
