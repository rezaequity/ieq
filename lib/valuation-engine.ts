/**
 * Institutional Multi-Method Valuation Engine (Formula Engine v1.0.0)
 * TypeScript Runtime Parity with Python `analytics/valuation.py`
 *
 * All formulas are verified against identical golden test vectors in
 * `tests/test_phase5_valuation.py` and `tests/unit/valuation.test.ts`.
 */

export const VALUATION_FORMULA_VERSION = "v1.0.0";
export const MIN_TERMINAL_SPREAD = 0.005; // 50 bps minimum spread

export type ValuationMethodCode =
  | "DCF"
  | "EV_EBITDA"
  | "EV_EBIT"
  | "PE"
  | "PB"
  | "PS"
  | "NAV"
  | "SOTP"
  | "DDM"
  | "EXCESS_RETURN";

export type ScenarioName = "bear" | "base" | "bull";

export interface DcfProjectionRow {
  year: number;
  revenue: number;
  ebitda: number;
  ebit: number;
  nopat: number;
  fcff: number;
  discountFactor: number;
  pvFcff: number;
}

export interface ValuationScenarioOutput {
  enterpriseValue: number | null;
  equityValue: number;
  fairValuePerShare: number;
  upsideDownsidePct: number | null;
  probabilityWeight: number | null;
  pvExplicitFcff?: number;
  terminalValue?: number;
  pvTerminalValue?: number;
  terminalShareOfEv?: number | null;
  justifiedPb?: number;
  grossAttributableValue?: number;
  preDiscountEquityValue?: number;
  projections?: DcfProjectionRow[];
  segmentBreakdown?: { name: string; attributableValue: number }[];
}

export interface SensitivityMatrix {
  rowLabel: string;
  colLabel: string;
  rowValues: number[];
  colValues: number[];
  cells: (number | null)[][];
}

export interface ValuationResult {
  methodCode: ValuationMethodCode;
  formulaVersion: string;
  scenarios: Partial<Record<ScenarioName, ValuationScenarioOutput>>;
  baseFairValuePerShare: number;
  bearFairValuePerShare: number | null;
  bullFairValuePerShare: number | null;
  probabilityWeightedFairValue: number | null;
  sensitivityMatrix: SensitivityMatrix;
  warnings: string[];
}

export class ValuationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValuationValidationError";
  }
}

function requirePositive(value: number | null | undefined, fieldName: string): number {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    throw new ValuationValidationError(`'${fieldName}' must be a strictly positive number (> 0).`);
  }
  return value;
}

function computeUpside(fairValue: number, currentPrice?: number | null): number | null {
  if (currentPrice === null || currentPrice === undefined || !Number.isFinite(currentPrice) || currentPrice <= 0) {
    return null;
  }
  return fairValue / currentPrice - 1;
}

function weightedFairValue(
  scenarios: Partial<Record<ScenarioName, ValuationScenarioOutput>>
): number | null {
  let totalW = 0;
  let weightedSum = 0;
  for (const key of ["bear", "base", "bull"] as const) {
    const sc = scenarios[key];
    if (!sc) continue;
    if (sc.probabilityWeight !== null && sc.probabilityWeight !== undefined && Number.isFinite(sc.fairValuePerShare)) {
      totalW += sc.probabilityWeight;
      weightedSum += sc.probabilityWeight * sc.fairValuePerShare;
    }
  }
  return totalW > 0 ? weightedSum / totalW : null;
}

// ============================================================================
// 1. DCF (FCFF)
// ============================================================================

export interface DcfScenarioInput {
  wacc: number;
  terminalGrowth?: number;
  exitEvEbitda?: number;
  revenueGrowthRates?: number[];
  ebitdaMargin?: number;
  daPctRevenue?: number;
  taxRate?: number;
  capexPctRevenue?: number;
  nwcPctDeltaRev?: number;
  fcfGrowthRates?: number[];
  probabilityWeight?: number;
}

export interface DcfValuationInput {
  methodCode: "DCF";
  sharesOutstanding: number;
  currentPrice?: number | null;
  netDebt?: number;
  minorityInterest?: number;
  preferredStock?: number;
  associatesValue?: number;
  projectionYears?: number;
  mode?: "operating_drivers" | "direct_fcf";
  terminalMethod?: "gordon_growth" | "exit_multiple";
  baseRevenue?: number;
  daPctRevenue?: number;
  taxRate?: number;
  capexPctRevenue?: number;
  nwcPctDeltaRev?: number;
  baseFcf?: number;
  scenarios: Partial<Record<ScenarioName, DcfScenarioInput>> & { base: DcfScenarioInput };
}

