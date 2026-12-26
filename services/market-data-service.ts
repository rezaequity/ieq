import { env } from "cloudflare:workers";
import {
  computeSectorPerformanceFromPrices,
  parseEodMarketCsv,
  validateEodMarketRows,
  type EodMarketRowInput,
  type PriceSeriesPoint,
  type SectorPerformanceRow,
  type ValidatedEodMarketRow,
} from "@/lib/eod-market-data";
import { buildLatestFxLookup, resolveFxRate, type FxQuoteRecord } from "@/lib/fx-converter";
import { writeAuditLog } from "@/services/admin-service";
import { recomputeRatiosOnMarketDataChange } from "@/services/financial-data-service";

let eodSchemaReady = false;

async function addColIfMissing(table: string, col: string, ddl: string): Promise<void> {
  const info = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  const cols = new Set((info.results ?? []).map((r) => r.name));
  if (!cols.has(col)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${ddl}`).run();
  }
}

export async function ensureEodMarketSchema(): Promise<void> {
  if (eodSchemaReady) return;
  try {
    await addColIfMissing("market_capitalization", "close_price", "close_price REAL");
    await addColIfMissing("market_capitalization", "market_cap", "market_cap REAL");
    await addColIfMissing(
      "market_capitalization",
      "currency_code",
      "currency_code TEXT NOT NULL DEFAULT 'IDR'"
    );
    await addColIfMissing("market_capitalization", "data_source_name", "data_source_name TEXT");
    await addColIfMissing(
      "market_capitalization",
      "created_at",
      "created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))"
    );
    await addColIfMissing(
      "company_latest_snapshots",
      "dividend_yield_pct",
      "dividend_yield_pct REAL"
    );
    await env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_mcap_company_date ON market_capitalization(company_id, as_of_date DESC)`
    ).run();
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS market_sector_notes (
        sector_code TEXT NOT NULL REFERENCES gics_sectors(code) ON DELETE CASCADE,
        country_code TEXT NOT NULL,
        market_notes TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
        PRIMARY KEY (sector_code, country_code)
      )`
    ).run();
    eodSchemaReady = true;
  } catch (err) {
    console.warn("[market-data-service] ensureEodMarketSchema warning:", err);
  }
}

export function buildEodMarketCsvTemplate(): string {
  return [
    "ticker,as_of_date,close_price,shares_outstanding,market_cap,currency,source_name",
    "AADI,2026-12-24,8450,7786891760,65799235372000,IDR,IDX Official EOD",
    "BBCA,2026-12-24,9850,123275050000,1214259242500000,IDR,IDX Official EOD",
    "NASDAQ:AAPL,2026-12-24,254.50,15115000000,3846767500000,USD,NASDAQ Official EOD",
  ].join("\n");
}

async function loadCompanyTickerLookup(): Promise<
  Map<string, { companyId: string; primaryTicker: string; hasFinancials: number }>
> {
  const [compRes, listingsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT c.id AS companyId, c.primary_ticker AS primaryTicker, COALESCE(s.has_financials, 0) AS hasFinancials
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id`
    ).all<{ companyId: string; primaryTicker: string; hasFinancials: number }>(),
    env.DB.prepare(
      `SELECT cl.company_id AS companyId, cl.exchange_code AS exchangeCode, cl.ticker AS ticker, c.primary_ticker AS primaryTicker, COALESCE(s.has_financials, 0) AS hasFinancials
       FROM company_listings cl
       JOIN companies c ON c.id = cl.company_id
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id`
    )
      .all<{
        companyId: string;
        exchangeCode: string;
        ticker: string;
        primaryTicker: string;
        hasFinancials: number;
      }>()
      .catch(() => ({ results: [] as Array<{ companyId: string; exchangeCode: string; ticker: string; primaryTicker: string; hasFinancials: number }> })),
  ]);

  const map = new Map<string, { companyId: string; primaryTicker: string; hasFinancials: number }>();
  for (const c of compRes.results ?? []) {
    map.set(c.primaryTicker.toUpperCase(), c);
  }
  for (const l of listingsRes.results ?? []) {
    const canon = `${l.exchangeCode.toUpperCase()}:${l.ticker.toUpperCase()}`;
    if (!map.has(canon)) {
      map.set(canon, {
        companyId: l.companyId,
        primaryTicker: l.primaryTicker,
        hasFinancials: l.hasFinancials,
      });
    }
    const bare = l.ticker.toUpperCase();
    if (!map.has(bare)) {
      map.set(bare, {
        companyId: l.companyId,
        primaryTicker: l.primaryTicker,
        hasFinancials: l.hasFinancials,
      });
    }
  }
  return map;
}

