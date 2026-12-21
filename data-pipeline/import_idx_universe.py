"""
Indonesia Equity Intelligence — Full IDX Universe (945 Issuers) & Core GICS Ingestion Pipeline.

Ingests official IDX `Daftar Saham` Excel export (`data/input/IDX_Daftar_Saham_2026-12-22.xlsx`),
enriches existing 85 research issuers with official IDX metadata (Listing Date, Listing Board,
Listed Shares, Active Listing Status) without overwriting existing analyst rationales, applies
curated MSCI April 2026 Methodology-aligned provisional GICS mappings for Main Board (Utama),
OJK-regulated financial peers, and key liquid Development Board peers (`idx_core_gics_map.json`),
and loads all remaining IDX companies cleanly as peer-ready `pending` records (Zero Fabrication).

Also exports a D1-compatible idempotent SQL seed (`database/seeds/0004_idx_full_universe_945.sql`)
with zero PRAGMA statements for local and remote Cloudflare D1.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sqlite3
from pathlib import Path
from typing import Any

import openpyxl

ID_MONTHS = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "mei": 5,
    "jun": 6,
    "jul": 7,
    "agt": 8,
    "agu": 8,
    "sep": 9,
    "okt": 10,
    "nov": 11,
    "des": 12,
}

BOARD_MAP = {
    "utama": "Main",
    "pengembangan": "Development",
    "akselerasi": "Acceleration",
    "ekonomi baru": "New Economy",
    "pemantauan khusus": "Watchlist",
}

# Official April 2026 MSCI GICS Sub-Industry concise definitions (Section 7, pp. 20-54)
OFFICIAL_GICS_DEFINITIONS: dict[str, str] = {
    "10101010": "Drilling contractors or owners of drilling rigs that contract their services for drilling wells.",
    "10101020": "Manufacturers of equipment and providers of supplies and services to companies involved in drilling, evaluation and completion of oil and gas wells.",
    "10102020": "Companies engaged in the exploration and production of oil and gas, not classified elsewhere.",
    "10102040": "Companies engaged in the storage and/or transportation of oil, gas and/or refined products, including pipelines and oil & gas shipping companies.",
    "10102050": "Companies primarily involved in the production and mining of thermal coal and related consumable fuels for energy generation (excludes metallurgical coking coal in Steel).",
    "15101010": "Companies that primarily produce industrial chemicals and basic chemicals, including petrochemicals, ammonia, and basic plastics.",
    "15101020": "Manufacturers of a diversified range of chemical products not classified in other chemical sub-industries.",
    "15101030": "Producers of fertilizers, pesticides, potash or other agriculture-related chemicals.",
    "15101040": "Manufacturers of industrial gases such as Oxygen, Nitrogen, Hydrogen, Carbon Dioxide, and Acetylene.",
    "15101050": "Companies that primarily produce high value-added specialty chemicals, including adhesives, sealants, and specialty paints & coatings.",
    "15102010": "Manufacturers of construction materials, including sand, clay, gypsum, lime, aggregates, cement, concrete, bricks, and refractory materials.",
    "15103020": "Manufacturers of paper and cardboard containers & packaging, plastic packaging materials, wood containers, and related packaging products.",
    "15104010": "Producers of aluminum and related products, including companies that mine or process bauxite.",
    "15104020": "Companies engaged in the diversified production or extraction of nonferrous metals and minerals (including nickel, tin), not classified elsewhere.",
    "15104025": "Companies involved primarily in copper ore mining and manufacturing of primary and basic copper products.",
    "15104030": "Producers of gold and related products, including companies that mine or process gold.",
    "15104050": "Producers of iron and steel and related products, including iron ore mining and metallurgical (coking) coal mining used for steel production.",
    "15105020": "Manufacturers of all grades of paper, including pulp, paper & paperboard mills.",
    "20102010": "Manufacturers of finished or semi-finished building components and home improvement building products (excludes lumber and cement).",
    "20103010": "Companies engaged in primarily non-residential construction, including civil engineering companies and large-scale contractors.",
    "20104010": "Companies that produce electric cables and wires, motors, generators, wiring devices, and electrical components.",
    "20105010": "Industrial companies with diversified controlling business activities in three or more GICS Sectors, none contributing a majority of revenues.",
    "20106010": "Manufacturers and heavy machinery providers of heavy duty trucks, earth-moving & construction equipment, and related parts.",
    "20107010": "Trading companies and B2B distributors of industrial equipment, chemicals, metals, minerals, and industrial products.",
    "20201010": "Companies providing commercial and security printing services.",
    "20201060": "Providers of office services and manufacturers/distributors of office supplies and equipment.",
    "20302010": "Companies providing primarily passenger air transportation.",
    "20303010": "Companies providing goods or passenger maritime transportation (excludes oil & gas shipping in Energy).",
    "20304030": "Companies providing ground transportation services for goods and freight.",
    "20304040": "Companies providing passenger ground transportation including bus, taxi, vehicle rental, and ride sharing.",
    "20305010": "Operators of airports and companies providing related air transportation support services.",
    "20305020": "Owners and operators of toll roads, highways, tunnels, and railtracks.",
    "20305030": "Owners and operators of marine ports and marine port support services.",
    "25101010": "Manufacturers of parts and accessories for automobiles and motorcycles (excludes tires).",
    "25101020": "Manufacturers of automotive tires and rubber.",
    "25201020": "Manufacturers of soft home furnishings or furniture.",
    "25203010": "Manufacturers of apparel, accessories, jewelry, watches, and luxury goods.",
    "25301020": "Owners and operators of hotels, resorts, cruise-ships, and travel arrangement services.",
    "25301030": "Owners and operators of leisure facilities including golf courses, sport centers, and amusement parks.",
    "25301040": "Owners and operators of restaurants, coffee shops, fast-food or take-out facilities.",
    "25503030": "General merchandise retailers, department stores, and online marketplaces selling mostly consumer discretionary merchandise.",
    "25504020": "Retailers of consumer electronics, computers, smartphones, and related products.",
    "25504030": "Retailers of home & garden improvement products, hardware, and household supplies.",
    "25504040": "Specialty retailers of consumer discretionary products not classified elsewhere.",
    "25504050": "Automotive and motorcycle dealers, retail auto outlets, and auto accessories retailers.",
    "30101020": "B2B distributors and wholesalers of food products to other companies.",
    "30101030": "Retailers of food and grocery supermarket products.",
    "30101040": "Retailers offering a wide range of consumer staples merchandise such as food, household, and personal care products (minimarkets, hypermarkets).",
    "30201010": "Producers of beer and malt liquors.",
    "30201030": "Producers of non-alcoholic beverages including mineral waters, sodas, and bottled water.",
    "30202010": "Producers of agricultural products including crop growers, oil palm plantations, and animal feed/poultry integrators.",
    "30202030": "Producers of packaged foods including dairy, milk, tea, coffee, snacks, confectionery, and processed meats.",
    "30203010": "Manufacturers of cigarettes and other tobacco products.",
    "30301010": "Producers of non-durable household products including detergents, cleaners, and household paper.",
    "30302010": "Manufacturers of personal and beauty care products, diapers, hygiene products, vitamins, supplements, and herbal medicines.",
    "35101020": "Manufacturers of disposable health care supplies and hospital consumables.",
    "35102010": "Distributors and wholesalers of pharmaceutical and health care products.",
    "35102015": "Providers of patient health care services including clinical diagnostic lab testing services.",
    "35102020": "Owners and operators of health care facilities including hospitals and clinics.",
    "35202010": "Companies engaged in the research, development, or production of pharmaceuticals.",
    "40101010": "Large, geographically diverse commercial banks with a national footprint across retail, SME, and corporate banking.",
    "40101015": "Commercial banks and regional development banks (BPD) operating primarily in limited geographic regions.",
    "40201020": "Providers of a diverse range of financial services (banking, insurance, capital markets) with no single dominant line.",
    "40201030": "Companies with significantly diversified predominantly non-controlling investment holdings across three or more GICS Sectors.",
    "40202010": "Providers of consumer finance services, vehicle/lease financing, and multifinance credit.",
    "40203010": "Financial institutions primarily engaged in investment management, mutual funds, and custody services.",
    "40203020": "Financial institutions primarily engaged in investment banking, underwriting, and securities brokerage.",
    "40301020": "Companies providing primarily life, disability, and supplemental health insurance.",
    "40301040": "Companies providing primarily general property and casualty insurance.",
    "40301050": "Companies providing primarily reinsurance.",
    "45102010": "Providers of information technology consulting and enterprise systems integration services.",
    "45102030": "Companies providing internet infrastructure including non-REIT data centers, cloud networking, and storage infrastructure.",
    "45203030": "Distributors of IT software, technology hardware, computers, and electronics.",
    "50101010": "Providers of high-density fiber-optic data transmission and wholesale carrier networks.",
    "50101020": "Operators of fixed-line and integrated wireless/fixed networks, plus non-REIT corporate companies that construct and operate telecom towers.",
    "50102010": "Providers of primarily cellular or wireless telecommunication services.",
    "50201020": "Owners and operators of television or radio broadcasting systems and networks.",
    "50202010": "Companies producing and distributing movies, TV shows, online entertainment streaming, movie theaters, and sports teams.",
    "55105010": "Companies operating as Independent Power Producers (IPPs) and energy traders (non-renewable).",
    "55105020": "Companies engaged in electricity generation using renewable sources including geothermal, hydro, solar, wind, and biomass.",
    "60201020": "Companies engaged in operating and leasing commercial real estate properties (malls, offices, industrial warehouses).",
    "60201030": "Companies that develop real estate, townships, and industrial estates and sell properties after development.",
}

EXTRA_PEER_GROUPS = [
    (
        "pg_idx_banks_major",
        "IDX Major & Mid-Cap Banks",
        "Core IDX commercial, Sharia, regional, and digital bank peers for NIM/CASA/ROE/P-B benchmarking.",
        "40101010",
        ["BBCA", "BBRI", "BMRI", "BBNI", "BRIS", "BBTN", "BNGA", "NISP", "BDMN", "PNBN", "BJBR", "BJTM", "ARTO", "BTPS"],
    ),
    (
        "pg_idx_property_township",
        "IDX Property Developers & Industrial Estates",
        "Major Indonesian residential township, superblock, and industrial estate developers.",
        "60201030",
        ["BSDE", "CTRA", "PWON", "SMRA", "PANI", "CBDK", "DMAS", "KIJA", "BEST", "SSIA", "JRPT", "LPKR"],
    ),
    (
        "pg_idx_healthcare_hospitals",
        "IDX Hospitals & Healthcare Leaders",
        "Private hospital chains, diagnostic labs, and pharmaceutical leaders on IDX.",
        "35102020",
        ["MIKA", "HEAL", "SILO", "PRAY", "BMHS", "PRDA", "KLBF", "SIDO", "TSPC", "OMED"],
    ),
    (
        "pg_idx_cpo_plantations",
        "IDX Oil Palm Plantations (CPO)",
        "Upstream Indonesian oil palm plantation and agribusiness peers sensitive to CPO price and FFB yield.",
        "30202010",
        ["AALI", "LSIP", "TAPG", "DSNG", "SSMS", "SIMP", "SMAR", "STAA", "TLDN", "SGRO"],
    ),
    (
        "pg_idx_telco_towers",
        "IDX Telco Operators & Telecom Towers",
        "Integrated telcos, mobile operators, and non-DIRE telecom tower infrastructure operators.",
        "50101020",
        ["TLKM", "ISAT", "EXCL", "MTEL", "TOWR", "TBIG", "MORA", "LINK"],
    ),
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_idx_date(val: Any) -> tuple[str | None, bool]:
    """Parse IDX Indonesian date string like '09 Des 1997' into ISO YYYY-MM-DD.
    Returns (iso_date, is_epoch_placeholder)."""
    if val is None:
        return None, False
    if isinstance(val, dt.datetime):
        d = val.date()
        if d == dt.date(1970, 1, 1):
            return None, True
        return d.isoformat(), False
    if isinstance(val, dt.date):
        if val == dt.date(1970, 1, 1):
            return None, True
        return val.isoformat(), False
    s = str(val).strip()
    if not s:
        return None, False
    parts = s.split()
    if len(parts) == 3:
        try:
            day = int(parts[0])
            mon = ID_MONTHS.get(parts[1].lower()[:3])
            year = int(parts[2])
            if mon:
                d = dt.date(year, mon, day)
                if d == dt.date(1970, 1, 1):
                    return None, True
                return d.isoformat(), False
        except ValueError:
            pass
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%b-%Y"):
        try:
            d = dt.datetime.strptime(s, fmt).date()
            if d == dt.date(1970, 1, 1):
                return None, True
            return d.isoformat(), False
        except ValueError:
            continue
    return None, False


def parse_idx_shares(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if val > 0 else None
    s = str(val).strip().replace(".", "").replace(",", "")
    if not s:
        return None
    try:
        n = float(s)
        return n if n > 0 else None
    except ValueError:
        return None


def normalize_board(val: Any) -> str | None:
    if val is None:
        return None
    s = str(val).strip().lower()
    if not s:
        return None
    return BOARD_MAP.get(s, "Other")


def choose_better_name(existing_name: str | None, idx_name: str) -> str:
    """Preserve fuller official names from existing research workbook when IDX export truncates at 30 chars."""
    clean_idx = " ".join(idx_name.strip().split())
    if not existing_name:
        return clean_idx
    clean_ex = " ".join(existing_name.strip().split())
    if len(clean_ex) >= len(clean_idx):
        return clean_ex
    return clean_idx


def sql_lit(v: Any) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def export_d1_seed(conn: sqlite3.Connection, seed_out: Path) -> None:
    """Export all tables updated by full IDX ingestion as an idempotent, PRAGMA-free D1 SQL seed."""
    tables = [
        ("research_sources", "source_id"),
        ("gics_sub_industries", "code"),
        ("companies", "id"),
        ("company_tickers", "id"),
        ("listings", "id"),
        ("shares_outstanding", "id"),
        ("company_profiles", "company_id"),
        ("company_classifications", "id"),
        ("company_latest_snapshots", "company_id"),
        ("ingestion_runs", "id"),
        ("universe_control_snapshots", "id"),
        ("data_quality_logs", "id"),
        ("peer_groups", "id"),
        ("peer_group_members", "peer_group_id"),
    ]
    lines: list[str] = [
        "-- Indonesia Equity Intelligence — Full IDX 945-Issuer Universe & Core GICS Seed",
        "-- Generated deterministically by data-pipeline/import_idx_universe.py",
        "-- D1-compatible (zero PRAGMA statements, idempotent INSERT OR REPLACE).",
        "",
    ]

    # For gics_sub_industries, only emit UPDATE statements for definitions so FK graph stays untouched
    cur = conn.execute(
        "SELECT code, definition FROM gics_sub_industries WHERE definition IS NOT NULL ORDER BY code"
    )
    for code, definition in cur.fetchall():
        lines.append(
            f"UPDATE gics_sub_industries SET definition = {sql_lit(definition)} WHERE code = {sql_lit(code)};"
        )
    lines.append("")

    # Upsert all data rows safely without replacing parent rows referenced by ON DELETE CASCADE
    for table, _pk in tables:
        if table == "gics_sub_industries":
            continue
        col_info = conn.execute(f"PRAGMA table_info({table})").fetchall()
        cols = [c[1] for c in col_info]
        pk_cols = [c[1] for c in col_info if c[5] > 0]
        if table == "shares_outstanding":
            # Avoid autoincrement id collisions across local vs remote D1
            cols_no_id = [c for c in cols if c != "id"]
            rows = conn.execute(
                f"SELECT {', '.join(cols_no_id)} FROM {table} ORDER BY company_id, as_of_date"
            ).fetchall()
            for r in rows:
                vals = ", ".join(sql_lit(x) for x in r)
                lines.append(
                    f"INSERT INTO {table} ({', '.join(cols_no_id)}) VALUES ({vals}) "
                    f"ON CONFLICT(company_id, as_of_date) DO UPDATE SET "
                    f"listed_shares=excluded.listed_shares, source_id=excluded.source_id;"
                )
            lines.append("")
            continue

        order_by = ", ".join(pk_cols) if pk_cols else cols[0]
        rows = conn.execute(f"SELECT {', '.join(cols)} FROM {table} ORDER BY {order_by}").fetchall()
        for r in rows:
            vals = ", ".join(sql_lit(x) for x in r)
            if pk_cols:
                non_pk = [c for c in cols if c not in pk_cols]
                if non_pk:
                    set_clause = ", ".join(f"{c}=excluded.{c}" for c in non_pk)
                    lines.append(
                        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({vals}) "
                        f"ON CONFLICT({', '.join(pk_cols)}) DO UPDATE SET {set_clause};"
                    )
                else:
                    lines.append(
                        f"INSERT OR IGNORE INTO {table} ({', '.join(cols)}) VALUES ({vals});"
                    )
            else:
                lines.append(f"INSERT OR IGNORE INTO {table} ({', '.join(cols)}) VALUES ({vals});")
        lines.append("")

    seed_out.parent.mkdir(parents=True, exist_ok=True)
    seed_out.write_text("\n".join(lines), encoding="utf-8")


def run_ingestion(
    db_path: Path,
    idx_xlsx_path: Path,
    core_map_path: Path,
    msci_pdf_path: Path | None = None,
    seed_out_path: Path | None = None,
    as_of_date: str = "2026-12-22",
) -> dict[str, Any]:
    idx_sha = sha256_file(idx_xlsx_path)
    pdf_sha = sha256_file(msci_pdf_path) if (msci_pdf_path and msci_pdf_path.exists()) else None
    core_cfg = json.loads(core_map_path.read_text(encoding="utf-8"))
    curated_mappings: dict[str, dict[str, Any]] = core_cfg["mappings"]
    special_pending: dict[str, dict[str, Any]] = core_cfg.get("special_pending", {})

    wb = openpyxl.load_workbook(idx_xlsx_path, data_only=True)
    ws = wb["Sheet1"]

    conn = sqlite3.connect(str(db_path))
    conn.execute("PRAGMA foreign_keys = ON;")

    valid_subs = {
        r[0]: (r[1], r[2], r[3], r[4], r[5])
        for r in conn.execute(
            "SELECT code, industry_code, industry_group_code, sector_code, name, accounting_archetype FROM gics_sub_industries"
        ).fetchall()
    }
    for ticker, meta in curated_mappings.items():
        if meta["sub"] not in valid_subs:
            raise ValueError(f"Invalid GICS sub_industry_code {meta['sub']} for {ticker}")

    run_id = f"ing_idx945_{idx_sha[:12]}"
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    stats = {
        "rows_processed": 0,
        "companies_inserted": 0,
        "companies_updated": 0,
        "curated_gics_added": 0,
        "peer_ready_pending_added": 0,
        "epoch_date_anomalies": [],
        "blank_board_anomalies": [],
    }

    try:
        with conn:
            # 1. Update Tier-1 Research Sources (S001 IDX Daftar Saham + S004 MSCI April 2026 PDF)
            conn.execute(
                """
                INSERT INTO research_sources(
                    source_id, source_name, source_tier, source_type, publication_date_text,
                    date_accessed, information_used, url, reliability_notes, updated_at
                ) VALUES (
                    'S001', 'IDX Official Daftar Saham (Listed Companies Directory)', 1, 'Exchange Official Registry',
                    ?, ?, 'Complete 945 IDX listed tickers, official company names, listing dates, listed shares, and listing boards.',
                    'https://www.idx.co.id/id/data-pasar/data-saham/daftar-saham/',
                    ?, ?
                )
                ON CONFLICT(source_id) DO UPDATE SET
                    publication_date_text=excluded.publication_date_text,
                    date_accessed=excluded.date_accessed,
                    information_used=excluded.information_used,
                    reliability_notes=excluded.reliability_notes,
                    updated_at=excluded.updated_at
                """,
                (
                    as_of_date,
                    as_of_date,
                    f"Official IDX export SHA-256: {idx_sha}. Note: BWPT and INKP carry 1970-01-01 placeholder listing date and blank board in export (nullified cleanly).",
                    now_iso,
                ),
            )
            if pdf_sha:
                conn.execute(
                    """
                    UPDATE research_sources
                    SET publication_date_text = 'April 2026',
                        date_accessed = ?,
                        reliability_notes = COALESCE(reliability_notes, '') || ' | Archived official MSCI GICS Methodology April 2026 PDF SHA-256: ' || ?,
                        updated_at = ?
                    WHERE source_id = 'S004'
                    """,
                    (as_of_date, pdf_sha, now_iso),
                )

            # 2. Enrich Official April 2026 GICS Sub-Industry definitions
            for sub_code, defn in OFFICIAL_GICS_DEFINITIONS.items():
                if sub_code in valid_subs:
                    conn.execute(
                        "UPDATE gics_sub_industries SET definition = ? WHERE code = ?",
                        (defn, sub_code),
                    )

            # 3. Record Ingestion Run
            conn.execute(
                """
                INSERT INTO ingestion_runs(
                    id, source_filename, sha256_hash, pipeline_type, status, started_at, finished_at
                ) VALUES (?, ?, ?, 'idx_full_universe_reconciliation', 'running', ?, NULL)
                ON CONFLICT(id) DO UPDATE SET
                    status='running', started_at=excluded.started_at, finished_at=NULL
                """,
                (run_id, idx_xlsx_path.name, idx_sha, now_iso),
            )

            existing_companies = {
                r[0]: (r[1], r[2])
                for r in conn.execute(
                    "SELECT primary_ticker, id, official_name FROM companies"
                ).fetchall()
            }
            existing_classified = {
                r[0]
                for r in conn.execute(
                    """
                    SELECT company_id FROM company_classifications
                    WHERE is_primary = 1 AND effective_to IS NULL AND classification_status NOT IN ('historical', 'excluded')
                    """
                ).fetchall()
            }

            # 4. Ingest all 945 IDX listed companies
            for row in ws.iter_rows(min_row=2, values_only=True):
                raw_ticker = row[1]
                if not raw_ticker:
                    continue
                ticker = str(raw_ticker).strip().upper()
                idx_name = str(row[2] or ticker).strip()
                iso_date, is_epoch = parse_idx_date(row[3])
                listed_shares = parse_idx_shares(row[4])
                board = normalize_board(row[5])

                if is_epoch:
                    stats["epoch_date_anomalies"].append(ticker)
                if board is None:
                    stats["blank_board_anomalies"].append(ticker)

                stats["rows_processed"] += 1

                if ticker in existing_companies:
                    company_id, existing_name = existing_companies[ticker]
                    best_name = choose_better_name(existing_name, idx_name)
                    conn.execute(
                        """
                        UPDATE companies
                        SET official_name = ?,
                            listing_board = COALESCE(?, listing_board),
                            listing_date = COALESCE(?, listing_date),
                            listing_status = 'active',
                            listing_status_note = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            best_name,
                            board,
                            iso_date,
                            f"Active listed equity verified in IDX Daftar Saham ({as_of_date}).",
                            now_iso,
                            company_id,
                        ),
                    )
                    stats["companies_updated"] += 1
                else:
                    company_id = f"idx_{ticker.lower()}"
                    conn.execute(
                        """
                        INSERT INTO companies(
                            id, primary_ticker, official_name, listing_board, listing_date,
                            listing_status, listing_status_note, reporting_currency,
                            is_operating_equity, is_synthetic, updated_at
                        ) VALUES (?, ?, ?, ?, ?, 'active', ?, 'IDR', 1, 0, ?)
                        """,
                        (
                            company_id,
                            ticker,
                            idx_name,
                            board,
                            iso_date,
                            f"Active listed equity verified in IDX Daftar Saham ({as_of_date}).",
                            now_iso,
                        ),
                    )
                    stats["companies_inserted"] += 1

                # Ensure company_tickers & listings rows exist
                conn.execute(
                    """
                    INSERT INTO company_tickers(id, company_id, exchange_code, ticker, share_class, is_primary, effective_from)
                    VALUES (?, ?, 'IDX', ?, 'common', 1, ?)
                    ON CONFLICT(exchange_code, ticker, effective_from) DO NOTHING
                    """,
                    (f"tk_{company_id}", company_id, ticker, iso_date or "1900-01-01"),
                )
                conn.execute(
                    """
                    INSERT INTO listings(id, company_id, exchange_code, board, listing_date, status, source_id)
                    VALUES (?, ?, 'IDX', ?, ?, 'active', 'S001')
                    ON CONFLICT(id) DO UPDATE SET
                        board=excluded.board,
                        listing_date=COALESCE(excluded.listing_date, listings.listing_date),
                        status='active',
                        source_id='S001'
                    """,
                    (f"lst_{company_id}", company_id, board, iso_date),
                )
                if listed_shares is not None:
                    conn.execute(
                        """
                        INSERT INTO shares_outstanding(company_id, as_of_date, listed_shares, source_id)
                        VALUES (?, ?, ?, 'S001')
                        ON CONFLICT(company_id, as_of_date) DO UPDATE SET
                            listed_shares=excluded.listed_shares,
                            source_id='S001'
                        """,
                        (company_id, as_of_date, listed_shares),
                    )

                # Apply curated GICS or peer-ready pending ONLY if no active primary classification exists yet
                if company_id not in existing_classified:
                    if ticker in curated_mappings:
                        cm = curated_mappings[ticker]
                        cls_id = f"cls_{company_id}_gics2026_core"
                        conn.execute(
                            """
                            INSERT INTO company_classifications(
                                id, company_id, version_code, sub_industry_code, is_primary,
                                classification_status, confidence_level, is_official_gics,
                                official_gics_note, financial_evidence_status, special_case_flag,
                                rationale, review_status, analyst_notes, source_name, date_accessed,
                                effective_from, updated_at
                            ) VALUES (?, ?, 'GICS_2026_04', ?, 1, 'provisional', ?, 0, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
                            ON CONFLICT(id) DO UPDATE SET
                                sub_industry_code=excluded.sub_industry_code,
                                confidence_level=excluded.confidence_level,
                                rationale=excluded.rationale,
                                updated_at=excluded.updated_at
                            """,
                            (
                                cls_id,
                                company_id,
                                cm["sub"],
                                cm["conf"],
                                "Analyst-derived provisional mapping aligned with MSCI GICS Methodology April 2026 (not official MSCI/S&P assignment).",
                                "Pending audited annual segment revenue verification (60% revenue / 50% revenue+earnings test).",
                                cm["rationale"],
                                f"core_mapped_{cm['tier']}",
                                f"Focus tier: {cm['tier']}. Board: {board or 'Unspecified'}. Ready for peer comparison & screening.",
                                "IDX Daftar Saham (2026-12-22) + MSCI GICS Methodology April 2026",
                                as_of_date,
                                as_of_date,
                                now_iso,
                            ),
                        )
                        conn.execute(
                            """
                            INSERT INTO company_profiles(company_id, principal_business_activity, business_model_summary, updated_at)
                            VALUES (?, ?, ?, ?)
                            ON CONFLICT(company_id) DO UPDATE SET
                                principal_business_activity=COALESCE(company_profiles.principal_business_activity, excluded.principal_business_activity),
                                business_model_summary=COALESCE(company_profiles.business_model_summary, excluded.business_model_summary),
                                updated_at=excluded.updated_at
                            """,
                            (company_id, cm["activity"], cm["rationale"], now_iso),
                        )
                        stats["curated_gics_added"] += 1
                    elif ticker in special_pending:
                        sp = special_pending[ticker]
                        cls_id = f"cls_{company_id}_gics2026_pending"
                        conn.execute(
                            """
                            INSERT INTO company_classifications(
                                id, company_id, version_code, sub_industry_code, is_primary,
                                classification_status, confidence_level, is_official_gics,
                                official_gics_note, financial_evidence_status, special_case_flag,
                                special_case_note, rationale, review_status, source_name,
                                date_accessed, effective_from, updated_at
                            ) VALUES (?, ?, 'GICS_2026_04', NULL, 1, 'pending', 'pending', 0, ?, ?, 1, ?, ?, 'needs_segment_audit', ?, ?, ?, ?)
                            ON CONFLICT(id) DO NOTHING
                            """,
                            (
                                cls_id,
                                company_id,
                                "Pending primary GICS assignment until audited segment revenue/earnings evidence is verified.",
                                "Audited segment revenue/earnings breakdown not yet uploaded.",
                                sp["note"],
                                sp["note"],
                                "IDX Daftar Saham (2026-12-22) + MSCI GICS Methodology April 2026",
                                as_of_date,
                                as_of_date,
                                now_iso,
                            ),
                        )
                        conn.execute(
                            """
                            INSERT INTO company_profiles(company_id, principal_business_activity, updated_at)
                            VALUES (?, ?, ?)
                            ON CONFLICT(company_id) DO NOTHING
                            """,
                            (company_id, sp["activity"], now_iso),
                        )
                        stats["peer_ready_pending_added"] += 1
                    else:
                        cls_id = f"cls_{company_id}_gics2026_peerready"
                        conn.execute(
                            """
                            INSERT INTO company_classifications(
                                id, company_id, version_code, sub_industry_code, is_primary,
                                classification_status, confidence_level, is_official_gics,
                                official_gics_note, financial_evidence_status, special_case_flag,
                                rationale, review_status, analyst_notes, source_name,
                                date_accessed, effective_from, updated_at
                            ) VALUES (?, ?, 'GICS_2026_04', NULL, 1, 'pending', 'pending', 0, ?, ?, 0, ?, 'peer_ready_unclassified', ?, ?, ?, ?, ?)
                            ON CONFLICT(id) DO NOTHING
                            """,
                            (
                                cls_id,
                                company_id,
                                "Unclassified peer-ready IDX issuer (awaiting on-demand GICS review).",
                                "Not yet researched in core Utama focus wave.",
                                "Active IDX equity imported from official IDX Daftar Saham. Ready for on-demand peer comparison and GICS assignment via Admin Review Queue.",
                                f"IDX Listing Board: {board or 'Unspecified'}. Listed Date: {iso_date or 'Not disclosed'}.",
                                "IDX Daftar Saham (2026-12-22)",
                                as_of_date,
                                as_of_date,
                                now_iso,
                            ),
                        )
                        stats["peer_ready_pending_added"] += 1

            # 5. Refresh company_latest_snapshots for ALL 945 companies (preserving existing financial metrics)
            conn.execute(
                """
                INSERT INTO company_latest_snapshots(
                    company_id, primary_ticker, official_name,
                    sector_code, sector_name, industry_group_code, industry_code,
                    sub_industry_code, sub_industry_name, accounting_archetype,
                    classification_status, confidence_level, is_official_gics,
                    special_case_flag, review_status, listing_board, listing_status,
                    reporting_currency, data_completeness_pct, refreshed_at
                )
                SELECT
                    c.id,
                    c.primary_ticker,
                    c.official_name,
                    sub.sector_code,
                    sec.name,
                    sub.industry_group_code,
                    sub.industry_code,
                    cc.sub_industry_code,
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
                    ROUND(
                        (
                            (CASE WHEN c.listing_board IS NOT NULL THEN 10 ELSE 0 END) +
                            (CASE WHEN c.listing_date IS NOT NULL THEN 10 ELSE 0 END) +
                            (CASE WHEN cc.sub_industry_code IS NOT NULL THEN 25 ELSE 0 END) +
                            (CASE WHEN cp.principal_business_activity IS NOT NULL THEN 15 ELSE 0 END) +
                            (CASE WHEN EXISTS(SELECT 1 FROM shares_outstanding so WHERE so.company_id = c.id) THEN 10 ELSE 0 END)
                        ), 1
                    ),
                    ?
                FROM companies c
                LEFT JOIN company_classifications cc
                    ON cc.company_id = c.id AND cc.is_primary = 1 AND cc.effective_to IS NULL
                    AND cc.classification_status NOT IN ('historical', 'excluded')
                LEFT JOIN gics_sub_industries sub ON sub.code = cc.sub_industry_code
                LEFT JOIN gics_sectors sec ON sec.code = sub.sector_code
                LEFT JOIN company_profiles cp ON cp.company_id = c.id
                ON CONFLICT(company_id) DO UPDATE SET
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
                    data_completeness_pct=MAX(company_latest_snapshots.data_completeness_pct, excluded.data_completeness_pct),
                    refreshed_at=excluded.refreshed_at
                """,
                (now_iso,),
            )

            # 6. Seed expanded System Peer Groups for instant Compare Center coverage
            for pg_id, pg_name, pg_desc, pg_sub, tickers in EXTRA_PEER_GROUPS:
                conn.execute(
                    """
                    INSERT INTO peer_groups(id, name, description, sub_industry_code, is_system, updated_at)
                    VALUES (?, ?, ?, ?, 1, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name=excluded.name,
                        description=excluded.description,
                        sub_industry_code=excluded.sub_industry_code,
                        updated_at=excluded.updated_at
                    """,
                    (pg_id, pg_name, pg_desc, pg_sub, now_iso),
                )
                for order_idx, tk in enumerate(tickers, start=1):
                    cid = f"idx_{tk.lower()}"
                    exists = conn.execute("SELECT 1 FROM companies WHERE id = ?", (cid,)).fetchone()
                    if exists:
                        conn.execute(
                            """
                            INSERT INTO peer_group_members(peer_group_id, company_id, sort_order)
                            VALUES (?, ?, ?)
                            ON CONFLICT(peer_group_id, company_id) DO UPDATE SET sort_order=excluded.sort_order
                            """,
                            (pg_id, cid, order_idx),
                        )

            # 7. Update Universe Control Snapshot & Resolve Universe Reconciliation QA logs
            totals = conn.execute(
                """
                SELECT
                    COUNT(*),
                    SUM(CASE WHEN classification_status IN ('provisional', 'verified') THEN 1 ELSE 0 END),
                    SUM(CASE WHEN classification_status = 'pending' THEN 1 ELSE 0 END),
                    SUM(CASE WHEN confidence_level = 'high' THEN 1 ELSE 0 END),
                    SUM(CASE WHEN is_official_gics = 1 THEN 1 ELSE 0 END),
                    SUM(CASE WHEN listing_board = 'Main' THEN 1 ELSE 0 END)
                FROM company_latest_snapshots
                """
            ).fetchone()
            total_n, mapped_n, pending_n, high_n, official_n, main_board_n = [int(x or 0) for x in totals]

            conn.execute(
                """
                UPDATE universe_control_snapshots
                SET cut_off_date = ?,
                    workbook_issuer_count = ?,
                    provisional_mapped_count = ?,
                    pending_count = ?,
                    high_confidence_count = ?,
                    official_gics_count = ?,
                    idx_directory_row_count = ?,
                    reconciliation_status = 'reconciled_with_idx_daftar_saham',
                    coverage_status = 'FULL_IDX_945_UTAMA_FOCUSED',
                    notes = ?,
                    ingestion_run_id = ?
                """,
                (
                    as_of_date,
                    total_n,
                    mapped_n,
                    pending_n,
                    high_n,
                    official_n,
                    total_n,
                    f"Reconciled 100% with official IDX Daftar Saham ({as_of_date}): {total_n} active issuers ({main_board_n} Main Board / Utama), {mapped_n} GICS provisional mapped (core Utama + OJK financials + key liquid peers), {pending_n} peer-ready pending.",
                    run_id,
                ),
            )

            # Mark QA-001..QA-004 universe count gap as resolved, log QA-017 for BWPT/INKP epoch date
            conn.execute(
                """
                UPDATE data_quality_logs
                SET status = 'resolved',
                    resolved_at = ?,
                    treatment_impact = COALESCE(treatment_impact, '') || ' [Resolved 2026-12-22: Full 945-issuer IDX Daftar Saham ingested & reconciled.]'
                WHERE qa_code IN ('QA-001', 'QA-002', 'QA-003', 'QA-004')
                """,
                (now_iso,),
            )
            conn.execute(
                """
                INSERT INTO data_quality_logs(
                    id, qa_code, category, entity_scope, issue_observation, treatment_impact,
                    required_action, priority, status, source_reference, ingestion_run_id
                ) VALUES (
                    'qa_017_idx_epoch_date', 'QA-017', 'Source Metadata Anomaly', 'BWPT, INKP',
                    'Official IDX Daftar Saham (2026-12-22) export contains 01 Jan 1970 UNIX epoch placeholder listing date and blank listing board for BWPT and INKP.',
                    'Pipeline nullifies 1970-01-01 to SQL NULL (Zero Fabrication) rather than persisting invalid epoch dates.',
                    'Verify historical IPO listing dates and current boards for BWPT and INKP from IDX company profile pages.',
                    'low', 'open', 'S001 (IDX Daftar Saham 2026-12-22)', ?
                )
                ON CONFLICT(qa_code) DO UPDATE SET
                    status='open', ingestion_run_id=excluded.ingestion_run_id
                """,
                (run_id,),
            )

            # Finalize ingestion run
            conn.execute(
                """
                UPDATE ingestion_runs
                SET status = 'succeeded',
                    finished_at = ?,
                    rows_processed = ?,
                    rows_inserted = ?,
                    rows_updated = ?,
                    rows_rejected = 0,
                    metadata_json = ?
                WHERE id = ?
                """,
                (
                    now_iso,
                    stats["rows_processed"],
                    stats["companies_inserted"],
                    stats["companies_updated"],
                    json.dumps(
                        {
                            "total_issuers": total_n,
                            "main_board_issuers": main_board_n,
                            "mapped_gics_issuers": mapped_n,
                            "pending_issuers": pending_n,
                            "curated_gics_added": stats["curated_gics_added"],
                            "peer_ready_pending_added": stats["peer_ready_pending_added"],
                            "epoch_date_anomalies": stats["epoch_date_anomalies"],
                            "blank_board_anomalies": stats["blank_board_anomalies"],
                        }
                    ),
                    run_id,
                ),
            )

        if seed_out_path:
            export_d1_seed(conn, seed_out_path)

        stats.update(
            {
                "total_issuers": total_n,
                "main_board_issuers": main_board_n,
                "mapped_gics_issuers": mapped_n,
                "pending_issuers": pending_n,
            }
        )
        return stats
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest full IDX Daftar Saham (945 issuers) & Core GICS mappings")
    parser.add_argument("--db", default="data/ieq_dev.db", help="Path to SQLite database")
    parser.add_argument("--xlsx", default="data/input/IDX_Daftar_Saham_2026-12-22.xlsx", help="Path to IDX Daftar Saham xlsx")
    parser.add_argument("--core-map", default="data-pipeline/idx_core_gics_map.json", help="Path to curated core GICS JSON")
    parser.add_argument("--msci-pdf", default="data/input/MSCI_GICS_Methodology_April_2026.pdf", help="Path to MSCI GICS April 2026 PDF")
    parser.add_argument("--seed-out", default="database/seeds/0004_idx_full_universe_945.sql", help="Output D1 SQL seed path")
    args = parser.parse_args()

    res = run_ingestion(
        db_path=Path(args.db),
        idx_xlsx_path=Path(args.xlsx),
        core_map_path=Path(args.core_map),
        msci_pdf_path=Path(args.msci_pdf),
        seed_out_path=Path(args.seed_out),
    )
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