function evaluateDcfSingle(params: {
  sharesOutstanding: number;
  netDebt: number;
  minorityInterest: number;
  preferredStock: number;
  associatesValue: number;
  projectionYears: number;
  wacc: number;
  terminalMethod: "gordon_growth" | "exit_multiple";
  terminalGrowth?: number;
  exitEvEbitda?: number;
  mode: "operating_drivers" | "direct_fcf";
  baseRevenue?: number;
  revenueGrowthRates?: number[];
  ebitdaMargin?: number;
  daPctRevenue: number;
  taxRate: number;
  capexPctRevenue: number;
  nwcPctDeltaRev: number;
  baseFcf?: number;
  fcfGrowthRates?: number[];
  currentPrice?: number | null;
  probabilityWeight?: number;
}): ValuationScenarioOutput {
  const shares = requirePositive(params.sharesOutstanding, "sharesOutstanding");
  const wacc = requirePositive(params.wacc, "wacc");

  if (params.projectionYears < 3 || params.projectionYears > 15) {
    throw new ValuationValidationError("projectionYears must be between 3 and 15.");
  }
  if (params.taxRate < 0 || params.taxRate > 0.6) {
    throw new ValuationValidationError("taxRate must be between 0.0 and 0.60.");
  }

  const projections: DcfProjectionRow[] = [];
  let pvFcfSum = 0;

  if (params.mode === "operating_drivers") {
    let revPrev = requirePositive(params.baseRevenue, "baseRevenue");
    if (params.ebitdaMargin === undefined || !Number.isFinite(params.ebitdaMargin)) {
      throw new ValuationValidationError("ebitdaMargin is required for operating_drivers DCF mode.");
    }
    if (!params.revenueGrowthRates || params.revenueGrowthRates.length === 0) {
      throw new ValuationValidationError("revenueGrowthRates is required for operating_drivers DCF mode.");
    }

    for (let yr = 1; yr <= params.projectionYears; yr++) {
      const g =
        yr - 1 < params.revenueGrowthRates.length
          ? params.revenueGrowthRates[yr - 1]
          : params.revenueGrowthRates[params.revenueGrowthRates.length - 1];
      const rev = revPrev * (1 + g);
      const deltaRev = rev - revPrev;
      const ebitda = rev * params.ebitdaMargin;
      const da = rev * params.daPctRevenue;
      const ebit = ebitda - da;
      const nopat = ebit > 0 ? ebit * (1 - params.taxRate) : ebit;
      const capex = rev * params.capexPctRevenue;
      const deltaNwc = deltaRev * params.nwcPctDeltaRev;
      const fcff = nopat + da - capex - deltaNwc;
      const df = 1 / Math.pow(1 + wacc, yr);
      const pvFcff = fcff * df;
      pvFcfSum += pvFcff;
      projections.push({ year: yr, revenue: rev, ebitda, ebit, nopat, fcff, discountFactor: df, pvFcff });
      revPrev = rev;
    }
  } else {
    if (params.baseFcf === undefined || params.baseFcf <= 0) {
      throw new ValuationValidationError(
        "Direct FCF DCF requires strictly positive baseFcf (> 0); negative base FCF cannot be compounded."
      );
    }
    if (!params.fcfGrowthRates || params.fcfGrowthRates.length === 0) {
      throw new ValuationValidationError("fcfGrowthRates is required for direct_fcf DCF mode.");
    }
    let fcfPrev = params.baseFcf;
    for (let yr = 1; yr <= params.projectionYears; yr++) {
      const g =
        yr - 1 < params.fcfGrowthRates.length
          ? params.fcfGrowthRates[yr - 1]
          : params.fcfGrowthRates[params.fcfGrowthRates.length - 1];
      const fcff = fcfPrev * (1 + g);
      const df = 1 / Math.pow(1 + wacc, yr);
      const pvFcff = fcff * df;
      pvFcfSum += pvFcff;
      projections.push({
        year: yr,
        revenue: 0,
        ebitda: 0,
        ebit: 0,
        nopat: 0,
        fcff,
        discountFactor: df,
        pvFcff,
      });
      fcfPrev = fcff;
    }
  }

  const lastProj = projections[projections.length - 1];
  const terminalDf = 1 / Math.pow(1 + wacc, params.projectionYears);
  let terminalValue: number;

  if (params.terminalMethod === "gordon_growth") {
    if (params.terminalGrowth === undefined || !Number.isFinite(params.terminalGrowth)) {
      throw new ValuationValidationError("terminalGrowth is required for gordon_growth terminal method.");
    }
    if (wacc <= params.terminalGrowth + MIN_TERMINAL_SPREAD) {
      throw new ValuationValidationError(
        `WACC (${wacc.toFixed(4)}) must exceed terminalGrowth (${params.terminalGrowth.toFixed(4)}) by at least 50 bps.`
      );
    }
    if (lastProj.fcff <= 0) {
      throw new ValuationValidationError("Terminal year FCFF must be positive for Gordon Growth terminal value.");
    }
    terminalValue = (lastProj.fcff * (1 + params.terminalGrowth)) / (wacc - params.terminalGrowth);
  } else {
    if (params.exitEvEbitda === undefined || params.exitEvEbitda <= 0) {
      throw new ValuationValidationError("exitEvEbitda must be positive for exit_multiple terminal method.");
    }
    if (params.mode !== "operating_drivers" || lastProj.ebitda <= 0) {
      throw new ValuationValidationError("exit_multiple requires operating_drivers mode with positive terminal EBITDA.");
    }
    terminalValue = lastProj.ebitda * params.exitEvEbitda;
  }

  const pvTerminal = terminalValue * terminalDf;
  const enterpriseValue = pvFcfSum + pvTerminal;
  const equityValue =
    enterpriseValue - params.netDebt - params.minorityInterest - params.preferredStock + params.associatesValue;
  const fairValuePerShare = equityValue / shares;

  return {
    pvExplicitFcff: pvFcfSum,
    terminalValue,
    pvTerminalValue: pvTerminal,
    terminalShareOfEv: enterpriseValue > 0 ? pvTerminal / enterpriseValue : null,
    enterpriseValue,
    equityValue,
    fairValuePerShare,
    upsideDownsidePct: computeUpside(fairValuePerShare, params.currentPrice),
    probabilityWeight: params.probabilityWeight ?? null,
    projections,
  };
}