export async function loadLatestFxQuotes(): Promise<Map<string, FxQuoteRecord>> {
  const res = await env.DB.prepare(
    `SELECT base_currency AS baseCurrency, quote_currency AS quoteCurrency, rate_value AS rateValue, rate_date AS rateDate, rate_type AS rateType
     FROM fx_rates
     ORDER BY rate_date DESC`
  )
    .all<FxQuoteRecord>()
    .catch(() => ({ results: [] as FxQuoteRecord[] }));
  return buildLatestFxLookup(res.results ?? []);
}

export interface EodImportPreviewOrCommitResult {
  mode: "preview" | "commit";
  summary: {
    totalRows: number;
    acceptedRows: number;
    rejectedRows: number;
    insertedOrUpdatedRows: number;
    recomputedCompaniesCount: number;
    missingHeaders: string[];
  };
  rows: ValidatedEodMarketRow[];
  recomputedTickers: string[];
}

export async function previewOrCommitEodMarketPrices(params: {
  mode: "preview" | "commit";
  csvText?: string;
  manualRows?: EodMarketRowInput[];
  defaultSourceName?: string;
  actorUserId?: string;
  ipAddress?: string | null;
}): Promise<EodImportPreviewOrCommitResult> {
  await ensureEodMarketSchema();

  let rawRows: EodMarketRowInput[] = [];
  let missingHeaders: string[] = [];

  if (params.csvText && params.csvText.trim()) {
    const parsed = parseEodMarketCsv(params.csvText);
    rawRows = parsed.rows;
    missingHeaders = parsed.missingRequiredHeaders;
  } else if (params.manualRows && params.manualRows.length > 0) {
    rawRows = params.manualRows;
  }

  if (missingHeaders.length > 0) {
    return {
      mode: params.mode,
      summary: {
        totalRows: 0,
        acceptedRows: 0,
        rejectedRows: 0,
        insertedOrUpdatedRows: 0,
        recomputedCompaniesCount: 0,
        missingHeaders,
      },
      rows: [],
      recomputedTickers: [],
    };
  }

  const [tickerMap, fxQuotes] = await Promise.all([
    loadCompanyTickerLookup(),
    loadLatestFxQuotes(),
  ]);
  const knownTickers = new Set(tickerMap.keys());
  const validated = validateEodMarketRows(rawRows, knownTickers);

  const accepted = validated.filter((r) => r.status === "accepted");
  const rejected = validated.filter((r) => r.status === "rejected");

  if (params.mode === "preview") {
    return {
      mode: "preview",
      summary: {
        totalRows: validated.length,
        acceptedRows: accepted.length,
        rejectedRows: rejected.length,
        insertedOrUpdatedRows: 0,
        recomputedCompaniesCount: 0,
        missingHeaders: [],
      },
      rows: validated.slice(0, 250),
      recomputedTickers: [],
    };
  }

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const touchedCompanies = new Map<
    string,
    { companyId: string; primaryTicker: string; hasFinancials: number }
  >();
  let persistedCount = 0;

  for (const row of accepted) {
    const comp = tickerMap.get(row.tickerNormalized);
    if (!comp || row.closePrice === null || row.marketCap === null) continue;

    const ccy = row.currencyNormalized;
    const toIdr = resolveFxRate(ccy, "IDR", fxQuotes);
    const toUsd = resolveFxRate(ccy, "USD", fxQuotes);

    const closePriceIdr =
      ccy === "IDR"
        ? row.closePrice
        : toIdr.rate !== null
          ? Number((row.closePrice * toIdr.rate).toFixed(2))
          : null;
    const marketCapIdrBn =
      ccy === "IDR"
        ? Number((row.marketCap / 1_000_000_000).toFixed(2))
        : toIdr.rate !== null
          ? Number(((row.marketCap * toIdr.rate) / 1_000_000_000).toFixed(2))
          : Number((row.marketCap / 1_000_000_000).toFixed(2));
    const marketCapUsdMn =
      ccy === "USD"
        ? Number((row.marketCap / 1_000_000).toFixed(2))
        : toUsd.rate !== null
          ? Number(((row.marketCap * toUsd.rate) / 1_000_000).toFixed(2))
          : null;

    const srcName = row.sourceName || params.defaultSourceName || "EOD Market Data Import";

    // Upsert cleanly on (company_id, as_of_date) to guarantee zero duplicate rows
    const existing = await env.DB.prepare(
      `SELECT id FROM market_capitalization WHERE company_id = ? AND as_of_date = ? LIMIT 1`
    )
      .bind(comp.companyId, row.asOfDate)
      .first<{ id: number }>();

    if (existing) {
      await env.DB.prepare(
        `UPDATE market_capitalization
         SET close_price_idr = ?,
             close_price = ?,
             shares_outstanding = ?,
             market_cap_idr_bn = ?,
             market_cap = ?,
             currency_code = ?,
             avg_daily_turnover_30d_idr_bn = COALESCE(?, avg_daily_turnover_30d_idr_bn),
             data_source_name = ?
         WHERE id = ?`
      )
        .bind(
          closePriceIdr,
          row.closePrice,
          row.sharesOutstanding,
          marketCapIdrBn,
          row.marketCap,
          ccy,
          row.avgDailyTurnover30d ?? null,
          srcName,
          existing.id
        )
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO market_capitalization
          (company_id, as_of_date, close_price_idr, close_price, shares_outstanding, market_cap_idr_bn, market_cap, currency_code, avg_daily_turnover_30d_idr_bn, data_source_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          comp.companyId,
          row.asOfDate,
          closePriceIdr,
          row.closePrice,
          row.sharesOutstanding,
          marketCapIdrBn,
          row.marketCap,
          ccy,
          row.avgDailyTurnover30d ?? null,
          srcName,
          now
        )
        .run();
    }

    // Refresh company_latest_snapshots using the most recent as_of_date for this company
    const latestPriceRow = await env.DB.prepare(
      `SELECT
        as_of_date AS asOfDate,
        close_price_idr AS closePriceIdr,
        close_price AS closePrice,
        market_cap_idr_bn AS marketCapIdrBn,
        market_cap AS marketCap,
        COALESCE(currency_code, 'IDR') AS currencyCode
       FROM market_capitalization
       WHERE company_id = ?
       ORDER BY as_of_date DESC
       LIMIT 1`
    )
      .bind(comp.companyId)
      .first<{
        asOfDate: string;
        closePriceIdr: number | null;
        closePrice: number | null;
        marketCapIdrBn: number | null;
        marketCap: number | null;
        currencyCode: string;
      }>();

    if (latestPriceRow) {
      const latestToUsd = resolveFxRate(latestPriceRow.currencyCode, "USD", fxQuotes);
      const latestMcapBase =
        latestPriceRow.marketCap ??
        (latestPriceRow.marketCapIdrBn !== null ? latestPriceRow.marketCapIdrBn * 1_000_000_000 : null);
      const latestMcapUsdMn =
        latestMcapBase !== null && latestToUsd.rate !== null
          ? Number(((latestMcapBase * latestToUsd.rate) / 1_000_000).toFixed(2))
          : marketCapUsdMn;

      await env.DB.prepare(
        `UPDATE company_latest_snapshots
         SET close_price_idr = ?,
             market_cap_idr_bn = ?,
             market_cap_usd_mn = COALESCE(?, market_cap_usd_mn),
             refreshed_at = ?,
             updated_at = ?
         WHERE company_id = ?`
      )
        .bind(
          latestPriceRow.closePriceIdr ?? latestPriceRow.closePrice,
          latestPriceRow.marketCapIdrBn,
          latestMcapUsdMn,
          now,
          now,
          comp.companyId
        )
        .run();
    }

    touchedCompanies.set(comp.companyId, comp);
    persistedCount++;
  }

  // Recompute financial ratios (P/E, P/B, EV/EBITDA, Dividend Yield, FCF Yield) for touched companies with LK
  const recomputedTickers: string[] = [];
  for (const comp of touchedCompanies.values()) {
    if (comp.hasFinancials === 1) {
      await recomputeRatiosOnMarketDataChange(comp.companyId);
      recomputedTickers.push(comp.primaryTicker);
    }
  }

  if (params.actorUserId) {
    await writeAuditLog({
      actorUserId: params.actorUserId,
      action: "EOD_MARKET_PRICES_COMMITTED",
      entityType: "market_capitalization",
      entityId: `batch_${now}`,
      after: {
        totalRows: validated.length,
        acceptedRows: accepted.length,
        rejectedRows: rejected.length,
        persistedCount,
        recomputedTickers,
      },
      ipAddress: params.ipAddress,
    });
  }

  return {
    mode: "commit",
    summary: {
      totalRows: validated.length,
      acceptedRows: accepted.length,
      rejectedRows: rejected.length,
      insertedOrUpdatedRows: persistedCount,
      recomputedCompaniesCount: recomputedTickers.length,
      missingHeaders: [],
    },
    rows: validated.slice(0, 250),
    recomputedTickers,
  };
}

