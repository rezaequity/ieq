import { isMetricSuppressedForArchetype } from "@/lib/archetypes";

/**
 * Normalize unit scale strings from uploaded files or existing D1 periods into base currency multiplier.
 * Kept in ratio-registry so ratio-registry has zero circular dependency on financial-engine.
 */
export function unitScaleToBaseMultiplier(unitScale: string | null | undefined): number {
  const s = (unitScale ?? "").trim().toUpperCase();
  if (s === "IDR_TRN" || s === "USD_TRN" || s === "TRILLIONS" || s === "T") return 1_000_000_000_000;
  if (s === "IDR_BN" || s === "USD_BN" || s === "BILLIONS" || s === "B" || s === "MILIAR") return 1_000_000_000;
  if (s === "IDR_MN" || s === "USD_MN" || s === "MILLIONS" || s === "M" || s === "JUTA") return 1_000_000;
  if (s === "IDR_TH" || s === "USD_TH" || s === "THOUSANDS" || s === "K" || s === "RIBU") return 1_000;
  return 1;
}

export type RatioSourceSection = "IS" | "BS" | "CF" | "MARKET";

export type RatioSectionGroup =
  | "income_profitability"
  | "balance_liquidity_leverage"
  | "efficiency_returns"
  | "cash_flow_quality"
  | "market_valuation"
  | "banking_kpis";

export type LegacyRatioGroup =
  | "profitability"
  | "liquidity"
  | "leverage"
  | "efficiency"
  | "cash_flow"
  | "valuation"
  | "banking"
  | "dupont";

export type RatioValueFormat = "percent" | "ratio" | "multiple" | "currency";

export type RatioCalcStatus =
  | "available"
  | "unavailable_missing_input"
  | "unavailable_zero_denom"
  | "unavailable_insufficient_periods"
  | "unavailable_period_mismatch"
  | "unavailable_unit_mismatch"
  | "suppressed";

export interface RatioSectionMeta {
  id: RatioSectionGroup;
  labelId: string;
  labelEn: string;
  sourceBadges: RatioSourceSection[];
  order: number;
}

export const RATIO_SECTIONS: RatioSectionMeta[] = [
  {
    id: "income_profitability",
    labelId: "Laporan Laba Rugi (IS) — Profitabilitas & Pertumbuhan",
    labelEn: "Income Statement (IS) — Profitability & Growth",
    sourceBadges: ["IS"],
    order: 1,
  },
  {
    id: "balance_liquidity_leverage",
    labelId: "Neraca (BS) — Likuiditas & Solvabilitas",
    labelEn: "Balance Sheet (BS) — Liquidity & Leverage",
    sourceBadges: ["BS"],
    order: 2,
  },
  {
    id: "efficiency_returns",
    labelId: "Laba Rugi × Neraca — Efisiensi & Imbal Hasil (DuPont)",
    labelEn: "IS × BS — Efficiency & Returns (DuPont)",
    sourceBadges: ["IS", "BS"],
    order: 3,
  },
  {
    id: "cash_flow_quality",
    labelId: "Arus Kas (CF) — Kualitas Laba & Arus Kas Bebas",
    labelEn: "Cash Flow (CF) — Earnings Quality & Free Cash Flow",
    sourceBadges: ["CF", "IS"],
    order: 4,
  },
  {
    id: "market_valuation",
    labelId: "Data Pasar × LK — Valuasi Pasar",
    labelEn: "Market Data × Financials — Valuation Multiples",
    sourceBadges: ["MARKET", "IS", "BS"],
    order: 5,
  },
  {
    id: "banking_kpis",
    labelId: "Rasio Khusus Perbankan (IS × BS Bank)",
    labelEn: "Banking-Specific KPIs (IS × BS)",
    sourceBadges: ["IS", "BS"],
    order: 6,
  },
];

export interface PeriodMetaContext {
  periodId: string;
  label: string;
  reportingFrequency: string; // 'quarterly' | 'annual' | 'ttm' | 'ytd'
  periodBasis: string; // 'standalone' | 'ytd' | 'annual' | 'ttm'
  fiscalYear: number;
  fiscalQuarter: number | null;
  currencyCode: string;
  unitScale?: string;
}

export interface MarketDataContext {
  marketCapBase: number | null; // Full base units in marketCurrencyCode
  closePrice: number | null;
  sharesOutstanding: number | null;
  marketCurrencyCode: string; // e.g. 'IDR'
  asOfDate?: string | null;
}

export interface RatioEvalContext {
  archetype: string;
  current: Record<string, number | null | undefined>;
  previous?: Record<string, number | null | undefined>;
  yoyPrevious?: Record<string, number | null | undefined>;
  currentPeriod?: PeriodMetaContext | null;
  previousPeriod?: PeriodMetaContext | null;
  yoyPeriod?: PeriodMetaContext | null;
  marketData?: MarketDataContext | null;
  /** Exchange rate to convert 1 unit of reportingCurrency into marketCurrency (or USD->IDR when needed) */
  fxRateToMarketCurrency?: number | null;
}

export interface RatioEvalOutcome {
  value: number | null;
  status: RatioCalcStatus;
  balanceBasis: "average_balance" | "ending_balance" | "na";
  inputs: Record<string, number | null>;
  reason?: string;
}

export interface RatioDefinition {
  code: string;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  sectionGroup: RatioSectionGroup;
  legacyGroup: LegacyRatioGroup;
  sourceStatements: RatioSourceSection[];
  formulaId: string;
  formulaEn: string;
  valueFormat: RatioValueFormat;
  archetypeScope: "all" | "bank" | "non_bank";
  isHigherBetter?: boolean | null;
  evaluate: (ctx: RatioEvalContext) => RatioEvalOutcome;
}

export interface EvaluatedRatioResult {
  metricCode: string;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  sectionGroup: RatioSectionGroup;
  group: LegacyRatioGroup;
  sourceStatements: RatioSourceSection[];
  value: number | null;
  valueFormat: RatioValueFormat;
  status: RatioCalcStatus;
  balanceBasis: "average_balance" | "ending_balance" | "na";
  formula: string;
  formulaEn: string;
  inputs: Record<string, number | null>;
  reason?: string;
}

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Normalize a raw metric dictionary from a given unit scale to base currency units.
 */
