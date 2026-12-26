import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  auditLogs,
  companies,
  companyLatestSnapshots,
  financialImportBatches,
  financialPeriods,
  financialReportedValues,
  financialReportVersions,
} from "@/database/schema";
import { getArchetypeMetricPolicy } from "@/lib/archetypes";
import {
  computeFinancialRatiosForPeriod,
  computeMultiPeriodRatioMatrix,
  formatAccountingValue,
  SCALE_CONFIGS,
  unitScaleToBaseMultiplier,
  type DisplayScale,
  type FlowRatioMode,
} from "@/lib/financial-engine";
import {
  buildUnifiedFinancialPeriods,
  type RawReportedPeriodInput,
  type UnifiedPeriodRecord,
} from "@/lib/financial-periods-engine";
import {
  evaluateRatioRegistry,
  formatRatioDisplayValue,
  RATIO_REGISTRY,
  type MarketDataContext,
  type PeriodMetaContext,
} from "@/lib/ratio-registry";
import {
  normalizeAccountLabel,
  parseAndStageFinancialReports,
  type FinancialStatementType,
  type MultiFileImportInput,
  type PeriodBasisType,
  type ReportingFreq,
} from "@/lib/financial-import-parser";

/**
 * Future-ready source adapter interface so external financial API providers / scheduled syncs
 * feed into the exact same staging, mapping, validation, versioning, and ratio calculation pipeline.
 */
export interface FinancialSourceAdapter {
  adapterName: string;
  sourceType: "manual_excel" | "manual_csv" | "api_provider" | "scheduled_sync";
  fetchRawPayload: (params: { ticker: string; fiscalYear?: number; fiscalQuarter?: number | null }) => Promise<{
    filename: string;
    content: string | Uint8Array;
    sourceName: string;
  }>;
}

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

let derivedSchemaReady = false;

async function ensureDerivedPeriodsSchema(): Promise<void> {
  if (derivedSchemaReady) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS financial_derived_periods (
        period_id TEXT PRIMARY KEY REFERENCES financial_periods(id) ON DELETE CASCADE,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        origin_type TEXT NOT NULL,
        origin_badge TEXT NOT NULL,
        derivation_method TEXT NOT NULL,
        source_period_ids_json TEXT NOT NULL,
        source_labels_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ).run();
    await env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_fdp_company ON financial_derived_periods(company_id)`
    ).run();
    const snapColsRes = await env.DB.prepare(`PRAGMA table_info(company_latest_snapshots)`).all<{ name: string }>();
    const snapCols = new Set((snapColsRes.results ?? []).map((r) => r.name));
    if (!snapCols.has("dividend_yield_pct")) {
      await env.DB.prepare(`ALTER TABLE company_latest_snapshots ADD COLUMN dividend_yield_pct REAL`).run();
    }
    const mcapColsRes = await env.DB.prepare(`PRAGMA table_info(market_capitalization)`).all<{ name: string }>();
    const mcapCols = new Set((mcapColsRes.results ?? []).map((r) => r.name));
    if (!mcapCols.has("close_price")) {
      await env.DB.prepare(`ALTER TABLE market_capitalization ADD COLUMN close_price REAL`).run();
    }
    if (!mcapCols.has("market_cap")) {
      await env.DB.prepare(`ALTER TABLE market_capitalization ADD COLUMN market_cap REAL`).run();
    }
    if (!mcapCols.has("currency_code")) {
      await env.DB.prepare(`ALTER TABLE market_capitalization ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR'`).run();
    }
    derivedSchemaReady = true;
  } catch (err) {
    console.warn("[financial-data-service] ensureDerivedPeriodsSchema warning:", err);
  }
}

function toPeriodMetaContext(
  p: UnifiedPeriodRecord,
  overrideCurrency?: string
): PeriodMetaContext {
  return {
    periodId: p.id,
    label: p.label,
    reportingFrequency: p.reportingFrequency,
    periodBasis: p.periodBasis,
    fiscalYear: p.fiscalYear,
    fiscalQuarter: p.fiscalQuarter,
    currencyCode: overrideCurrency ?? p.currencyCode,
    unitScale: p.unitScale,
    periodEnd: p.periodEnd,
    originBadge: p.originBadge,
  };
}

function toWorkstationPeriodCol(p: UnifiedPeriodRecord): WorkstationPeriodCol {
  return {
    id: p.id,
    label: p.label,
    reportingFrequency: p.reportingFrequency,
    periodBasis: p.periodBasis,
    fiscalYear: p.fiscalYear,
    fiscalQuarter: p.fiscalQuarter,
    periodEnd: p.periodEnd,
    currencyCode: p.currencyCode,
    unitScale: p.unitScale,
    isAudited: p.isAudited,
    isRestated: p.isRestated,
    versionNo: p.versionNo,
    versionType: p.versionType,
    qualityStatus: p.qualityStatus,
    sourceName: p.sourceName,
    origin: p.origin,
    originBadge: p.originBadge,
    derivationMethod: p.derivationMethod,
    sourceLabels: p.sourceLabels,
  };
}

import type {
  CompanyFinancialWorkstationPayload,
  DictionaryAccountRow,
  ValuationAutofillInputs,
  WorkstationLineItem,
  WorkstationPeriodCol,
} from "@/lib/financial-workstation-types";

export type {
  CompanyFinancialWorkstationPayload,
  DictionaryAccountRow,
  ValuationAutofillInputs,
  WorkstationLineItem,
  WorkstationPeriodCol,
};

export async function listAccountDictionary(): Promise<DictionaryAccountRow[]> {
  const res = await env.DB.prepare(
    `SELECT
      metric_code AS metricCode,
      metric_name AS metricName,
      label_id AS labelId,
      category,
      statement_group AS statementGroup,
      COALESCE(archetype_scope, 'all') AS archetypeScope,
      parent_metric_code AS parentMetricCode,
      COALESCE(display_order, 500) AS displayOrder,
      COALESCE(is_subtotal, 0) AS isSubtotal,
      COALESCE(is_expandable, 0) AS isExpandable,
      value_format AS valueFormat,
      COALESCE(sign_convention, 'positive') AS signConvention,
      COALESCE(percentage_basis, 'none') AS percentageBasis,
      description
     FROM metric_dictionary
     ORDER BY COALESCE(display_order, 500) ASC, metric_code ASC`
  ).all<DictionaryAccountRow>();
  return res.results ?? [];
}

async function resolveCompanyByTicker(tickerRaw: string): Promise<{
  id: string;
  primaryTicker: string;
  officialName: string;
  reportingCurrency: string;
} | null> {
  let decoded = tickerRaw;
  try {
    decoded = decodeURIComponent(tickerRaw);
  } catch {
    decoded = tickerRaw;
  }
  const ticker = decoded.trim().toUpperCase();
  const db = getDb();
  const [direct] = await db
    .select({
      id: companies.id,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
      reportingCurrency: companies.reportingCurrency,
    })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker))
    .limit(1);
  if (direct) return direct;

  // Multi-exchange fallback via company_listings (e.g., NSE:RELIANCE, NASDAQ:AAPL, or bare symbol)
  try {
    const listing = await env.DB.prepare(
      `SELECT c.id, c.primary_ticker AS primaryTicker, c.official_name AS officialName, c.reporting_currency AS reportingCurrency
       FROM company_listings cl
       JOIN companies c ON c.id = cl.company_id
       WHERE UPPER(cl.exchange_code || ':' || cl.symbol) = ?
          OR UPPER(cl.symbol) = ?
       LIMIT 1`
    )
      .bind(ticker, ticker)
      .first<{ id: string; primaryTicker: string; officialName: string; reportingCurrency: string }>();
    if (listing) return listing;
  } catch {
    // Ignore if company_listings is not yet migrated in an isolated DB
  }
  return null;
}