export function runDcfValuation(input: DcfValuationInput, archetype?: string): ValuationResult {
  const shares = requirePositive(input.sharesOutstanding, "sharesOutstanding");
  const netDebt = input.netDebt ?? 0;
  const minorityInterest = input.minorityInterest ?? 0;
  const preferredStock = input.preferredStock ?? 0;
  const associatesValue = input.associatesValue ?? 0;
  const projectionYears = input.projectionYears ?? 5;
  const mode = input.mode ?? "operating_drivers";
  const terminalMethod = input.terminalMethod ?? "gordon_growth";

  const warnings: string[] = [];
  if (archetype === "bank") {
    warnings.push(
      "Archetype Guard: Enterprise FCFF DCF is structurally discouraged for deposit-taking banks. Prefer Excess Return (Justified P/B), P/B, P/E, or DDM."
    );
  }

  const scenariosOut: Partial<Record<ScenarioName, ValuationScenarioOutput>> = {};
  for (const scName of ["bear", "base", "bull"] as const) {
    const sc = input.scenarios[scName];
    if (!sc) continue;
    scenariosOut[scName] = evaluateDcfSingle({
      sharesOutstanding: shares,
      netDebt,
      minorityInterest,
      preferredStock,
      associatesValue,
      projectionYears,
      wacc: sc.wacc,
      terminalMethod,
      terminalGrowth: sc.terminalGrowth,
      exitEvEbitda: sc.exitEvEbitda,
      mode,
      baseRevenue: input.baseRevenue,
      revenueGrowthRates: sc.revenueGrowthRates,
      ebitdaMargin: sc.ebitdaMargin,
      daPctRevenue: sc.daPctRevenue ?? input.daPctRevenue ?? 0,
      taxRate: sc.taxRate ?? input.taxRate ?? 0.22,
      capexPctRevenue: sc.capexPctRevenue ?? input.capexPctRevenue ?? 0,
      nwcPctDeltaRev: sc.nwcPctDeltaRev ?? input.nwcPctDeltaRev ?? 0,
      baseFcf: input.baseFcf,
      fcfGrowthRates: sc.fcfGrowthRates,
      currentPrice: input.currentPrice,
      probabilityWeight: sc.probabilityWeight,
    });
  }

  const baseSc = input.scenarios.base;
  const waccSteps = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => baseSc.wacc + d);
  const colValues =
    terminalMethod === "gordon_growth"
      ? [-0.01, -0.005, 0, 0.005, 0.01].map((d) => (baseSc.terminalGrowth ?? 0.03) + d)
      : [-2, -1, 0, 1, 2].map((d) => (baseSc.exitEvEbitda ?? 8) + d);

  const cells: (number | null)[][] = waccSteps.map((rWacc) =>
    colValues.map((cVal) => {
      try {
        return evaluateDcfSingle({
          sharesOutstanding: shares,
          netDebt,
          minorityInterest,
          preferredStock,
          associatesValue,
          projectionYears,
          wacc: rWacc,
          terminalMethod,
          terminalGrowth: terminalMethod === "gordon_growth" ? cVal : undefined,
          exitEvEbitda: terminalMethod === "exit_multiple" ? cVal : undefined,
          mode,
          baseRevenue: input.baseRevenue,
          revenueGrowthRates: baseSc.revenueGrowthRates,
          ebitdaMargin: baseSc.ebitdaMargin,
          daPctRevenue: baseSc.daPctRevenue ?? input.daPctRevenue ?? 0,
          taxRate: baseSc.taxRate ?? input.taxRate ?? 0.22,
          capexPctRevenue: baseSc.capexPctRevenue ?? input.capexPctRevenue ?? 0,
          nwcPctDeltaRev: baseSc.nwcPctDeltaRev ?? input.nwcPctDeltaRev ?? 0,
          baseFcf: input.baseFcf,
          fcfGrowthRates: baseSc.fcfGrowthRates,
          currentPrice: input.currentPrice,
        }).fairValuePerShare;
      } catch {
        return null;
      }
    })
  );

  return {
    methodCode: "DCF",
    formulaVersion: VALUATION_FORMULA_VERSION,
    scenarios: scenariosOut,
    baseFairValuePerShare: scenariosOut.base!.fairValuePerShare,
    bearFairValuePerShare: scenariosOut.bear?.fairValuePerShare ?? null,
    bullFairValuePerShare: scenariosOut.bull?.fairValuePerShare ?? null,
    probabilityWeightedFairValue: weightedFairValue(scenariosOut),
    sensitivityMatrix: {
      rowLabel: "WACC",
      colLabel: terminalMethod === "gordon_growth" ? "Terminal Growth" : "Exit EV/EBITDA (x)",
      rowValues: waccSteps,
      colValues,
      cells,
    },
    warnings,
  };
}