export function normalizeMetricsToBaseUnits(
  metrics: Record<string, number | null | undefined>,
  unitScale?: string | null
): Record<string, number | null> {
  const mult = unitScaleToBaseMultiplier(unitScale);
  const out: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(metrics)) {
    out[k] = isFiniteNum(v) ? v * mult : null;
  }
  return out;
}

/**
 * Validates whether two periods have compatible frequency, basis, and currency for comparison or averaging.
 */
export function validatePeriodCompatibility(
  curr: PeriodMetaContext | null | undefined,
  prev: PeriodMetaContext | null | undefined,
  mode: "consecutive_balance" | "yoy_growth"
): { ok: true } | { ok: false; status: RatioCalcStatus; reason: string } {
  if (!curr || !prev) return { ok: true };

  if (curr.reportingFrequency !== prev.reportingFrequency) {
    return {
      ok: false,
      status: "unavailable_period_mismatch",
      reason: `Frekuensi periode tidak sesuai (${curr.reportingFrequency} vs ${prev.reportingFrequency}).`,
    };
  }
  if (curr.periodBasis !== prev.periodBasis) {
    return {
      ok: false,
      status: "unavailable_period_mismatch",
      reason: `Basis periode tidak sesuai (${curr.periodBasis} vs ${prev.periodBasis}).`,
    };
  }
  if (
    curr.currencyCode &&
    prev.currencyCode &&
    curr.currencyCode.toUpperCase() !== prev.currencyCode.toUpperCase()
  ) {
    return {
      ok: false,
      status: "unavailable_unit_mismatch",
      reason: `Mata uang periode berbeda (${curr.currencyCode} vs ${prev.currencyCode}).`,
    };
  }

  if (mode === "yoy_growth") {
    if (curr.fiscalYear - prev.fiscalYear !== 1) {
      return {
        ok: false,
        status: "unavailable_period_mismatch",
        reason: `Periode pembanding YoY harus berselisih tepat 1 tahun (${curr.label} vs ${prev.label}).`,
      };
    }
    if ((curr.fiscalQuarter ?? 0) !== (prev.fiscalQuarter ?? 0)) {
      return {
        ok: false,
        status: "unavailable_period_mismatch",
        reason: `Kuartal pembanding YoY tidak sama (${curr.label} vs ${prev.label}).`,
      };
    }
  }

  return { ok: true };
}

function safeDiv(
  num: number | null | undefined,
  den: number | null | undefined,
  mult = 1
): { value: number | null; status: RatioCalcStatus; reason?: string } {
  if (!isFiniteNum(num) || !isFiniteNum(den)) {
    return {
      value: null,
      status: "unavailable_missing_input",
      reason: "Input pembilang atau penyebut belum tersedia.",
    };
  }
  if (Math.abs(den) < 1e-12) {
    return {
      value: null,
      status: "unavailable_zero_denom",
      reason: "Penyebut bernilai nol sehingga rasio tidak terdefinisi.",
    };
  }
  const raw = (num / den) * mult;
  if (!Number.isFinite(raw)) {
    return {
      value: null,
      status: "unavailable_zero_denom",
      reason: "Hasil pembagian tidak valid.",
    };
  }
  return { value: Number(raw.toFixed(2)), status: "available" };
}

function computeSafeGrowth(
  curr: number | null | undefined,
  prev: number | null | undefined,
  currPeriod?: PeriodMetaContext | null,
  prevPeriod?: PeriodMetaContext | null
): RatioEvalOutcome {
  const compat = validatePeriodCompatibility(currPeriod, prevPeriod, "yoy_growth");
  if (!compat.ok) {
    return {
      value: null,
      status: compat.status,
      balanceBasis: "na",
      inputs: { CURRENT: curr ?? null, PREVIOUS_YOY: prev ?? null },
      reason: compat.reason,
    };
  }
  if (!isFiniteNum(curr) || !isFiniteNum(prev)) {
    return {
      value: null,
      status: "unavailable_insufficient_periods",
      balanceBasis: "na",
      inputs: { CURRENT: curr ?? null, PREVIOUS_YOY: prev ?? null },
      reason: "Periode pembanding YoY (tahun sebelumnya) belum tersedia.",
    };
  }
  if (Math.abs(prev) < 1e-12) {
    return {
      value: null,
      status: "unavailable_zero_denom",
      balanceBasis: "na",
      inputs: { CURRENT: curr, PREVIOUS_YOY: prev },
      reason: "Nilai periode dasar bernilai nol.",
    };
  }
  if (prev < 0) {
    return {
      value: null,
      status: "unavailable_zero_denom",
      balanceBasis: "na",
      inputs: { CURRENT: curr, PREVIOUS_YOY: prev },
      reason: "Basis periode sebelumnya negatif sehingga persentase pertumbuhan tidak bermakna.",
    };
  }
  return {
    value: Number((((curr - prev) / prev) * 100).toFixed(2)),
    status: "available",
    balanceBasis: "na",
    inputs: { CURRENT: curr, PREVIOUS_YOY: prev },
  };
}

function resolveRevenueBase(ctx: RatioEvalContext, src: Record<string, number | null | undefined>): number | null {
  if (ctx.archetype === "bank") {
    if (isFiniteNum(src.BANK_NII)) {
      return src.BANK_NII + (isFiniteNum(src.BANK_NON_INT_INCOME) ? src.BANK_NON_INT_INCOME : 0);
    }
    return isFiniteNum(src.REV_TOTAL) ? src.REV_TOTAL : null;
  }
  if (ctx.archetype === "multifinance") {
    return isFiniteNum(src.MF_FINANCING_INCOME)
      ? src.MF_FINANCING_INCOME
      : isFiniteNum(src.REV_TOTAL)
        ? src.REV_TOTAL
        : null;
  }
  if (ctx.archetype === "insurance") {
    return isFiniteNum(src.INS_REVENUE)
      ? src.INS_REVENUE
      : isFiniteNum(src.REV_TOTAL)
        ? src.REV_TOTAL
        : null;
  }
  return isFiniteNum(src.REV_TOTAL) ? src.REV_TOTAL : null;
}