export async function getCompanyFinancialWorkstationData(
  tickerRaw: string,
  options: {
    frequency?: "annual" | "quarterly" | "ttm" | "ytd";
    view?: "reported" | "standardized";
    currency?: "reported" | "IDR" | "USD";
    flowMode?: FlowRatioMode;
    limit?: number;
  } = {}
): Promise<CompanyFinancialWorkstationPayload | null> {
  const requestedFrequency = options.frequency ?? "quarterly";
  const requestedView = options.view ?? "standardized";
  const requestedCurrency = options.currency ?? "reported";
  const requestedFlowMode: FlowRatioMode =
    options.flowMode ??
    (requestedFrequency === "quarterly" || requestedFrequency === "ytd" ? "ttm" : "raw");
  const limit = options.limit ?? 12;

  await ensureDerivedPeriodsSchema();
  const db = getDb();
  const company = await resolveCompanyByTicker(tickerRaw);
  if (!company) return null;

  const [snapshotRows, allPeriodsRes, derivedIdsRes, versionsRes, dict, fxRes, mcapRes] =
    await Promise.all([
      db
        .select({
          sectorCode: companyLatestSnapshots.sectorCode,
          sectorName: companyLatestSnapshots.sectorName,
          accountingArchetype: companyLatestSnapshots.accountingArchetype,
        })
        .from(companyLatestSnapshots)
        .where(eq(companyLatestSnapshots.companyId, company.id))
        .limit(1),
      env.DB.prepare(
        `SELECT
          id,
          reporting_frequency AS reportingFrequency,
          COALESCE(period_basis, reporting_frequency) AS periodBasis,
          fiscal_year AS fiscalYear,
          fiscal_quarter AS fiscalQuarter,
          period_end AS periodEnd,
          currency_code AS currencyCode,
          unit_scale AS unitScale,
          is_audited AS isAudited,
          is_restated AS isRestated
         FROM financial_periods
         WHERE company_id = ?
         ORDER BY fiscal_year DESC, COALESCE(fiscal_quarter, 4) DESC, is_restated DESC`
      )
        .bind(company.id)
        .all<{
          id: string;
          reportingFrequency: string;
          periodBasis: string;
          fiscalYear: number;
          fiscalQuarter: number | null;
          periodEnd: string;
          currencyCode: string;
          unitScale: string;
          isAudited: number;
          isRestated: number;
        }>(),
      env.DB.prepare(
        `SELECT period_id AS periodId FROM financial_derived_periods WHERE company_id = ?`
      )
        .bind(company.id)
        .all<{ periodId: string }>()
        .catch(() => ({ results: [] as Array<{ periodId: string }> })),
      env.DB.prepare(
        `SELECT
          period_id AS periodId,
          version_no AS versionNo,
          version_type AS versionType,
          quality_status AS qualityStatus,
          source_name AS sourceName,
          created_at AS createdAt
         FROM financial_report_versions
         WHERE company_id = ? AND is_active = 1
         ORDER BY created_at DESC`
      )
        .bind(company.id)
        .all<{
          periodId: string;
          versionNo: number;
          versionType: string;
          qualityStatus: string;
          sourceName: string | null;
          createdAt: string;
        }>(),
      listAccountDictionary(),
      env.DB.prepare(
        `SELECT rate_value AS rateValue, rate_date AS rateDate
         FROM fx_rates
         WHERE base_currency = 'USD' AND quote_currency = 'IDR'
         ORDER BY rate_date DESC
         LIMIT 1`
      ).all<{ rateValue: number; rateDate: string }>(),
      env.DB.prepare(
        `SELECT
          as_of_date AS asOfDate,
          COALESCE(close_price, close_price_idr) AS closePriceIdr,
          shares_outstanding AS sharesOutstanding,
          market_cap_idr_bn AS marketCapIdrBn,
          market_cap AS marketCap,
          COALESCE(currency_code, 'IDR') AS currencyCode
         FROM market_capitalization
         WHERE company_id = ?
         ORDER BY as_of_date DESC
         LIMIT 1`
      )
        .bind(company.id)
        .all<{
          asOfDate: string;
          closePriceIdr: number | null;
          sharesOutstanding: number | null;
          marketCapIdrBn: number | null;
          marketCap: number | null;
          currencyCode: string;
        }>(),
    ]);

  const archetype = snapshotRows[0]?.accountingArchetype ?? "non_financial";
  const archetypePolicy = getArchetypeMetricPolicy(archetype);
  const versionByPeriod = new Map((versionsRes.results ?? []).map((v) => [v.periodId, v]));
  const derivedIdSet = new Set((derivedIdsRes.results ?? []).map((d) => d.periodId));
  const lastUpdatedAt = versionsRes.results?.[0]?.createdAt ?? null;

  // Keep ONLY official reported periods (exclude previously persisted derived rows) as clean input to the derivation engine
  const rawPeriods = (allPeriodsRes.results ?? []).filter(
    (p) => !derivedIdSet.has(p.id) && !p.id.startsWith("fp_drv_")
  );
  const reportedPeriodHeaders: Array<Omit<RawReportedPeriodInput, "metrics">> = [];
  const seenKeys = new Set<string>();
  for (const p of rawPeriods) {
    const key = `${p.reportingFrequency}|${p.periodBasis}|${p.fiscalYear}|${p.fiscalQuarter ?? 0}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const v = versionByPeriod.get(p.id);
    reportedPeriodHeaders.push({
      id: p.id,
      label: p.fiscalQuarter ? `Q${p.fiscalQuarter} ${p.fiscalYear}` : `FY ${p.fiscalYear}`,
      reportingFrequency: p.reportingFrequency,
      periodBasis: p.periodBasis,
      fiscalYear: p.fiscalYear,
      fiscalQuarter: p.fiscalQuarter,
      periodEnd: p.periodEnd,
      currencyCode: p.currencyCode,
      unitScale: p.unitScale,
      isAudited: p.isAudited,
      isRestated: p.isRestated,
      versionNo: v?.versionNo ?? 1,
      versionType: v?.versionType ?? (p.isRestated ? "restated" : "initial"),
      qualityStatus: v?.qualityStatus ?? "complete",
      sourceName: v?.sourceName ?? "Manual / Verified Filing",
    });
  }

  // Load all standardized reported metrics & As-Reported values for this company (bounded)
  const [stdMetricsRes, reportedValsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
        fm.period_id AS periodId,
        fm.metric_code AS metricCode,
        fm.value,
        fm.unit
       FROM financial_metrics fm
       INNER JOIN (
         SELECT period_id, metric_code, MAX(version_no) AS max_ver
         FROM financial_metrics
         WHERE company_id = ? AND verification_status != 'rejected' AND data_type != 'calculated'
         GROUP BY period_id, metric_code
       ) latest ON latest.period_id = fm.period_id
               AND latest.metric_code = fm.metric_code
               AND latest.max_ver = fm.version_no
       WHERE fm.company_id = ? AND fm.verification_status != 'rejected' AND fm.data_type != 'calculated'`
    )
      .bind(company.id, company.id)
      .all<{ periodId: string; metricCode: string; value: number | null; unit: string }>(),
    env.DB.prepare(
      `SELECT
        rv.period_id AS periodId,
        rv.statement_type AS statementType,
        rv.row_index AS rowIndex,
        rv.source_account_label AS sourceLabel,
        rv.base_value AS baseValue,
        rv.mapped_metric_code AS mappedMetricCode,
        rv.is_subtotal AS isSubtotal
       FROM financial_reported_values rv
       INNER JOIN financial_report_versions v ON v.id = rv.version_id AND v.is_active = 1
       WHERE rv.company_id = ?
       ORDER BY rv.statement_type ASC, rv.row_index ASC`
    )
      .bind(company.id)
      .all<{
        periodId: string;
        statementType: "IS" | "BS" | "CF";
        rowIndex: number;
        sourceLabel: string;
        baseValue: number | null;
        mappedMetricCode: string | null;
        isSubtotal: number;
      }>(),
  ]);

  // Build currency conversion factor ONLY if valid FX exists (never change label without conversion)
  const latestFx = fxRes.results?.[0]?.rateValue ?? null;
  let fxMultiplier = 1;
  let currencyConversionNote: string | null = null;
  if (requestedCurrency !== "reported" && requestedCurrency !== company.reportingCurrency) {
    if (latestFx && company.reportingCurrency === "IDR" && requestedCurrency === "USD") {
      fxMultiplier = 1 / latestFx;
      currencyConversionNote = `Dikonversi IDR → USD menggunakan kurs ${latestFx.toLocaleString("id-ID")} IDR/USD (${fxRes.results?.[0]?.rateDate}).`;
    } else if (latestFx && company.reportingCurrency === "USD" && requestedCurrency === "IDR") {
      fxMultiplier = latestFx;
      currencyConversionNote = `Dikonversi USD → IDR menggunakan kurs ${latestFx.toLocaleString("id-ID")} IDR/USD (${fxRes.results?.[0]?.rateDate}).`;
    } else {
      currencyConversionNote = `Kurs ${company.reportingCurrency}/${requestedCurrency} belum tersedia di fx_rates; nilai tetap ditampilkan dalam mata uang pelaporan asli (${company.reportingCurrency}).`;
    }
  }

  // Group standardized metrics by reported periodId (normalized to base currency units!)
  const headerById = new Map(reportedPeriodHeaders.map((p) => [p.id, p]));
  const rawMetricsByPeriod = new Map<string, Record<string, number | null>>();
  for (const row of stdMetricsRes.results ?? []) {
    const p = headerById.get(row.periodId);
    if (!p) continue;
    const mult = unitScaleToBaseMultiplier(row.unit || p.unitScale);
    const val = row.value !== null ? row.value * mult * fxMultiplier : null;
    if (!rawMetricsByPeriod.has(row.periodId)) rawMetricsByPeriod.set(row.periodId, {});
    rawMetricsByPeriod.get(row.periodId)![row.metricCode] = val;
  }

  const reportedPeriods: RawReportedPeriodInput[] = reportedPeriodHeaders.map((p) => ({
    ...p,
    metrics: rawMetricsByPeriod.get(p.id) ?? {},
  }));

  // Build unified Quarterly Standalone, Cumulative YTD, Annual (Official + Derived 4Q), and Rolling TTM periods
  const unified = buildUnifiedFinancialPeriods({
    companyId: company.id,
    reportedPeriods,
  });

  const selectedRecords: UnifiedPeriodRecord[] =
    requestedFrequency === "ttm"
      ? unified.ttm.slice(0, limit)
      : requestedFrequency === "annual"
        ? unified.annual.slice(0, limit)
        : requestedFrequency === "ytd"
          ? unified.ytd.slice(0, limit)
          : unified.quarterly.slice(0, limit);

  const visiblePeriods: WorkstationPeriodCol[] = selectedRecords.map(toWorkstationPeriodCol);
  const metricsByPeriod = new Map<string, Record<string, number | null>>();
  for (const rec of [
    ...unified.quarterly,
    ...unified.annual,
    ...unified.ytd,
    ...unified.ttm,
  ]) {
    metricsByPeriod.set(rec.id, rec.metrics);
  }

  // Build Standardized hierarchical statements from metric_dictionary
  const dictByCode = new Map(dict.map((d) => [d.metricCode, d]));
  const buildStandardStatements = () => {
    const out: { IS: WorkstationLineItem[]; BS: WorkstationLineItem[]; CF: WorkstationLineItem[] } = {
      IS: [],
      BS: [],
      CF: [],
    };
    const relevantDict = dict.filter((d) => {
      const grp = d.statementGroup;
      if (grp !== "IS" && grp !== "BS" && grp !== "CF") return false;
      if (d.archetypeScope === "all") return true;
      if (archetype === "bank") return d.archetypeScope === "bank";
      if (archetype === "multifinance") return d.archetypeScope === "multifinance" || d.archetypeScope === "non_financial";
      if (archetype === "insurance") return d.archetypeScope === "insurance";
      if (archetype === "property_reit") return d.archetypeScope === "property_reit" || d.archetypeScope === "non_financial";
      return d.archetypeScope === "non_financial";
    });

    for (const d of relevantDict) {
      const valuesByPeriod: Record<string, number | null> = {};
      let hasAnyValue = false;
      for (const p of visiblePeriods) {
        const v = metricsByPeriod.get(p.id)?.[d.metricCode] ?? null;
        valuesByPeriod[p.id] = v;
        if (v !== null) hasAnyValue = true;
      }
      if (!hasAnyValue && visiblePeriods.length > 0 && d.isSubtotal === 0 && d.archetypeScope !== "all") {
        // Keep core rows even if empty; skip niche unused rows when populated
      }
      out[d.statementGroup as "IS" | "BS" | "CF"].push({
        code: d.metricCode,
        labelId: d.labelId ?? d.metricName,
        labelEn: d.metricName,
        statementGroup: d.statementGroup as "IS" | "BS" | "CF",
        parentCode: d.parentMetricCode,
        displayOrder: d.displayOrder,
        isSubtotal: d.isSubtotal === 1,
        isExpandable: d.isExpandable === 1,
        valueFormat: d.valueFormat,
        percentageBasis: d.percentageBasis ?? "none",
        description: d.description,
        valuesByPeriod,
      });
    }
    return out;
  };

  // Build As-Reported statements preserving exact source labels from financial_reported_values
  const buildReportedStatements = () => {
    const out: { IS: WorkstationLineItem[]; BS: WorkstationLineItem[]; CF: WorkstationLineItem[] } = {
      IS: [],
      BS: [],
      CF: [],
    };
    const visibleIds = new Set(visiblePeriods.map((p) => p.id));
    const grouped = new Map<string, WorkstationLineItem>();
    for (const r of reportedValsRes.results ?? []) {
      if (!visibleIds.has(r.periodId)) continue;
      const key = `${r.statementType}|${normalizeAccountLabel(r.sourceLabel)}`;
      const mapped = r.mappedMetricCode ? dictByCode.get(r.mappedMetricCode) : null;
      if (!grouped.has(key)) {
        grouped.set(key, {
          code: r.mappedMetricCode ?? `RAW_${r.statementType}_${r.rowIndex}`,
          labelId: r.sourceLabel,
          labelEn: mapped?.metricName ?? r.sourceLabel,
          statementGroup: r.statementType,
          parentCode: mapped?.parentMetricCode ?? null,
          displayOrder: r.rowIndex,
          isSubtotal: r.isSubtotal === 1 || mapped?.isSubtotal === 1,
          isExpandable: mapped?.isExpandable === 1,
          valueFormat: mapped?.valueFormat ?? "currency",
          percentageBasis: mapped?.percentageBasis ?? (r.statementType === "BS" ? "total_assets" : "revenue"),
          description: mapped?.description ?? "Akun As Reported dari laporan keuangan unggahan.",
          valuesByPeriod: {},
        });
      }
      grouped.get(key)!.valuesByPeriod[r.periodId] =
        r.baseValue !== null ? r.baseValue * fxMultiplier : null;
    }
    for (const item of grouped.values()) {
      for (const p of visiblePeriods) {
        if (!(p.id in item.valuesByPeriod)) item.valuesByPeriod[p.id] = null;
      }
      out[item.statementGroup].push(item);
    }
    for (const k of ["IS", "BS", "CF"] as const) {
      out[k].sort((a, b) => a.displayOrder - b.displayOrder);
    }
    return out;
  };

  const statements = buildStandardStatements();
  const reportedStatements = buildReportedStatements();

  // Build market data & currency alignment context for Valuation ratios
  const effectiveCurrency =
    requestedCurrency !== "reported" && fxMultiplier !== 1
      ? requestedCurrency
      : company.reportingCurrency;
  const latestMcapRow = mcapRes.results?.[0] ?? null;
  const latestMarketData: MarketDataContext | null =
    latestMcapRow && latestMcapRow.marketCapIdrBn !== null
      ? {
          marketCapBase: latestMcapRow.marketCapIdrBn * 1_000_000_000,
          closePrice: latestMcapRow.closePriceIdr,
          sharesOutstanding: latestMcapRow.sharesOutstanding,
          marketCurrencyCode: "IDR",
          asOfDate: latestMcapRow.asOfDate,
        }
      : null;
  const fxRateToMarketCurrency =
    effectiveCurrency === "IDR"
      ? 1
      : effectiveCurrency === "USD" && latestFx
        ? latestFx
        : null;

  // Build rolling TTM lookup for quarterly/YTD columns so Flow/Stock & Stock/Flow ratios use TTM by default
  const rollingTtmByPeriodId = new Map<
    string,
    { period: PeriodMetaContext; metrics: Record<string, number | null> }
  >();
  for (const [qId, ttmRec] of unified.rollingTtmByQuarterId.entries()) {
    rollingTtmByPeriodId.set(qId, {
      period: toPeriodMetaContext(ttmRec, effectiveCurrency),
      metrics: ttmRec.metrics,
    });
  }
  // Map YTD columns to matching rolling TTM by (fiscalYear, fiscalQuarter) as well
  for (const yRec of unified.ytd) {
    if (yRec.fiscalQuarter === null) continue;
    const matchTtm = unified.ttm.find(
      (t) => t.fiscalYear === yRec.fiscalYear && t.fiscalQuarter === yRec.fiscalQuarter
    );
    if (matchTtm) {
      rollingTtmByPeriodId.set(yRec.id, {
        period: toPeriodMetaContext(matchTtm, effectiveCurrency),
        metrics: matchTtm.metrics,
      });
    }
  }

  // Compute full multi-period LK-aligned ratio matrix across ALL visiblePeriods
  const visiblePeriodContexts = selectedRecords.map((p) =>
    toPeriodMetaContext(p, effectiveCurrency)
  );
  const ratioMatrix = computeMultiPeriodRatioMatrix({
    archetype,
    periodsDesc: visiblePeriodContexts,
    metricsByPeriod,
    rollingTtmByPeriodId,
    flowMode: requestedFlowMode,
    latestMarketData,
    fxRateToMarketCurrency,
  });

  // Compute ratios, DuPont & Quality of Earnings from latest visible period (or canonical snapshot period)
  const latestRec = selectedRecords[0] ?? unified.canonicalSnapshot.period ?? null;
  const prevRec = selectedRecords[1] ?? unified.canonicalSnapshot.previousPeriod ?? null;
  const yoyRec = latestRec
    ? selectedRecords.find(
        (p) =>
          p.reportingFrequency === latestRec.reportingFrequency &&
          p.periodBasis === latestRec.periodBasis &&
          p.fiscalYear === latestRec.fiscalYear - 1 &&
          (p.fiscalQuarter ?? 0) === (latestRec.fiscalQuarter ?? 0)
      ) ?? null
    : null;
  const latestRollingTtm = latestRec ? rollingTtmByPeriodId.get(latestRec.id) ?? null : null;
  const ratioBundle = computeFinancialRatiosForPeriod({
    archetype,
    current: latestRec ? metricsByPeriod.get(latestRec.id) ?? {} : {},
    previous: prevRec ? metricsByPeriod.get(prevRec.id) ?? {} : undefined,
    yoyPrevious: yoyRec ? metricsByPeriod.get(yoyRec.id) ?? {} : undefined,
    ttmFlow: latestRollingTtm?.metrics ?? null,
    currentPeriod: latestRec ? toPeriodMetaContext(latestRec, effectiveCurrency) : null,
    previousPeriod: prevRec ? toPeriodMetaContext(prevRec, effectiveCurrency) : null,
    yoyPeriod: yoyRec ? toPeriodMetaContext(yoyRec, effectiveCurrency) : null,
    ttmPeriod: latestRollingTtm?.period ?? null,
    flowMode: selectedRecords.length > 0 ? requestedFlowMode : unified.canonicalSnapshot.recommendedFlowMode,
    marketData: latestMarketData,
    fxRateToMarketCurrency,
  });

  // Build Valuation auto-prefill inputs from canonical 12M period (TTM -> Latest FY -> latest available)
  const canonP = unified.canonicalSnapshot.period ?? reportedPeriods[0] ?? null;
  const canonM = canonP ? canonP.metrics : {};
  const totDebt = canonM.TOTAL_DEBT ?? null;
  const cashVal = canonM.CASH_AND_EQUIV ?? null;
  const eqVal = canonM.EQUITY_PARENT ?? canonM.TOTAL_EQUITY ?? null;
  const sharesVal = canonM.SHARES_OUTSTANDING ?? null;
  const ocfVal = canonM.OCF ?? null;
  const capexVal = canonM.CAPEX !== null && canonM.CAPEX !== undefined ? Math.abs(canonM.CAPEX) : null;

  const valuationInputs: ValuationAutofillInputs = {
    asOfPeriodLabel: unified.canonicalSnapshot.displayLabel ?? canonP?.label ?? null,
    currencyCode: company.reportingCurrency,
    revenue: canonM.REV_TOTAL ?? canonM.BANK_NII ?? null,
    ebitda: canonM.EBITDA ?? null,
    netIncome: canonM.NET_INCOME_PARENT ?? canonM.NET_INCOME ?? null,
    totalEquity: eqVal,
    totalDebt: totDebt,
    cash: cashVal,
    netDebt: totDebt !== null && cashVal !== null ? totDebt - cashVal : null,
    sharesOutstanding: sharesVal,
    fcf: canonM.FCF ?? (ocfVal !== null && capexVal !== null ? ocfVal - capexVal : null),
    bvps: eqVal !== null && sharesVal && sharesVal > 0 ? eqVal / sharesVal : null,
  };

  return {
    company: {
      ...company,
      sectorCode: snapshotRows[0]?.sectorCode ?? null,
      sectorName: snapshotRows[0]?.sectorName ?? null,
      archetype,
      archetypeLabel: archetypePolicy.label,
    },
    archetypePolicy,
    requestedFrequency,
    requestedView,
    requestedCurrency,
    requestedFlowMode,
    currencyConversionNote,
    lastUpdatedAt,
    latestQualityStatus:
      latestRec?.qualityStatus ?? (reportedPeriods.length === 0 ? "empty" : "complete"),
    periods: visiblePeriods,
    canonicalSnapshotInfo: {
      displayLabel: unified.canonicalSnapshot.displayLabel,
      basis: unified.canonicalSnapshot.basis,
      basisBadge: unified.canonicalSnapshot.basisBadge,
      periodEnd: unified.canonicalSnapshot.period?.periodEnd ?? null,
      note: unified.canonicalSnapshot.note,
    },
    ttmStatus: unified.ttmStatus,
    statements,
    reportedStatements,
    ratioMatrix,
    latestRatios: ratioBundle.ratios,
    dupont: ratioBundle.dupont,
    qualityOfEarnings: ratioBundle.qualityOfEarnings,
    valuationInputs,
    dictionary: dict,
  };
}