// ============================================================================
// 2. TRADING COMPARABLES
// ============================================================================

export interface CompsScenarioInput {
  targetMultiple: number;
  metricValue?: number;
  probabilityWeight?: number;
}

export interface CompsValuationInput {
  methodCode: "EV_EBITDA" | "EV_EBIT" | "PE" | "PB" | "PS";
  sharesOutstanding: number;
  metricValue: number;
  currentPrice?: number | null;
  netDebt?: number;
  minorityInterest?: number;
  preferredStock?: number;
  associatesValue?: number;
  scenarios: Partial<Record<ScenarioName, CompsScenarioInput>> & { base: CompsScenarioInput };
}

function evaluateCompsSingle(params: {
  methodCode: "EV_EBITDA" | "EV_EBIT" | "PE" | "PB" | "PS";
  sharesOutstanding: number;
  metricValue: number;
  targetMultiple: number;
  netDebt: number;
  minorityInterest: number;
  preferredStock: number;
  associatesValue: number;
  currentPrice?: number | null;
  probabilityWeight?: number;
}): ValuationScenarioOutput {
  const shares = requirePositive(params.sharesOutstanding, "sharesOutstanding");
  const metricVal = requirePositive(params.metricValue, "metricValue");
  const mult = requirePositive(params.targetMultiple, "targetMultiple");

  let enterpriseValue: number | null = null;
  let equityValue: number;

  if (params.methodCode === "EV_EBITDA" || params.methodCode === "EV_EBIT") {
    enterpriseValue = metricVal * mult;
    equityValue =
      enterpriseValue - params.netDebt - params.minorityInterest - params.preferredStock + params.associatesValue;
  } else {
    equityValue = metricVal * mult;
  }

  const fv = equityValue / shares;
  return {
    enterpriseValue,
    equityValue,
    fairValuePerShare: fv,
    upsideDownsidePct: computeUpside(fv, params.currentPrice),
    probabilityWeight: params.probabilityWeight ?? null,
  };
}