function resolveNetIncome(src: Record<string, number | null | undefined>): number | null {
  if (isFiniteNum(src.NET_INCOME_PARENT)) return src.NET_INCOME_PARENT;
  if (isFiniteNum(src.NET_INCOME)) return src.NET_INCOME;
  return null;
}

function resolveEquity(src: Record<string, number | null | undefined>): number | null {
  if (isFiniteNum(src.EQUITY_PARENT)) return src.EQUITY_PARENT;
  if (isFiniteNum(src.TOTAL_EQUITY)) return src.TOTAL_EQUITY;
  return null;
}

function resolveFcf(src: Record<string, number | null | undefined>): number | null {
  if (isFiniteNum(src.FCF)) return src.FCF;
  if (isFiniteNum(src.OCF) && isFiniteNum(src.CAPEX)) {
    return src.OCF - Math.abs(src.CAPEX);
  }
  return null;
}

function resolveAvgBalance(
  currVal: number | null | undefined,
  prevVal: number | null | undefined,
  currPeriod?: PeriodMetaContext | null,
  prevPeriod?: PeriodMetaContext | null
): { val: number | null; basis: "average_balance" | "ending_balance"; note?: string } {
  const compat = validatePeriodCompatibility(currPeriod, prevPeriod, "consecutive_balance");
  if (compat.ok && isFiniteNum(currVal) && isFiniteNum(prevVal)) {
    return { val: (currVal + prevVal) / 2, basis: "average_balance" };
  }
  if (isFiniteNum(currVal)) {
    return {
      val: currVal,
      basis: "ending_balance",
      note: compat.ok ? undefined : `Menggunakan saldo akhir karena ${compat.reason}`,
    };
  }
  return { val: null, basis: "ending_balance" };
}

/**
 * Resolves market capitalization converted into the reporting currency of the financial statement
 * so LK ÷ Market or Market ÷ LK NEVER divides mismatched currencies.
 */
function resolveAlignedMarketCap(ctx: RatioEvalContext): {
  marketCapInReportingCurrency: number | null;
  status?: RatioCalcStatus;
  reason?: string;
} {
  const md = ctx.marketData;
  const rawMcap =
    md && isFiniteNum(md.marketCapBase)
      ? md.marketCapBase
      : md && isFiniteNum(md.closePrice) && isFiniteNum(md.sharesOutstanding)
        ? md.closePrice * md.sharesOutstanding
        : null;

  if (!isFiniteNum(rawMcap) || rawMcap <= 0) {
    return {
      marketCapInReportingCurrency: null,
      status: "unavailable_missing_input",
      reason: "Data harga pasar / kapitalisasi pasar belum tersedia.",
    };
  }

  const lkCurr = (ctx.currentPeriod?.currencyCode ?? md?.marketCurrencyCode ?? "IDR").toUpperCase();
  const mktCurr = (md?.marketCurrencyCode ?? lkCurr).toUpperCase();

  if (lkCurr === mktCurr) {
    return { marketCapInReportingCurrency: rawMcap };
  }

  // Convert market cap (in marketCurrency) to lkCurrency using fxRateToMarketCurrency
  // where 1 unit of lkCurrency = fxRateToMarketCurrency units of marketCurrency
  if (isFiniteNum(ctx.fxRateToMarketCurrency) && ctx.fxRateToMarketCurrency > 0) {
    return { marketCapInReportingCurrency: rawMcap / ctx.fxRateToMarketCurrency };
  }

  return {
    marketCapInReportingCurrency: null,
    status: "unavailable_unit_mismatch",
    reason: `Satuan mata uang LK (${lkCurr}) berbeda dengan data pasar (${mktCurr}) dan kurs FX belum tersedia.`,
  };
}

/**
 * CENTRAL EXTENSIBLE RATIO REGISTRY
 * Adding a new ratio only requires appending one declarative entry here.
 * Engine, auto-recompute, API payloads, and UI multi-period tables pick it up automatically.
 */
