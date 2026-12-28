import { env } from "cloudflare:workers";
import {
  extractBareTicker,
  toEodMarketRowInput,
  YahooFinanceProvider,
  type MarketDataProvider,
  type MarketSyncTarget,
} from "@/lib/market-data-providers";
import {
  ensureEodMarketSchema,
  previewOrCommitEodMarketPrices,
} from "@/services/market-data-service";

let syncTableReady = false;

export async function ensureEodSyncLogTable(): Promise<void> {
  if (syncTableReady) return;
  await ensureEodMarketSchema();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS eod_sync_runs (
      id TEXT PRIMARY KEY,
      exchange_code TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      status TEXT NOT NULL,
      requested_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      recomputed_count INTEGER NOT NULL DEFAULT 0,
      as_of_date TEXT,
      error_summary TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL
    )`
  ).run();
  syncTableReady = true;
}

export interface EodSyncRunSummary {
  runId: string;
  exchangeCode: string;
  providerName: string;
  status: "success" | "partial" | "failed";
  requestedCount: number;
  fetchedCount: number;
  updatedCount: number;
  failedCount: number;
  recomputedCount: number;
  asOfDate: string | null;
  sampleErrors: Array<{ ticker: string; yahooSymbol: string; reason: string }>;
  startedAt: string;
  finishedAt: string;
}

export async function runEodBatchSync(params: {
  exchangeCode?: string;
  limit?: number;
  tickers?: string[];
  provider?: MarketDataProvider;
  actorUserId?: string;
  ipAddress?: string | null;
}): Promise<EodSyncRunSummary> {
  await ensureEodSyncLogTable();

  const exchangeCode = (params.exchangeCode ?? "IDX").trim().toUpperCase();
  const limit = Math.max(1, Math.min(1000, params.limit ?? 150));
  const provider = params.provider ?? new YahooFinanceProvider({ batchSize: 50, throttleMs: 200 });
  const runId = `eod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const startedAt = new Date().toISOString();

  // Select targets for this exchange, prioritizing companies with financials & stalest/missing EOD price
  let targets: MarketSyncTarget[] = [];
  if (params.tickers && params.tickers.length > 0) {
    const cleanTickers = params.tickers.map((t) => t.trim().toUpperCase()).filter(Boolean);
    const placeholders = cleanTickers.map(() => "?").join(",");
    const res = await env.DB.prepare(
      `SELECT c.id AS companyId, c.primary_ticker AS primaryTicker,
              COALESCE(c.exchange_code, 'IDX') AS exchangeCode,
              COALESCE(c.reporting_currency, 'IDR') AS reportingCurrency
       FROM companies c
       WHERE UPPER(c.primary_ticker) IN (${placeholders})
       LIMIT ?`
    )
      .bind(...cleanTickers, limit)
      .all<{
        companyId: string;
        primaryTicker: string;
        exchangeCode: string;
        reportingCurrency: string;
      }>();
    targets = (res.results ?? []).map((r) => {
      const parsed = extractBareTicker(r.primaryTicker);
      return {
        companyId: r.companyId,
        primaryTicker: r.primaryTicker,
        exchangeCode: r.exchangeCode || parsed.exchangeCode,
        bareTicker: parsed.bareTicker,
        reportingCurrency: r.reportingCurrency || "IDR",
      };
    });
  } else {
    const res = await env.DB.prepare(
      `SELECT c.id AS companyId, c.primary_ticker AS primaryTicker,
              COALESCE(c.exchange_code, 'IDX') AS exchangeCode,
              COALESCE(c.reporting_currency, 'IDR') AS reportingCurrency,
              COALESCE(s.has_financials, 0) AS hasFinancials,
              (SELECT MAX(m.as_of_date) FROM market_capitalization m WHERE m.company_id = c.id) AS lastEodDate
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
       WHERE UPPER(COALESCE(c.exchange_code, 'IDX')) = ?
         AND COALESCE(c.listing_status, 'active') = 'active'
       ORDER BY hasFinancials DESC, lastEodDate ASC NULLS FIRST, c.primary_ticker ASC
       LIMIT ?`
    )
      .bind(exchangeCode, limit)
      .all<{
        companyId: string;
        primaryTicker: string;
        exchangeCode: string;
        reportingCurrency: string;
      }>();

    targets = (res.results ?? []).map((r) => {
      const parsed = extractBareTicker(r.primaryTicker);
      return {
        companyId: r.companyId,
        primaryTicker: r.primaryTicker,
        exchangeCode: r.exchangeCode || parsed.exchangeCode,
        bareTicker: parsed.bareTicker,
        reportingCurrency: r.reportingCurrency || "IDR",
      };
    });
  }

  let fetchedCount = 0;
  let updatedCount = 0;
  let recomputedCount = 0;
  let failedSymbols: Array<{ ticker: string; yahooSymbol: string; reason: string }> = [];
  let asOfDate: string | null = null;
  let errorSummary: string | null = null;

  try {
    const fetchResult = await provider.fetchBatchQuotes(targets);
    fetchedCount = fetchResult.quotes.length;
    failedSymbols = fetchResult.failedSymbols;

    if (fetchResult.quotes.length > 0) {
      asOfDate = fetchResult.quotes.reduce<string>(
        (latest, q) => (q.asOfDate > latest ? q.asOfDate : latest),
        fetchResult.quotes[0].asOfDate
      );
      const manualRows = fetchResult.quotes.map((q, idx) => toEodMarketRowInput(q, idx + 1));
      const commitRes = await previewOrCommitEodMarketPrices({
        mode: "commit",
        manualRows,
        defaultSourceName: provider.name,
        actorUserId: params.actorUserId ?? "system-eod-sync",
        ipAddress: params.ipAddress ?? null,
      });
      updatedCount = commitRes.summary.insertedOrUpdatedRows;
      recomputedCount = commitRes.summary.recomputedCompaniesCount;
    }
  } catch (err) {
    errorSummary = err instanceof Error ? err.message : "Sync EOD gagal.";
  }

  const finishedAt = new Date().toISOString();
  const status: "success" | "partial" | "failed" = errorSummary
    ? "failed"
    : updatedCount > 0 && failedSymbols.length === 0
      ? "success"
      : updatedCount > 0
        ? "partial"
        : targets.length === 0
          ? "success"
          : "failed";

  await env.DB.prepare(
    `INSERT INTO eod_sync_runs
      (id, exchange_code, provider_name, status, requested_count, updated_count, failed_count, recomputed_count, as_of_date, error_summary, started_at, finished_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      runId,
      exchangeCode,
      provider.name,
      status,
      targets.length,
      updatedCount,
      failedSymbols.length,
      recomputedCount,
      asOfDate,
      errorSummary,
      startedAt,
      finishedAt
    )
    .run()
    .catch(() => {});

  return {
    runId,
    exchangeCode,
    providerName: provider.name,
    status,
    requestedCount: targets.length,
    fetchedCount,
    updatedCount,
    failedCount: failedSymbols.length,
    recomputedCount,
    asOfDate,
    sampleErrors: failedSymbols.slice(0, 10),
    startedAt,
    finishedAt,
  };
}

export async function listRecentEodSyncRuns(limit = 10) {
  await ensureEodSyncLogTable();
  const [runsRes, covRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, exchange_code AS exchangeCode, provider_name AS providerName, status,
              requested_count AS requestedCount, updated_count AS updatedCount,
              failed_count AS failedCount, recomputed_count AS recomputedCount,
              as_of_date AS asOfDate, error_summary AS errorSummary,
              started_at AS startedAt, finished_at AS finishedAt
       FROM eod_sync_runs
       ORDER BY started_at DESC
       LIMIT ?`
    )
      .bind(limit)
      .all(),
    env.DB.prepare(
      `SELECT UPPER(COALESCE(c.exchange_code, 'IDX')) AS exchangeCode,
              COUNT(*) AS totalCompanies,
              SUM(CASE WHEN s.close_price_idr IS NOT NULL AND s.close_price_idr > 0 THEN 1 ELSE 0 END) AS withPriceCount
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
       WHERE COALESCE(c.listing_status, 'active') = 'active'
       GROUP BY UPPER(COALESCE(c.exchange_code, 'IDX'))
       ORDER BY totalCompanies DESC`
    ).all(),
  ]);

  return {
    runs: runsRes.results ?? [],
    exchangeCoverage: covRes.results ?? [],
  };
}