export function runCompsValuation(input: CompsValuationInput, archetype?: string): ValuationResult {
  const shares = requirePositive(input.sharesOutstanding, "sharesOutstanding");
  const baseMetric = requirePositive(input.metricValue, "metricValue");
  const netDebt = input.netDebt ?? 0;
  const minorityInterest = input.minorityInterest ?? 0;
  const preferredStock = input.preferredStock ?? 0;
  const associatesValue = input.associatesValue ?? 0;

  const warnings: string[] = [];
  if (archetype === "bank" && (input.methodCode === "EV_EBITDA" || input.methodCode === "EV_EBIT")) {
    warnings.push(
      `Archetype Guard: ${input.methodCode.replace("_", "/")} is structurally suppressed for banking issuers. Use P/B, P/E, or Excess Return instead.`
    );
  }

  const scenariosOut: Partial<Record<ScenarioName, ValuationScenarioOutput>> = {};
  for (const scName of ["bear", "base", "bull"] as const) {
    const sc = input.scenarios[scName];
    if (!sc) continue;
    scenariosOut[scName] = evaluateCompsSingle({
      methodCode: input.methodCode,
      sharesOutstanding: shares,
      metricValue: sc.metricValue ?? baseMetric,
      targetMultiple: sc.targetMultiple,
      netDebt,
      minorityInterest,
      preferredStock,
      associatesValue,
      currentPrice: input.currentPrice,
      probabilityWeight: sc.probabilityWeight,
    });
  }

  const baseMult = input.scenarios.base.targetMultiple;
  const rowValues = [0.8, 0.9, 1.0, 1.1, 1.2].map((f) => baseMult * f);
  const colValues = [0.85, 0.925, 1.0, 1.075, 1.15].map((f) => baseMetric * f);

  const cells = rowValues.map((rMult) =>
    colValues.map(
      (cMetric) =>
        evaluateCompsSingle({
          methodCode: input.methodCode,
          sharesOutstanding: shares,
          metricValue: cMetric,
          targetMultiple: rMult,
          netDebt,
          minorityInterest,
          preferredStock,
          associatesValue,
          currentPrice: input.currentPrice,
        }).fairValuePerShare
    )
  );

  return {
    methodCode: input.methodCode,
    formulaVersion: VALUATION_FORMULA_VERSION,
    scenarios: scenariosOut,
    baseFairValuePerShare: scenariosOut.base!.fairValuePerShare,
    bearFairValuePerShare: scenariosOut.bear?.fairValuePerShare ?? null,
    bullFairValuePerShare: scenariosOut.bull?.fairValuePerShare ?? null,
    probabilityWeightedFairValue: weightedFairValue(scenariosOut),
    sensitivityMatrix: {
      rowLabel: `Target ${input.methodCode.replace("_", "/")} (x)`,
      colLabel: "Subject Metric Value",
      rowValues,
      colValues,
      cells,
    },
    warnings,
  };
}

// ============================================================================
// 3. EXCESS RETURN / JUSTIFIED P/B (BANKS)
// ============================================================================

export interface ExcessReturnScenarioInput {
  sustainableRoe: number;
  costOfEquity: number;
  terminalGrowth: number;
  bookValuePerShare?: number;
  probabilityWeight?: number;
}

export interface ExcessReturnValuationInput {
  methodCode: "EXCESS_RETURN";
  sharesOutstanding: number;
  bookValuePerShare: number;
  currentPrice?: number | null;
  scenarios: Partial<Record<ScenarioName, ExcessReturnScenarioInput>> & {
    base: ExcessReturnScenarioInput;
  };
}

function evaluateExcessReturnSingle(params: {
  sharesOutstanding: number;
  bookValuePerShare: number;
  sustainableRoe: number;
  costOfEquity: number;
  terminalGrowth: number;
  currentPrice?: number | null;
  probabilityWeight?: number;
}): ValuationScenarioOutput {
  const shares = requirePositive(params.sharesOutstanding, "sharesOutstanding");
  const bvps = requirePositive(params.bookValuePerShare, "bookValuePerShare");
  const coe = requirePositive(params.costOfEquity, "costOfEquity");

  if (coe <= params.terminalGrowth + MIN_TERMINAL_SPREAD) {
    throw new ValuationValidationError(
      `Cost of Equity (${coe.toFixed(4)}) must exceed terminalGrowth (${params.terminalGrowth.toFixed(4)}) by at least 50 bps.`
    );
  }
  const justifiedPb = (params.sustainableRoe - params.terminalGrowth) / (coe - params.terminalGrowth);
  const fairValuePerShare = justifiedPb * bvps;
  return {
    justifiedPb,
    enterpriseValue: null,
    equityValue: fairValuePerShare * shares,
    fairValuePerShare,
    upsideDownsidePct: computeUpside(fairValuePerShare, params.currentPrice),
    probabilityWeight: params.probabilityWeight ?? null,
  };
}