/**
 * Step 1-6 Staging (Multi-File & Multi-Quarter):
 * Parse 1 or more CSV/Excel files (long, wide, or legacy), apply saved account mappings,
 * validate per-period Balance Sheet & check per-period version conflicts in D1.
 */
export async function stageCompanyFinancialUpload(params: {
  ticker?: string;
  filename?: string;
  content?: string | Uint8Array;
  files?: MultiFileImportInput[];
  statementTypeHint?: FinancialStatementType;
  reportingFrequency?: ReportingFreq;
  periodBasis?: PeriodBasisType;
  fiscalYear?: number;
  fiscalQuarter?: number | null;
  periodEnd?: string;
  currencyCode?: string;
  sourceUnitScale?: string;
}) {
  const inputFiles: MultiFileImportInput[] =
    params.files && params.files.length > 0
      ? params.files
      : params.content !== undefined
        ? [{ filename: params.filename ?? "upload.csv", content: params.content }]
        : [];
  if (inputFiles.length === 0) {
    throw new Error("Minimal 1 file CSV/Excel atau teks CSV wajib disediakan.");
  }

  const db = getDb();
  const requestedTicker = (params.ticker ?? "").trim().toUpperCase();
  let company = requestedTicker
    ? (await db.select().from(companies).where(eq(companies.primaryTicker, requestedTicker)).limit(1))[0] ?? null
    : null;

  const firstPassArch = company
    ? (
        await db
          .select({ accountingArchetype: companyLatestSnapshots.accountingArchetype })
          .from(companyLatestSnapshots)
          .where(eq(companyLatestSnapshots.companyId, company.id))
          .limit(1)
      )[0]?.accountingArchetype ?? "non_financial"
    : "non_financial";

  // Load saved approved mapping rules for this company + global archetype
  const rulesRes = company
    ? await env.DB.prepare(
        `SELECT statement_type AS statementType, source_label_normalized AS norm, target_metric_code AS target
         FROM financial_account_mappings
         WHERE approval_status = 'approved'
           AND (company_id = ? OR (company_id IS NULL AND archetype = ?))
         ORDER BY CASE WHEN company_id IS NOT NULL THEN 0 ELSE 1 END`
      )
        .bind(company.id, firstPassArch)
        .all<{ statementType: string; norm: string; target: string }>()
    : { results: [] };

  const savedRules = new Map<string, string>();
  for (const r of rulesRes.results ?? []) {
    const k = `${r.statementType}|${r.norm}`;
    if (!savedRules.has(k)) savedRules.set(k, r.target);
  }

  const staged = await parseAndStageFinancialReports({
    files: inputFiles,
    defaultTicker: requestedTicker || "UNKNOWN",
    archetype: firstPassArch,
    statementTypeHint: params.statementTypeHint,
    reportingFrequency: params.reportingFrequency,
    periodBasis: params.periodBasis,
    fiscalYear: params.fiscalYear,
    fiscalQuarter: params.fiscalQuarter,
    periodEnd: params.periodEnd,
    currencyCode: params.currencyCode ?? company?.reportingCurrency ?? "IDR",
    sourceUnitScale: params.sourceUnitScale ?? "IDR_BN",
    savedRules,
  });

  // Resolve company from first detected ticker if wizard ticker was left blank
  if (!company && staged.detectedTickers[0] && staged.detectedTickers[0] !== "UNKNOWN") {
    company =
      (await db.select().from(companies).where(eq(companies.primaryTicker, staged.detectedTickers[0])).limit(1))[0] ??
      null;
  }
  if (!company) {
    throw new Error(
      `Emiten "${requestedTicker || staged.detectedTickers[0] || ""}" tidak ditemukan di database.`
    );
  }

  // Check per-period version conflicts in D1 for every detected periodGroup!
  const conflictsByPeriod: Record<
    string,
    { exists: boolean; existingVersionNo: number; nextVersionNo: number; companyFound: boolean }
  > = {};

  for (const grp of staged.periodGroups) {
    const grpCompany =
      grp.ticker === company.primaryTicker
        ? company
        : (await db.select().from(companies).where(eq(companies.primaryTicker, grp.ticker)).limit(1))[0] ?? null;

    if (!grpCompany) {
      conflictsByPeriod[grp.periodKey] = {
        exists: false,
        existingVersionNo: 0,
        nextVersionNo: 1,
        companyFound: false,
      };
      staged.issues.push({
        severity: "error",
        code: "UNKNOWN_TICKER",
        periodKey: grp.periodKey,
        messageId: `Ticker "${grp.ticker}" pada periode ${grp.periodLabel} tidak ditemukan di master perusahaan D1.`,
        messageEn: `Ticker "${grp.ticker}" not found in company registry.`,
      });
      grp.errorCount++;
      continue;
    }

    const existing = await env.DB.prepare(
      `SELECT fp.id AS periodId, v.version_no AS versionNo
       FROM financial_periods fp
       LEFT JOIN financial_report_versions v ON v.period_id = fp.id AND v.is_active = 1
       WHERE fp.company_id = ?
         AND fp.reporting_frequency = ?
         AND fp.fiscal_year = ?
         AND COALESCE(fp.fiscal_quarter, 0) = COALESCE(?, 0)
       ORDER BY fp.is_restated DESC
       LIMIT 1`
    )
      .bind(grpCompany.id, grp.reportingFrequency, grp.fiscalYear, grp.fiscalQuarter)
      .first<{ periodId: string; versionNo: number | null }>();

    if (existing) {
      const curVer = existing.versionNo ?? 1;
      conflictsByPeriod[grp.periodKey] = {
        exists: true,
        existingVersionNo: curVer,
        nextVersionNo: curVer + 1,
        companyFound: true,
      };
      staged.issues.push({
        severity: "warning",
        code: "VERSION_CONFLICT",
        periodKey: grp.periodKey,
        messageId: `${grp.ticker} ${grp.periodLabel} sudah ada di D1 (v${curVer}). Pilih kebijakan Skip, Update (Revisi), atau Replace (Restated).`,
        messageEn: `${grp.ticker} ${grp.periodLabel} already exists (v${curVer}). Choose Skip, Update, or Replace.`,
      });
      grp.warningCount++;
    } else {
      conflictsByPeriod[grp.periodKey] = {
        exists: false,
        existingVersionNo: 0,
        nextVersionNo: 1,
        companyFound: true,
      };
    }
  }

  staged.summary.errorCount = staged.issues.filter((i) => i.severity === "error").length;
  staged.summary.warningCount = staged.issues.filter((i) => i.severity === "warning").length;

  const firstConflict =
    staged.periodGroups[0] && conflictsByPeriod[staged.periodGroups[0].periodKey]
      ? conflictsByPeriod[staged.periodGroups[0].periodKey]
      : { exists: false, existingVersionNo: 0, nextVersionNo: 1 };

  const dict = await listAccountDictionary();

  return {
    company: {
      id: company.id,
      primaryTicker: company.primaryTicker,
      officialName: company.officialName,
      archetype: firstPassArch,
      reportingCurrency: company.reportingCurrency,
    },
    conflict: {
      exists: firstConflict.exists,
      existingVersionNo: firstConflict.existingVersionNo,
      nextVersionNo: firstConflict.nextVersionNo,
    },
    conflictsByPeriod,
    staged,
    dictionary: dict,
  };
}

