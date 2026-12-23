import { isMetricSuppressedForArchetype } from "@/lib/archetypes";

export type DisplayScale = "full" | "M" | "B" | "T";
export type RatioCalcStatus =
  | "available"
  | "unavailable_missing_input"
  | "unavailable_zero_denom"
  | "unavailable_insufficient_periods"
  | "suppressed";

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
 * Normalize unit scale strings from uploaded files or existing D1 periods into base currency multiplier.
 */
export function unitScaleToBaseMultiplier(unitScale: string | null | undefined): number {
  const s = (unitScale ?? "").trim().toUpperCase();
  if (s === "IDR_TRN" || s === "USD_TRN" || s === "TRILLIONS" || s === "T") return 1_000_000_000_000;
  if (s === "IDR_BN" || s === "USD_BN" || s === "BILLIONS" || s === "B" || s === "MILIAR") return 1_000_000_000;
  if (s === "IDR_MN" || s === "USD_MN" || s === "MILLIONS" || s === "M" || s === "JUTA") return 1_000_000;
  if (s === "IDR_TH" || s === "USD_TH" || s === "THOUSANDS" || s === "K" || s === "RIBU") return 1_000;
  return 1;
}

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

export interface ComputedRatioResult {
  metricCode: string;
  labelId: string;
  labelEn: string;
  group: "profitability" | "liquidity" | "leverage" | "efficiency" | "cash_flow" | "banking" | "dupont";
  value: number | null;
  valueFormat: "percent" | "ratio" | "multiple" | "currency";
  status: RatioCalcStatus;
  balanceBasis: "average_balance" | "ending_balance" | "na";
  formula: string;
  inputs: Record<string, number | null>;
  reason?: string;
}

function safeDiv(
  num: number | null | undefined,
  den: number | null | undefined,
  mult = 1
): { value: number | null; status: RatioCalcStatus; reason?: string } {
  if (num === null || num === undefined || den === null || den === undefined) {
    return { value: null, status: "unavailable_missing_input", reason: "Input akun pembilang atau penyebut belum tersedia." };
  }
  if (Math.abs(den) < 1e-12) {
    return { value: null, status: "unavailable_zero_denom", reason: "Penyebut bernilai nol." };
  }
  return { value: Number(((num / den) * mult).toFixed(2)), status: "available" };
}

function avgBalance(curr: number | null | undefined, prev: number | null | undefined): {
  val: number | null;
  basis: "average_balance" | "ending_balance";
} {
  if (curr !== null && curr !== undefined && prev !== null && prev !== undefined) {
    return { val: (curr + prev) / 2, basis: "average_balance" };
  }
  if (curr !== null && curr !== undefined) {
    return { val: curr, basis: "ending_balance" };
  }
  return { val: null, basis: "ending_balance" };
}

/**
 * Pure Financial Ratio & DuPont Engine supporting all 5 archetypes (Non-Financial, Banking, Multifinance, Property, Insurance).
 */