export function runExcessReturnValuation(input: ExcessReturnValuationInput): ValuationResult {
  const shares = requirePositive(input.sharesOutstanding, "sharesOutstanding");
  const bvps = requirePositive(input.bookValuePerShare, "bookValuePerShare");

  const scenariosOut: Partial<Record<ScenarioName, ValuationScenarioOutput>> = {};
  for (const scName of ["bear", "base", "bull"] as const) {
    const sc = input.scenarios[scName];
    if (!sc) continue;
    scenariosOut[scName] = evaluateExcessReturnSingle({
      sharesOutstanding: shares,
      bookValuePerShare: sc.bookValuePerShare ?? bvps,
      sustainableRoe: sc.sustainableRoe,
      costOfEquity: sc.costOfEquity,
      terminalGrowth: sc.terminalGrowth,
      currentPrice: input.currentPrice,
      probabilityWeight: sc.probabilityWeight,
    });
  }

  const baseSc = input.scenarios.base;
  const roeSteps = [-0.02, -0.01, 0, 0.01, 0.02].map((d) => baseSc.sustainableRoe + d);
  const coeSteps = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => baseSc.costOfEquity + d);

  const cells = roeSteps.map((rRoe) =>
    coeSteps.map((cCoe) => {
      try {
        return evaluateExcessReturnSingle({
          sharesOutstanding: shares,
          bookValuePerShare: bvps,
          sustainableRoe: rRoe,
          costOfEquity: cCoe,
          terminalGrowth: baseSc.terminalGrowth,
          currentPrice: input.currentPrice,
        }).fairValuePerShare;
      } catch {
        return null;
      }
    })
  );

  return {
    methodCode: "EXCESS_RETURN",
    formulaVersion: VALUATION_FORMULA_VERSION,
    scenarios: scenariosOut,
    baseFairValuePerShare: scenariosOut.base!.fairValuePerShare,
    bearFairValuePerShare: scenariosOut.bear?.fairValuePerShare ?? null,
    bullFairValuePerShare: scenariosOut.bull?.fairValuePerShare ?? null,
    probabilityWeightedFairValue: weightedFairValue(scenariosOut),
    sensitivityMatrix: {
      rowLabel: "Sustainable ROE",
      colLabel: "Cost of Equity",
      rowValues: roeSteps,
      colValues: coeSteps,
      cells,
    },
    warnings: [],
  };
}

// ============================================================================
// 4. SOTP & NAV / RNAV
// ============================================================================

export interface SotpSegmentInput {
  name: string;
  valuationBasis?: string;
  metricOrAssetValue: number;
  multipleOrFactor?: number;
  ownershipPct?: number;
}

export interface SotpScenarioInput {
  conglomerateDiscountPct: number;
  segmentValueMultiplier?: number;
  probabilityWeight?: number;
}

export interface SotpNavValuationInput {
  methodCode: "SOTP" | "NAV";
  sharesOutstanding: number;
  segments: SotpSegmentInput[];
  holdingNetDebt?: number;
  minorityInterest?: number;
  currentPrice?: number | null;
  scenarios: Partial<Record<ScenarioName, SotpScenarioInput>> & { base: SotpScenarioInput };
}

function evaluateSotpSingle(params: {
  sharesOutstanding: number;
  segments: SotpSegmentInput[];
  holdingNetDebt: number;
  minorityInterest: number;
  conglomerateDiscountPct: number;
  segmentValueMultiplier: number;
  currentPrice?: number | null;
  probabilityWeight?: number;
}): ValuationScenarioOutput {
  const shares = requirePositive(params.sharesOutstanding, "sharesOutstanding");
  if (!params.segments || params.segments.length === 0) {
    throw new ValuationValidationError("At least one segment or asset leg is required for SOTP / NAV.");
  }
  if (params.conglomerateDiscountPct < 0 || params.conglomerateDiscountPct > 0.8) {
    throw new ValuationValidationError("conglomerateDiscountPct must be between 0.0 and 0.80.");
  }

  let grossAttributable = 0;
  const segmentBreakdown: { name: string; attributableValue: number }[] = [];
  for (const seg of params.segments) {
    const mult = seg.multipleOrFactor ?? 1;
    const ownership = seg.ownershipPct ?? 1;
    if (ownership <= 0 || ownership > 1) {
      throw new ValuationValidationError(`Segment '${seg.name}' ownershipPct must be in (0, 1].`);
    }
    const val = seg.metricOrAssetValue * mult * ownership * params.segmentValueMultiplier;
    grossAttributable += val;
    segmentBreakdown.push({ name: seg.name, attributableValue: val });
  }

  const preDiscountEquity = grossAttributable - params.holdingNetDebt - params.minorityInterest;
  const equityValue = preDiscountEquity * (1 - params.conglomerateDiscountPct);
  const fv = equityValue / shares;

  return {
    grossAttributableValue: grossAttributable,
    preDiscountEquityValue: preDiscountEquity,
    enterpriseValue: grossAttributable,
    equityValue,
    fairValuePerShare: fv,
    upsideDownsidePct: computeUpside(fv, params.currentPrice),
    probabilityWeight: params.probabilityWeight ?? null,
    segmentBreakdown,
  };
}