/**
 * Step 7-8 Multi-Period Commit:
 * Commits 1 or many selected period groups atomically per period with conflictPolicy ('skip' | 'update' | 'replace'),
 * preventing duplication on re-uploads and returning per-period results!
 */
export async function commitMultiPeriodFinancialUpload(params: {
  sourceName: string;
  sourceType?: "manual_excel" | "manual_csv" | "api_provider" | "scheduled_sync";
  conflictPolicy: "skip" | "update" | "replace";
  isAudited?: boolean;
  saveApprovedMappings?: boolean;
  notes?: string | null;
  periodGroups: Array<{
    periodKey: string;
    ticker: string;
    filename: string;
    periodLabel: string;
    reportingFrequency: "annual" | "quarterly" | "ytd" | "ttm";
    periodBasis: "standalone" | "ytd" | "annual" | "ttm";
    fiscalYear: number;
    fiscalQuarter: number | null;
    periodEnd: string;
    currencyCode: string;
    sourceUnitScale: string;
    rows: Array<{
      rowIndex: number;
      statementType: FinancialStatementType;
      sourceLabel: string;
      rawValue: number | null;
      mappedMetricCode: string | null;
      isSubtotal?: boolean;
    }>;
  }>;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const db = getDb();
  const perPeriodResults: Array<{
    periodKey: string;
    ticker: string;
    periodLabel: string;
    status: "inserted" | "updated" | "skipped" | "failed";
    versionNo: number | null;
    rowsSaved: number;
    computedRatiosCount: number;
    message?: string;
  }> = [];

  let totalInsertedPeriods = 0;
  let totalUpdatedPeriods = 0;
  let totalSkippedPeriods = 0;
  let totalFailedPeriods = 0;
  let totalRowsSaved = 0;
  let totalRatiosComputed = 0;
  const affectedCompanyIds = new Set<string>();

  for (const grp of params.periodGroups) {
    try {
      const co = await resolveCompanyByTicker(grp.ticker);

      if (!co) {
        totalFailedPeriods++;
        perPeriodResults.push({
          periodKey: grp.periodKey,
          ticker: grp.ticker,
          periodLabel: grp.periodLabel,
          status: "failed",
          versionNo: null,
          rowsSaved: 0,
          computedRatiosCount: 0,
          message: `Emiten ${grp.ticker} tidak ditemukan.`,
        });
        continue;
      }

      const existing = await env.DB.prepare(
        `SELECT fp.id AS periodId, v.version_no AS versionNo
         FROM financial_periods fp
         LEFT JOIN financial_report_versions v ON v.period_id = fp.id AND v.is_active = 1
         WHERE fp.company_id = ?
           AND fp.reporting_frequency = ?
           AND fp.fiscal_year = ?
           AND COALESCE(fp.fiscal_quarter, 0) = COALESCE(?, 0)
         ORDER BY fp.is_restated DESC
         LIMIT 1`
      )
        .bind(co.id, grp.reportingFrequency, grp.fiscalYear, grp.fiscalQuarter)
        .first<{ periodId: string; versionNo: number | null }>();

      if (existing && params.conflictPolicy === "skip") {
        totalSkippedPeriods++;
        perPeriodResults.push({
          periodKey: grp.periodKey,
          ticker: co.primaryTicker,
          periodLabel: grp.periodLabel,
          status: "skipped",
          versionNo: existing.versionNo ?? 1,
          rowsSaved: 0,
          computedRatiosCount: 0,
          message: `Dilewati (sudah ada v${existing.versionNo ?? 1}, kebijakan: skip).`,
        });
        continue;
      }

      const versionType: "initial" | "revised" | "restated" = !existing
        ? "initial"
        : params.conflictPolicy === "replace"
          ? "restated"
          : "revised";

      const res = await commitCompanyFinancialUpload({
        ticker: co.primaryTicker,
        filename: grp.filename,
        sourceName: params.sourceName,
        sourceType: params.sourceType,
        reportingFrequency: grp.reportingFrequency === "ttm" ? "quarterly" : grp.reportingFrequency,
        periodBasis: grp.periodBasis === "ttm" ? "standalone" : grp.periodBasis,
        fiscalYear: grp.fiscalYear,
        fiscalQuarter: grp.fiscalQuarter,
        periodEnd: grp.periodEnd,
        currencyCode: grp.currencyCode,
        sourceUnitScale: grp.sourceUnitScale,
        versionType,
        isAudited: params.isAudited,
        saveApprovedMappings: params.saveApprovedMappings,
        notes: params.notes,
        rows: grp.rows,
        actorUserId: params.actorUserId,
        ipAddress: params.ipAddress,
        skipRecompute: true,
      });

      affectedCompanyIds.add(co.id);
      const status = existing ? "updated" : "inserted";
      if (status === "inserted") totalInsertedPeriods++;
      else totalUpdatedPeriods++;
      totalRowsSaved += res.rowsSaved;

      perPeriodResults.push({
        periodKey: grp.periodKey,
        ticker: co.primaryTicker,
        periodLabel: grp.periodLabel,
        status,
        versionNo: res.versionNo,
        rowsSaved: res.rowsSaved,
        computedRatiosCount: 0,
      });
    } catch (err) {
      totalFailedPeriods++;
      perPeriodResults.push({
        periodKey: grp.periodKey,
        ticker: grp.ticker,
        periodLabel: grp.periodLabel,
        status: "failed",
        versionNo: null,
        rowsSaved: 0,
        computedRatiosCount: 0,
        message: err instanceof Error ? err.message : "Gagal menyimpan periode.",
      });
    }
  }

  // Recompute ALL periods & sync snapshots once per affected company so average balances and YoY growth see the full batch
  for (const companyId of affectedCompanyIds) {
    const rec = await recomputeCompanyFinancialRatios(companyId);
    totalRatiosComputed += rec.ratiosComputed;
    for (const item of perPeriodResults) {
      if (item.status === "inserted" || item.status === "updated") {
        item.computedRatiosCount = rec.ratiosPerPeriod[item.periodLabel] ?? rec.latestPeriodRatiosCount;
      }
    }
  }

  return {
    totalPeriods: params.periodGroups.length,
    insertedPeriods: totalInsertedPeriods,
    updatedPeriods: totalUpdatedPeriods,
    skippedPeriods: totalSkippedPeriods,
    failedPeriods: totalFailedPeriods,
    totalRowsSaved,
    totalRatiosComputed,
    perPeriodResults,
  };
}

/**
 * Ensures every ratio definition in the central RATIO_REGISTRY exists in metric_dictionary
 * so new ratios added to the registry persist cleanly into financial_ratios without FK violations.
 */
async function ensureRegistryDictionaryRows(): Promise<void> {
  for (const def of RATIO_REGISTRY) {
    const category =
      def.sectionGroup === "banking_kpis"
        ? "banking_kpi"
        : def.sectionGroup === "market_valuation"
          ? "valuation"
          : "ratio";
    const defaultUnit =
      def.valueFormat === "percent" ? "pct" : def.valueFormat === "currency" ? "IDR" : "x";
    const archetypeScope = def.sectionGroup === "banking_kpis" ? "bank" : "all";

    await env.DB.prepare(
      `INSERT OR IGNORE INTO metric_dictionary
        (metric_code, metric_name, label_id, category, default_unit, value_format, is_higher_better, formula_definition, description, statement_group, archetype_scope, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RATIOS', ?, 900)`
    )
      .bind(
        def.code,
        def.labelEn,
        def.labelId,
        category,
        defaultUnit,
        def.valueFormat,
        def.isHigherBetter === true ? 1 : def.isHigherBetter === false ? 0 : null,
        def.formulaId,
        def.descriptionId,
        archetypeScope
      )
      .run();
  }
}

/**
 * Automatically recalculates ALL financial ratios across ALL periods for a company
 * using the central RATIO_REGISTRY, with validated period compatibility, average balances,
 * YoY comparisons, and FX-aligned market valuation multiples, then syncs financial_ratios
 * and company_latest_snapshots so /companies, /compare, /sectors, and /stock-picker stay 100% consistent.
 */
export async function recomputeCompanyFinancialRatios(companyId: string): Promise<{
  companyId: string;
  periodsProcessed: number;
  derivedPeriodsCount: number;
  ratiosComputed: number;
  latestPeriodLabel: string | null;
  canonicalBasis: "ttm" | "annual" | "annualized" | "none";
  latestPeriodRatiosCount: number;
  ratiosPerPeriod: Record<string, number>;
}> {
  const db = getDb();
  const [company] = await db
    .select({
      id: companies.id,
      primaryTicker: companies.primaryTicker,
      reportingCurrency: companies.reportingCurrency,
    })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  if (!company) {
    throw new Error(`Company ${companyId} tidak ditemukan untuk recompute rasio.`);
  }

  await ensureDerivedPeriodsSchema();
  await ensureRegistryDictionaryRows();

  const [snapRows, periodsRes, derivedIdsRes, metricsRes, mcapRes, fxRes] = await Promise.all([
    db
      .select({ accountingArchetype: companyLatestSnapshots.accountingArchetype })
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.companyId, companyId))
      .limit(1),
    env.DB.prepare(
      `SELECT
        id,
        reporting_frequency AS reportingFrequency,
        COALESCE(period_basis, reporting_frequency) AS periodBasis,
        fiscal_year AS fiscalYear,
        fiscal_quarter AS fiscalQuarter,
        period_end AS periodEnd,
        currency_code AS currencyCode,
        unit_scale AS unitScale,
        is_audited AS isAudited,
        is_restated AS isRestated
       FROM financial_periods
       WHERE company_id = ?
       ORDER BY fiscal_year DESC, COALESCE(fiscal_quarter, 4) DESC, is_restated DESC`
    )
      .bind(companyId)
      .all<{
        id: string;
        reportingFrequency: string;
        periodBasis: string;
        fiscalYear: number;
        fiscalQuarter: number | null;
        periodEnd: string;
        currencyCode: string;
        unitScale: string;
        isAudited: number;
        isRestated: number;
      }>(),
    env.DB.prepare(
      `SELECT period_id AS periodId FROM financial_derived_periods WHERE company_id = ?`
    )
      .bind(companyId)
      .all<{ periodId: string }>()
      .catch(() => ({ results: [] as Array<{ periodId: string }> })),
    env.DB.prepare(
      `SELECT
        fm.period_id AS periodId,
        fm.metric_code AS metricCode,
        fm.value,
        fm.unit
       FROM financial_metrics fm
       INNER JOIN (
         SELECT period_id, metric_code, MAX(version_no) AS max_ver
         FROM financial_metrics
         WHERE company_id = ? AND verification_status != 'rejected' AND data_type != 'calculated'
         GROUP BY period_id, metric_code
       ) latest ON latest.period_id = fm.period_id
               AND latest.metric_code = fm.metric_code
               AND latest.max_ver = fm.version_no
       WHERE fm.company_id = ? AND fm.verification_status != 'rejected' AND fm.data_type != 'calculated'`
    )
      .bind(companyId, companyId)
      .all<{ periodId: string; metricCode: string; value: number | null; unit: string }>(),
    env.DB.prepare(
      `SELECT
        as_of_date AS asOfDate,
        COALESCE(close_price, close_price_idr) AS closePriceIdr,
        shares_outstanding AS sharesOutstanding,
        market_cap_idr_bn AS marketCapIdrBn,
        market_cap AS marketCap,
        COALESCE(currency_code, 'IDR') AS currencyCode
       FROM market_capitalization
       WHERE company_id = ?
       ORDER BY as_of_date DESC
       LIMIT 1`
    )
      .bind(companyId)
      .all<{
        asOfDate: string;
        closePriceIdr: number | null;
        sharesOutstanding: number | null;
        marketCapIdrBn: number | null;
        marketCap: number | null;
        currencyCode: string;
      }>(),
    env.DB.prepare(
      `SELECT rate_value AS rateValue
       FROM fx_rates
       WHERE base_currency = 'USD' AND quote_currency = 'IDR'
       ORDER BY rate_date DESC
       LIMIT 1`
    ).all<{ rateValue: number }>(),
  ]);

  const archetype = snapRows[0]?.accountingArchetype ?? "non_financial";
  const latestFx = fxRes.results?.[0]?.rateValue ?? null;
  const latestMcapRow = mcapRes.results?.[0] ?? null;
  const latestMarketData: MarketDataContext | null =
    latestMcapRow && (latestMcapRow.marketCap !== null || latestMcapRow.marketCapIdrBn !== null)
      ? {
          marketCapBase:
            latestMcapRow.marketCap !== null
              ? latestMcapRow.marketCap
              : (latestMcapRow.marketCapIdrBn ?? 0) * 1_000_000_000,
          closePrice: latestMcapRow.closePriceIdr,
          sharesOutstanding: latestMcapRow.sharesOutstanding,
          marketCurrencyCode: latestMcapRow.currencyCode || "IDR",
          asOfDate: latestMcapRow.asOfDate,
        }
      : null;

  const prevDerivedIds = new Set((derivedIdsRes.results ?? []).map((d) => d.periodId));
  const reportedRows = (periodsRes.results ?? []).filter(
    (p) => !prevDerivedIds.has(p.id) && !p.id.startsWith("fp_drv_")
  );

  // Deduplicate official reported periods
  const reportedHeaderMap = new Map<string, Omit<RawReportedPeriodInput, "metrics">>();
  const seenKeys = new Set<string>();
  for (const p of reportedRows) {
    const key = `${p.reportingFrequency}|${p.periodBasis}|${p.fiscalYear}|${p.fiscalQuarter ?? 0}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    reportedHeaderMap.set(p.id, {
      id: p.id,
      label: p.fiscalQuarter ? `Q${p.fiscalQuarter} ${p.fiscalYear}` : `FY ${p.fiscalYear}`,
      reportingFrequency: p.reportingFrequency,
      periodBasis: p.periodBasis,
      fiscalYear: p.fiscalYear,
      fiscalQuarter: p.fiscalQuarter,
      periodEnd: p.periodEnd,
      currencyCode: p.currencyCode,
      unitScale: p.unitScale,
      isAudited: p.isAudited,
      isRestated: p.isRestated,
      versionNo: 1,
      versionType: p.isRestated ? "restated" : "initial",
      qualityStatus: "complete",
      sourceName: "Reported Filing",
    });
  }

  const rawMetricsByPeriod = new Map<string, Record<string, number | null>>();
  for (const row of metricsRes.results ?? []) {
    const p = reportedHeaderMap.get(row.periodId);
    if (!p) continue;
    const mult = unitScaleToBaseMultiplier(row.unit || p.unitScale);
    const val = row.value !== null ? row.value * mult : null;
    if (!rawMetricsByPeriod.has(row.periodId)) rawMetricsByPeriod.set(row.periodId, {});
    rawMetricsByPeriod.get(row.periodId)![row.metricCode] = val;
  }

  const reportedPeriods: RawReportedPeriodInput[] = Array.from(reportedHeaderMap.values()).map(
    (p) => ({
      ...p,
      metrics: rawMetricsByPeriod.get(p.id) ?? {},
    })
  );

  // Build unified periods (Official always takes priority; derived stored cleanly with lineage)
  const unified = buildUnifiedFinancialPeriods({
    companyId,
    reportedPeriods,
  });

  const now = nowIso();

  // Persist derived periods (Derived YTD, Derived 4Q Annual, Rolling TTM) WITHOUT touching official reported filings
  const derivedRecords: UnifiedPeriodRecord[] = [
    ...unified.quarterly,
    ...unified.ytd,
    ...unified.annual,
    ...unified.ttm,
  ].filter((p) => p.origin !== "reported");

  const validDerivedIds = new Set(derivedRecords.map((d) => d.id));
  // Clean up obsolete derived periods only (never delete official reported periods!)
  for (const oldId of prevDerivedIds) {
    if (!validDerivedIds.has(oldId)) {
      await env.DB.prepare(`DELETE FROM financial_derived_periods WHERE period_id = ?`)
        .bind(oldId)
        .run();
      if (oldId.startsWith("fp_drv_")) {
        await env.DB.prepare(`DELETE FROM financial_periods WHERE id = ? AND company_id = ?`)
          .bind(oldId, companyId)
          .run();
      }
    }
  }

  // Track official period keys so we NEVER collide with or overwrite an official filing
  const officialPeriodKeySet = new Set(
    reportedPeriods.map(
      (p) => `${p.reportingFrequency}|${p.fiscalYear}|${p.fiscalQuarter ?? 0}`
    )
  );

  let derivedPeriodsPersisted = 0;
  for (const drv of derivedRecords) {
    const drvKey = `${drv.reportingFrequency}|${drv.fiscalYear}|${drv.fiscalQuarter ?? 0}`;
    if (officialPeriodKeySet.has(drvKey)) continue;

    await env.DB.prepare(
      `INSERT INTO financial_periods
        (id, company_id, reporting_frequency, period_basis, fiscal_year, fiscal_quarter, period_end, currency_code, unit_scale, is_audited, is_restated, publication_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'IDR_FULL', 0, 0, ?)
       ON CONFLICT(id) DO UPDATE SET
         period_basis = excluded.period_basis,
         period_end = excluded.period_end,
         currency_code = excluded.currency_code`
    )
      .bind(
        drv.id,
        companyId,
        drv.reportingFrequency,
        drv.periodBasis,
        drv.fiscalYear,
        drv.fiscalQuarter,
        drv.periodEnd,
        drv.currencyCode,
        now.slice(0, 10)
      )
      .run();

    await env.DB.prepare(
      `INSERT INTO financial_derived_periods
        (period_id, company_id, origin_type, origin_badge, derivation_method, source_period_ids_json, source_labels_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(period_id) DO UPDATE SET
         origin_type = excluded.origin_type,
         origin_badge = excluded.origin_badge,
         derivation_method = excluded.derivation_method,
         source_period_ids_json = excluded.source_period_ids_json,
         source_labels_json = excluded.source_labels_json,
         updated_at = excluded.updated_at`
    )
      .bind(
        drv.id,
        companyId,
        drv.origin,
        drv.originBadge,
        drv.derivationMethod ?? "",
        JSON.stringify(drv.sourcePeriodIds),
        JSON.stringify(drv.sourceLabels),
        now
      )
      .run();

    // Refresh calculated metrics for this derived period
    await env.DB.prepare(
      `DELETE FROM financial_metrics WHERE company_id = ? AND period_id = ? AND data_type = 'calculated'`
    )
      .bind(companyId, drv.id)
      .run();

    for (const [mCode, val] of Object.entries(drv.metrics)) {
      if (val === null || !Number.isFinite(val)) continue;
      await env.DB.prepare(
        `INSERT OR IGNORE INTO financial_metrics
          (company_id, period_id, metric_code, value, unit, currency_code, data_type, version_no, verification_status, publication_date, collected_at)
         VALUES (?, ?, ?, ?, 'IDR_FULL', ?, 'calculated', 1, 'verified', ?, ?)`
      )
        .bind(companyId, drv.id, mCode, val, drv.currencyCode, now.slice(0, 10), now)
        .run();
    }
    derivedPeriodsPersisted++;
  }

  // Evaluate & persist financial_ratios (v2.0.0) across ALL unified frequency buckets
  let totalRatiosComputed = 0;
  const ratiosPerPeriod: Record<string, number> = {};
  const evaluatedByPeriodId = new Map<string, ReturnType<typeof evaluateRatioRegistry>>();

  const buckets: Array<{
    records: UnifiedPeriodRecord[];
    flowMode: FlowRatioMode;
  }> = [
    { records: unified.ttm, flowMode: "ttm" },
    { records: unified.annual, flowMode: "raw" },
    { records: unified.quarterly, flowMode: "ttm" },
    { records: unified.ytd, flowMode: "annualized" },
  ];

  const processedIds = new Set<string>();
  for (const bucket of buckets) {
    for (let i = 0; i < bucket.records.length; i++) {
      const curr = bucket.records[i];
      if (processedIds.has(curr.id)) continue;
      processedIds.add(curr.id);

      const prev = bucket.records[i + 1] ?? null;
      const yoy =
        bucket.records.find(
          (cand) =>
            cand.fiscalYear === curr.fiscalYear - 1 &&
            (cand.fiscalQuarter ?? 0) === (curr.fiscalQuarter ?? 0)
        ) ?? null;

      const rollingTtm =
        curr.reportingFrequency === "quarterly"
          ? unified.rollingTtmByQuarterId.get(curr.id) ?? null
          : curr.reportingFrequency === "ytd" && curr.fiscalQuarter !== null
            ? unified.ttm.find(
                (t) => t.fiscalYear === curr.fiscalYear && t.fiscalQuarter === curr.fiscalQuarter
              ) ?? null
            : null;

      const fxRateToMarketCurrency =
        curr.currencyCode === "IDR"
          ? 1
          : curr.currencyCode === "USD" && latestFx
            ? latestFx
            : null;

      // For canonical annualized fallback period, ensure its persisted ratios use recommendedFlowMode
      const isCanonicalPeriod = unified.canonicalSnapshot.period?.id === curr.id;
      const effectiveFlowMode: FlowRatioMode = isCanonicalPeriod
        ? unified.canonicalSnapshot.recommendedFlowMode
        : bucket.flowMode;

      const evaluated = evaluateRatioRegistry({
        archetype,
        current: curr.metrics,
        previous: prev ? prev.metrics : undefined,
        yoyPrevious: yoy ? yoy.metrics : undefined,
        ttmFlow: rollingTtm ? rollingTtm.metrics : null,
        currentPeriod: toPeriodMetaContext(curr),
        previousPeriod: prev ? toPeriodMetaContext(prev) : null,
        yoyPeriod: yoy ? toPeriodMetaContext(yoy) : null,
        ttmPeriod: rollingTtm ? toPeriodMetaContext(rollingTtm) : null,
        flowMode: effectiveFlowMode,
        marketData: i === 0 ? latestMarketData : null,
        fxRateToMarketCurrency,
      });

      evaluatedByPeriodId.set(curr.id, evaluated);

      await env.DB.prepare(
        `DELETE FROM financial_ratios WHERE company_id = ? AND period_id = ? AND formula_version != 'v2.0.0'`
      )
        .bind(companyId, curr.id)
        .run();

      let periodAvailCount = 0;
      for (const r of evaluated) {
        if (r.status === "suppressed") continue;
        const dbValue =
          r.status === "available" && r.value !== null && Number.isFinite(r.value)
            ? r.valueFormat === "percent"
              ? Number((r.value / 100).toFixed(6))
              : r.value
            : null;

        await env.DB.prepare(
          `INSERT INTO financial_ratios
            (company_id, period_id, metric_code, value, normalization_currency, fx_rate_used, balance_basis, formula_version, calc_note, computed_at, calc_status, inputs_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'v2.0.0', ?, ?, ?, ?)
           ON CONFLICT(company_id, period_id, metric_code, formula_version) DO UPDATE SET
             value = excluded.value,
             normalization_currency = excluded.normalization_currency,
             fx_rate_used = excluded.fx_rate_used,
             balance_basis = excluded.balance_basis,
             calc_note = excluded.calc_note,
             computed_at = excluded.computed_at,
             calc_status = excluded.calc_status,
             inputs_json = excluded.inputs_json`
        )
          .bind(
            companyId,
            curr.id,
            r.metricCode,
            dbValue,
            curr.currencyCode,
            fxRateToMarketCurrency,
            r.balanceBasis,
            r.reason ?? `${r.formula} [${r.appliedFlowBasis}]`,
            now,
            r.status,
            JSON.stringify(r.inputs)
          )
          .run();

        if (r.status === "available") {
          periodAvailCount++;
          totalRatiosComputed++;
        }
      }
      ratiosPerPeriod[curr.label] = periodAvailCount;
    }
  }

  // Sync company_latest_snapshots STRICTLY from canonicalSnapshot (TTM -> Latest FY -> Annualized fallback)
  // so /companies, /compare, /sectors, and /stock-picker share the exact same 12M-comparable metrics!
  const canon = unified.canonicalSnapshot;
  let latestPeriodRatiosCount = 0;
  if (canon.period) {
    const canonMetrics = canon.period.metrics;
    const canonRatios = evaluatedByPeriodId.get(canon.period.id) ?? [];
    latestPeriodRatiosCount = canonRatios.filter((r) => r.status === "available").length;
    const findRatioVal = (code: string): number | null => {
      const hit = canonRatios.find((r) => r.metricCode === code);
      return hit && hit.status === "available" ? hit.value : null;
    };

    const toIdrMultiplier =
      canon.period.currencyCode === "IDR"
        ? 1
        : canon.period.currencyCode === "USD" && latestFx
          ? latestFx
          : null;

    const toIdrBn = (baseVal: number | null | undefined): number | null => {
      if (baseVal === null || baseVal === undefined || !Number.isFinite(baseVal) || toIdrMultiplier === null) {
        return null;
      }
      return Number(((baseVal * toIdrMultiplier) / 1_000_000_000).toFixed(2));
    };

    const revBase = canonMetrics.REV_TOTAL ?? canonMetrics.BANK_NII ?? null;
    const ebitdaBase = canonMetrics.EBITDA ?? null;
    const niBase = canonMetrics.NET_INCOME_PARENT ?? canonMetrics.NET_INCOME ?? null;

    await env.DB.prepare(
      `UPDATE company_latest_snapshots
       SET has_financials = 1,
           latest_period_label = ?,
           latest_period_id = ?,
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
           dividend_yield_pct = ?,
           refreshed_at = ?,
           updated_at = ?
       WHERE company_id = ?`
    )
      .bind(
        canon.displayLabel,
        canon.period.id,
        toIdrBn(revBase),
        toIdrBn(ebitdaBase),
        toIdrBn(niBase),
        findRatioVal("REV_GROWTH"),
        findRatioVal("EBITDA_MARGIN"),
        findRatioVal("ROE"),
        findRatioVal("ROIC"),
        findRatioVal("DER"),
        findRatioVal("PE"),
        findRatioVal("PB"),
        findRatioVal("EV_EBITDA"),
        findRatioVal("FCF_YIELD"),
        findRatioVal("DIVIDEND_YIELD"),
        now,
        now,
        companyId
      )
      .run();
  }

  return {
    companyId,
    periodsProcessed: processedIds.size,
    derivedPeriodsCount: derivedPeriodsPersisted,
    ratiosComputed: totalRatiosComputed,
    latestPeriodLabel: canon.displayLabel,
    canonicalBasis: canon.basis,
    latestPeriodRatiosCount,
    ratiosPerPeriod,
  };
}

/**
 * Convenience trigger for market data updates (price / market cap / FX changes) to recalculate
 * valuation ratios (P/E, P/B, P/S, EV/EBITDA, FCF Yield) and refresh cross-page snapshots immediately.
 */
export async function recomputeRatiosOnMarketDataChange(companyId: string) {
  return recomputeCompanyFinancialRatios(companyId);
}

/**
 * Step 7-8 Commit: Persist approved report version, As-Reported raw rows, Standardized metrics, reusable mappings,
 * auto-recalculate ALL ratios across ALL periods into financial_ratios & company_latest_snapshots, and record audit log.
 */
export async function commitCompanyFinancialUpload(params: {
  ticker: string;
  filename: string;
  sourceName: string;
  sourceType?: "manual_excel" | "manual_csv" | "api_provider" | "scheduled_sync";
  reportingFrequency: "annual" | "quarterly" | "ytd";
  periodBasis: "standalone" | "ytd" | "annual";
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  sourceUnitScale: string;
  versionType: "initial" | "revised" | "restated";
  isAudited?: boolean;
  saveApprovedMappings?: boolean;
  notes?: string | null;
  rows: Array<{
    rowIndex: number;
    statementType: FinancialStatementType;
    sourceLabel: string;
    rawValue: number | null;
    mappedMetricCode: string | null;
    isSubtotal?: boolean;
  }>;
  actorUserId: string;
  ipAddress?: string | null;
  skipRecompute?: boolean;
}) {
  const company = await resolveCompanyByTicker(params.ticker);
  const db = getDb();
  if (!company) throw new Error(`Emiten ${params.ticker} tidak ditemukan.`);

  const [snap] = await db
    .select({ accountingArchetype: companyLatestSnapshots.accountingArchetype })
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.companyId, company.id))
    .limit(1);
  const archetype = snap?.accountingArchetype ?? "non_financial";

  const now = nowIso();
  const mult = unitScaleToBaseMultiplier(params.sourceUnitScale);
  const batchId = makeId("fimp");
  const isRestatedFlag = params.versionType === "restated" ? 1 : 0;

  // 1. Ensure or find financial_periods row
  const existingPeriod = await env.DB.prepare(
    `SELECT id FROM financial_periods
     WHERE company_id = ? AND reporting_frequency = ? AND fiscal_year = ?
       AND COALESCE(fiscal_quarter, 0) = COALESCE(?, 0) AND is_restated = ?
     LIMIT 1`
  )
    .bind(company.id, params.reportingFrequency, params.fiscalYear, params.fiscalQuarter, isRestatedFlag)
    .first<{ id: string }>();

  const periodId =
    existingPeriod?.id ??
    `fp_${company.primaryTicker}_${params.reportingFrequency}_${params.fiscalYear}${params.fiscalQuarter ? `Q${params.fiscalQuarter}` : ""}${isRestatedFlag ? "_R" : ""}`;

  if (!existingPeriod) {
    await db.insert(financialPeriods).values({
      id: periodId,
      companyId: company.id,
      reportingFrequency: params.reportingFrequency,
      fiscalYear: params.fiscalYear,
      fiscalQuarter: params.fiscalQuarter,
      periodEnd: params.periodEnd,
      currencyCode: params.currencyCode.toUpperCase(),
      unitScale: "IDR_FULL", // standardized metrics stored in base units!
      isAudited: params.isAudited ? 1 : 0,
      isRestated: isRestatedFlag,
      publicationDate: now.slice(0, 10),
    });
    await env.DB.prepare(`UPDATE financial_periods SET period_basis = ? WHERE id = ?`)
      .bind(params.periodBasis, periodId)
      .run();
  }

  // 2. Determine next version_no & deactivate any prior active version for this (company, period)
  const prevVer = await env.DB.prepare(
    `SELECT id, version_no AS versionNo FROM financial_report_versions
     WHERE company_id = ? AND period_id = ? AND statement_scope = 'ALL'
     ORDER BY version_no DESC LIMIT 1`
  )
    .bind(company.id, periodId)
    .first<{ id: string; versionNo: number }>();

  const nextVersionNo = (prevVer?.versionNo ?? 0) + 1;
  const versionId = makeId("fver");
  const unmappedCount = params.rows.filter((r) => !r.mappedMetricCode).length;
  const qualityStatus =
    params.versionType === "restated"
      ? "restated"
      : unmappedCount > 0
        ? "needs_mapping"
        : "complete";

  // 3. Record import batch
  await db.insert(financialImportBatches).values({
    id: batchId,
    companyId: company.id,
    sourceType: params.sourceType ?? "manual_excel",
    adapterName: "manual_upload",
    sourceName: params.sourceName,
    filename: params.filename,
    status: "committed",
    totalRows: params.rows.length,
    insertedRows: params.rows.length,
    updatedRows: prevVer ? params.rows.length : 0,
    unmappedRows: unmappedCount,
    errorCount: 0,
    warningCount: unmappedCount > 0 ? 1 : 0,
    actorUserId: params.actorUserId,
    createdAt: now,
    committedAt: now,
  });

  if (prevVer) {
    await env.DB.prepare(
      `UPDATE financial_report_versions SET is_active = 0, superseded_by = ? WHERE company_id = ? AND period_id = ? AND is_active = 1`
    )
      .bind(versionId, company.id, periodId)
      .run();
  }

  await db.insert(financialReportVersions).values({
    id: versionId,
    companyId: company.id,
    periodId,
    statementScope: "ALL",
    versionNo: nextVersionNo,
    versionType: params.versionType,
    isActive: 1,
    qualityStatus,
    sourceName: params.sourceName,
    importBatchId: batchId,
    notes: params.notes ?? null,
    approvedBy: params.actorUserId,
    createdAt: now,
  });

  // 4. Insert As-Reported raw rows + Standardized financial_metrics (base units!) + reusable mappings
  const standardizedMap: Record<string, number | null> = {};
  let savedMappingCount = 0;

  for (const row of params.rows) {
    const baseValue = row.rawValue !== null ? row.rawValue * mult : null;
    await db.insert(financialReportedValues).values({
      id: makeId("frv"),
      versionId,
      companyId: company.id,
      periodId,
      statementType: row.statementType,
      rowIndex: row.rowIndex,
      sourceAccountLabel: row.sourceLabel,
      rawValue: row.rawValue,
      baseValue,
      currencyCode: params.currencyCode.toUpperCase(),
      sourceUnitScale: params.sourceUnitScale,
      mappedMetricCode: row.mappedMetricCode || null,
      mappingStatus: row.mappedMetricCode ? "mapped" : "unmapped",
      isSubtotal: row.isSubtotal ? 1 : 0,
      createdAt: now,
    });

    if (row.mappedMetricCode) {
      standardizedMap[row.mappedMetricCode] = baseValue;
      await env.DB.prepare(
        `INSERT INTO financial_metrics
          (company_id, period_id, metric_code, value, unit, currency_code, data_type, version_no, verification_status, publication_date, collected_at, report_version_id, import_batch_id)
         VALUES (?, ?, ?, ?, 'IDR_FULL', ?, 'reported', ?, 'verified', ?, ?, ?, ?)
         ON CONFLICT(company_id, period_id, metric_code, version_no) DO UPDATE SET
           value = excluded.value,
           report_version_id = excluded.report_version_id,
           import_batch_id = excluded.import_batch_id,
           collected_at = excluded.collected_at`
      )
        .bind(
          company.id,
          periodId,
          row.mappedMetricCode,
          baseValue,
          params.currencyCode.toUpperCase(),
          nextVersionNo,
          now.slice(0, 10),
          now,
          versionId,
          batchId
        )
        .run();

      if (params.saveApprovedMappings !== false) {
        const norm = normalizeAccountLabel(row.sourceLabel);
        if (norm) {
          await env.DB.prepare(
            `INSERT INTO financial_account_mappings
              (id, company_id, archetype, statement_type, source_label_normalized, source_label_example, target_metric_code, sign_multiplier, approval_status, approved_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?, ?, ?)
             ON CONFLICT(COALESCE(company_id, ''), archetype, statement_type, source_label_normalized) DO UPDATE SET
               target_metric_code = excluded.target_metric_code,
               approved_by = excluded.approved_by,
               updated_at = excluded.updated_at`
          )
            .bind(
              makeId("fmap"),
              company.id,
              archetype,
              row.statementType,
              norm,
              row.sourceLabel,
              row.mappedMetricCode,
              params.actorUserId,
              now,
              now
            )
            .run();
          savedMappingCount++;
        }
      }
    }
  }

  // 5-6. Auto-recompute ALL derived financial_ratios across ALL periods & sync company_latest_snapshots
  let computedRatiosCount = 0;
  if (!params.skipRecompute) {
    const rec = await recomputeCompanyFinancialRatios(company.id);
    const periodLbl = params.fiscalQuarter ? `Q${params.fiscalQuarter} ${params.fiscalYear}` : `FY ${params.fiscalYear}`;
    computedRatiosCount = rec.ratiosPerPeriod[periodLbl] ?? rec.latestPeriodRatiosCount;
  }

  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId,
    action: "commit_financial_report",
    entityType: "financial_report_version",
    entityId: versionId,
    afterJson: JSON.stringify({
      ticker: company.primaryTicker,
      periodId,
      versionNo: nextVersionNo,
      versionType: params.versionType,
      rowsSaved: params.rows.length,
      computedRatiosCount,
    }),
    ipAddress: params.ipAddress ?? null,
    createdAt: now,
  });

  return {
    batchId,
    versionId,
    periodId,
    versionNo: nextVersionNo,
    qualityStatus,
    rowsSaved: params.rows.length,
    unmappedCount,
    savedMappingCount,
    computedRatiosCount,
  };
}

/**
 * Shared Central Database Hub & Data Quality Dashboard payload (/database).
 */
export async function getCentralDatabaseFinancialOverview() {
  const [
    totalCompaniesRow,
    companyCoverageRes,
    batchesRes,
    sourcesRes,
    dictionary,
    ratiosCountRow,
    periodsRes,
  ] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS cnt FROM companies`).first<{ cnt: number }>(),
    env.DB.prepare(
      `SELECT
        c.id AS companyId,
        c.primary_ticker AS ticker,
        c.official_name AS officialName,
        c.reporting_currency AS reportingCurrency,
        s.sector_code AS sectorCode,
        s.sector_name AS sectorName,
        s.accounting_archetype AS archetype,
        COUNT(DISTINCT fp.id) AS periodCount,
        MAX(fp.period_end) AS latestPeriodEnd,
        MAX(v.created_at) AS lastUpdatedAt,
        MAX(v.version_no) AS latestVersionNo,
        COALESCE(
          (SELECT v2.quality_status FROM financial_report_versions v2 WHERE v2.company_id = c.id AND v2.is_active = 1 ORDER BY v2.created_at DESC LIMIT 1),
          'empty'
        ) AS qualityStatus
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
       LEFT JOIN financial_periods fp ON fp.company_id = c.id
       LEFT JOIN financial_report_versions v ON v.company_id = c.id AND v.is_active = 1
       GROUP BY c.id
       ORDER BY periodCount DESC, c.primary_ticker ASC
       LIMIT 60`
    ).all<{
      companyId: string;
      ticker: string;
      officialName: string;
      reportingCurrency: string;
      sectorCode: string | null;
      sectorName: string | null;
      archetype: string | null;
      periodCount: number;
      latestPeriodEnd: string | null;
      lastUpdatedAt: string | null;
      latestVersionNo: number | null;
      qualityStatus: string;
    }>(),
    env.DB.prepare(
      `SELECT
        b.id,
        c.primary_ticker AS ticker,
        c.official_name AS officialName,
        b.source_type AS sourceType,
        b.source_name AS sourceName,
        b.filename,
        b.status,
        b.total_rows AS totalRows,
        b.unmapped_rows AS unmappedRows,
        b.error_count AS errorCount,
        b.created_at AS createdAt
       FROM financial_import_batches b
       JOIN companies c ON c.id = b.company_id
       ORDER BY b.created_at DESC
       LIMIT 30`
    ).all(),
    env.DB.prepare(`SELECT source_id AS sourceId, source_name AS sourceName, source_type AS sourceType, source_tier AS tier, url AS officialUrl FROM research_sources ORDER BY source_tier ASC, source_name ASC`).all(),
    listAccountDictionary(),
    env.DB.prepare(`SELECT COUNT(*) AS cnt FROM financial_ratios WHERE value IS NOT NULL`).first<{ cnt: number }>(),
    env.DB.prepare(
      `SELECT
        fp.id,
        c.primary_ticker AS ticker,
        fp.reporting_frequency AS reportingFrequency,
        COALESCE(fp.period_basis, fp.reporting_frequency) AS periodBasis,
        fp.fiscal_year AS fiscalYear,
        fp.fiscal_quarter AS fiscalQuarter,
        fp.period_end AS periodEnd,
        fp.currency_code AS currencyCode,
        fp.is_audited AS isAudited,
        fp.is_restated AS isRestated
       FROM financial_periods fp
       JOIN companies c ON c.id = fp.company_id
       ORDER BY fp.period_end DESC, c.primary_ticker ASC
       LIMIT 50`
    ).all(),
  ]);

  const coverage = companyCoverageRes.results ?? [];
  const completeCount = coverage.filter((c) => c.qualityStatus === "complete").length;
  const partialCount = coverage.filter((c) => c.qualityStatus === "partial").length;
  const needsMappingCount = coverage.filter((c) => c.qualityStatus === "needs_mapping").length;
  const restatedCount = coverage.filter((c) => c.qualityStatus === "restated" || c.qualityStatus === "needs_review").length;
  const withReportsCount = coverage.filter((c) => c.periodCount > 0).length;

  return {
    summary: {
      totalCompanies: totalCompaniesRow?.cnt ?? 0,
      companiesWithReports: withReportsCount,
      companiesWithoutReports: Math.max(0, (totalCompaniesRow?.cnt ?? 0) - withReportsCount),
      completeCount,
      partialCount,
      needsMappingCount,
      restatedCount,
      dictionaryCount: dictionary.length,
      calculatedRatiosCount: ratiosCountRow?.cnt ?? 0,
    },
    coverage,
    importBatches: batchesRes.results ?? [],
    sources: sourcesRes.results ?? [],
    dictionary,
    periods: periodsRes.results ?? [],
  };
}