export const RATIO_REGISTRY: RatioDefinition[] = [
  // === 1. LAPORAN LABA RUGI (IS) — PROFITABILITAS & PERTUMBUHAN ===
  {
    code: "GROSS_MARGIN",
    labelId: "Margin Laba Kotor (GPM)",
    labelEn: "Gross Profit Margin (GPM)",
    descriptionId: "Persentase laba kotor terhadap total pendapatan.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "Laba Kotor ÷ Total Pendapatan × 100%",
    formulaEn: "Gross Profit / Total Revenue × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const rev = resolveRevenueBase(ctx, ctx.current);
      const gp = ctx.current.GROSS_PROFIT ?? null;
      const calc = safeDiv(gp, rev, 100);
      return { ...calc, balanceBasis: "na", inputs: { GROSS_PROFIT: gp, REV_TOTAL: rev } };
    },
  },
  {
    code: "OP_MARGIN",
    labelId: "Margin Laba Usaha (OPM)",
    labelEn: "Operating Margin (EBIT)",
    descriptionId: "Persentase laba usaha (EBIT) terhadap total pendapatan.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "Laba Usaha (EBIT) ÷ Total Pendapatan × 100%",
    formulaEn: "Operating Income (EBIT) / Total Revenue × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const rev = resolveRevenueBase(ctx, ctx.current);
      const ebit = ctx.current.EBIT ?? null;
      const calc = safeDiv(ebit, rev, 100);
      return { ...calc, balanceBasis: "na", inputs: { EBIT: ebit, REV_TOTAL: rev } };
    },
  },
  {
    code: "EBITDA_MARGIN",
    labelId: "Margin EBITDA",
    labelEn: "EBITDA Margin",
    descriptionId: "Persentase EBITDA terhadap total pendapatan.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "EBITDA ÷ Total Pendapatan × 100%",
    formulaEn: "EBITDA / Total Revenue × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const rev = resolveRevenueBase(ctx, ctx.current);
      const ebitda = ctx.current.EBITDA ?? null;
      const calc = safeDiv(ebitda, rev, 100);
      return { ...calc, balanceBasis: "na", inputs: { EBITDA: ebitda, REV_TOTAL: rev } };
    },
  },
  {
    code: "NET_MARGIN",
    labelId: "Margin Laba Bersih (NPM)",
    labelEn: "Net Profit Margin (NPM)",
    descriptionId: "Persentase laba bersih terhadap total pendapatan.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "Laba Bersih ÷ Pendapatan × 100%",
    formulaEn: "Net Income / Revenue × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const rev = resolveRevenueBase(ctx, ctx.current);
      const ni = resolveNetIncome(ctx.current);
      const calc = safeDiv(ni, rev, 100);
      return { ...calc, balanceBasis: "na", inputs: { NET_INCOME: ni, REVENUE_BASE: rev } };
    },
  },
  {
    code: "REV_GROWTH",
    labelId: "Pertumbuhan Pendapatan (YoY)",
    labelEn: "Revenue Growth (YoY)",
    descriptionId: "Pertumbuhan pendapatan dibandingkan periode yang sama tahun sebelumnya.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "(Pendapatan t − Pendapatan t−1) ÷ Pendapatan t−1 × 100%",
    formulaEn: "(Revenue t − Revenue t−1) / Revenue t−1 × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const currRev = resolveRevenueBase(ctx, ctx.current);
      const prevRev = ctx.yoyPrevious ? resolveRevenueBase(ctx, ctx.yoyPrevious) : null;
      return computeSafeGrowth(currRev, prevRev, ctx.currentPeriod, ctx.yoyPeriod);
    },
  },
  {
    code: "NI_GROWTH",
    labelId: "Pertumbuhan Laba Bersih (YoY)",
    labelEn: "Net Income Growth (YoY)",
    descriptionId: "Pertumbuhan laba bersih dibandingkan periode yang sama tahun sebelumnya.",
    sectionGroup: "income_profitability",
    legacyGroup: "profitability",
    sourceStatements: ["IS"],
    formulaId: "(Laba Bersih t − Laba Bersih t−1) ÷ Laba Bersih t−1 × 100%",
    formulaEn: "(Net Income t − Net Income t−1) / Net Income t−1 × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const currNi = resolveNetIncome(ctx.current);
      const prevNi = ctx.yoyPrevious ? resolveNetIncome(ctx.yoyPrevious) : null;
      return computeSafeGrowth(currNi, prevNi, ctx.currentPeriod, ctx.yoyPeriod);
    },
  },

  // === 2. NERACA (BS) — LIKUIDITAS & SOLVABILITAS ===
  {
    code: "CURRENT_RATIO",
    labelId: "Rasio Lancar (Current Ratio)",
    labelEn: "Current Ratio",
    descriptionId: "Kemampuan aset lancar menutup liabilitas jangka pendek.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "liquidity",
    sourceStatements: ["BS"],
    formulaId: "Aset Lancar ÷ Liabilitas Jangka Pendek",
    formulaEn: "Current Assets / Current Liabilities",
    valueFormat: "ratio",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const ca = ctx.current.CURRENT_ASSETS ?? null;
      const cl = ctx.current.CURRENT_LIABILITIES ?? null;
      const calc = safeDiv(ca, cl, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { CURRENT_ASSETS: ca, CURRENT_LIABILITIES: cl },
      };
    },
  },
  {
    code: "CASH_RATIO",
    labelId: "Rasio Kas (Cash Ratio)",
    labelEn: "Cash Ratio",
    descriptionId: "Cakupan kas dan setara kas terhadap liabilitas jangka pendek.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "liquidity",
    sourceStatements: ["BS"],
    formulaId: "Kas & Setara Kas ÷ Liabilitas Jangka Pendek",
    formulaEn: "Cash & Equivalents / Current Liabilities",
    valueFormat: "ratio",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const cash = ctx.current.CASH_AND_EQUIV ?? null;
      const cl = ctx.current.CURRENT_LIABILITIES ?? null;
      const calc = safeDiv(cash, cl, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { CASH_AND_EQUIV: cash, CURRENT_LIABILITIES: cl },
      };
    },
  },
  {
    code: "DER",
    labelId: "Utang terhadap Ekuitas (DER)",
    labelEn: "Debt to Equity (DER)",
    descriptionId: "Perbandingan total utang berbunga terhadap total ekuitas.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "leverage",
    sourceStatements: ["BS"],
    formulaId: "Total Utang Berbunga ÷ Total Ekuitas",
    formulaEn: "Total Debt / Total Equity",
    valueFormat: "ratio",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const debt = ctx.current.TOTAL_DEBT ?? null;
      const eq = resolveEquity(ctx.current);
      const calc = safeDiv(debt, eq, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { TOTAL_DEBT: debt, TOTAL_EQUITY: eq },
      };
    },
  },
  {
    code: "DEBT_TO_ASSETS",
    labelId: "Utang terhadap Aset (DAR)",
    labelEn: "Debt to Assets",
    descriptionId: "Proporsi aset yang dibiayai utang berbunga.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "leverage",
    sourceStatements: ["BS"],
    formulaId: "Total Utang Berbunga ÷ Total Aset × 100%",
    formulaEn: "Total Debt / Total Assets × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const debt = ctx.current.TOTAL_DEBT ?? null;
      const assets = ctx.current.TOTAL_ASSETS ?? null;
      const calc = safeDiv(debt, assets, 100);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { TOTAL_DEBT: debt, TOTAL_ASSETS: assets },
      };
    },
  },
  {
    code: "NET_DEBT",
    labelId: "Utang Bersih (Net Debt)",
    labelEn: "Net Debt",
    descriptionId: "Total utang berbunga dikurangi kas dan setara kas.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "leverage",
    sourceStatements: ["BS"],
    formulaId: "Total Utang Berbunga − Kas & Setara Kas",
    formulaEn: "Total Debt − Cash & Equivalents",
    valueFormat: "currency",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const debt = ctx.current.TOTAL_DEBT ?? null;
      const cash = ctx.current.CASH_AND_EQUIV ?? null;
      if (!isFiniteNum(debt) || !isFiniteNum(cash)) {
        return {
          value: null,
          status: "unavailable_missing_input",
          balanceBasis: "ending_balance",
          inputs: { TOTAL_DEBT: debt, CASH_AND_EQUIV: cash },
          reason: "Total Utang atau Kas & Setara Kas belum tersedia.",
        };
      }
      return {
        value: debt - cash,
        status: "available",
        balanceBasis: "ending_balance",
        inputs: { TOTAL_DEBT: debt, CASH_AND_EQUIV: cash },
      };
    },
  },
  {
    code: "NET_DEBT_EBITDA",
    labelId: "Utang Bersih / EBITDA",
    labelEn: "Net Debt / EBITDA",
    descriptionId: "Estimasi berapa tahun EBITDA dibutuhkan untuk melunasi utang bersih.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "leverage",
    sourceStatements: ["BS", "IS"],
    formulaId: "Utang Bersih ÷ EBITDA",
    formulaEn: "Net Debt / EBITDA",
    valueFormat: "multiple",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const debt = ctx.current.TOTAL_DEBT ?? null;
      const cash = ctx.current.CASH_AND_EQUIV ?? null;
      const netDebt = isFiniteNum(debt) && isFiniteNum(cash) ? debt - cash : null;
      const ebitda = ctx.current.EBITDA ?? null;
      const calc = safeDiv(netDebt, ebitda, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { NET_DEBT: netDebt, EBITDA: ebitda },
      };
    },
  },
  {
    code: "INTEREST_COVERAGE",
    labelId: "Cakupan Bunga (ICR)",
    labelEn: "Interest Coverage Ratio (ICR)",
    descriptionId: "Kemampuan laba usaha (EBIT) menutup beban bunga.",
    sectionGroup: "balance_liquidity_leverage",
    legacyGroup: "leverage",
    sourceStatements: ["IS"],
    formulaId: "Laba Usaha (EBIT) ÷ Biaya Keuangan",
    formulaEn: "EBIT / Finance Cost",
    valueFormat: "ratio",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const ebit = ctx.current.EBIT ?? null;
      const finCost = isFiniteNum(ctx.current.FINANCE_COST)
        ? Math.abs(ctx.current.FINANCE_COST)
        : null;
      const calc = safeDiv(ebit, finCost, 1);
      return {
        ...calc,
        balanceBasis: "na",
        inputs: { EBIT: ebit, FINANCE_COST: finCost },
      };
    },
  },

  // === 3. LABA RUGI × NERACA — EFISIENSI & IMBAL HASIL (DUPONT) ===
  {
    code: "ROE",
    labelId: "Imbal Hasil Ekuitas (ROE)",
    labelEn: "Return on Equity (ROE)",
    descriptionId: "Tingkat pengembalian laba bersih terhadap rata-rata ekuitas.",
    sectionGroup: "efficiency_returns",
    legacyGroup: "dupont",
    sourceStatements: ["IS", "BS"],
    formulaId: "Laba Bersih ÷ Rata-Rata Ekuitas × 100%",
    formulaEn: "Net Income / Average Equity × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const ni = resolveNetIncome(ctx.current);
      const eqCurr = resolveEquity(ctx.current);
      const eqPrev = ctx.previous ? resolveEquity(ctx.previous) : null;
      const avgE = resolveAvgBalance(eqCurr, eqPrev, ctx.currentPeriod, ctx.previousPeriod);
      const calc = safeDiv(ni, avgE.val, 100);
      return {
        ...calc,
        balanceBasis: avgE.basis,
        inputs: { NET_INCOME: ni, AVG_EQUITY: avgE.val },
        reason: calc.reason ?? avgE.note,
      };
    },
  },
  {
    code: "ROA",
    labelId: "Imbal Hasil Aset (ROA)",
    labelEn: "Return on Assets (ROA)",
    descriptionId: "Efektivitas pemanfaatan total aset untuk menghasilkan laba bersih.",
    sectionGroup: "efficiency_returns",
    legacyGroup: "profitability",
    sourceStatements: ["IS", "BS"],
    formulaId: "Laba Bersih ÷ Rata-Rata Aset × 100%",
    formulaEn: "Net Income / Average Assets × 100%",
    valueFormat: "percent",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const ni = resolveNetIncome(ctx.current);
      const avgA = resolveAvgBalance(
        ctx.current.TOTAL_ASSETS,
        ctx.previous?.TOTAL_ASSETS,
        ctx.currentPeriod,
        ctx.previousPeriod
      );
      const calc = safeDiv(ni, avgA.val, 100);
      return {
        ...calc,
        balanceBasis: avgA.basis,
        inputs: { NET_INCOME: ni, AVG_ASSETS: avgA.val },
        reason: calc.reason ?? avgA.note,
      };
    },
  },
  {
    code: "ASSET_TURNOVER",
    labelId: "Perputaran Aset (Asset Turnover)",
    labelEn: "Asset Turnover",
    descriptionId: "Efisiensi aset dalam menghasilkan pendapatan.",
    sectionGroup: "efficiency_returns",
    legacyGroup: "dupont",
    sourceStatements: ["IS", "BS"],
    formulaId: "Pendapatan ÷ Rata-Rata Aset",
    formulaEn: "Revenue / Average Assets",
    valueFormat: "ratio",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const rev = resolveRevenueBase(ctx, ctx.current);
      const avgA = resolveAvgBalance(
        ctx.current.TOTAL_ASSETS,
        ctx.previous?.TOTAL_ASSETS,
        ctx.currentPeriod,
        ctx.previousPeriod
      );
      const calc = safeDiv(rev, avgA.val, 1);
      return {
        ...calc,
        balanceBasis: avgA.basis,
        inputs: { REVENUE_BASE: rev, AVG_ASSETS: avgA.val },
        reason: calc.reason ?? avgA.note,
      };
    },
  },
  {
    code: "EQUITY_MULTIPLIER",
    labelId: "Pengganda Ekuitas (Equity Multiplier)",
    labelEn: "Equity Multiplier",
    descriptionId: "Komponen leverage finansial dalam dekomposisi DuPont.",
    sectionGroup: "efficiency_returns",
    legacyGroup: "dupont",
    sourceStatements: ["BS"],
    formulaId: "Rata-Rata Aset ÷ Rata-Rata Ekuitas",
    formulaEn: "Average Assets / Average Equity",
    valueFormat: "ratio",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const avgA = resolveAvgBalance(
        ctx.current.TOTAL_ASSETS,
        ctx.previous?.TOTAL_ASSETS,
        ctx.currentPeriod,
        ctx.previousPeriod
      );
      const avgE = resolveAvgBalance(
        resolveEquity(ctx.current),
        ctx.previous ? resolveEquity(ctx.previous) : null,
        ctx.currentPeriod,
        ctx.previousPeriod
      );
      const calc = safeDiv(avgA.val, avgE.val, 1);
      return {
        ...calc,
        balanceBasis: avgE.basis,
        inputs: { AVG_ASSETS: avgA.val, AVG_EQUITY: avgE.val },
        reason: calc.reason ?? avgE.note,
      };
    },
  },

  // === 4. ARUS KAS (CF) — KUALITAS LABA & ARUS KAS BEBAS ===
  {
    code: "OCF_TO_NI",
    labelId: "Kualitas Kas Laba (OCF / NI)",
    labelEn: "OCF / Net Income",
    descriptionId: "Mengukur seberapa besar laba bersih terkonversi menjadi arus kas operasi.",
    sectionGroup: "cash_flow_quality",
    legacyGroup: "cash_flow",
    sourceStatements: ["CF", "IS"],
    formulaId: "Arus Kas Operasi (OCF) ÷ Laba Bersih",
    formulaEn: "Operating Cash Flow / Net Income",
    valueFormat: "ratio",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const ocf = ctx.current.OCF ?? null;
      const ni = resolveNetIncome(ctx.current);
      const calc = safeDiv(ocf, ni, 1);
      return { ...calc, balanceBasis: "na", inputs: { OCF: ocf, NET_INCOME: ni } };
    },
  },
  {
    code: "FCF_TO_NI",
    labelId: "Konversi Arus Kas Bebas (FCF / NI)",
    labelEn: "FCF / Net Income",
    descriptionId: "Rasio arus kas bebas terhadap laba bersih.",
    sectionGroup: "cash_flow_quality",
    legacyGroup: "cash_flow",
    sourceStatements: ["CF", "IS"],
    formulaId: "Arus Kas Bebas (FCF) ÷ Laba Bersih",
    formulaEn: "Free Cash Flow / Net Income",
    valueFormat: "ratio",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const fcf = resolveFcf(ctx.current);
      const ni = resolveNetIncome(ctx.current);
      const calc = safeDiv(fcf, ni, 1);
      return { ...calc, balanceBasis: "na", inputs: { FCF: fcf, NET_INCOME: ni } };
    },
  },
  {
    code: "FCF_MARGIN",
    labelId: "Margin Arus Kas Bebas (FCF Margin)",
    labelEn: "Free Cash Flow Margin",
    descriptionId: "Persentase arus kas bebas yang dihasilkan dari total pendapatan.",
    sectionGroup: "cash_flow_quality",
    legacyGroup: "cash_flow",
    sourceStatements: ["CF", "IS"],
    formulaId: "Arus Kas Bebas (FCF) ÷ Total Pendapatan × 100%",
    formulaEn: "Free Cash Flow / Total Revenue × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const fcf = resolveFcf(ctx.current);
      const rev = resolveRevenueBase(ctx, ctx.current);
      const calc = safeDiv(fcf, rev, 100);
      return { ...calc, balanceBasis: "na", inputs: { FCF: fcf, REV_TOTAL: rev } };
    },
  },
  {
    code: "CAPEX_TO_OCF",
    labelId: "Intensitas Belanja Modal (CapEx / OCF)",
    labelEn: "CapEx / Operating Cash Flow",
    descriptionId: "Persentase arus kas operasi yang terserap belanja modal.",
    sectionGroup: "cash_flow_quality",
    legacyGroup: "cash_flow",
    sourceStatements: ["CF"],
    formulaId: "|CapEx| ÷ Arus Kas Operasi (OCF) × 100%",
    formulaEn: "|CapEx| / Operating Cash Flow × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const capex = isFiniteNum(ctx.current.CAPEX) ? Math.abs(ctx.current.CAPEX) : null;
      const ocf = ctx.current.OCF ?? null;
      const calc = safeDiv(capex, ocf, 100);
      return { ...calc, balanceBasis: "na", inputs: { CAPEX: capex, OCF: ocf } };
    },
  },

  // === 5. DATA PASAR × LK — VALUASI PASAR ===
  {
    code: "PE",
    labelId: "Price to Earnings (P/E)",
    labelEn: "Price / Earnings (P/E)",
    descriptionId: "Valuasi kapitalisasi pasar terhadap laba bersih.",
    sectionGroup: "market_valuation",
    legacyGroup: "valuation",
    sourceStatements: ["MARKET", "IS"],
    formulaId: "Kapitalisasi Pasar ÷ Laba Bersih",
    formulaEn: "Market Capitalization / Net Income",
    valueFormat: "multiple",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const mcap = resolveAlignedMarketCap(ctx);
      const ni = resolveNetIncome(ctx.current);
      if (mcap.marketCapInReportingCurrency === null) {
        return {
          value: null,
          status: mcap.status ?? "unavailable_missing_input",
          balanceBasis: "na",
          inputs: { MARKET_CAP: null, NET_INCOME: ni },
          reason: mcap.reason,
        };
      }
      if (isFiniteNum(ni) && ni <= 0) {
        return {
          value: null,
          status: "unavailable_zero_denom",
          balanceBasis: "na",
          inputs: { MARKET_CAP: mcap.marketCapInReportingCurrency, NET_INCOME: ni },
          reason: "Laba bersih negatif atau nol sehingga P/E tidak bermakna.",
        };
      }
      const calc = safeDiv(mcap.marketCapInReportingCurrency, ni, 1);
      return {
        ...calc,
        balanceBasis: "na",
        inputs: { MARKET_CAP: mcap.marketCapInReportingCurrency, NET_INCOME: ni },
      };
    },
  },
  {
    code: "PB",
    labelId: "Price to Book (P/B)",
    labelEn: "Price / Book (P/B)",
    descriptionId: "Valuasi kapitalisasi pasar terhadap nilai buku ekuitas.",
    sectionGroup: "market_valuation",
    legacyGroup: "valuation",
    sourceStatements: ["MARKET", "BS"],
    formulaId: "Kapitalisasi Pasar ÷ Total Ekuitas",
    formulaEn: "Market Capitalization / Total Equity",
    valueFormat: "multiple",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const mcap = resolveAlignedMarketCap(ctx);
      const eq = resolveEquity(ctx.current);
      if (mcap.marketCapInReportingCurrency === null) {
        return {
          value: null,
          status: mcap.status ?? "unavailable_missing_input",
          balanceBasis: "ending_balance",
          inputs: { MARKET_CAP: null, TOTAL_EQUITY: eq },
          reason: mcap.reason,
        };
      }
      const calc = safeDiv(mcap.marketCapInReportingCurrency, eq, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { MARKET_CAP: mcap.marketCapInReportingCurrency, TOTAL_EQUITY: eq },
      };
    },
  },
  {
    code: "PS",
    labelId: "Price to Sales (P/S)",
    labelEn: "Price / Sales (P/S)",
    descriptionId: "Valuasi kapitalisasi pasar terhadap total pendapatan.",
    sectionGroup: "market_valuation",
    legacyGroup: "valuation",
    sourceStatements: ["MARKET", "IS"],
    formulaId: "Kapitalisasi Pasar ÷ Total Pendapatan",
    formulaEn: "Market Capitalization / Total Revenue",
    valueFormat: "multiple",
    archetypeScope: "all",
    evaluate: (ctx) => {
      const mcap = resolveAlignedMarketCap(ctx);
      const rev = resolveRevenueBase(ctx, ctx.current);
      if (mcap.marketCapInReportingCurrency === null) {
        return {
          value: null,
          status: mcap.status ?? "unavailable_missing_input",
          balanceBasis: "na",
          inputs: { MARKET_CAP: null, REVENUE_BASE: rev },
          reason: mcap.reason,
        };
      }
      const calc = safeDiv(mcap.marketCapInReportingCurrency, rev, 1);
      return {
        ...calc,
        balanceBasis: "na",
        inputs: { MARKET_CAP: mcap.marketCapInReportingCurrency, REVENUE_BASE: rev },
      };
    },
  },
  {
    code: "EV_EBITDA",
    labelId: "EV / EBITDA",
    labelEn: "EV / EBITDA",
    descriptionId: "Enterprise Value dibagi EBITDA (non-bank).",
    sectionGroup: "market_valuation",
    legacyGroup: "valuation",
    sourceStatements: ["MARKET", "BS", "IS"],
    formulaId: "(Kapitalisasi Pasar + Total Utang − Kas) ÷ EBITDA",
    formulaEn: "(Market Cap + Total Debt − Cash) / EBITDA",
    valueFormat: "multiple",
    archetypeScope: "non_bank",
    evaluate: (ctx): RatioEvalOutcome => {
      const mcap = resolveAlignedMarketCap(ctx);
      const debt = ctx.current.TOTAL_DEBT ?? null;
      const cash = ctx.current.CASH_AND_EQUIV ?? null;
      const ebitda = ctx.current.EBITDA ?? null;
      if (mcap.marketCapInReportingCurrency === null) {
        return {
          value: null,
          status: mcap.status ?? "unavailable_missing_input",
          balanceBasis: "ending_balance",
          inputs: { MARKET_CAP: null, TOTAL_DEBT: debt, CASH_AND_EQUIV: cash, EBITDA: ebitda },
          reason: mcap.reason,
        };
      }
      const ev =
        isFiniteNum(debt) && isFiniteNum(cash)
          ? mcap.marketCapInReportingCurrency + debt - cash
          : null;
      const calc = safeDiv(ev, ebitda, 1);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { EV: ev, EBITDA: ebitda },
      };
    },
  },
  {
    code: "FCF_YIELD",
    labelId: "Imbal Hasil Arus Kas Bebas (FCF Yield)",
    labelEn: "Free Cash Flow Yield",
    descriptionId: "Persentase arus kas bebas terhadap kapitalisasi pasar.",
    sectionGroup: "market_valuation",
    legacyGroup: "valuation",
    sourceStatements: ["MARKET", "CF"],
    formulaId: "Arus Kas Bebas (FCF) ÷ Kapitalisasi Pasar × 100%",
    formulaEn: "Free Cash Flow / Market Capitalization × 100%",
    valueFormat: "percent",
    archetypeScope: "non_bank",
    evaluate: (ctx) => {
      const mcap = resolveAlignedMarketCap(ctx);
      const fcf = resolveFcf(ctx.current);
      if (mcap.marketCapInReportingCurrency === null) {
        return {
          value: null,
          status: mcap.status ?? "unavailable_missing_input",
          balanceBasis: "na",
          inputs: { FCF: fcf, MARKET_CAP: null },
          reason: mcap.reason,
        };
      }
      const calc = safeDiv(fcf, mcap.marketCapInReportingCurrency, 100);
      return {
        ...calc,
        balanceBasis: "na",
        inputs: { FCF: fcf, MARKET_CAP: mcap.marketCapInReportingCurrency },
      };
    },
  },

  // === 6. RASIO KHUSUS PERBANKAN (IS × BS BANK) ===
  {
    code: "BANK_NIM",
    labelId: "Margin Bunga Bersih (NIM)",
    labelEn: "Net Interest Margin (NIM)",
    descriptionId: "Pendapatan bunga bersih terhadap rata-rata aset produktif.",
    sectionGroup: "banking_kpis",
    legacyGroup: "banking",
    sourceStatements: ["IS", "BS"],
    formulaId: "Pendapatan Bunga Bersih (NII) ÷ Rata-Rata Aset Produktif × 100%",
    formulaEn: "Net Interest Income / Average Earning Assets × 100%",
    valueFormat: "percent",
    archetypeScope: "bank",
    evaluate: (ctx) => {
      const nii = ctx.current.BANK_NII ?? null;
      const avgEA = resolveAvgBalance(
        ctx.current.BANK_EARNING_ASSETS ?? ctx.current.TOTAL_ASSETS,
        ctx.previous?.BANK_EARNING_ASSETS ?? ctx.previous?.TOTAL_ASSETS,
        ctx.currentPeriod,
        ctx.previousPeriod
      );
      const calc = safeDiv(nii, avgEA.val, 100);
      return {
        ...calc,
        balanceBasis: avgEA.basis,
        inputs: { BANK_NII: nii, AVG_EARNING_ASSETS: avgEA.val },
        reason: calc.reason ?? avgEA.note,
      };
    },
  },
  {
    code: "BANK_LDR",
    labelId: "Loan-to-Deposit Ratio (LDR)",
    labelEn: "Loan-to-Deposit Ratio (LDR)",
    descriptionId: "Rasio kredit bruto terhadap dana pihak ketiga (DPK).",
    sectionGroup: "banking_kpis",
    legacyGroup: "banking",
    sourceStatements: ["BS"],
    formulaId: "Kredit Bruto ÷ Dana Pihak Ketiga (DPK) × 100%",
    formulaEn: "Gross Loans / Customer Deposits × 100%",
    valueFormat: "percent",
    archetypeScope: "bank",
    evaluate: (ctx) => {
      const loans = ctx.current.BANK_GROSS_LOANS ?? null;
      const dep = ctx.current.BANK_DEPOSITS ?? null;
      const calc = safeDiv(loans, dep, 100);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { BANK_GROSS_LOANS: loans, BANK_DEPOSITS: dep },
      };
    },
  },
  {
    code: "BANK_CASA_RATIO",
    labelId: "Rasio Dana Murah (CASA)",
    labelEn: "CASA Ratio",
    descriptionId: "Proporsi giro dan tabungan terhadap total DPK.",
    sectionGroup: "banking_kpis",
    legacyGroup: "banking",
    sourceStatements: ["BS"],
    formulaId: "CASA (Giro + Tabungan) ÷ Total DPK × 100%",
    formulaEn: "CASA / Customer Deposits × 100%",
    valueFormat: "percent",
    archetypeScope: "bank",
    evaluate: (ctx) => {
      const casa = ctx.current.BANK_CASA ?? null;
      const dep = ctx.current.BANK_DEPOSITS ?? null;
      const calc = safeDiv(casa, dep, 100);
      return {
        ...calc,
        balanceBasis: "ending_balance",
        inputs: { BANK_CASA: casa, BANK_DEPOSITS: dep },
      };
    },
  },
  {
    code: "BANK_CIR",
    labelId: "Rasio Efisiensi (CIR)",
    labelEn: "Cost-to-Income Ratio (CIR)",
    descriptionId: "Beban operasional terhadap total pendapatan operasional bank.",
    sectionGroup: "banking_kpis",
    legacyGroup: "banking",
    sourceStatements: ["IS"],
    formulaId: "Beban Operasional ÷ (NII + Non-Interest Income) × 100%",
    formulaEn: "Operating Expenses / Operating Income × 100%",
    valueFormat: "percent",
    archetypeScope: "bank",
    evaluate: (ctx) => {
      const opex = isFiniteNum(ctx.current.BANK_OPEX) ? Math.abs(ctx.current.BANK_OPEX) : null;
      const opInc = resolveRevenueBase(ctx, ctx.current);
      const calc = safeDiv(opex, opInc, 100);
      return {
        ...calc,
        balanceBasis: "na",
        inputs: { BANK_OPEX: opex, OP_INCOME: opInc },
      };
    },
  },
];

