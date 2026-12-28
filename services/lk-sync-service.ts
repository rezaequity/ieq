import { env } from "cloudflare:workers";
import { fetchYahooFinancialPeriods } from "@/lib/financials-sync-provider";
import { extractBareTicker } from "@/lib/market-data-providers";
import { recomputeRatiosOnMarketDataChange } from "@/services/financial-data-service";

export interface LkCompanySyncResult {
  ticker: string;
  status: "synced" | "skipped_official" | "no_data" | "failed";
  periodsSynced: number;
  metricsSynced: number;
  reason?: string;
}

export async function syncCompanyFinancialsFromYahoo(params: {
  ticker: string;
  actorUserId?: string;
}): Promise<LkCompanySyncResult> {
  const cleanTicker = params.ticker.trim().toUpperCase();
  const comp = await env.DB.prepare(
    `SELECT id, primary_ticker AS primaryTicker,
            COALESCE(exchange_code, 'IDX') AS exchangeCode,
            COALESCE(reporting_currency, 'IDR') AS reportingCurrency
     FROM companies
     WHERE UPPER(primary_ticker) = ?
     LIMIT 1`
  )
    .bind(cleanTicker)
    .first<{
      id: string;
      primaryTicker: string;
      exchangeCode: string;
      reportingCurrency: string;
    }>();

  if (!comp) {
    return { ticker: cleanTicker, status: "failed", periodsSynced: 0, metricsSynced: 0, reason: "Emiten tidak ditemukan" };
  }

  // Official Priority Rule: NEVER overwrite companies that already have verified official manual filings
  const verifiedExisting = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM financial_metrics WHERE company_id = ? AND verification_status = 'verified'`
  )
    .bind(comp.id)
    .first<{ cnt: number }>();

  if ((verifiedExisting?.cnt ?? 0) > 0) {
    return {
      ticker: comp.primaryTicker,
      status: "skipped_official",
      periodsSynced: 0,
      metricsSynced: 0,
      reason: "Laporan resmi terverifikasi sudah tersedia (tidak ditimpa)",
    };
  }

  try {
    const { exchangeCode, bareTicker } = extractBareTicker(comp.primaryTicker);
    const periods = await fetchYahooFinancialPeriods({
      exchangeCode: comp.exchangeCode || exchangeCode,
      bareTicker,
      defaultCurrency: comp.reportingCurrency || "IDR",
    });

    if (periods.length === 0) {
      return {
        ticker: comp.primaryTicker,
        status: "no_data",
        periodsSynced: 0,
        metricsSynced: 0,
        reason: "Belum ada data LK di Yahoo Finance",
      };
    }

    const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const today = nowIso.slice(0, 10);
    const batchId = `fimp_yf_${comp.id}_${Date.now()}`;
    let metricsSynced = 0;

    for (const p of periods) {
      const periodTag =
        p.reportingFrequency === "annual"
          ? `FY${p.fiscalYear}`
          : `${p.fiscalYear}Q${p.fiscalQuarter}`;
      const periodId = `fp_${bareTicker}_${p.reportingFrequency}_${periodTag}`;
      const versionId = `fver_yf_${bareTicker}_${periodTag}`;
      const unitScale = p.currencyCode === "IDR" ? "IDR_FULL" : "USD_FULL";

      // Clear any previous provisional Yahoo rows for this period before clean insert
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM financial_reported_values WHERE company_id = ? AND period_id = ? AND version_id = ?`).bind(
          comp.id,
          periodId,
          versionId
        ),
        env.DB.prepare(`DELETE FROM financial_metrics WHERE company_id = ? AND period_id = ? AND verification_status = 'provisional'`).bind(
          comp.id,
          periodId
        ),
        env.DB.prepare(
          `INSERT INTO financial_periods
            (id, company_id, reporting_frequency, fiscal_year, fiscal_quarter, period_start, period_end, currency_code, unit_scale, is_audited, is_restated, publication_date, source_id, period_basis, fiscal_year_end_month)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 0, 0, ?, NULL, 'standalone', 12)
           ON CONFLICT(id) DO UPDATE SET
             period_end = excluded.period_end,
             currency_code = excluded.currency_code,
             unit_scale = excluded.unit_scale,
             publication_date = excluded.publication_date`
        ).bind(
          periodId,
          comp.id,
          p.reportingFrequency,
          p.fiscalYear,
          p.fiscalQuarter,
          p.periodEnd,
          p.currencyCode,
          unitScale,
          today
        ),
        env.DB.prepare(
          `INSERT INTO financial_report_versions
            (id, company_id, period_id, statement_scope, version_no, version_type, is_active, quality_status, source_id, source_name, source_document_id, import_batch_id, superseded_by, notes, approved_by, created_at)
           VALUES (?, ?, ?, 'ALL', 1, 'initial', 1, 'complete', NULL, 'Yahoo Finance LK (Provisional)', NULL, NULL, NULL, 'Auto-sync Yahoo Finance fundamentals-timeseries', ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             is_active = 1,
             source_name = excluded.source_name,
             created_at = excluded.created_at`
        ).bind(versionId, comp.id, periodId, params.actorUserId ?? null, nowIso),
      ]);

      const stmts: D1PreparedStatement[] = [];
      for (const v of p.values) {
        const rvId = `frv_yf_${bareTicker}_${periodTag}_${v.metricCode}`;
        stmts.push(
          env.DB.prepare(
            `INSERT INTO financial_reported_values
              (id, version_id, company_id, period_id, statement_type, row_index, parent_row_index, source_account_label, raw_value, base_value, currency_code, source_unit_scale, mapped_metric_code, mapping_status, is_subtotal, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'mapped', ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               raw_value = excluded.raw_value,
               base_value = excluded.base_value,
               created_at = excluded.created_at`
          ).bind(
            rvId,
            versionId,
            comp.id,
            periodId,
            v.statementType,
            v.rowIndex,
            v.labelId,
            v.value,
            v.value,
            p.currencyCode,
            unitScale,
            v.metricCode,
            v.isSubtotal,
            nowIso
          )
        );
        stmts.push(
          env.DB.prepare(
            `INSERT INTO financial_metrics
              (company_id, period_id, statement_id, metric_code, value, unit, currency_code, data_type, version_no, source_id, verification_status, publication_date, collected_at, report_version_id, import_batch_id, is_derived_standalone)
             VALUES (?, ?, NULL, ?, ?, ?, ?, 'reported', 1, NULL, 'provisional', ?, ?, ?, NULL, 0)`
          ).bind(
            comp.id,
            periodId,
            v.metricCode,
            v.value,
            unitScale,
            p.currencyCode,
            today,
            nowIso,
            versionId
          )
        );
        metricsSynced++;
      }

      if (stmts.length > 0) {
        await env.DB.batch(stmts);
      }
    }

    // Recompute TTM, ratios, and update company_latest_snapshots (has_financials = 1)
    await recomputeRatiosOnMarketDataChange(comp.id);

    return {
      ticker: comp.primaryTicker,
      status: "synced",
      periodsSynced: periods.length,
      metricsSynced,
    };
  } catch (err) {
    return {
      ticker: comp.primaryTicker,
      status: "failed",
      periodsSynced: 0,
      metricsSynced: 0,
      reason: err instanceof Error ? err.message : "Sync LK gagal",
    };
  }
}