export function runSotpNavValuation(input: SotpNavValuationInput): ValuationResult {
  const shares = requirePositive(input.sharesOutstanding, "sharesOutstanding");
  const holdingNetDebt = input.holdingNetDebt ?? 0;
  const minorityInterest = input.minorityInterest ?? 0;

  const scenariosOut: Partial<Record<ScenarioName, ValuationScenarioOutput>> = {};
  for (const scName of ["bear", "base", "bull"] as const) {
    const sc = input.scenarios[scName];
    if (!sc) continue;
    scenariosOut[scName] = evaluateSotpSingle({
      sharesOutstanding: shares,
      segments: input.segments,
      holdingNetDebt,
      minorityInterest,
      conglomerateDiscountPct: sc.conglomerateDiscountPct,
      segmentValueMultiplier: sc.segmentValueMultiplier ?? 1,
      currentPrice: input.currentPrice,
      probabilityWeight: sc.probabilityWeight,
    });
  }

  const baseDisc = input.scenarios.base.conglomerateDiscountPct;
  const discSteps = [-0.1, -0.05, 0, 0.05, 0.1].map((d) => Math.max(0, Math.min(0.8, baseDisc + d)));
  const segScaleSteps = [0.85, 0.925, 1.0, 1.075, 1.15];

  const cells = discSteps.map((rDisc) =>
    segScaleSteps.map(
      (cScale) =>
        evaluateSotpSingle({
          sharesOutstanding: shares,
          segments: input.segments,
          holdingNetDebt,
          minorityInterest,
          conglomerateDiscountPct: rDisc,
          segmentValueMultiplier: cScale,
          currentPrice: input.currentPrice,
        }).fairValuePerShare
    )
  );

  return {
    methodCode: input.methodCode,
    formulaVersion: VALUATION_FORMULA_VERSION,
    scenarios: scenariosOut,
    baseFairValuePerShare: scenariosOut.base!.fairValuePerShare,
    bearFairValuePerShare: scenariosOut.bear?.fairValuePerShare ?? null,
    bullFairValuePerShare: scenariosOut.bull?.fairValuePerShare ?? null,
    probabilityWeightedFairValue: weightedFairValue(scenariosOut),
    sensitivityMatrix: {
      rowLabel: "Conglomerate / RNAV Discount",
      colLabel: "Segment Value Scaling",
      rowValues: discSteps,
      colValues: segScaleSteps,
      cells,
    },
    warnings: [],
  };
}

// ============================================================================
// 5. DIVIDEND DISCOUNT MODEL (DDM)
// ============================================================================

export interface DdmScenarioInput {
  costOfEquity: number;
  terminalGrowth: number;
  stage1Growth?: number;
  dps0?: number;
  probabilityWeight?: number;
}

export interface DdmValuationInput {
  methodCode: "DDM";
  sharesOutstanding: number;
  dps0: number;
  stage1Years?: number;
  currentPrice?: number | null;
  scenarios: Partial<Record<ScenarioName, DdmScenarioInput>> & { base: DdmScenarioInput };
}

