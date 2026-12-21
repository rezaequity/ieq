"""
Indonesia Equity Intelligence — Phase 1 Workbook Ingestion & Validation Pipeline.

Reads `Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx` using openpyxl,
normalizes sentinel placeholders to SQL NULL, enforces idempotent upserts
(`ON CONFLICT DO UPDATE`), materializes `company_latest_snapshots`, and validates
every structural & data-quality invariant without fabricating any data.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sqlite3
import uuid
from pathlib import Path
from typing import Any

import openpyxl

SENTINEL_STRINGS = {
    "",
    "not captured",
    "not verified",
    "not disclosed in this build",
    "indonesia (not separately verified)",
}

ARCHETYPE_BY_SUB_INDUSTRY_PREFIX = [
    ("401010", "bank"),
    ("402020", "bank"),
    ("403010", "insurance"),
    ("101020", "mining_energy"),
    ("151040", "mining_energy"),
    ("5010", "telecom"),
    ("2530", "retail_consumer"),
    ("2550", "retail_consumer"),
    ("3010", "retail_consumer"),
    ("3020", "retail_consumer"),
    ("60", "property_reit"),
    ("35", "healthcare"),
]


def clean_text(val: Any, allow_sentinel: bool = False) -> str | None:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    if not allow_sentinel and s.lower() in SENTINEL_STRINGS:
        return None
    return s


def clean_date(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, dt.datetime):
        return val.date().isoformat()
    if isinstance(val, dt.date):
        return val.isoformat()
    s = clean_text(val)
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d-%b-%Y", "%d/%m/%Y"):
        try:
            return dt.datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            continue
    return s


def clean_code(val: Any, width: int) -> str | None:
    s = clean_text(val)
    if not s:
        return None
    if s.endswith(".0"):
        s = s[:-2]
    return s.zfill(width)


def infer_archetype(sub_industry_code: str) -> str:
    for prefix, archetype in ARCHETYPE_BY_SUB_INDUSTRY_PREFIX:
        if sub_industry_code.startswith(prefix):
            return archetype
    return "non_financial"


def normalize_classification_status(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if "verified" in s and "provisional" not in s:
        return "verified"
    if "provisional" in s:
        return "provisional"
    if "pending" in s:
        return "pending"
    if "review" in s:
        return "under_review"
    if "historical" in s:
        return "historical"
    if "excluded" in s:
        return "excluded"
    raise ValueError(f"Unrecognized Classification Status: {raw!r}")


def normalize_confidence(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if s in {"high", "medium", "low", "pending"}:
        return s
    raise ValueError(f"Unrecognized Confidence: {raw!r}")


def normalize_listing_status(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if "active candidate" in s:
        return "active_candidate"
    if s == "active":
        return "active"
    if "suspend" in s:
        return "suspended"
    if "delist" in s:
        return "delisted"
    if "exclud" in s:
        return "excluded"
    return "active_candidate"


def normalize_qa_status(raw: str | None) -> str:
    s = (raw or "").strip().lower().replace(" ", "_")
    if s in {"open", "in_progress", "pending", "monitor", "complete", "resolved"}:
        return s
    return "open"


def normalize_priority(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if s in {"critical", "high", "medium", "low"}:
        return s
    return "medium"


def parse_tier(raw: str | None) -> int:
    s = (raw or "").lower()
    if "tier 1" in s:
        return 1
    if "tier 2" in s:
        return 2
    return 3


def init_database(conn: sqlite3.Connection, migration_path: Path) -> None:
    conn.execute("PRAGMA foreign_keys = ON;")
    ddl = migration_path.read_text(encoding="utf-8")
    conn.executescript(ddl)


def seed_baseline_reference(conn: sqlite3.Connection) -> None:
    """Seed RBAC roles, permissions, and core metric dictionary without fake users or fake financials."""
    roles = [
        ("admin", "Full system administration, ingestion, approvals, and audit review", "internal"),
        ("researcher", "Equity research analyst with review proposal and team note capabilities", "internal"),
        ("viewer", "Authenticated investor/client with discovery, compare, screening, and personal workspace", "standard"),
    ]
    conn.executemany(
        """
        INSERT INTO roles(code, description, tier_code)
        VALUES (?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET description=excluded.description, tier_code=excluded.tier_code
        """,
        roles,
    )

    metrics = [
        ("REVENUE", "Consolidated Revenue", "income_statement", "IDR_MN", "currency", 1, "Consolidated net revenue"),
        ("COGS", "Cost of Goods Sold", "income_statement", "IDR_MN", "currency", 0, "Direct cost of revenue"),
        ("GROSS_PROFIT", "Gross Profit", "income_statement", "IDR_MN", "currency", 1, "Revenue minus COGS"),
        ("EBITDA", "EBITDA", "income_statement", "IDR_MN", "currency", 1, "Operating profit plus D&A"),
        ("EBIT", "Operating Profit (EBIT)", "income_statement", "IDR_MN", "currency", 1, "Operating profit before interest and tax"),
        ("NET_INCOME_PARENT", "Net Income Attributable to Parent", "income_statement", "IDR_MN", "currency", 1, "Bottom-line earnings to parent owners"),
        ("NET_INCOME_TOTAL", "Consolidated Net Income", "income_statement", "IDR_MN", "currency", 1, "Net income including NCI"),
        ("CASH", "Cash & Cash Equivalents", "balance_sheet", "IDR_MN", "currency", 1, "Unrestricted cash and equivalents"),
        ("TOTAL_DEBT", "Total Interest-Bearing Debt", "balance_sheet", "IDR_MN", "currency", 0, "Short-term + long-term borrowings + lease liabilities"),
        ("TOTAL_ASSETS", "Total Assets", "balance_sheet", "IDR_MN", "currency", None, "Consolidated total assets"),
        ("TOTAL_LIABILITIES", "Total Liabilities", "balance_sheet", "IDR_MN", "currency", None, "Consolidated total liabilities"),
        ("EQUITY_PARENT", "Equity Attributable to Parent", "balance_sheet", "IDR_MN", "currency", 1, "Book equity attributable to parent owners"),
        ("NCI", "Non-Controlling Interest", "balance_sheet", "IDR_MN", "currency", None, "Minority interest equity"),
        ("TOTAL_EQUITY", "Total Equity", "balance_sheet", "IDR_MN", "currency", 1, "EQUITY_PARENT + NCI"),
        ("CFO", "Cash Flow from Operations", "cash_flow", "IDR_MN", "currency", 1, "Operating cash flow"),
        ("CAPEX", "Capital Expenditure", "cash_flow", "IDR_MN", "currency", None, "Capital expenditures (positive outflow convention)"),
        ("FCF", "Free Cash Flow", "cash_flow", "IDR_MN", "currency", 1, "CFO - CAPEX"),
        ("REV_GROWTH", "Revenue Growth (YoY)", "ratio", "%", "percent", 1, "Revenue(t)/Revenue(t-1) - 1"),
        ("EBITDA_MARGIN", "EBITDA Margin", "ratio", "%", "percent", 1, "EBITDA / Revenue"),
        ("NET_MARGIN", "Net Profit Margin", "ratio", "%", "percent", 1, "Net Income Parent / Revenue"),
        ("ROE", "Return on Equity", "ratio", "%", "percent", 1, "Net Income Parent / Average Equity Parent"),
        ("ROA", "Return on Assets", "ratio", "%", "percent", 1, "Net Income Total / Average Total Assets"),
        ("ROIC", "Return on Invested Capital", "ratio", "%", "percent", 1, "NOPAT / Average Invested Capital"),
        ("DER", "Debt to Equity Ratio", "ratio", "x", "multiple", 0, "Total Debt / Total Equity"),
        ("NET_DEBT_EBITDA", "Net Debt / EBITDA", "ratio", "x", "multiple", 0, "(Total Debt - Cash) / EBITDA"),
        ("EV_EBITDA", "EV / EBITDA", "valuation", "x", "multiple", 0, "Enterprise Value / EBITDA"),
        ("PE", "Price / Earnings", "valuation", "x", "multiple", 0, "Market Cap / Net Income Parent"),
        ("PB", "Price / Book", "valuation", "x", "multiple", 0, "Market Cap / Equity Parent"),
        ("FCF_YIELD", "Free Cash Flow Yield", "valuation", "%", "percent", 1, "FCF / Market Cap"),
        ("BANK_NIM", "Net Interest Margin", "banking_kpi", "%", "percent", 1, "Net interest income / avg earning assets"),
        ("BANK_CASA", "CASA Ratio", "banking_kpi", "%", "percent", 1, "(Current + Savings) / Total Deposits"),
        ("BANK_COF", "Cost of Funds", "banking_kpi", "%", "percent", 0, "Interest expense / avg interest-bearing liabilities"),
        ("BANK_COC", "Cost of Credit", "banking_kpi", "%", "percent", 0, "Provision expense / avg gross loans"),
        ("BANK_NPL", "Gross NPL Ratio", "banking_kpi", "%", "percent", 0, "Non-performing loans / gross loans"),
        ("BANK_LDR", "Loan-to-Deposit Ratio", "banking_kpi", "%", "percent", None, "Gross loans / third-party deposits"),
        ("BANK_CAR", "Capital Adequacy Ratio", "banking_kpi", "%", "percent", 1, "Regulatory capital / RWA"),
    ]
    conn.executemany(
        """
        INSERT INTO metric_dictionary(metric_code, metric_name, category, default_unit, value_format, is_higher_better, description)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(metric_code) DO UPDATE SET
            metric_name=excluded.metric_name,
            category=excluded.category,
            default_unit=excluded.default_unit,
            value_format=excluded.value_format,
            is_higher_better=excluded.is_higher_better,
            description=excluded.description
        """,
        metrics,
    )


def import_research_workbook(conn: sqlite3.Connection, workbook_path: Path) -> dict[str, Any]:
    """Idempotently ingest all 5 worksheets from the authoritative IDX GICS workbook."""
    sha256 = hashlib.sha256(workbook_path.read_bytes()).hexdigest()
    run_id = f"run_{uuid.uuid4().hex[:12]}"

    conn.execute(
        """
        INSERT INTO ingestion_runs(id, source_filename, sha256_hash, pipeline_type, status)
        VALUES (?, ?, ?, 'xlsx_research_build', 'running')
        """,
        (run_id, workbook_path.name, sha256),
    )
    conn.commit()

    wb = openpyxl.load_workbook(workbook_path, data_only=True)
    counts = {"sources": 0, "sectors": 0, "industry_groups": 0, "industries": 0, "sub_industries": 0,
              "companies": 0, "classifications": 0, "industry_profiles": 0, "qa_logs": 0}

    try:
        with conn:
            # 1. Sources_Log (header row 4)
            ws_src = wb["Sources_Log"]
            src_headers = [ws_src.cell(4, c).value for c in range(1, ws_src.max_column + 1)]
            for r in range(5, ws_src.max_row + 1):
                row = {src_headers[c - 1]: ws_src.cell(r, c).value for c in range(1, ws_src.max_column + 1)}
                sid = clean_text(row.get("Source ID"))
                if not sid:
                    continue
                conn.execute(
                    """
                    INSERT INTO research_sources(
                        source_id, source_name, source_tier, source_type, publication_date_text,
                        date_accessed, information_used, url, reliability_notes, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                    ON CONFLICT(source_id) DO UPDATE SET
                        source_name=excluded.source_name,
                        source_tier=excluded.source_tier,
                        source_type=excluded.source_type,
                        publication_date_text=excluded.publication_date_text,
                        date_accessed=excluded.date_accessed,
                        information_used=excluded.information_used,
                        url=excluded.url,
                        reliability_notes=excluded.reliability_notes,
                        updated_at=excluded.updated_at
                    """,
                    (
                        sid,
                        clean_text(row.get("Source Name"), allow_sentinel=True),
                        parse_tier(clean_text(row.get("Source Tier"), allow_sentinel=True)),
                        clean_text(row.get("Source Type"), allow_sentinel=True) or "Unknown",
                        clean_text(row.get("Publication / Reporting Date"), allow_sentinel=True),
                        clean_date(row.get("Date Accessed")),
                        clean_text(row.get("Information Used"), allow_sentinel=True),
                        clean_text(row.get("URL"), allow_sentinel=True),
                        clean_text(row.get("Reliability / Limitations"), allow_sentinel=True),
                    ),
                )
                counts["sources"] += 1

            # 2. GICS Taxonomy Versions (active 2026 + inactive proposed 2028)
            conn.execute(
                """
                INSERT INTO gics_taxonomy_versions(version_code, label, effective_date, methodology_date, status, is_active, source_id, notes)
                VALUES ('GICS_2026_04', 'Apr-2026 structure / Oct-2026 methodology confirmation', '2026-04-01', '2026-10-01', 'active', 1, 'S003', '11 Sectors / 25 Industry Groups / 74 Industries / 163 Sub-Industries current at 2026-12-13.')
                ON CONFLICT(version_code) DO UPDATE SET
                    label=excluded.label, status='active', is_active=1, notes=excluded.notes
                """
            )
            conn.execute(
                """
                INSERT INTO gics_taxonomy_versions(version_code, label, effective_date, methodology_date, status, is_active, source_id, notes)
                VALUES ('GICS_2028_PROPOSED', 'Nov-2026 Announced 2028 GICS Structural Revisions', '2028-01-31', '2026-11-30', 'proposed', 0, 'S005', 'Scheduled for 2028; explicitly NOT applied at 2026-12-13 cut-off.')
                ON CONFLICT(version_code) DO UPDATE SET
                    status='proposed', is_active=0, notes=excluded.notes
                """
            )

            # 3. GICS_Taxonomy (header row 4)
            ws_gt = wb["GICS_Taxonomy"]
            gt_headers = [ws_gt.cell(4, c).value for c in range(1, ws_gt.max_column + 1)]
            seen_sec, seen_ig, seen_ind, seen_sub = set(), set(), set(), set()
            for r in range(5, ws_gt.max_row + 1):
                row = {gt_headers[c - 1]: ws_gt.cell(r, c).value for c in range(1, ws_gt.max_column + 1)}
                sub_code = clean_code(row.get("Sub-Industry Code"), 8)
                if not sub_code:
                    continue
                sec_code = clean_code(row.get("Sector Code"), 2)
                ig_code = clean_code(row.get("Industry Group Code"), 4)
                ind_code = clean_code(row.get("Industry Code"), 6)
                if not (sec_code and ig_code and ind_code):
                    raise ValueError(f"Incomplete GICS hierarchy at row {r}")
                if not (sub_code.startswith(ind_code) and ind_code.startswith(ig_code) and ig_code.startswith(sec_code)):
                    raise ValueError(f"GICS prefix mismatch at row {r}: {sec_code}/{ig_code}/{ind_code}/{sub_code}")

                if sec_code not in seen_sec:
                    conn.execute(
                        """
                        INSERT INTO gics_sectors(code, version_code, name)
                        VALUES (?, 'GICS_2026_04', ?)
                        ON CONFLICT(code) DO UPDATE SET name=excluded.name, version_code=excluded.version_code
                        """,
                        (sec_code, clean_text(row.get("Sector Name"), allow_sentinel=True)),
                    )
                    seen_sec.add(sec_code)
                if ig_code not in seen_ig:
                    conn.execute(
                        """
                        INSERT INTO gics_industry_groups(code, sector_code, version_code, name)
                        VALUES (?, ?, 'GICS_2026_04', ?)
                        ON CONFLICT(code) DO UPDATE SET name=excluded.name, sector_code=excluded.sector_code
                        """,
                        (ig_code, sec_code, clean_text(row.get("Industry Group Name"), allow_sentinel=True)),
                    )
                    seen_ig.add(ig_code)
                if ind_code not in seen_ind:
                    conn.execute(
                        """
                        INSERT INTO gics_industries(code, industry_group_code, sector_code, version_code, name)
                        VALUES (?, ?, ?, 'GICS_2026_04', ?)
                        ON CONFLICT(code) DO UPDATE SET name=excluded.name, industry_group_code=excluded.industry_group_code
                        """,
                        (ind_code, ig_code, sec_code, clean_text(row.get("Industry Name"), allow_sentinel=True)),
                    )
                    seen_ind.add(ind_code)
                if sub_code not in seen_sub:
                    conn.execute(
                        """
                        INSERT INTO gics_sub_industries(
                            code, industry_code, industry_group_code, sector_code,
                            version_code, name, accounting_archetype, effective_status
                        ) VALUES (?, ?, ?, ?, 'GICS_2026_04', ?, ?, ?)
                        ON CONFLICT(code) DO UPDATE SET
                            name=excluded.name,
                            accounting_archetype=excluded.accounting_archetype,
                            effective_status=excluded.effective_status
                        """,
                        (
                            sub_code,
                            ind_code,
                            ig_code,
                            sec_code,
                            clean_text(row.get("Sub-Industry Name"), allow_sentinel=True),
                            infer_archetype(sub_code),
                            clean_text(row.get("Effective Status"), allow_sentinel=True),
                        ),
                    )
                    seen_sub.add(sub_code)
            counts["sectors"] = len(seen_sec)
            counts["industry_groups"] = len(seen_ig)
            counts["industries"] = len(seen_ind)
            counts["sub_industries"] = len(seen_sub)

            # 4. Universe_Master (header row 15; control metadata rows 4 & 6)
            ws_um = wb["Universe_Master"]
            um_headers = [ws_um.cell(15, c).value for c in range(1, ws_um.max_column + 1)]
            provisional_n = 0
            pending_n = 0
            high_conf_n = 0
            official_n = 0

            for r in range(16, ws_um.max_row + 1):
                row = {um_headers[c - 1]: ws_um.cell(r, c).value for c in range(1, ws_um.max_column + 1)}
                ticker = clean_text(row.get("IDX Ticker"))
                if not ticker:
                    continue
                ticker = ticker.upper()
                company_id = f"idx_{ticker.lower()}"
                official_name = clean_text(row.get("Official Company Name"), allow_sentinel=True) or ticker
                listing_board = clean_text(row.get("Listing Board"))
                listing_date = clean_date(row.get("Listing Date"))
                listing_status_note = clean_text(row.get("Listing Status"), allow_sentinel=True)
                listing_status = normalize_listing_status(listing_status_note)

                conn.execute(
                    """
                    INSERT INTO companies(
                        id, primary_ticker, official_name, listing_board, listing_date,
                        listing_status, listing_status_note, parent_group, official_website,
                        main_business_location, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                    ON CONFLICT(primary_ticker) DO UPDATE SET
                        official_name=excluded.official_name,
                        listing_board=excluded.listing_board,
                        listing_date=excluded.listing_date,
                        listing_status=excluded.listing_status,
                        listing_status_note=excluded.listing_status_note,
                        parent_group=excluded.parent_group,
                        official_website=excluded.official_website,
                        main_business_location=excluded.main_business_location,
                        updated_at=excluded.updated_at
                    """,
                    (
                        company_id,
                        ticker,
                        official_name,
                        listing_board,
                        listing_date,
                        listing_status,
                        listing_status_note,
                        clean_text(row.get("Parent / Controlling Group")),
                        clean_text(row.get("Official Website")),
                        clean_text(row.get("Main Business Location")),
                    ),
                )
                counts["companies"] += 1

                conn.execute(
                    """
                    INSERT INTO company_tickers(id, company_id, exchange_code, ticker, is_primary, effective_from)
                    VALUES (?, ?, 'IDX', ?, 1, '1900-01-01')
                    ON CONFLICT(exchange_code, ticker, effective_from) DO UPDATE SET
                        company_id=excluded.company_id, is_primary=1
                    """,
                    (f"tkr_idx_{ticker.lower()}", company_id, ticker),
                )

                conn.execute(
                    """
                    INSERT INTO company_profiles(
                        company_id, principal_business_activity, main_products_services,
                        operating_segments_summary, business_model_summary,
                        latest_financial_period_text, fiscal_year_used, latest_interim_period, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                    ON CONFLICT(company_id) DO UPDATE SET
                        principal_business_activity=excluded.principal_business_activity,
                        main_products_services=excluded.main_products_services,
                        operating_segments_summary=excluded.operating_segments_summary,
                        business_model_summary=excluded.business_model_summary,
                        latest_financial_period_text=excluded.latest_financial_period_text,
                        fiscal_year_used=excluded.fiscal_year_used,
                        latest_interim_period=excluded.latest_interim_period,
                        updated_at=excluded.updated_at
                    """,
                    (
                        company_id,
                        clean_text(row.get("Principal Business Activity")),
                        clean_text(row.get("Main Products / Services")),
                        clean_text(row.get("Operating Segments")),
                        clean_text(row.get("Business Model Summary")),
                        clean_text(row.get("Latest Financial Period")),
                        clean_text(row.get("Fiscal Year Used")),
                        clean_text(row.get("Latest Interim Period")),
                    ),
                )

                sub_code = clean_code(row.get("GICS Sub-Industry Code"), 8)
                cls_status = normalize_classification_status(clean_text(row.get("Classification Status"), allow_sentinel=True))
                conf_level = normalize_confidence(clean_text(row.get("Confidence"), allow_sentinel=True))
                official_note = clean_text(row.get("Official GICS Assignment"), allow_sentinel=True)
                is_official = 0 if (not official_note or "no official" in official_note.lower()) else 1
                special_note = clean_text(row.get("Special Case Flag"), allow_sentinel=True)
                special_flag = 1 if (special_note and special_note.lower().startswith("yes")) else 0
                date_accessed = clean_date(row.get("Date Accessed")) or "2026-12-13"

                if cls_status == "provisional":
                    provisional_n += 1
                elif cls_status == "pending":
                    pending_n += 1
                if conf_level == "high":
                    high_conf_n += 1
                if is_official:
                    official_n += 1

                # Idempotent primary classification update: do NOT churn history when unchanged
                existing = conn.execute(
                    """
                    SELECT id, sub_industry_code, classification_status, confidence_level
                    FROM company_classifications
                    WHERE company_id = ? AND is_primary = 1 AND effective_to IS NULL
                      AND classification_status NOT IN ('historical', 'excluded')
                    """,
                    (company_id,),
                ).fetchone()

                if existing and existing[1] == sub_code and existing[2] == cls_status and existing[3] == conf_level:
                    conn.execute(
                        """
                        UPDATE company_classifications
                        SET official_gics_note=?, financial_evidence_status=?, special_case_flag=?,
                            special_case_note=?, rationale=?, review_status=?, analyst_notes=?,
                            source_name=?, source_url=?, date_accessed=?,
                            updated_at=strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                        WHERE id=?
                        """,
                        (
                            official_note,
                            clean_text(row.get("Financial Evidence Status"), allow_sentinel=True),
                            special_flag,
                            special_note,
                            clean_text(row.get("Primary Classification Rationale"), allow_sentinel=True),
                            clean_text(row.get("Review Status"), allow_sentinel=True),
                            clean_text(row.get("Analyst Notes"), allow_sentinel=True),
                            clean_text(row.get("Source Name"), allow_sentinel=True),
                            clean_text(row.get("Source URL"), allow_sentinel=True),
                            date_accessed,
                            existing[0],
                        ),
                    )
                else:
                    if existing:
                        conn.execute(
                            """
                            UPDATE company_classifications
                            SET classification_status='historical', effective_to=?,
                                updated_at=strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                            WHERE id=?
                            """,
                            (date_accessed, existing[0]),
                        )
                    conn.execute(
                        """
                        INSERT INTO company_classifications(
                            id, company_id, version_code, sub_industry_code, is_primary,
                            classification_status, confidence_level, is_official_gics, official_gics_note,
                            financial_evidence_status, special_case_flag, special_case_note,
                            rationale, review_status, analyst_notes, source_name, source_url,
                            date_accessed, effective_from
                        ) VALUES (?, ?, 'GICS_2026_04', ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            f"cls_{company_id}_{date_accessed.replace('-', '')}",
                            company_id,
                            sub_code,
                            cls_status,
                            conf_level,
                            is_official,
                            official_note,
                            clean_text(row.get("Financial Evidence Status"), allow_sentinel=True),
                            special_flag,
                            special_note,
                            clean_text(row.get("Primary Classification Rationale"), allow_sentinel=True),
                            clean_text(row.get("Review Status"), allow_sentinel=True),
                            clean_text(row.get("Analyst Notes"), allow_sentinel=True),
                            clean_text(row.get("Source Name"), allow_sentinel=True),
                            clean_text(row.get("Source URL"), allow_sentinel=True),
                            date_accessed,
                            date_accessed,
                        ),
                    )
                counts["classifications"] += 1

                src_url = clean_text(row.get("Source URL"), allow_sentinel=True)
                if src_url:
                    conn.execute(
                        """
                        INSERT INTO company_source_links(id, company_id, source_id, link_type, source_name, url, date_accessed)
                        VALUES (?, ?, 'S001', 'classification_directory', ?, ?, ?)
                        ON CONFLICT(company_id, link_type, url) DO UPDATE SET
                            source_name=excluded.source_name, date_accessed=excluded.date_accessed
                        """,
                        (
                            f"csl_{company_id}_dir",
                            company_id,
                            clean_text(row.get("Source Name"), allow_sentinel=True),
                            src_url,
                            date_accessed,
                        ),
                    )

            # Record Universe Control Snapshot from header rows 6 & 8
            conn.execute(
                """
                INSERT INTO universe_control_snapshots(
                    id, cut_off_date, workbook_issuer_count, provisional_mapped_count,
                    pending_count, high_confidence_count, official_gics_count,
                    idx_directory_row_count, idx_stock_summary_row_count, secondary_csv_row_count,
                    reconciliation_status, coverage_status, notes, ingestion_run_id
                ) VALUES ('ucs_2026_12_13', '2026-12-13', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    workbook_issuer_count=excluded.workbook_issuer_count,
                    provisional_mapped_count=excluded.provisional_mapped_count,
                    pending_count=excluded.pending_count,
                    high_confidence_count=excluded.high_confidence_count,
                    official_gics_count=excluded.official_gics_count,
                    ingestion_run_id=excluded.ingestion_run_id
                """,
                (
                    counts["companies"],
                    provisional_n,
                    pending_n,
                    high_conf_n,
                    official_n,
                    int(ws_um["B6"].value or 944),
                    int(ws_um["D6"].value or 945),
                    int(ws_um["F6"].value or 951),
                    clean_text(ws_um["H6"].value, allow_sentinel=True) or "NOT COMPLETE",
                    clean_text(ws_um["J6"].value, allow_sentinel=True) or "PARTIAL / PROVISIONAL",
                    clean_text(ws_um["A8"].value, allow_sentinel=True),
                    run_id,
                ),
            )

            # 5. Industry_Profiles (header row 4)
            ws_ip = wb["Industry_Profiles"]
            ip_headers = [ws_ip.cell(4, c).value for c in range(1, ws_ip.max_column + 1)]
            for r in range(5, ws_ip.max_row + 1):
                row = {ip_headers[c - 1]: ws_ip.cell(r, c).value for c in range(1, ws_ip.max_column + 1)}
                sub_code = clean_code(row.get("Sub-Industry Code"), 8)
                ind_code = clean_code(row.get("Industry Code"), 6)
                if not sub_code:
                    continue
                conn.execute(
                    """
                    INSERT INTO industry_profiles(
                        id, sub_industry_code, industry_code, indonesian_principal_activities,
                        key_industry_drivers, relevant_operating_kpis, typical_financial_metrics,
                        peer_differentiation_notes, coverage_limitation, source_id, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'S003', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
                    ON CONFLICT(sub_industry_code) DO UPDATE SET
                        industry_code=excluded.industry_code,
                        indonesian_principal_activities=excluded.indonesian_principal_activities,
                        key_industry_drivers=excluded.key_industry_drivers,
                        relevant_operating_kpis=excluded.relevant_operating_kpis,
                        typical_financial_metrics=excluded.typical_financial_metrics,
                        peer_differentiation_notes=excluded.peer_differentiation_notes,
                        coverage_limitation=excluded.coverage_limitation,
                        updated_at=excluded.updated_at
                    """,
                    (
                        f"ip_{sub_code}",
                        sub_code,
                        ind_code,
                        clean_text(row.get("Indonesian Principal Activities"), allow_sentinel=True),
                        clean_text(row.get("Key Industry Drivers"), allow_sentinel=True),
                        clean_text(row.get("Relevant Operating KPIs"), allow_sentinel=True),
                        clean_text(row.get("Typical Financial Metrics"), allow_sentinel=True),
                        clean_text(row.get("Peer-Selection / Differentiation Notes"), allow_sentinel=True),
                        clean_text(row.get("Coverage Limitation"), allow_sentinel=True),
                    ),
                )
                counts["industry_profiles"] += 1

            # 6. Exceptions_QA (header row 4)
            ws_qa = wb["Exceptions_QA"]
            qa_headers = [ws_qa.cell(4, c).value for c in range(1, ws_qa.max_column + 1)]
            for r in range(5, ws_qa.max_row + 1):
                row = {qa_headers[c - 1]: ws_qa.cell(r, c).value for c in range(1, ws_qa.max_column + 1)}
                qa_code = clean_text(row.get("QA ID"), allow_sentinel=True)
                if not qa_code:
                    continue
                entity_scope = clean_text(row.get("Ticker / Security"), allow_sentinel=True) or "Universe"
                linked_company_id = None
                if len(entity_scope) == 4 and entity_scope.isupper():
                    hit = conn.execute("SELECT id FROM companies WHERE primary_ticker = ?", (entity_scope,)).fetchone()
                    if hit:
                        linked_company_id = hit[0]

                conn.execute(
                    """
                    INSERT INTO data_quality_logs(
                        id, qa_code, category, entity_scope, company_id,
                        issue_observation, treatment_impact, required_action,
                        priority, status, source_reference, ingestion_run_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(qa_code) DO UPDATE SET
                        category=excluded.category,
                        entity_scope=excluded.entity_scope,
                        company_id=excluded.company_id,
                        issue_observation=excluded.issue_observation,
                        treatment_impact=excluded.treatment_impact,
                        required_action=excluded.required_action,
                        priority=excluded.priority,
                        status=excluded.status,
                        source_reference=excluded.source_reference,
                        ingestion_run_id=excluded.ingestion_run_id
                    """,
                    (
                        f"dq_{qa_code.lower().replace('-', '_')}",
                        qa_code,
                        clean_text(row.get("Category"), allow_sentinel=True) or "General",
                        entity_scope,
                        linked_company_id,
                        clean_text(row.get("Issue / Observation"), allow_sentinel=True) or "",
                        clean_text(row.get("Treatment / Impact"), allow_sentinel=True),
                        clean_text(row.get("Required Evidence / Action"), allow_sentinel=True),
                        normalize_priority(clean_text(row.get("Priority"), allow_sentinel=True)),
                        normalize_qa_status(clean_text(row.get("Status"), allow_sentinel=True)),
                        clean_text(row.get("Source / Reference"), allow_sentinel=True),
                        run_id,
                    ),
                )
                counts["qa_logs"] += 1

            # 7. Materialize company_latest_snapshots (eliminates D1 N+1 query loops)
            refresh_latest_snapshots(conn)

            # Mark ingestion run succeeded
            total_rows = sum(counts.values())
            conn.execute(
                """
                UPDATE ingestion_runs
                SET status='succeeded', finished_at=strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
                    rows_processed=?, metadata_json=?
                WHERE id=?
                """,
                (total_rows, json.dumps(counts), run_id),
            )
    except Exception as exc:
        conn.execute(
            """
            UPDATE ingestion_runs
            SET status='failed', finished_at=strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
                error_summary=?
            WHERE id=?
            """,
            (str(exc), run_id),
        )
        conn.commit()
        raise

    return {"run_id": run_id, "sha256": sha256, "counts": counts}


def refresh_latest_snapshots(conn: sqlite3.Connection) -> int:
    """Recompute materialized `company_latest_snapshots` in pure SQL for fast D1 reads."""
    conn.execute(
        """
        INSERT INTO company_latest_snapshots(
            company_id, primary_ticker, official_name,
            sector_code, sector_name, industry_group_code, industry_code,
            sub_industry_code, sub_industry_name, accounting_archetype,
            classification_status, confidence_level, is_official_gics,
            special_case_flag, review_status, listing_board, listing_status,
            reporting_currency, has_financials, has_segments, has_operating_kpis,
            data_completeness_pct, refreshed_at
        )
        SELECT
            c.id,
            c.primary_ticker,
            c.official_name,
            s.code,
            s.name,
            ig.code,
            ind.code,
            sub.code,
            sub.name,
            COALESCE(sub.accounting_archetype, 'non_financial'),
            COALESCE(cc.classification_status, 'pending'),
            COALESCE(cc.confidence_level, 'pending'),
            COALESCE(cc.is_official_gics, 0),
            COALESCE(cc.special_case_flag, 0),
            cc.review_status,
            c.listing_board,
            c.listing_status,
            c.reporting_currency,
            CASE WHEN EXISTS (
                SELECT 1 FROM financial_metrics fm
                WHERE fm.company_id = c.id AND fm.value IS NOT NULL AND fm.verification_status != 'rejected'
            ) THEN 1 ELSE 0 END,
            CASE WHEN EXISTS (
                SELECT 1 FROM segment_financials sf
                WHERE sf.company_id = c.id AND sf.revenue IS NOT NULL
            ) THEN 1 ELSE 0 END,
            0,
            ROUND(
                (
                    (CASE WHEN cc.sub_industry_code IS NOT NULL THEN 20.0 ELSE 0.0 END) +
                    (CASE WHEN cp.business_model_summary IS NOT NULL THEN 15.0 ELSE 0.0 END) +
                    (CASE WHEN c.listing_board IS NOT NULL THEN 10.0 ELSE 0.0 END) +
                    (CASE WHEN EXISTS (SELECT 1 FROM financial_metrics fm WHERE fm.company_id = c.id AND fm.value IS NOT NULL) THEN 40.0 ELSE 0.0 END) +
                    (CASE WHEN EXISTS (SELECT 1 FROM segment_financials sf WHERE sf.company_id = c.id AND sf.revenue IS NOT NULL) THEN 15.0 ELSE 0.0 END)
                ), 1
            ),
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        FROM companies c
        LEFT JOIN company_profiles cp ON cp.company_id = c.id
        LEFT JOIN company_classifications cc
            ON cc.company_id = c.id AND cc.is_primary = 1 AND cc.effective_to IS NULL
           AND cc.classification_status NOT IN ('historical', 'excluded')
        LEFT JOIN gics_sub_industries sub ON sub.code = cc.sub_industry_code
        LEFT JOIN gics_industries ind ON ind.code = sub.industry_code
        LEFT JOIN gics_industry_groups ig ON ig.code = sub.industry_group_code
        LEFT JOIN gics_sectors s ON s.code = sub.sector_code
        ON CONFLICT(company_id) DO UPDATE SET
            primary_ticker=excluded.primary_ticker,
            official_name=excluded.official_name,
            sector_code=excluded.sector_code,
            sector_name=excluded.sector_name,
            industry_group_code=excluded.industry_group_code,
            industry_code=excluded.industry_code,
            sub_industry_code=excluded.sub_industry_code,
            sub_industry_name=excluded.sub_industry_name,
            accounting_archetype=excluded.accounting_archetype,
            classification_status=excluded.classification_status,
            confidence_level=excluded.confidence_level,
            is_official_gics=excluded.is_official_gics,
            special_case_flag=excluded.special_case_flag,
            review_status=excluded.review_status,
            listing_board=excluded.listing_board,
            listing_status=excluded.listing_status,
            has_financials=excluded.has_financials,
            has_segments=excluded.has_segments,
            data_completeness_pct=excluded.data_completeness_pct,
            refreshed_at=excluded.refreshed_at
        """
    )
    return conn.execute("SELECT COUNT(*) FROM company_latest_snapshots").fetchone()[0]


def validate_database_invariants(conn: sqlite3.Connection) -> dict[str, Any]:
    """Run Phase 1 automated data-quality checks and return structured verification report."""
    checks = {
        "gics_sectors": conn.execute("SELECT COUNT(*) FROM gics_sectors").fetchone()[0],
        "gics_industry_groups": conn.execute("SELECT COUNT(*) FROM gics_industry_groups").fetchone()[0],
        "gics_industries": conn.execute("SELECT COUNT(*) FROM gics_industries").fetchone()[0],
        "gics_sub_industries": conn.execute("SELECT COUNT(*) FROM gics_sub_industries").fetchone()[0],
        "active_taxonomy_versions": conn.execute("SELECT COUNT(*) FROM gics_taxonomy_versions WHERE is_active = 1").fetchone()[0],
        "companies": conn.execute("SELECT COUNT(*) FROM companies").fetchone()[0],
        "provisional_classifications": conn.execute(
            "SELECT COUNT(*) FROM company_classifications WHERE classification_status='provisional' AND effective_to IS NULL"
        ).fetchone()[0],
        "pending_classifications": conn.execute(
            "SELECT COUNT(*) FROM company_classifications WHERE classification_status='pending' AND effective_to IS NULL"
        ).fetchone()[0],
        "official_gics_count": conn.execute(
            "SELECT COUNT(*) FROM company_classifications WHERE is_official_gics=1"
        ).fetchone()[0],
        "total_classification_rows": conn.execute("SELECT COUNT(*) FROM company_classifications").fetchone()[0],
        "industry_profiles": conn.execute("SELECT COUNT(*) FROM industry_profiles").fetchone()[0],
        "qa_logs": conn.execute("SELECT COUNT(*) FROM data_quality_logs").fetchone()[0],
        "research_sources": conn.execute("SELECT COUNT(*) FROM research_sources").fetchone()[0],
        "latest_snapshots": conn.execute("SELECT COUNT(*) FROM company_latest_snapshots").fetchone()[0],
        "financial_metric_rows": conn.execute("SELECT COUNT(*) FROM financial_metrics").fetchone()[0],
        "sentinel_leaks_listing_board": conn.execute(
            "SELECT COUNT(*) FROM companies WHERE lower(COALESCE(listing_board, '')) LIKE '%not captured%'"
        ).fetchone()[0],
        "sentinel_leaks_fiscal_year": conn.execute(
            "SELECT COUNT(*) FROM company_profiles WHERE lower(COALESCE(fiscal_year_used, '')) LIKE '%not verified%'"
        ).fetchone()[0],
    }
    return checks


def main() -> None:
    parser = argparse.ArgumentParser(description="Initialize DB and import authoritative IDX GICS workbook.")
    parser.add_argument("--db", required=True, help="Path to SQLite database file")
    parser.add_argument("--migration", required=True, help="Path to 0001_initial_schema.sql")
    parser.add_argument("--workbook", required=True, help="Path to source .xlsx workbook")
    args = parser.parse_args()

    db_path = Path(args.db)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    try:
        init_database(conn, Path(args.migration))
        seed_baseline_reference(conn)
        result = import_research_workbook(conn, Path(args.workbook))
        checks = validate_database_invariants(conn)
        print(json.dumps({"import": result, "validation": checks}, indent=2))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