export function computeFinancialRatiosForPeriod(params: {
  archetype: string;
  current: Record<string, number | null | undefined>;
  previous?: Record<string, number | null | undefined>;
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
  const { archetype, current, previous = {} } = params;
  const isBank = archetype === "bank";
  const isInsurance = archetype === "insurance";
  const isMultifinance = archetype === "multifinance";

  const rev = isBank
    ? current.BANK_NII !== null && current.BANK_NII !== undefined
      ? (current.BANK_NII ?? 0) + (current.BANK_NON_INT_INCOME ?? 0)
      : current.REV_TOTAL ?? null
    : isMultifinance
      ? current.MF_FINANCING_INCOME ?? current.REV_TOTAL ?? null
      : isInsurance
        ? current.INS_REVENUE ?? current.REV_TOTAL ?? null
        : current.REV_TOTAL ?? null;

  const gp = current.GROSS_PROFIT ?? null;
  const ebit = current.EBIT ?? null;
  const ebitda = current.EBITDA ?? null;
  const ni = current.NET_INCOME_PARENT ?? current.NET_INCOME ?? null;
  const assets = current.TOTAL_ASSETS ?? null;
  const prevAssets = previous.TOTAL_ASSETS ?? null;
  const equity = current.EQUITY_PARENT ?? current.TOTAL_EQUITY ?? null;
  const prevEquity = previous.EQUITY_PARENT ?? previous.TOTAL_EQUITY ?? null;
  const currAssets = current.CURRENT_ASSETS ?? null;
  const currLiab = current.CURRENT_LIABILITIES ?? null;
  const totalDebt = current.TOTAL_DEBT ?? null;
  const cash = current.CASH_AND_EQUIV ?? null;
  const finCost = current.FINANCE_COST !== null && current.FINANCE_COST !== undefined ? Math.abs(current.FINANCE_COST) : null;
  const ocf = current.OCF ?? null;
  const capex = current.CAPEX !== null && current.CAPEX !== undefined ? Math.abs(current.CAPEX) : null;
  const fcf = current.FCF ?? (ocf !== null && capex !== null ? ocf - capex : null);

  const avgA = avgBalance(assets, prevAssets);
  const avgE = avgBalance(equity, prevEquity);

  const ratios: ComputedRatioResult[] = [];

  const pushRatio = (
    metricCode: string,
    labelId: string,
    labelEn: string,
    group: ComputedRatioResult["group"],
    valueFormat: ComputedRatioResult["valueFormat"],
    balanceBasis: ComputedRatioResult["balanceBasis"],
    formula: string,
    inputs: Record<string, number | null>,
    calc: { value: number | null; status: RatioCalcStatus; reason?: string }
  ) => {
    if (isMetricSuppressedForArchetype(archetype, metricCode)) {
      ratios.push({
        metricCode,
        labelId,
        labelEn,
        group,
        value: null,
        valueFormat,
        status: "suppressed",
        balanceBasis: "na",
        formula,
        inputs,
        reason: `Dinonaktifkan secara struktural untuk archetype ${archetype}.`,
      });
      return;
    }
    ratios.push({
      metricCode,
      labelId,
      labelEn,
      group,
      value: calc.value,
      valueFormat,
      status: calc.status,
      balanceBasis,
      formula,
      inputs,
      reason: calc.reason,
    });
  };

  // Profitability
  pushRatio("GROSS_MARGIN", "Margin Laba Kotor (GPM)", "Gross Profit Margin", "profitability", "percent", "na", "Laba Kotor / Total Pendapatan", { GROSS_PROFIT: gp, REV_TOTAL: rev }, safeDiv(gp, rev, 100));
  pushRatio("OP_MARGIN", "Margin Laba Usaha (OPM)", "Operating Margin (EBIT)", "profitability", "percent", "na", "Laba Usaha / Total Pendapatan", { EBIT: ebit, REV_TOTAL: rev }, safeDiv(ebit, rev, 100));
  pushRatio("EBITDA_MARGIN", "Margin EBITDA", "EBITDA Margin", "profitability", "percent", "na", "EBITDA / Total Pendapatan", { EBITDA: ebitda, REV_TOTAL: rev }, safeDiv(ebitda, rev, 100));
  pushRatio("NET_MARGIN", "Margin Laba Bersih (NPM)", "Net Profit Margin (NPM)", "profitability", "percent", "na", "Laba Bersih / Pendapatan", { NET_INCOME: ni, REVENUE_BASE: rev }, safeDiv(ni, rev, 100));
  pushRatio("ROE", "Imbal Hasil Ekuitas (ROE)", "Return on Equity (ROE)", "dupont", "percent", avgE.basis, "Laba Bersih / Rata-Rata Ekuitas", { NET_INCOME: ni, AVG_EQUITY: avgE.val }, safeDiv(ni, avgE.val, 100));
  pushRatio("ROA", "Imbal Hasil Aset (ROA)", "Return on Assets (ROA)", "profitability", "percent", avgA.basis, "Laba Bersih / Rata-Rata Aset", { NET_INCOME: ni, AVG_ASSETS: avgA.val }, safeDiv(ni, avgA.val, 100));

  // Liquidity & Leverage
  pushRatio("CURRENT_RATIO", "Rasio Lancar (Current Ratio)", "Current Ratio", "liquidity", "ratio", "ending_balance", "Aset Lancar / Liabilitas Jangka Pendek", { CURRENT_ASSETS: currAssets, CURRENT_LIABILITIES: currLiab }, safeDiv(currAssets, currLiab, 1));
  pushRatio("DER", "Utang terhadap Ekuitas (DER)", "Debt to Equity (DER)", "leverage", "ratio", "ending_balance", "Total Utang Berbunga / Total Ekuitas", { TOTAL_DEBT: totalDebt, TOTAL_EQUITY: equity }, safeDiv(totalDebt, equity, 1));

  const netDebtVal = totalDebt !== null && cash !== null ? totalDebt - cash : null;
  pushRatio(
    "NET_DEBT",
    "Utang Bersih (Net Debt)",
    "Net Debt",
    "leverage",
    "currency",
    "ending_balance",
    "Total Utang Berbunga − Kas & Setara Kas",
    { TOTAL_DEBT: totalDebt, CASH_AND_EQUIV: cash },
    netDebtVal !== null
      ? { value: netDebtVal, status: "available" }
      : { value: null, status: "unavailable_missing_input", reason: "Total Utang atau Kas belum tersedia." }
  );
  pushRatio("NET_DEBT_EBITDA", "Utang Bersih / EBITDA", "Net Debt / EBITDA", "leverage", "multiple", "ending_balance", "Net Debt / EBITDA", { NET_DEBT: netDebtVal, EBITDA: ebitda }, safeDiv(netDebtVal, ebitda, 1));
  pushRatio("INTEREST_COVERAGE", "Cakupan Bunga (ICR)", "Interest Coverage Ratio", "leverage", "ratio", "na", "Laba Usaha (EBIT) / Biaya Keuangan", { EBIT: ebit, FINANCE_COST: finCost }, safeDiv(ebit, finCost, 1));

  // Efficiency & DuPont
  const ato = safeDiv(rev, avgA.val, 1);
  const em = safeDiv(avgA.val, avgE.val, 1);
  pushRatio("ASSET_TURNOVER", "Perputaran Aset", "Asset Turnover", "dupont", "ratio", avgA.basis, "Pendapatan / Rata-Rata Aset", { REVENUE_BASE: rev, AVG_ASSETS: avgA.val }, ato);
  pushRatio("EQUITY_MULTIPLIER", "Pengganda Ekuitas", "Equity Multiplier", "dupont", "ratio", avgE.basis, "Rata-Rata Aset / Rata-Rata Ekuitas", { AVG_ASSETS: avgA.val, AVG_EQUITY: avgE.val }, em);

  // Cash Flow Quality
  const ocfToNi = safeDiv(ocf, ni, 1);
  pushRatio("OCF_TO_NI", "Kualitas Kas Laba (OCF / NI)", "OCF / Net Income", "cash_flow", "ratio", "na", "Arus Kas Operasi / Laba Bersih", { OCF: ocf, NET_INCOME: ni }, ocfToNi);

  // Banking-Specific Ratios
  if (isBank) {
    const nii = current.BANK_NII ?? null;
    const avgEA = avgBalance(current.BANK_EARNING_ASSETS ?? assets, previous.BANK_EARNING_ASSETS ?? prevAssets);
    const loans = current.BANK_GROSS_LOANS ?? null;
    const deposits = current.BANK_DEPOSITS ?? null;
    const casa = current.BANK_CASA ?? null;
    const bankOpex = current.BANK_OPEX !== null && current.BANK_OPEX !== undefined ? Math.abs(current.BANK_OPEX) : null;

    pushRatio("BANK_NIM", "Margin Bunga Bersih (NIM)", "Net Interest Margin (NIM)", "banking", "percent", avgEA.basis, "NII / Rata-Rata Aset Produktif", { BANK_NII: nii, AVG_EARNING_ASSETS: avgEA.val }, safeDiv(nii, avgEA.val, 100));
    pushRatio("BANK_LDR", "Loan-to-Deposit Ratio (LDR)", "Loan-to-Deposit Ratio (LDR)", "banking", "percent", "ending_balance", "Kredit Bruto / DPK", { BANK_GROSS_LOANS: loans, BANK_DEPOSITS: deposits }, safeDiv(loans, deposits, 100));
    pushRatio("BANK_CASA_RATIO", "Rasio Dana Murah (CASA)", "CASA Ratio", "banking", "percent", "ending_balance", "CASA / DPK", { BANK_CASA: casa, BANK_DEPOSITS: deposits }, safeDiv(casa, deposits, 100));
    pushRatio("BANK_CIR", "Rasio Efisiensi (CIR)", "Cost-to-Income Ratio (CIR)", "banking", "percent", "na", "Beban Operasional / (NII + Non-Interest Income)", { BANK_OPEX: bankOpex, OP_INCOME: rev }, safeDiv(bankOpex, rev, 100));
  }

  const npm = safeDiv(ni, rev, 100);
  const roeCalc = safeDiv(ni, avgE.val, 100);
  const dupontAvailable =
    roeCalc.status === "available" &&
    npm.status === "available" &&
    ato.status === "available" &&
    em.status === "available";

  // Quality of Earnings diagnostics
  const flags: Array<{ severity: "info" | "warning"; messageId: string; messageEn: string }> = [];
  if (ocfToNi.value !== null && ni !== null && ni > 0 && ocfToNi.value < 0.8) {
    flags.push({
      severity: "warning",
      messageId: `Konversi kas laba rendah (OCF / Laba Bersih = ${ocfToNi.value.toFixed(2)}x < 0.80x). Tinjau piutang, persediaan, dan pos non-kas.`,
      messageEn: `Low earnings cash conversion (OCF / Net Income = ${ocfToNi.value.toFixed(2)}x < 0.80x). Review receivables, inventory, and accruals.`,
    });
  }
  const fcfToNi = safeDiv(fcf, ni, 1);
  if (fcf !== null && ni !== null && ni > 0 && fcf < 0) {
    flags.push({
      severity: "info",
      messageId: "Arus kas bebas (FCF) negatif pada periode ini meskipun laba bersih positif (kemungkinan fase ekspansi CapEx tinggi).",
      messageEn: "Free Cash Flow is negative despite positive Net Income (potentially elevated CapEx cycle).",
    });
  }

  return {
    ratios,
    dupont: {
      available: dupontAvailable,
      basis: avgE.basis === "average_balance" ? "Average Assets & Equity" : "Ending Assets & Equity (periode pembanding belum tersedia)",
      roe: roeCalc.value,
      netMarginPct: npm.value,
      assetTurnover: ato.value,
      equityMultiplier: em.value,
      reason: dupontAvailable ? undefined : "Input Laba Bersih, Pendapatan, Total Aset, dan Ekuitas belum lengkap.",
    },
    qualityOfEarnings: {
      ocfToNetIncome: ocfToNi.value,
      fcfToNetIncome: fcfToNi.value,
      flags,
    },
  };
}