export async function syncBatchFinancialsFromYahoo(params: {
  exchangeCode?: string;
  tickers?: string[];
  limit?: number;
  actorUserId?: string;
}): Promise<{
  totalRequested: number;
  syncedCount: number;
  skippedOfficialCount: number;
  noDataCount: number;
  failedCount: number;
  results: LkCompanySyncResult[];
}> {
  let tickers = (params.tickers ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean);

  if (tickers.length === 0) {
    const ex = (params.exchangeCode ?? "IDX").trim().toUpperCase();
    const limit = Math.max(1, Math.min(60, params.limit ?? 20));
    const res = await env.DB.prepare(
      `SELECT c.primary_ticker AS primaryTicker
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
       WHERE UPPER(COALESCE(c.exchange_code, 'IDX')) = ?
         AND COALESCE(c.listing_status, 'active') = 'active'
         AND COALESCE(s.has_financials, 0) = 0
       ORDER BY COALESCE(s.market_cap_idr_bn, 0) DESC, COALESCE(s.market_cap_usd_mn, 0) DESC, c.primary_ticker ASC
       LIMIT ?`
    )
      .bind(ex, limit)
      .all<{ primaryTicker: string }>();
    tickers = (res.results ?? []).map((r) => r.primaryTicker);
  }

  const results: LkCompanySyncResult[] = [];
  for (let i = 0; i < tickers.length; i++) {
    const r = await syncCompanyFinancialsFromYahoo({
      ticker: tickers[i],
      actorUserId: params.actorUserId,
    });
    results.push(r);
    if (i + 1 < tickers.length) {
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
  }

  return {
    totalRequested: tickers.length,
    syncedCount: results.filter((r) => r.status === "synced").length,
    skippedOfficialCount: results.filter((r) => r.status === "skipped_official").length,
    noDataCount: results.filter((r) => r.status === "no_data").length,
    failedCount: results.filter((r) => r.status === "failed").length,
    results,
  };
}
