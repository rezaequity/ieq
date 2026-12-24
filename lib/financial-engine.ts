import {
  evaluateRatioRegistry,
  unitScaleToBaseMultiplier,
  type AppliedFlowBasis,
  type EvaluatedRatioResult,
  type FlowRatioMode,
  type MarketDataContext,
  type PeriodMetaContext,
  type RatioCalcBasis,
  type RatioCalcStatus,
  type RatioSectionGroup,
  type RatioSourceSection,
  type RatioValueFormat,
} from "@/lib/ratio-registry";

export { unitScaleToBaseMultiplier };

export type DisplayScale = "full" | "M" | "B" | "T";
export type { AppliedFlowBasis, FlowRatioMode, RatioCalcBasis, RatioCalcStatus };

export interface ScaleDivisorInfo {
  scale: DisplayScale;
  divisor: number;
  suffix: string;
  labelId: string;
  labelEn: string;
}

export const SCALE_CONFIGS: Record<DisplayScale, ScaleDivisorInfo> = {
  full: { scale: "full", divisor: 1, suffix: "", labelId: "Satuan Penuh", labelEn: "Full Units" },
  M: { scale: "M", divisor: 1_000_000, suffix: "M", labelId: "Dalam Jutaan", labelEn: "In Millions" },
  B: { scale: "B", divisor: 1_000_000_000, suffix: "B", labelId: "Dalam Miliaran", labelEn: "In Billions" },
  T: { scale: "T", divisor: 1_000_000_000_000, suffix: "T", labelId: "Dalam Triliunan", labelEn: "In Trillions" },
};

/**
 * Format accounting monetary value in base units using Stockbit/institutional accounting conventions:
 * - null/undefined -> "—" (strictly distinct from 0)
 * - negative -> "(49,773) B"
 * - zero -> "0 B"
 */
export function formatAccountingValue(
  baseValue: number | null | undefined,
  options: {
    scale?: DisplayScale;
    valueFormat?: string;
    decimals?: number;
  } = {}
): string {
  if (baseValue === null || baseValue === undefined || !Number.isFinite(baseValue)) {
    return "—";
  }

  const format = options.valueFormat ?? "currency";
  if (format === "percent") {
    const pct = baseValue;
    const abs = Math.abs(pct).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return pct < 0 ? `(${abs}%)` : `${abs}%`;
  }
  if (format === "ratio" || format === "multiple") {
    const abs = Math.abs(baseValue).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return baseValue < 0 ? `(${abs}x)` : `${abs}x`;
  }
  if (format === "decimal") {
    const abs = Math.abs(baseValue).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    });
    return baseValue < 0 ? `(${abs})` : abs;
  }
  if (format === "integer") {
    const abs = Math.abs(Math.round(baseValue)).toLocaleString("en-US");
    return baseValue < 0 ? `(${abs})` : abs;
  }

  const scale = options.scale ?? "B";
  const cfg = SCALE_CONFIGS[scale];
  const scaled = baseValue / cfg.divisor;
  const decimals = options.decimals ?? (scale === "T" ? 2 : 0);
  const abs = Math.abs(scaled).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const suffix = cfg.suffix ? ` ${cfg.suffix}` : "";
  if (scaled < -1e-9) {
    return `(${abs})${suffix}`;
  }
  return `${abs}${suffix}`;
}

export function computeCommonSizePct(
  value: number | null | undefined,
  baseDenominator: number | null | undefined
): { value: number | null; status: RatioCalcStatus; reason?: string } {
  if (value === null || value === undefined || baseDenominator === null || baseDenominator === undefined) {
    return { value: null, status: "unavailable_missing_input", reason: "Nilai akun atau basis persentase belum tersedia." };
  }
  if (Math.abs(baseDenominator) < 1e-12) {
    return { value: null, status: "unavailable_zero_denom", reason: "Basis persentase bernilai nol." };
  }
  return {
    value: Number(((value / Math.abs(baseDenominator)) * 100).toFixed(2)),
    status: "available",
  };
}

export function computeGrowthPct(
  current: number | null | undefined,
  previous: number | null | undefined
): { value: number | null; status: RatioCalcStatus; reason?: string } {
  if (current === null || current === undefined || previous === null || previous === undefined) {
    return { value: null, status: "unavailable_missing_input", reason: "Periode pembanding belum tersedia." };
  }
  if (Math.abs(previous) < 1e-12) {
    return { value: null, status: "unavailable_zero_denom", reason: "Nilai periode dasar bernilai nol." };
  }
  if (previous < 0) {
    return {
      value: null,
      status: "unavailable_zero_denom",
      reason: "Persentase pertumbuhan tidak bermakna karena nilai periode dasar negatif (gunakan perubahan absolut).",
    };
  }
  return {
    value: Number((((current - previous) / previous) * 100).toFixed(2)),
    status: "available",
  };
}