export async function getEodMarketOverview() {
  await ensureEodMarketSchema();
  const [countsRow, recentRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalRows,
        COUNT(DISTINCT company_id) AS coveredCompanies,
        MAX(as_of_date) AS latestDate
       FROM market_capitalization`
    ).first<{ totalRows: number; coveredCompanies: number; latestDate: string | null }>(),
    env.DB.prepare(
      `SELECT
        m.id,
        c.primary_ticker AS ticker,
        c.official_name AS officialName,
        m.as_of_date AS asOfDate,
        COALESCE(m.close_price, m.close_price_idr) AS closePrice,
        m.shares_outstanding AS sharesOutstanding,
        COALESCE(m.market_cap, m.market_cap_idr_bn * 1000000000.0) AS marketCap,
        COALESCE(m.currency_code, 'IDR') AS currency,
        m.data_source_name AS sourceName,
        s.pe_x AS peX,
        s.pb_x AS pbX,
        s.ev_ebitda_x AS evEbitdaX,
        s.fcf_yield_pct AS fcfYieldPct,
        s.dividend_yield_pct AS dividendYieldPct
       FROM market_capitalization m
       JOIN companies c ON c.id = m.company_id
       LEFT JOIN company_latest_snapshots s ON s.company_id = m.company_id
       ORDER BY m.as_of_date DESC, c.primary_ticker ASC
       LIMIT 60`
    ).all(),
  ]);

  return {
    summary: {
      totalRows: Number(countsRow?.totalRows ?? 0),
      coveredCompanies: Number(countsRow?.coveredCompanies ?? 0),
      latestDate: countsRow?.latestDate ?? null,
    },
    recentPrices: recentRes.results ?? [],
  };
}

/**
 * Computes real historical sector returns (1D, 1W, 1M, 3M, YTD, 1Y) from `market_capitalization`.
 * Explicitly marks methodology as internal company-level aggregation (never official exchange index).
 */
export async function getSectorPerformanceSummary(): Promise<{
  methodology: string;
  referenceDate: string | null;
  totalPricedCompanies: number;
  bySector: Record<string, SectorPerformanceRow>;
}> {
  await ensureEodMarketSchema();
  const res = await env.DB.prepare(
    `SELECT
      m.company_id AS companyId,
      s.sector_code AS sectorCode,
      m.as_of_date AS asOfDate,
      COALESCE(m.close_price, m.close_price_idr) AS closePrice,
      COALESCE(m.market_cap, m.market_cap_idr_bn * 1000000000.0) AS marketCap
     FROM market_capitalization m
     JOIN company_latest_snapshots s ON s.company_id = m.company_id
     WHERE s.sector_code IS NOT NULL
       AND COALESCE(m.close_price, m.close_price_idr) IS NOT NULL
       AND COALESCE(m.close_price, m.close_price_idr) > 0
     ORDER BY m.as_of_date ASC`
  ).all<PriceSeriesPoint>();

  const rows = res.results ?? [];
  const perfMap = computeSectorPerformanceFromPrices(rows);
  const bySector: Record<string, SectorPerformanceRow> = {};
  let latestRef: string | null = null;
  let totalPriced = 0;

  for (const [secCode, perf] of perfMap.entries()) {
    bySector[secCode] = perf;
    totalPriced += perf.pricedCompanyCount;
    if (perf.latestPriceDate && (!latestRef || perf.latestPriceDate > latestRef)) {
      latestRef = perf.latestPriceDate;
    }
  }

  return {
    methodology:
      "Agregasi Internal Emiten (Equal-Weight & Market-Cap-Weighted dari data EOD market_capitalization — bukan indeks resmi IDX/GICS).",
    referenceDate: latestRef,
    totalPricedCompanies: totalPriced,
    bySector,
  };
}
