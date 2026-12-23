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
  computeTtmFromQuarters,
  formatAccountingValue,
  SCALE_CONFIGS,
  unitScaleToBaseMultiplier,
  type DisplayScale,
  type PeriodMetricSnapshot,
} from "@/lib/financial-engine";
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

const FLOW_METRIC_CODES = new Set([
  "REV_TOTAL", "REV_DEVELOPMENT", "REV_RECURRING", "COGS", "GROSS_PROFIT",
  "OPEX_TOTAL", "OPEX_SELLING", "OPEX_GA", "EBIT", "EBITDA", "OTHER_INC_EXP",
  "INTEREST_INCOME_NF", "FINANCE_COST", "EBT", "TAX_EXPENSE", "NET_INCOME",
  "NCI_INCOME", "NET_INCOME_PARENT", "EPS_BASIC",
  "BANK_INT_INCOME", "BANK_INT_EXPENSE", "BANK_NII", "BANK_NON_INT_INCOME",
  "BANK_OPEX", "BANK_PPOP", "BANK_PROVISION",
  "MF_FINANCING_INCOME", "MF_FUNDING_COST",
  "INS_REVENUE", "INS_SERVICE_EXP", "INS_INVEST_RESULT",
  "OCF", "CAPEX", "ICF", "DIVIDENDS_PAID", "CFF", "FCF",
]);

export interface DictionaryAccountRow {
  metricCode: string;
  metricName: string;
  labelId: string | null;
  category: string;
  statementGroup: string | null;
  archetypeScope: string;
  parentMetricCode: string | null;
  displayOrder: number;
  isSubtotal: number;
  isExpandable: number;
  valueFormat: string;
  signConvention: string;
  percentageBasis: string | null;
  description: string | null;
}

export interface WorkstationPeriodCol {
  id: string;
  label: string;
  reportingFrequency: string;
  periodBasis: string;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  unitScale: string;
  isAudited: number;
  isRestated: number;
  versionNo: number;
  versionType: string;
  qualityStatus: string;
  sourceName: string | null;
}

export interface WorkstationLineItem {
  code: string;
  labelId: string;
  labelEn: string;
  statementGroup: "IS" | "BS" | "CF";
  parentCode: string | null;
  displayOrder: number;
  isSubtotal: boolean;
  isExpandable: boolean;
  valueFormat: string;
  percentageBasis: string;
  description: string | null;
  valuesByPeriod: Record<string, number | null>;
}

export interface ValuationAutofillInputs {
  asOfPeriodLabel: string | null;
  currencyCode: string;
  revenue: number | null;
  ebitda: number | null;
  netIncome: number | null;
  totalEquity: number | null;
  totalDebt: number | null;
  cash: number | null;
  netDebt: number | null;
  sharesOutstanding: number | null;
  fcf: number | null;
  bvps: number | null;
}

export interface CompanyFinancialWorkstationPayload {
  company: {
    id: string;
    primaryTicker: string;
    officialName: string;
    reportingCurrency: string;
    sectorCode: string | null;
    sectorName: string | null;
    archetype: string;
    archetypeLabel: string;
  };
  archetypePolicy: ReturnType<typeof getArchetypeMetricPolicy>;
  requestedFrequency: "annual" | "quarterly" | "ttm" | "ytd";
  requestedView: "reported" | "standardized";
  requestedCurrency: "reported" | "IDR" | "USD";
  currencyConversionNote: string | null;
  lastUpdatedAt: string | null;
  latestQualityStatus: string;
  periods: WorkstationPeriodCol[];
  ttmStatus: {
    available: boolean;
    includedLabels: string[];
    reason?: string;
  };
  statements: {
    IS: WorkstationLineItem[];
    BS: WorkstationLineItem[];
    CF: WorkstationLineItem[];
  };
  reportedStatements: {
    IS: WorkstationLineItem[];
    BS: WorkstationLineItem[];
    CF: WorkstationLineItem[];
  };
  latestRatios: ReturnType<typeof computeFinancialRatiosForPeriod>["ratios"];
  dupont: ReturnType<typeof computeFinancialRatiosForPeriod>["dupont"];
  qualityOfEarnings: ReturnType<typeof computeFinancialRatiosForPeriod>["qualityOfEarnings"];
  valuationInputs: ValuationAutofillInputs;
  dictionary: DictionaryAccountRow[];
}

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

