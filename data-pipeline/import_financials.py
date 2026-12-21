"""
Indonesia Equity Intelligence — Phase 4 Financial, Segment & FX Ingestion Pipeline.

Supports idempotent ingestion of:
1. FX rates (`fx_rates`)
2. Financial statements, banking KPIs & operating KPIs (`financial_periods`, `financial_metrics`)
3. Operating segments & segment financials (`operating_segments`, `segment_financials`)
4. Market capitalization snapshots (`market_capitalization`)

Automatically validates segment-to-consolidated revenue reconciliation, invokes
`analytics.compute_ratios.recompute_all_company_ratios()`, and preserves strict NULL vs 0 semantics.
"""

from __future__ import annotations

import argparse
import csv
import json
import sqlite3
from pathlib import Path
from typing import Any

from analytics.compute_ratios import recompute_all_company_ratios

ALLOWED_FREQUENCIES = {"annual", "quarterly", "semiannual", "ttm", "ytd"}
ALLOWED_DATA_TYPES = {
    "reported",
    "calculated",
    "estimated",
    "forecast",
    "unavailable",
    "not_disclosed",
    "pending_verification",
}
ALLOWED_VERIFICATION = {"verified", "pending_verification", "provisional", "rejected"}
ALLOWED_RATE_TYPES = {"spot_close", "period_avg_annual", "period_avg_quarterly"}