/**
 * Exports active Financials table view to clean CSV with full source, scale & period metadata.
 */
export function buildWorkstationExportCsv(params: {
  payload: CompanyFinancialWorkstationPayload;
  statement: "IS" | "BS" | "CF" | "RATIOS";
  scale: DisplayScale;
  lang: "id" | "en";
}): string {
  const { payload, statement, scale, lang } = params;

  const lines: string[] = [
    `# Indonesia Equity Intelligence — Financial Statement Export`,
    `# Company,"${payload.company.primaryTicker} - ${payload.company.officialName}"`,
    `# Archetype,"${payload.company.archetypeLabel}"`,
    `# Statement,"${statement}"`,
    `# Frequency,"${payload.requestedFrequency}"`,
    `# View,"${payload.requestedView}"`,
    `# Scale,"${SCALE_CONFIGS[scale].labelId} (${payload.company.reportingCurrency})"`,
    `# ExportedAt,"${nowIso()}"`,
    "",
  ];

  if (statement === "RATIOS") {
    const header = [
      lang === "id" ? "Kode Rasio" : "Ratio Code",
      lang === "id" ? "Nama Rasio" : "Ratio Name",
      lang === "id" ? "Bagian LK" : "LK Source",
      lang === "id" ? "Rumus" : "Formula",
      ...payload.periods.map((p) => p.label),
    ];
    lines.push(header.map((c) => `"${c.replace(/"/g, '""')}"`).join(","));

    for (const r of payload.ratioMatrix) {
      const label = lang === "id" ? r.labelId : r.labelEn;
      const formula = lang === "id" ? r.formulaId : r.formulaEn;
      const cols = [
        r.code,
        label,
        r.sourceStatements.join("+"),
        formula,
        ...payload.periods.map((p) => {
          const cell = r.cellsByPeriod[p.id];
          return formatRatioDisplayValue(
            cell?.value ?? null,
            r.valueFormat,
            {
              status: cell?.status ?? "unavailable_missing_input",
              currencyFormatter: (v) => formatAccountingValue(v, { scale }),
            }
          );
        }),
      ];
      lines.push(cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
    }
    return lines.join("\n");
  }

  const rows =
    payload.requestedView === "reported" && payload.reportedStatements[statement].length > 0
      ? payload.reportedStatements[statement]
      : payload.statements[statement];

  const header = [
    lang === "id" ? "Kode Akun" : "Account Code",
    lang === "id" ? "Nama Akun" : "Account Name",
    ...payload.periods.map((p) => p.label),
  ];
  lines.push(header.map((c) => `"${c.replace(/"/g, '""')}"`).join(","));

  for (const r of rows) {
    const label = lang === "id" ? r.labelId : r.labelEn;
    const cols = [
      r.code,
      label,
      ...payload.periods.map((p) => formatAccountingValue(r.valuesByPeriod[p.id], { scale, valueFormat: r.valueFormat })),
    ];
    lines.push(cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
  }

  return lines.join("\n");
}