/**
 * Evaluates any list of declarative RatioDefinitions against a period context.
 * Extensible: custom or newly appended definitions work with zero changes to this function.
 */
export function evaluateRatioDefinitions(
  definitions: readonly RatioDefinition[],
  ctx: RatioEvalContext
): EvaluatedRatioResult[] {
  const isBank = ctx.archetype === "bank";
  const results: EvaluatedRatioResult[] = [];

  for (const def of definitions) {
    if (def.archetypeScope === "bank" && !isBank) {
      continue;
    }

    const suppressed =
      isMetricSuppressedForArchetype(ctx.archetype, def.code) ||
      (def.archetypeScope === "non_bank" && isBank);

    if (suppressed) {
      results.push({
        metricCode: def.code,
        labelId: def.labelId,
        labelEn: def.labelEn,
        descriptionId: def.descriptionId,
        sectionGroup: def.sectionGroup,
        group: def.legacyGroup,
        sourceStatements: def.sourceStatements,
        value: null,
        valueFormat: def.valueFormat,
        status: "suppressed",
        balanceBasis: "na",
        formula: def.formulaId,
        formulaEn: def.formulaEn,
        inputs: {},
        reason: `Dinonaktifkan secara struktural untuk archetype ${ctx.archetype}.`,
      });
      continue;
    }

    const out = def.evaluate(ctx);
    results.push({
      metricCode: def.code,
      labelId: def.labelId,
      labelEn: def.labelEn,
      descriptionId: def.descriptionId,
      sectionGroup: def.sectionGroup,
      group: def.legacyGroup,
      sourceStatements: def.sourceStatements,
      value: out.status === "available" ? out.value : null,
      valueFormat: def.valueFormat,
      status: out.status,
      balanceBasis: out.balanceBasis,
      formula: def.formulaId,
      formulaEn: def.formulaEn,
      inputs: out.inputs,
      reason: out.reason,
    });
  }

  return results;
}

export function evaluateRatioRegistry(ctx: RatioEvalContext): EvaluatedRatioResult[] {
  return evaluateRatioDefinitions(RATIO_REGISTRY, ctx);
}

/**
 * Consistent ratio value formatter across all pages:
 * strictly returns "N/A" whenever value is null/non-finite or status !== "available".
 */
export function formatRatioDisplayValue(
  value: number | null | undefined,
  valueFormat: RatioValueFormat,
  optionsOrStatus:
    | RatioCalcStatus
    | {
        status?: RatioCalcStatus;
        currencyFormatter?: (val: number) => string;
      } = {}
): string {
  const options =
    typeof optionsOrStatus === "string"
      ? { status: optionsOrStatus }
      : optionsOrStatus;
  if (options.status && options.status !== "available") {
    return "N/A";
  }
  if (!isFiniteNum(value)) {
    return "N/A";
  }
  if (valueFormat === "percent") {
    const abs = Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return value < 0 ? `(${abs}%)` : `${abs}%`;
  }
  if (valueFormat === "ratio" || valueFormat === "multiple") {
    const abs = Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return value < 0 ? `(${abs}x)` : `${abs}x`;
  }
  if (options.currencyFormatter) {
    return options.currencyFormatter(value);
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