def _read_clean_csv(csv_path: Path) -> list[dict[str, str]]:
    lines = [
        line
        for line in csv_path.read_text(encoding="utf-8-sig").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    if not lines:
        return []
    return list(csv.DictReader(lines))


def _parse_optional_float(raw: str | None) -> float | None:
    if raw is None:
        return None
    s = raw.strip()
    if s == "" or s.lower() in {"na", "n/a", "null", "none", "-", "—"}:
        return None
    return float(s)


def _parse_optional_int(raw: str | None) -> int | None:
    if raw is None or not raw.strip():
        return None
    return int(raw.strip())


def import_fx_rates_csv(conn: sqlite3.Connection, csv_path: Path) -> dict[str, Any]:
    conn.execute("PRAGMA foreign_keys = ON;")
    rows = _read_clean_csv(csv_path)
    upserted = 0
    rejected: list[dict[str, Any]] = []

    with conn:
        for idx, row in enumerate(rows, start=2):
            base = (row.get("base_currency") or "USD").strip().upper()
            quote = (row.get("quote_currency") or "IDR").strip().upper()
            rdate = (row.get("rate_date") or "").strip()
            rtype = (row.get("rate_type") or "").strip().lower()
            source_id = (row.get("source_id") or "").strip() or None

            if rtype not in ALLOWED_RATE_TYPES:
                rejected.append({"row": idx, "reason": f"Invalid rate_type: {rtype!r}"})
                continue
            try:
                val = _parse_optional_float(row.get("rate_value"))
                if val is None or val <= 0:
                    raise ValueError("non-positive rate")
            except ValueError:
                rejected.append({"row": idx, "reason": f"Invalid rate_value: {row.get('rate_value')!r}"})
                continue

            conn.execute(
                """
                INSERT INTO fx_rates(base_currency, quote_currency, rate_date, rate_type, rate_value, source_id)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(base_currency, quote_currency, rate_date, rate_type) DO UPDATE SET
                    rate_value=excluded.rate_value,
                    source_id=excluded.source_id
                """,
                (base, quote, rdate, rtype, val, source_id),
            )
            upserted += 1

    return {"fx_upserted": upserted, "fx_rejected": len(rejected), "rejected": rejected}


def import_financial_metrics_csv(conn: sqlite3.Connection, csv_path: Path) -> dict[str, Any]:
    conn.execute("PRAGMA foreign_keys = ON;")
    rows = _read_clean_csv(csv_path)
    company_map = {
        r[1]: r[0] for r in conn.execute("SELECT id, primary_ticker FROM companies").fetchall()
    }
    valid_metrics = {
        r[0] for r in conn.execute("SELECT metric_code FROM metric_dictionary").fetchall()
    }

    periods_upserted = 0
    metrics_upserted = 0
    rejected: list[dict[str, Any]] = []

    with conn:
        for idx, row in enumerate(rows, start=2):
            ticker = (row.get("ticker") or "").strip().upper()
            if ticker not in company_map:
                rejected.append({"row": idx, "reason": f"Unknown ticker: {ticker!r}"})
                continue
            company_id = company_map[ticker]

            freq = (row.get("reporting_frequency") or "annual").strip().lower()
            if freq not in ALLOWED_FREQUENCIES:
                rejected.append({"row": idx, "reason": f"Invalid reporting_frequency: {freq!r}"})
                continue

            metric_code = (row.get("metric_code") or "").strip().upper()
            if metric_code not in valid_metrics:
                rejected.append({"row": idx, "reason": f"Unknown metric_code: {metric_code!r}"})
                continue

            data_type = (row.get("data_type") or "reported").strip().lower()
            ver_status = (row.get("verification_status") or "pending_verification").strip().lower()
            if data_type not in ALLOWED_DATA_TYPES or ver_status not in ALLOWED_VERIFICATION:
                rejected.append({"row": idx, "reason": f"Invalid data_type/verification: {data_type}/{ver_status}"})
                continue

            try:
                fy = int((row.get("fiscal_year") or "").strip())
                fq = _parse_optional_int(row.get("fiscal_quarter"))
                is_audited = int((row.get("is_audited") or "0").strip())
                is_restated = int((row.get("is_restated") or "0").strip())
                version_no = int((row.get("version_no") or "1").strip())
                val = _parse_optional_float(row.get("value"))
            except ValueError as exc:
                rejected.append({"row": idx, "reason": f"Parse error: {exc}"})
                continue

            period_start = (row.get("period_start") or "").strip() or None
            period_end = (row.get("period_end") or "").strip()
            currency = (row.get("currency_code") or "IDR").strip().upper()
            unit_scale = (row.get("unit_scale") or f"{currency}_MN").strip().upper()
            unit = (row.get("unit") or unit_scale).strip()
            pub_date = (row.get("publication_date") or "").strip() or None
            source_id = (row.get("source_id") or "").strip() or None

            period_id = f"fp_{company_id}_{freq}_{fy}_q{fq or 0}_r{is_restated}"
            conn.execute(
                """
                INSERT INTO financial_periods(
                    id, company_id, reporting_frequency, fiscal_year, fiscal_quarter,
                    period_start, period_end, currency_code, unit_scale, is_audited,
                    is_restated, publication_date, source_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id)
                DO UPDATE SET
                    period_start=excluded.period_start,
                    period_end=excluded.period_end,
                    currency_code=excluded.currency_code,
                    unit_scale=excluded.unit_scale,
                    is_audited=excluded.is_audited,
                    publication_date=excluded.publication_date,
                    source_id=excluded.source_id
                """,
                (
                    period_id,
                    company_id,
                    freq,
                    fy,
                    fq,
                    period_start,
                    period_end,
                    currency,
                    unit_scale,
                    is_audited,
                    is_restated,
                    pub_date,
                    source_id,
                ),
            )
            actual_pid = period_id
            periods_upserted += 1

            conn.execute(
                """
                INSERT INTO financial_metrics(
                    company_id, period_id, metric_code, value, unit, currency_code,
                    data_type, version_no, source_id, verification_status, publication_date, collected_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                ON CONFLICT(company_id, period_id, metric_code, version_no) DO UPDATE SET
                    value=excluded.value,
                    unit=excluded.unit,
                    currency_code=excluded.currency_code,
                    data_type=excluded.data_type,
                    source_id=excluded.source_id,
                    verification_status=excluded.verification_status,
                    publication_date=excluded.publication_date,
                    collected_at=excluded.collected_at
                """,
                (
                    company_id,
                    actual_pid,
                    metric_code,
                    val,
                    unit,
                    currency,
                    data_type,
                    version_no,
                    source_id,
                    ver_status,
                    pub_date,
                ),
            )
            metrics_upserted += 1

    return {
        "periods_touched": periods_upserted,
        "metrics_upserted": metrics_upserted,
        "metrics_rejected": len(rejected),
        "rejected": rejected,
    }


def import_segment_financials_csv(conn: sqlite3.Connection, csv_path: Path) -> dict[str, Any]:
    conn.execute("PRAGMA foreign_keys = ON;")
    rows = _read_clean_csv(csv_path)
    company_map = {
        r[1]: r[0] for r in conn.execute("SELECT id, primary_ticker FROM companies").fetchall()
    }
    valid_subs = {r[0] for r in conn.execute("SELECT code FROM gics_sub_industries").fetchall()}

    upserted = 0
    reconcile_warnings = 0
    rejected: list[dict[str, Any]] = []
    touched_periods: set[tuple[str, str, str]] = set()

    with conn:
        for idx, row in enumerate(rows, start=2):
            ticker = (row.get("ticker") or "").strip().upper()
            if ticker not in company_map:
                rejected.append({"row": idx, "reason": f"Unknown ticker: {ticker!r}"})
                continue
            company_id = company_map[ticker]

            freq = (row.get("reporting_frequency") or "annual").strip().lower()
            try:
                fy = int((row.get("fiscal_year") or "").strip())
                fq = _parse_optional_int(row.get("fiscal_quarter"))
                rev = _parse_optional_float(row.get("revenue"))
                op = _parse_optional_float(row.get("operating_profit"))
                assets = _parse_optional_float(row.get("assets"))
            except ValueError as exc:
                rejected.append({"row": idx, "reason": f"Parse error: {exc}"})
                continue

            period_end = (row.get("period_end") or "").strip()
            seg_code = (row.get("segment_code") or "").strip().upper()
            seg_name = (row.get("segment_name") or "").strip()
            mapped_sub = (row.get("mapped_sub_industry_code") or "").strip() or None
            if mapped_sub and mapped_sub not in valid_subs:
                rejected.append({"row": idx, "reason": f"Invalid mapped_sub_industry_code: {mapped_sub!r}"})
                continue

            currency = (row.get("currency_code") or "IDR").strip().upper()
            unit = (row.get("unit") or f"{currency}_MN").strip()
            data_type = (row.get("data_type") or "reported").strip().lower()
            ver_status = (row.get("verification_status") or "pending_verification").strip().lower()
            source_id = (row.get("source_id") or "").strip() or None

            # Ensure period exists
            period_id = f"fp_{company_id}_{freq}_{fy}_q{fq or 0}_r0"
            conn.execute(
                """
                INSERT OR IGNORE INTO financial_periods(
                    id, company_id, reporting_frequency, fiscal_year, fiscal_quarter,
                    period_end, currency_code, unit_scale, is_restated, source_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (period_id, company_id, freq, fy, fq, period_end, currency, unit, source_id),
            )
            actual_pid = conn.execute(
                """
                SELECT id FROM financial_periods
                WHERE company_id=? AND reporting_frequency=? AND fiscal_year=?
                  AND (fiscal_quarter IS ? OR fiscal_quarter = ?)
                ORDER BY is_restated DESC LIMIT 1
                """,
                (company_id, freq, fy, fq, fq),
            ).fetchone()[0]

            seg_id = f"seg_{company_id}_{seg_code.lower()}"
            conn.execute(
                """
                INSERT INTO operating_segments(id, company_id, segment_code, segment_name, mapped_sub_industry_code)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(company_id, segment_code) DO UPDATE SET
                    segment_name=excluded.segment_name,
                    mapped_sub_industry_code=excluded.mapped_sub_industry_code
                """,
                (seg_id, company_id, seg_code, seg_name, mapped_sub),
            )
            actual_seg_id = conn.execute(
                "SELECT id FROM operating_segments WHERE company_id=? AND segment_code=?",
                (company_id, seg_code),
            ).fetchone()[0]

            conn.execute(
                """
                INSERT INTO segment_financials(
                    company_id, period_id, segment_id, revenue, operating_profit,
                    assets, currency_code, unit, data_type, source_id, verification_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(company_id, period_id, segment_id) DO UPDATE SET
                    revenue=excluded.revenue,
                    operating_profit=excluded.operating_profit,
                    assets=excluded.assets,
                    currency_code=excluded.currency_code,
                    unit=excluded.unit,
                    data_type=excluded.data_type,
                    source_id=excluded.source_id,
                    verification_status=excluded.verification_status
                """,
                (
                    company_id,
                    actual_pid,
                    actual_seg_id,
                    rev,
                    op,
                    assets,
                    currency,
                    unit,
                    data_type,
                    source_id,
                    ver_status,
                ),
            )
            upserted += 1
            touched_periods.add((company_id, ticker, actual_pid))

        # Recompute segment revenue/profit contribution shares & reconcile to consolidated REVENUE
        for company_id, ticker, pid in touched_periods:
            seg_rows = conn.execute(
                "SELECT id, revenue, operating_profit FROM segment_financials WHERE company_id=? AND period_id=?",
                (company_id, pid),
            ).fetchall()
            tot_seg_rev = sum(r[1] for r in seg_rows if r[1] is not None)
            tot_seg_op = sum(r[2] for r in seg_rows if r[2] is not None)
            for sid, srev, sop in seg_rows:
                rev_share = (srev / tot_seg_rev * 100.0) if (srev is not None and tot_seg_rev > 0) else None
                op_share = (sop / tot_seg_op * 100.0) if (sop is not None and tot_seg_op > 0) else None
                conn.execute(
                    "UPDATE segment_financials SET revenue_share_pct=?, profit_share_pct=? WHERE id=?",
                    (rev_share, op_share, sid),
                )

            cons = conn.execute(
                """
                SELECT value FROM financial_metrics
                WHERE company_id=? AND period_id=? AND metric_code='REVENUE' AND verification_status != 'rejected'
                ORDER BY version_no DESC LIMIT 1
                """,
                (company_id, pid),
            ).fetchone()
            if cons and cons[0] and cons[0] > 0 and tot_seg_rev > 0:
                diff_pct = abs(tot_seg_rev - cons[0]) / cons[0]
                if diff_pct > 0.02:
                    reconcile_warnings += 1
                    conn.execute(
                        """
                        INSERT INTO data_quality_logs(
                            id, qa_code, category, entity_scope, company_id,
                            issue_observation, treatment_impact, required_action, priority, status
                        ) VALUES (?, ?, 'Segment reconciliation', ?, ?, ?, 'Check inter-segment eliminations', 'Verify audited segment note eliminations vs consolidated revenue.', 'medium', 'open')
                        ON CONFLICT(id) DO UPDATE SET issue_observation=excluded.issue_observation
                        """,
                        (
                            f"dq_seg_{company_id}_{pid}",
                            f"QA-SEG-{ticker}-{pid[-12:]}",
                            ticker,
                            company_id,
                            f"Segment revenue sum ({tot_seg_rev:,.1f}) differs from consolidated REVENUE ({cons[0]:,.1f}) by {diff_pct*100:.1f}% (possible inter-segment eliminations).",
                        ),
                    )

    return {
        "segments_upserted": upserted,
        "reconcile_warnings": reconcile_warnings,
        "segments_rejected": len(rejected),
        "rejected": rejected,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Import financials, segments, and FX rates into SQLite and recompute ratios.")
    parser.add_argument("--db", required=True)
    parser.add_argument("--fx-csv", help="Optional FX rates CSV")
    parser.add_argument("--financials-csv", help="Optional financial metrics CSV")
    parser.add_argument("--segments-csv", help="Optional segment financials CSV")
    args = parser.parse_args()

    conn = sqlite3.connect(Path(args.db))
    summary: dict[str, Any] = {}
    try:
        if args.fx_csv:
            summary["fx"] = import_fx_rates_csv(conn, Path(args.fx_csv))
        if args.financials_csv:
            summary["financials"] = import_financial_metrics_csv(conn, Path(args.financials_csv))
        if args.segments_csv:
            summary["segments"] = import_segment_financials_csv(conn, Path(args.segments_csv))
        summary["ratios"] = recompute_all_company_ratios(conn)
        print(json.dumps(summary, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