function evaluateDdmSingle(params: {
  sharesOutstanding: number;
  dps0: number;
  costOfEquity: number;
  terminalGrowth: number;
  stage1Years: number;
  stage1Growth?: number;
  currentPrice?: number | null;
  probabilityWeight?: number;
}): ValuationScenarioOutput {
  const shares = requirePositive(params.sharesOutstanding, "sharesOutstanding");
  const dps0 = requirePositive(params.dps0, "dps0");
  const coe = requirePositive(params.costOfEquity, "costOfEquity");

  if (coe <= params.terminalGrowth + MIN_TERMINAL_SPREAD) {
    throw new ValuationValidationError(
      `Cost of Equity (${coe.toFixed(4)}) must exceed terminalGrowth (${params.terminalGrowth.toFixed(4)}) by at least 50 bps.`
    );
  }

  let fairValuePerShare: number;
  if (params.stage1Years <= 0) {
    fairValuePerShare = (dps0 * (1 + params.terminalGrowth)) / (coe - params.terminalGrowth);
  } else {
    const g1 = params.stage1Growth ?? params.terminalGrowth;
    let pvDivs = 0;
    let dps = dps0;
    for (let yr = 1; yr <= params.stage1Years; yr++) {
      dps = dps * (1 + g1);
      pvDivs += dps / Math.pow(1 + coe, yr);
    }
    const terminalDps = dps * (1 + params.terminalGrowth);
    const terminalVal = terminalDps / (coe - params.terminalGrowth);
    const pvTerminal = terminalVal / Math.pow(1 + coe, params.stage1Years);
    fairValuePerShare = pvDivs + pvTerminal;
  }

  return {
    enterpriseValue: null,
    equityValue: fairValuePerShare * shares,
    fairValuePerShare,
    upsideDownsidePct: computeUpside(fairValuePerShare, params.currentPrice),
    probabilityWeight: params.probabilityWeight ?? null,
  };
}

export function runDdmValuation(input: DdmValuationInput): ValuationResult {
  const shares = requirePositive(input.sharesOutstanding, "sharesOutstanding");
  const dps0 = requirePositive(input.dps0, "dps0");
  const stage1Years = input.stage1Years ?? 0;

  const scenariosOut: Partial<Record<ScenarioName, ValuationScenarioOutput>> = {};
  for (const scName of ["bear", "base", "bull"] as const) {
    const sc = input.scenarios[scName];
    if (!sc) continue;
    scenariosOut[scName] = evaluateDdmSingle({
      sharesOutstanding: shares,
      dps0: sc.dps0 ?? dps0,
      costOfEquity: sc.costOfEquity,
      terminalGrowth: sc.terminalGrowth,
      stage1Years,
      stage1Growth: sc.stage1Growth,
      currentPrice: input.currentPrice,
      probabilityWeight: sc.probabilityWeight,
    });
  }

  const baseSc = input.scenarios.base;
  const coeSteps = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => baseSc.costOfEquity + d);
  const gSteps = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => baseSc.terminalGrowth + d);

  const cells = coeSteps.map((rCoe) =>
    gSteps.map((cG) => {
      try {
        return evaluateDdmSingle({
          sharesOutstanding: shares,
          dps0,
          costOfEquity: rCoe,
          terminalGrowth: cG,
          stage1Years,
          stage1Growth: baseSc.stage1Growth,
          currentPrice: input.currentPrice,
        }).fairValuePerShare;
      } catch {
        return null;
      }
    })
  );

  return {
    methodCode: "DDM",
    formulaVersion: VALUATION_FORMULA_VERSION,
    scenarios: scenariosOut,
    baseFairValuePerShare: scenariosOut.base!.fairValuePerShare,
    bearFairValuePerShare: scenariosOut.bear?.fairValuePerShare ?? null,
    bullFairValuePerShare: scenariosOut.bull?.fairValuePerShare ?? null,
    probabilityWeightedFairValue: weightedFairValue(scenariosOut),
    sensitivityMatrix: {
      rowLabel: "Cost of Equity",
      colLabel: "Terminal Dividend Growth",
      rowValues: coeSteps,
      colValues: gSteps,
      cells,
    },
    warnings: [],
  };
}

export type AnyValuationInput =
  | DcfValuationInput
  | CompsValuationInput
  | ExcessReturnValuationInput
  | SotpNavValuationInput
  | DdmValuationInput;

export function runValuationEngine(input: AnyValuationInput, archetype?: string): ValuationResult {
  switch (input.methodCode) {
    case "DCF":
      return runDcfValuation(input, archetype);
    case "EV_EBITDA":
    case "EV_EBIT":
    case "PE":
    case "PB":
    case "PS":
      return runCompsValuation(input, archetype);
    case "EXCESS_RETURN":
      return runExcessReturnValuation(input);
    case "SOTP":
    case "NAV":
      return runSotpNavValuation(input);
    case "DDM":
      return runDdmValuation(input);
    default:
      throw new ValuationValidationError(`Unsupported valuation method.`);
  }
}