export interface PeriodMetricSnapshot {
  periodId: string;
  label: string;
  fiscalYear: number;
  fiscalQuarter: number | null;
  reportingFrequency: string;
  periodBasis: string; // 'standalone' | 'ytd' | 'annual' | 'ttm'
  periodEnd: string;
  metrics: Record<string, number | null>;
}

/**
 * Derive standalone quarterly flow values from cumulative YTD filings (only when consecutive & same fiscal year).
 */
export function deriveStandaloneFromYtd(
  currYtd: Record<string, number | null>,
  prevYtd: Record<string, number | null>,
  flowMetricCodes: Set<string>
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [code, val] of Object.entries(currYtd)) {
    if (!flowMetricCodes.has(code)) {
      out[code] = val;
      continue;
    }
    const prev = prevYtd[code];
    if (val !== null && val !== undefined && prev !== null && prev !== undefined) {
      out[code] = val - prev;
    } else {
      out[code] = null;
    }
  }
  return out;
}

/**
 * Compute Trailing Twelve Months (TTM) strictly from 4 consecutive standalone quarters
 * (no naive 1Q * 4 annualization, no YTD double-counting!).
 */
export function computeTtmFromQuarters(
  standaloneQuartersDesc: PeriodMetricSnapshot[],
  flowMetricCodes: Set<string>
): {
  available: boolean;
  reason?: string;
  includedLabels: string[];
  metrics: Record<string, number | null>;
} {
  const validQ = standaloneQuartersDesc.filter(
    (q) => q.reportingFrequency === "quarterly" && q.fiscalQuarter !== null && q.periodBasis !== "ytd"
  );
  if (validQ.length < 4) {
    return {
      available: false,
      reason: `TTM membutuhkan minimal 4 kuartal standalone berurutan (saat ini tersedia ${validQ.length} kuartal).`,
      includedLabels: validQ.map((q) => q.label),
      metrics: {},
    };
  }

  const latest4 = validQ.slice(0, 4);
  // Check strict consecutive quarter sequence (year*4 + q decrements by exactly 1 each step)
  for (let i = 0; i < 3; i++) {
    const a = latest4[i].fiscalYear * 4 + (latest4[i].fiscalQuarter ?? 0);
    const b = latest4[i + 1].fiscalYear * 4 + (latest4[i + 1].fiscalQuarter ?? 0);
    if (a - b !== 1) {
      return {
        available: false,
        reason: `Urutan 4 kuartal terakhir tidak berurutan (${latest4.map((q) => q.label).join(", ")}); TTM tidak dihitung untuk mencegah distorsi.`,
        includedLabels: latest4.map((q) => q.label),
        metrics: {},
      };
    }
  }

  const allCodes = new Set<string>();
  for (const q of latest4) {
    Object.keys(q.metrics).forEach((c) => allCodes.add(c));
  }

  const ttmMetrics: Record<string, number | null> = {};
  for (const code of allCodes) {
    if (flowMetricCodes.has(code)) {
      const vals = latest4.map((q) => q.metrics[code]);
      if (vals.every((v) => v !== null && v !== undefined && Number.isFinite(v))) {
        ttmMetrics[code] = vals.reduce((acc, v) => (acc ?? 0) + (v ?? 0), 0);
      } else {
        ttmMetrics[code] = null;
      }
    } else {
      // Balance sheet / position items use the latest quarter's ending balance
      ttmMetrics[code] = latest4[0].metrics[code] ?? null;
    }
  }

  return {
    available: true,
    includedLabels: latest4.map((q) => q.label),
    metrics: ttmMetrics,
  };
}

export type ComputedRatioResult = EvaluatedRatioResult;

export interface WorkstationRatioCell {
  value: number | null;
  status: RatioCalcStatus;
  balanceBasis: "average_balance" | "ending_balance" | "na";
  appliedFlowBasis: AppliedFlowBasis;
  annualizationFactor: number | null;
  inputs: Record<string, number | null>;
  reason?: string;
}

export interface WorkstationRatioRow {
  code: string;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  sectionGroup: RatioSectionGroup;
  calcBasis: RatioCalcBasis;
  sourceStatements: RatioSourceSection[];
  formulaId: string;
  formulaEn: string;
  valueFormat: RatioValueFormat;
  valuesByPeriod: Record<string, number | null>;
  cellsByPeriod: Record<string, WorkstationRatioCell>;
}

