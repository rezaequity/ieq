"""
Batch Financial Ratio Computation & Snapshot Materialization Runner.

Selects only the latest `version_no` per `(company_id, period_id, metric_code)` where
`verification_status != 'rejected'`, resolves restatements (`is_restated DESC`),
normalizes USD/IDR via `fx_rates`, computes ratios via `analytics.formulas`, writes
idempotently into `financial_ratios`, and refreshes `company_latest_snapshots`.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from collections import defaultdict
from pathlib import Path
from typing import Any

from analytics import FORMULA_VERSION
from analytics.formulas import compute_period_ratios, validate_balance_sheet
from analytics.fx import lookup_fx_rate


def load_latest_metrics_for_period(
    conn: sqlite3.Connection, company_id: str, period_id: str
) -> dict[str, float | None]:
    """Fetch latest non-rejected version of every metric for a company period."""
    rows = conn.execute(
        """
        SELECT fm.metric_code, fm.value
        FROM financial_metrics fm
        INNER JOIN (
            SELECT metric_code, MAX(version_no) AS max_ver
            FROM financial_metrics
            WHERE company_id = ? AND period_id = ? AND verification_status != 'rejected'
            GROUP BY metric_code
        ) latest
          ON latest.metric_code = fm.metric_code AND latest.max_ver = fm.version_no
        WHERE fm.company_id = ? AND fm.period_id = ? AND fm.verification_status != 'rejected'
        """,
        (company_id, period_id, company_id, period_id),
    ).fetchall()
    return {r[0]: r[1] for r in rows}


def get_market_cap_near_date(
    conn: sqlite3.Connection, company_id: str, as_of_date: str
) -> tuple[float | None, float | None]:
    row = conn.execute(
        """
        SELECT market_cap_idr_bn, close_price_idr
        FROM market_capitalization
        WHERE company_id = ? AND as_of_date <= ?
        ORDER BY as_of_date DESC
        LIMIT 1
        """,
        (company_id, as_of_date),
    ).fetchone()
    if row:
        return row[0], row[1]
    latest = conn.execute(
        """
        SELECT market_cap_idr_bn, close_price_idr
        FROM market_capitalization
        WHERE company_id = ?
        ORDER BY as_of_date DESC
        LIMIT 1
        """,
        (company_id,),
    ).fetchone()
    return (latest[0], latest[1]) if latest else (None, None)


def recompute_all_company_ratios(conn: sqlite3.Connection) -> dict[str, Any]:
    conn.execute("PRAGMA foreign_keys = ON;")

    companies = conn.execute(
        """
        SELECT c.id, c.primary_ticker, COALESCE(sub.accounting_archetype, 'non_financial')
        FROM companies c
        LEFT JOIN company_classifications cc
          ON cc.company_id = c.id AND cc.is_primary = 1 AND cc.effective_to IS NULL
         AND cc.classification_status NOT IN ('historical', 'excluded')
        LEFT JOIN gics_sub_industries sub ON sub.code = cc.sub_industry_code
        """
    ).fetchall()

    ratios_written = 0
    bs_warnings = 0
    companies_with_financials = 0

    with conn:
        for company_id, ticker, archetype in companies:
            # Prefer restated filings when both original and restated exist for same FY/Q
            raw_periods = conn.execute(
                """
                SELECT id, reporting_frequency, fiscal_year, fiscal_quarter, period_end,
                       currency_code, unit_scale, is_restated
                FROM financial_periods
                WHERE company_id = ?
                ORDER BY reporting_frequency, fiscal_year ASC, COALESCE(fiscal_quarter, 0) ASC, is_restated DESC
                """,
                (company_id,),
            ).fetchall()

            if not raw_periods:
                continue

            # Deduplicate same (freq, fy, fq) keeping highest is_restated
            deduped: list[tuple[Any, ...]] = []
            seen_keys: set[tuple[str, int, int | None]] = set()
            for p in raw_periods:
                key = (p[1], p[2], p[3])
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                deduped.append(p)

            by_freq: dict[str, list[tuple[Any, ...]]] = defaultdict(list)
            for p in deduped:
                by_freq[p[1]].append(p)

            latest_annual_snapshot: dict[str, Any] | None = None

            for freq, plist in by_freq.items():
                plist.sort(key=lambda x: (x[2], x[3] or 0))
                metrics_by_period: dict[str, dict[str, float | None]] = {
                    p[0]: load_latest_metrics_for_period(conn, company_id, p[0]) for p in plist
                }

                for idx, p in enumerate(plist):
                    pid, rfreq, fy, fq, period_end, curr, scale, _ = p
                    curr_m = metrics_by_period[pid]
                    if not curr_m:
                        continue

                    # Find strictly contiguous prior period (FY t-1 or same Q t-1)
                    prior_m: dict[str, float | None] | None = None
                    for prev_p in plist[:idx]:
                        if rfreq == "annual" and prev_p[2] == fy - 1:
                            prior_m = metrics_by_period[prev_p[0]]
                        elif rfreq == "quarterly" and prev_p[2] == fy - 1 and prev_p[3] == fq:
                            prior_m = metrics_by_period[prev_p[0]]

                    mcap_bn, close_px = get_market_cap_near_date(conn, company_id, period_end)
                    fx_flow, _ = lookup_fx_rate(conn, curr, "IDR", period_end, "flow", rfreq)
                    fx_stock, _ = lookup_fx_rate(conn, curr, "IDR", period_end, "stock", rfreq)

                    ratios = compute_period_ratios(
                        curr_m,
                        prior_m,
                        archetype=archetype,
                        reporting_currency=curr,
                        unit_scale=scale,
                        market_cap_idr_bn=mcap_bn,
                        fx_flow_to_idr=fx_flow,
                        fx_stock_to_idr=fx_stock,
                    )

                    for code, res in ratios.items():
                        # Only write metrics registered in metric_dictionary
                        exists = conn.execute(
                            "SELECT 1 FROM metric_dictionary WHERE metric_code = ?", (code,)
                        ).fetchone()
                        if not exists:
                            continue
                        conn.execute(
                            """
                            INSERT INTO financial_ratios(
                                company_id, period_id, metric_code, value,
                                normalization_currency, fx_rate_used, balance_basis,
                                formula_version, calc_note, computed_at
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                            ON CONFLICT(company_id, period_id, metric_code, formula_version) DO UPDATE SET
                                value=excluded.value,
                                normalization_currency=excluded.normalization_currency,
                                fx_rate_used=excluded.fx_rate_used,
                                balance_basis=excluded.balance_basis,
                                calc_note=excluded.calc_note,
                                computed_at=excluded.computed_at
                            """,
                            (
                                company_id,
                                pid,
                                code,
                                res.value,
                                res.normalization_currency,
                                res.fx_rate_used,
                                res.balance_basis,
                                FORMULA_VERSION,
                                res.calc_note,
                            ),
                        )
                        ratios_written += 1

                    # Balance sheet QA check
                    bs_ok, diff_pct, bs_msg = validate_balance_sheet(curr_m)
                    if bs_ok is False:
                        bs_warnings += 1
                        qa_id = f"dq_bs_{company_id}_{fy}_{fq or 0}"
                        conn.execute(
                            """
                            INSERT INTO data_quality_logs(
                                id, qa_code, category, entity_scope, company_id,
                                issue_observation, treatment_impact, required_action,
                                priority, status
                            ) VALUES (?, ?, 'Financial validation', ?, ?, ?, 'Ratios flagged for review', 'Verify audited Balance Sheet Assets = Liabilities + Total Equity (incl. NCI).', 'high', 'open')
                            ON CONFLICT(id) DO UPDATE SET
                                issue_observation=excluded.issue_observation, status='open'
                            """,
                            (
                                qa_id,
                                f"QA-BS-{ticker}-{fy}",
                                ticker,
                                company_id,
                                f"Balance sheet imbalance ({bs_msg}, diff={diff_pct:.2f}%) for {ticker} FY{fy}.",
                            ),
                        )

                    if rfreq == "annual":
                        to_bn = 1.0 if scale.upper().endswith("_BN") else 0.001
                        fx_mult = fx_flow if curr.upper() != "IDR" else 1.0
                        rev_idr_bn = (
                            curr_m["REVENUE"] * to_bn * fx_mult
                            if (curr_m.get("REVENUE") is not None and fx_mult is not None)
                            else None
                        )
                        ebitda_idr_bn = (
                            curr_m["EBITDA"] * to_bn * fx_mult
                            if (curr_m.get("EBITDA") is not None and fx_mult is not None)
                            else None
                        )
                        ni_idr_bn = (
                            curr_m["NET_INCOME_PARENT"] * to_bn * fx_mult
                            if (curr_m.get("NET_INCOME_PARENT") is not None and fx_mult is not None)
                            else None
                        )
                        latest_annual_snapshot = {
                            "period_id": pid,
                            "period_label": f"FY{fy}",
                            "currency": curr,
                            "mcap": mcap_bn,
                            "close_px": close_px,
                            "rev_idr_bn": rev_idr_bn,
                            "ebitda_idr_bn": ebitda_idr_bn,
                            "ni_idr_bn": ni_idr_bn,
                            "ratios": ratios,
                        }

            if latest_annual_snapshot:
                companies_with_financials += 1
                r = latest_annual_snapshot["ratios"]
                has_seg = (
                    1
                    if conn.execute(
                        "SELECT 1 FROM segment_financials WHERE company_id = ? AND revenue IS NOT NULL LIMIT 1",
                        (company_id,),
                    ).fetchone()
                    else 0
                )
                has_kpi = (
                    1
                    if conn.execute(
                        """
                        SELECT 1 FROM financial_metrics fm
                        JOIN metric_dictionary md ON md.metric_code = fm.metric_code
                        WHERE fm.company_id = ? AND md.category IN ('operating_kpi', 'banking_kpi')
                          AND fm.value IS NOT NULL AND fm.verification_status != 'rejected'
                        LIMIT 1
                        """,
                        (company_id,),
                    ).fetchone()
                    else 0
                )
                conn.execute(
                    """
                    UPDATE company_latest_snapshots
                    SET latest_period_id = ?,
                        latest_period_label = ?,
                        reporting_currency = ?,
                        market_cap_idr_bn = ?,
                        close_price_idr = ?,
                        revenue_idr_bn = ?,
                        ebitda_idr_bn = ?,
                        net_income_idr_bn = ?,
                        rev_growth_pct = ?,
                        ebitda_margin_pct = ?,
                        roe_pct = ?,
                        roic_pct = ?,
                        der_x = ?,
                        pe_x = ?,
                        pb_x = ?,
                        ev_ebitda_x = ?,
                        fcf_yield_pct = ?,
                        has_financials = 1,
                        has_segments = ?,
                        has_operating_kpis = ?,
                        data_completeness_pct = MIN(100.0,
                            (CASE WHEN sub_industry_code IS NOT NULL THEN 20.0 ELSE 0.0 END) +
                            15.0 +
                            (CASE WHEN listing_board IS NOT NULL THEN 10.0 ELSE 0.0 END) +
                            40.0 +
                            (CASE WHEN ? = 1 THEN 15.0 ELSE 0.0 END)
                        ),
                        refreshed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                    WHERE company_id = ?
                    """,
                    (
                        latest_annual_snapshot["period_id"],
                        latest_annual_snapshot["period_label"],
                        latest_annual_snapshot["currency"],
                        latest_annual_snapshot["mcap"],
                        latest_annual_snapshot["close_px"],
                        latest_annual_snapshot["rev_idr_bn"],
                        latest_annual_snapshot["ebitda_idr_bn"],
                        latest_annual_snapshot["ni_idr_bn"],
                        r["REV_GROWTH"].value if "REV_GROWTH" in r else None,
                        r["EBITDA_MARGIN"].value if "EBITDA_MARGIN" in r else None,
                        r["ROE"].value if "ROE" in r else None,
                        r["ROIC"].value if "ROIC" in r else None,
                        r["DER"].value if "DER" in r else None,
                        r["PE"].value if "PE" in r else None,
                        r["PB"].value if "PB" in r else None,
                        r["EV_EBITDA"].value if "EV_EBITDA" in r else None,
                        r["FCF_YIELD"].value if "FCF_YIELD" in r else None,
                        has_seg,
                        has_kpi,
                        has_seg,
                        company_id,
                    ),
                )

    return {
        "formula_version": FORMULA_VERSION,
        "companies_with_financials": companies_with_financials,
        "ratios_written": ratios_written,
        "balance_sheet_warnings": bs_warnings,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Compute financial ratios and refresh snapshots.")
    parser.add_argument("--db", required=True)
    args = parser.parse_args()
    conn = sqlite3.connect(Path(args.db))
    try:
        print(json.dumps(recompute_all_company_ratios(conn), indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