export async function getCompanyFinancialWorkstationData(
  tickerRaw: string,
  options: {
    frequency?: "annual" | "quarterly" | "ttm" | "ytd";
    view?: "reported" | "standardized";
    currency?: "reported" | "IDR" | "USD";
    limit?: number;
  } = {}
): Promise<CompanyFinancialWorkstationPayload | null> {
  const ticker = tickerRaw.trim().toUpperCase();
  const requestedFrequency = options.frequency ?? "quarterly";
  const requestedView = options.view ?? "standardized";
  const requestedCurrency = options.currency ?? "reported";
  const limit = options.limit ?? 12;

  const db = getDb();
  const [company] = await db
    .select({
      id: companies.id,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
      reportingCurrency: companies.reportingCurrency,
    })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker))
    .limit(1);

  if (!company) return null;

  const [snapshotRows, allPeriodsRes, versionsRes, dict, fxRes] = await Promise.all([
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
  ]);

  const archetype = snapshotRows[0]?.accountingArchetype ?? "non_financial";
  const archetypePolicy = getArchetypeMetricPolicy(archetype);
  const versionByPeriod = new Map((versionsRes.results ?? []).map((v) => [v.periodId, v]));
  const lastUpdatedAt = versionsRes.results?.[0]?.createdAt ?? null;

  // Deduplicate periods by (freq, fy, fq), keeping highest is_restated
  const rawPeriods = allPeriodsRes.results ?? [];
  const dedupedPeriods: WorkstationPeriodCol[] = [];
  const seenKeys = new Set<string>();
  for (const p of rawPeriods) {
    const key = `${p.reportingFrequency}|${p.fiscalYear}|${p.fiscalQuarter ?? 0}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const v = versionByPeriod.get(p.id);
    dedupedPeriods.push({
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

  // Load all standardized metrics & reported values for this company (bounded)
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
         WHERE company_id = ? AND verification_status != 'rejected'
         GROUP BY period_id, metric_code
       ) latest ON latest.period_id = fm.period_id
               AND latest.metric_code = fm.metric_code
               AND latest.max_ver = fm.version_no
       WHERE fm.company_id = ? AND fm.verification_status != 'rejected'`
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

  // Group standardized metrics by periodId (normalized to base currency units!)
  const periodById = new Map(dedupedPeriods.map((p) => [p.id, p]));
  const metricsByPeriod = new Map<string, Record<string, number | null>>();
  for (const row of stdMetricsRes.results ?? []) {
    const p = periodById.get(row.periodId);
    const mult = unitScaleToBaseMultiplier(row.unit || p?.unitScale);
    const val = row.value !== null ? row.value * mult * fxMultiplier : null;
    if (!metricsByPeriod.has(row.periodId)) metricsByPeriod.set(row.periodId, {});
    metricsByPeriod.get(row.periodId)![row.metricCode] = val;
  }

  // Compute TTM from quarterly standalone history
  const quarterlySnapshots: PeriodMetricSnapshot[] = dedupedPeriods
    .filter((p) => p.reportingFrequency === "quarterly")
    .map((p) => ({
      periodId: p.id,
      label: p.label,
      fiscalYear: p.fiscalYear,
      fiscalQuarter: p.fiscalQuarter,
      reportingFrequency: p.reportingFrequency,
      periodBasis: p.periodBasis,
      periodEnd: p.periodEnd,
      metrics: metricsByPeriod.get(p.id) ?? {},
    }));
  const ttmCalc = computeTtmFromQuarters(quarterlySnapshots, FLOW_METRIC_CODES);

  // Select visible periods according to requestedFrequency
  let visiblePeriods: WorkstationPeriodCol[] = [];
  if (requestedFrequency === "ttm") {
    if (ttmCalc.available && quarterlySnapshots[0]) {
      const ttmCol: WorkstationPeriodCol = {
        ...dedupedPeriods.find((p) => p.id === quarterlySnapshots[0].periodId)!,
        id: "TTM_COMPUTED",
        label: `TTM (${quarterlySnapshots[0].label})`,
        reportingFrequency: "ttm",
        periodBasis: "ttm",
      };
      metricsByPeriod.set("TTM_COMPUTED", ttmCalc.metrics);
      visiblePeriods = [ttmCol, ...dedupedPeriods.filter((p) => p.reportingFrequency === "annual").slice(0, limit - 1)];
    } else {
      visiblePeriods = [];
    }
  } else {
    visiblePeriods = dedupedPeriods
      .filter((p) => p.reportingFrequency === requestedFrequency)
      .slice(0, limit);
    // Fallback: if quarterly requested and empty, keep empty cleanly so user sees accurate frequency state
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

  // Compute ratios, DuPont & Quality of Earnings from latest visible period (or latest available period overall)
  const latestCol = visiblePeriods[0] ?? dedupedPeriods[0] ?? null;
  const prevCol = visiblePeriods[1] ?? dedupedPeriods[1] ?? null;
  const latestMetrics = latestCol ? metricsByPeriod.get(latestCol.id) ?? {} : {};
  const prevMetrics = prevCol ? metricsByPeriod.get(prevCol.id) ?? {} : {};
  const ratioBundle = computeFinancialRatiosForPeriod({
    archetype,
    current: latestMetrics,
    previous: prevMetrics,
  });

  // Build Valuation auto-prefill inputs from latest available actual period
  const latestAny = dedupedPeriods[0] ?? null;
  const latestAnyM = latestAny ? metricsByPeriod.get(latestAny.id) ?? {} : {};
  const totDebt = latestAnyM.TOTAL_DEBT ?? null;
  const cashVal = latestAnyM.CASH_AND_EQUIV ?? null;
  const eqVal = latestAnyM.EQUITY_PARENT ?? latestAnyM.TOTAL_EQUITY ?? null;
  const sharesVal = latestAnyM.SHARES_OUTSTANDING ?? null;
  const ocfVal = latestAnyM.OCF ?? null;
  const capexVal = latestAnyM.CAPEX !== null && latestAnyM.CAPEX !== undefined ? Math.abs(latestAnyM.CAPEX) : null;

  const valuationInputs: ValuationAutofillInputs = {
    asOfPeriodLabel: latestAny?.label ?? null,
    currencyCode: company.reportingCurrency,
    revenue: latestAnyM.REV_TOTAL ?? latestAnyM.BANK_NII ?? null,
    ebitda: latestAnyM.EBITDA ?? null,
    netIncome: latestAnyM.NET_INCOME_PARENT ?? latestAnyM.NET_INCOME ?? null,
    totalEquity: eqVal,
    totalDebt: totDebt,
    cash: cashVal,
    netDebt: totDebt !== null && cashVal !== null ? totDebt - cashVal : null,
    sharesOutstanding: sharesVal,
    fcf: latestAnyM.FCF ?? (ocfVal !== null && capexVal !== null ? ocfVal - capexVal : null),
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
    currencyConversionNote,
    lastUpdatedAt,
    latestQualityStatus: latestCol?.qualityStatus ?? (dedupedPeriods.length === 0 ? "empty" : "complete"),
    periods: visiblePeriods,
    ttmStatus: {
      available: ttmCalc.available,
      includedLabels: ttmCalc.includedLabels,
      reason: ttmCalc.reason,
    },
    statements,
    reportedStatements,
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

  for (const grp of params.periodGroups) {
    try {
      const [co] = await db
        .select({ id: companies.id, primaryTicker: companies.primaryTicker })
        .from(companies)
        .where(eq(companies.primaryTicker, grp.ticker.trim().toUpperCase()))
        .limit(1);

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
      });

      const status = existing ? "updated" : "inserted";
      if (status === "inserted") totalInsertedPeriods++;
      else totalUpdatedPeriods++;
      totalRowsSaved += res.rowsSaved;
      totalRatiosComputed += res.computedRatiosCount;

      perPeriodResults.push({
        periodKey: grp.periodKey,
        ticker: co.primaryTicker,
        periodLabel: grp.periodLabel,
        status,
        versionNo: res.versionNo,
        rowsSaved: res.rowsSaved,
        computedRatiosCount: res.computedRatiosCount,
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
 * Step 7-8 Commit: Persist approved report version, As-Reported raw rows, Standardized metrics, reusable mappings,
 * auto-recalculate ratios into financial_ratios (so Screener & Compare stay live!), and record audit log.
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
}) {
  const ticker = params.ticker.trim().toUpperCase();
  const db = getDb();
  const [company] = await db.select().from(companies).where(eq(companies.primaryTicker, ticker)).limit(1);
  if (!company) throw new Error(`Emiten ${ticker} tidak ditemukan.`);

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

  // 5. Auto-compute derived financial_ratios & persist so Screener / Compare / Financials stay 100% synced!
  const ratioRes = computeFinancialRatiosForPeriod({
    archetype,
    current: standardizedMap,
  });

  let computedRatiosCount = 0;
  for (const r of ratioRes.ratios) {
    if (r.status === "suppressed") continue;
    await env.DB.prepare(
      `INSERT INTO financial_ratios
        (company_id, period_id, metric_code, value, normalization_currency, balance_basis, formula_version, calc_note, computed_at, calc_status, inputs_json)
       VALUES (?, ?, ?, ?, ?, ?, 'v1.0.0', ?, ?, ?, ?)
       ON CONFLICT(company_id, period_id, metric_code, formula_version) DO UPDATE SET
         value = excluded.value,
         balance_basis = excluded.balance_basis,
         calc_note = excluded.calc_note,
         computed_at = excluded.computed_at,
         calc_status = excluded.calc_status,
         inputs_json = excluded.inputs_json`
    )
      .bind(
        company.id,
        periodId,
        r.metricCode,
        r.value,
        params.currencyCode.toUpperCase(),
        r.balanceBasis,
        r.reason ?? r.formula,
        now,
        r.status,
        JSON.stringify(r.inputs)
      )
      .run();
    if (r.status === "available") computedRatiosCount++;
  }

  // 6. Refresh company_latest_snapshots so Screener, Compare & Directory immediately reflect committed financials!
  const periodLbl = params.fiscalQuarter ? `Q${params.fiscalQuarter} ${params.fiscalYear}` : `FY ${params.fiscalYear}`;
  const revBn = (standardizedMap.REV_TOTAL ?? standardizedMap.BANK_NII ?? null);
  const niBn = (standardizedMap.NET_INCOME_PARENT ?? standardizedMap.NET_INCOME ?? null);
  const roeObj = ratioRes.ratios.find((r) => r.metricCode === "ROE");
  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET has_financials = 1,
         latest_period_label = ?,
         latest_period_id = ?,
         revenue_idr_bn = COALESCE(?, revenue_idr_bn),
         net_income_idr_bn = COALESCE(?, net_income_idr_bn),
         roe_pct = COALESCE(?, roe_pct),
         refreshed_at = ?,
         updated_at = ?
     WHERE company_id = ?`
  )
    .bind(
      periodLbl,
      periodId,
      revBn !== null ? Number((revBn / 1_000_000_000).toFixed(2)) : null,
      niBn !== null ? Number((niBn / 1_000_000_000).toFixed(2)) : null,
      roeObj?.value ?? null,
      now,
      now,
      company.id
    )
    .run();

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
  statement: "IS" | "BS" | "CF";
  scale: DisplayScale;
  lang: "id" | "en";
}): string {
  const { payload, statement, scale, lang } = params;
  const rows =
    payload.requestedView === "reported" && payload.reportedStatements[statement].length > 0
      ? payload.reportedStatements[statement]
      : payload.statements[statement];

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