/**
 * Pure Financial Ratio & DuPont Engine backed by the central declarative RATIO_REGISTRY.
 * Supports all 5 archetypes (Non-Financial, Banking, Multifinance, Property, Insurance),
 * period-consistency validation, TTM/Annualized/Raw flow basis, unit/currency validation, and market data ratios.
 */
export function computeFinancialRatiosForPeriod(params: {
  archetype: string;
  current: Record<string, number | null | undefined>;
  previous?: Record<string, number | null | undefined>;
  yoyPrevious?: Record<string, number | null | undefined>;
  ttmFlow?: Record<string, number | null | undefined> | null;
  currentPeriod?: PeriodMetaContext | null;
  previousPeriod?: PeriodMetaContext | null;
  yoyPeriod?: PeriodMetaContext | null;
  ttmPeriod?: PeriodMetaContext | null;
  flowMode?: FlowRatioMode;
  marketData?: MarketDataContext | null;
  fxRateToMarketCurrency?: number | null;
}): {
  ratios: ComputedRatioResult[];
  dupont: {
    available: boolean;
    basis: string;
    roe: number | null;
    netMarginPct: number | null;
    assetTurnover: number | null;
    equityMultiplier: number | null;
    reason?: string;
  };
  qualityOfEarnings: {
    ocfToNetIncome: number | null;
    fcfToNetIncome: number | null;
    flags: Array<{ severity: "info" | "warning"; messageId: string; messageEn: string }>;
  };
} {
  const ratios = evaluateRatioRegistry(params);
  const byCode = new Map(ratios.map((r) => [r.metricCode, r]));

  const roeItem = byCode.get("ROE");
  const npmItem = byCode.get("NET_MARGIN");
  const atoItem = byCode.get("ASSET_TURNOVER");
  const emItem = byCode.get("EQUITY_MULTIPLIER");
  const ocfToNiItem = byCode.get("OCF_TO_NI");
  const fcfToNiItem = byCode.get("FCF_TO_NI");

  const dupontAvailable = Boolean(
    roeItem?.status === "available" &&
      npmItem?.status === "available" &&
      atoItem?.status === "available" &&
      emItem?.status === "available"
  );

  const ni = params.current.NET_INCOME_PARENT ?? params.current.NET_INCOME ?? null;
  const ocf = params.current.OCF ?? null;
  const capex =
    params.current.CAPEX !== null && params.current.CAPEX !== undefined
      ? Math.abs(params.current.CAPEX)
      : null;
  const fcf = params.current.FCF ?? (ocf !== null && capex !== null ? ocf - capex : null);

  const flags: Array<{ severity: "info" | "warning"; messageId: string; messageEn: string }> = [];
  if (
    ocfToNiItem?.value !== null &&
    ocfToNiItem?.value !== undefined &&
    ni !== null &&
    ni > 0 &&
    ocfToNiItem.value < 0.8
  ) {
    flags.push({
      severity: "warning",
      messageId: `Konversi kas laba rendah (OCF / Laba Bersih = ${ocfToNiItem.value.toFixed(2)}x < 0.80x). Tinjau piutang, persediaan, dan pos non-kas.`,
      messageEn: `Low earnings cash conversion (OCF / Net Income = ${ocfToNiItem.value.toFixed(2)}x < 0.80x). Review receivables, inventory, and accruals.`,
    });
  }
  if (fcf !== null && ni !== null && ni > 0 && fcf < 0) {
    flags.push({
      severity: "info",
      messageId:
        "Arus kas bebas (FCF) negatif pada periode ini meskipun laba bersih positif (kemungkinan fase ekspansi CapEx tinggi).",
      messageEn:
        "Free Cash Flow is negative despite positive Net Income (potentially elevated CapEx cycle).",
    });
  }

  return {
    ratios,
    dupont: {
      available: dupontAvailable,
      basis:
        roeItem?.balanceBasis === "average_balance"
          ? "Average Assets & Equity"
          : "Ending Assets & Equity (periode pembanding belum tersedia)",
      roe: roeItem?.value ?? null,
      netMarginPct: npmItem?.value ?? null,
      assetTurnover: atoItem?.value ?? null,
      equityMultiplier: emItem?.value ?? null,
      reason: dupontAvailable
        ? undefined
        : "Input Laba Bersih, Pendapatan, Total Aset, dan Ekuitas belum lengkap.",
    },
    qualityOfEarnings: {
      ocfToNetIncome: ocfToNiItem?.value ?? null,
      fcfToNetIncome: fcfToNiItem?.value ?? null,
      flags,
    },
  };
}

/**
 * Computes a full multi-period ratio matrix aligned 1:1 with the LK statement columns.
 * Automatically matches each period with its previous consecutive period (for average balances)
 * and same-quarter prior-year period (for YoY growth), while enforcing period & currency validation.
 */
export function computeMultiPeriodRatioMatrix(params: {
  archetype: string;
  periodsDesc: PeriodMetaContext[];
  metricsByPeriod: Map<string, Record<string, number | null>>;
  rollingTtmByPeriodId?: Map<string, { period: PeriodMetaContext; metrics: Record<string, number | null> }>;
  flowMode?: FlowRatioMode;
  latestMarketData?: MarketDataContext | null;
  fxRateToMarketCurrency?: number | null;
}): WorkstationRatioRow[] {
  const {
    archetype,
    periodsDesc,
    metricsByPeriod,
    rollingTtmByPeriodId,
    flowMode,
    latestMarketData,
    fxRateToMarketCurrency,
  } = params;

  // Even when no periods exist yet, return empty-cell rows so the LK-aligned structure renders cleanly with N/A
  if (periodsDesc.length === 0) {
    const emptyEval = evaluateRatioRegistry({
      archetype,
      current: {},
      flowMode,
      marketData: latestMarketData ?? null,
      fxRateToMarketCurrency,
    });
    return emptyEval.map((r) => ({
      code: r.metricCode,
      labelId: r.labelId,
      labelEn: r.labelEn,
      descriptionId: r.descriptionId,
      sectionGroup: r.sectionGroup,
      calcBasis: r.calcBasis,
      sourceStatements: r.sourceStatements,
      formulaId: r.formula,
      formulaEn: r.formulaEn,
      valueFormat: r.valueFormat,
      valuesByPeriod: {},
      cellsByPeriod: {},
    }));
  }

  const rowMap = new Map<string, WorkstationRatioRow>();

  for (let i = 0; i < periodsDesc.length; i++) {
    const currPeriod = periodsDesc[i];
    const prevPeriod = periodsDesc[i + 1] ?? null;
    const yoyPeriod =
      periodsDesc.find(
        (p) =>
          p.reportingFrequency === currPeriod.reportingFrequency &&
          p.periodBasis === currPeriod.periodBasis &&
          p.fiscalYear === currPeriod.fiscalYear - 1 &&
          (p.fiscalQuarter ?? 0) === (currPeriod.fiscalQuarter ?? 0)
      ) ?? null;

    const rollingTtm = rollingTtmByPeriodId?.get(currPeriod.periodId) ?? null;

    const evaluated = evaluateRatioRegistry({
      archetype,
      current: metricsByPeriod.get(currPeriod.periodId) ?? {},
      previous: prevPeriod ? metricsByPeriod.get(prevPeriod.periodId) ?? {} : undefined,
      yoyPrevious: yoyPeriod ? metricsByPeriod.get(yoyPeriod.periodId) ?? {} : undefined,
      ttmFlow: rollingTtm?.metrics ?? null,
      currentPeriod: currPeriod,
      previousPeriod: prevPeriod,
      yoyPeriod,
      ttmPeriod: rollingTtm?.period ?? null,
      flowMode,
      // Only attach latest spot market cap to the latest period column (index 0) to avoid look-ahead distortion on historical quarters
      marketData: i === 0 ? latestMarketData ?? null : null,
      fxRateToMarketCurrency,
    });

    for (const r of evaluated) {
      if (!rowMap.has(r.metricCode)) {
        rowMap.set(r.metricCode, {
          code: r.metricCode,
          labelId: r.labelId,
          labelEn: r.labelEn,
          descriptionId: r.descriptionId,
          sectionGroup: r.sectionGroup,
          calcBasis: r.calcBasis,
          sourceStatements: r.sourceStatements,
          formulaId: r.formula,
          formulaEn: r.formulaEn,
          valueFormat: r.valueFormat,
          valuesByPeriod: {},
          cellsByPeriod: {},
        });
      }
      const target = rowMap.get(r.metricCode)!;
      target.valuesByPeriod[currPeriod.periodId] = r.status === "available" ? r.value : null;
      target.cellsByPeriod[currPeriod.periodId] = {
        value: r.status === "available" ? r.value : null,
        status: r.status,
        balanceBasis: r.balanceBasis,
        appliedFlowBasis: r.appliedFlowBasis,
        annualizationFactor: r.annualizationFactor,
        inputs: r.inputs,
        reason: r.reason,
      };
    }
  }

  return Array.from(rowMap.values());
}
