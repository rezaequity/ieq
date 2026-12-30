import { describe, expect, it } from "vitest";
import {
  buildProfitBridgeWaterfall,
  buildSensitivityMatrix,
  buildTenYearEarningsProjection,
  getPresetAssumptions,
  resolveEarningsBlueprint,
  type RawAnnualFinancialInput,
} from "@/lib/earnings-flow";

const AMMN_SAMPLE_ACTUALS: RawAnnualFinancialInput[] = [
  {
    fiscalYear: 2024,
    periodLabel: "FY 2024",
    isAudited: true,
    isRestated: false,
    currencyCode: "USD",
    sourceLabel: "Laporan Keuangan Audit FY 2024",
    revenue: 2663630000,
    cogs: 1318596000,
    grossProfit: 1345034000,
    opex: 155910000,
    ebit: 1189124000,
    ebitda: 1426000000,
    financeCost: 300000000,
    ebt: 889124000,
    taxExpense: 247447000,
    netIncome: 641677000,
    netIncomeParent: 641677000,
    capex: 1792000000,
  },
  {
    fiscalYear: 2025,
    periodLabel: "FY 2025",
    isAudited: true,
    isRestated: false,
    currencyCode: "USD",
    sourceLabel: "Laporan Keuangan Audit FY 2025",
    revenue: 1846521000,
    cogs: 1010898000,
    grossProfit: 835623000,
    opex: 75023000,
    ebit: 760600000,
    ebitda: 1057000000,
    financeCost: 360000000,
    ebt: 400600000,
    taxExpense: 142562000,
    netIncome: 258038000,
    netIncomeParent: 258038000,
    capex: 1373000000,
  },
];

describe("earnings-flow: sector blueprints, 10Y timeline, CAPEX separation & sensitivity", () => {
  it("resolves sector-adaptive and issuer-specific blueprints across industries", () => {
    const ammn = resolveEarningsBlueprint({ ticker: "AMMN", sectorCode: "15" });
    expect(ammn.modelId).toBe("mining");
    expect(ammn.isFinancialModel).toBe(false);
    expect(ammn.keyEmitenDrivers[0]).toContain("katoda tembaga");

    const medc = resolveEarningsBlueprint({ ticker: "MEDC", sectorCode: "10" });
    expect(medc.modelId).toBe("oil_gas");

    const bbca = resolveEarningsBlueprint({
      ticker: "BBCA",
      sectorCode: "40",
      accountingArchetype: "bank",
    });
    expect(bbca.modelId).toBe("banking");
    expect(bbca.isFinancialModel).toBe(true);

    const sraj = resolveEarningsBlueprint({ ticker: "SRAJ", sectorCode: "35" });
    expect(sraj.modelId).toBe("hospitals");
  });

  it("builds a 10-year timeline (5Y actual window + 5Y forecast) without fabricating missing history", () => {
    const baseAssumptions = getPresetAssumptions("base", null);
    const res = buildTenYearEarningsProjection({
      annualActuals: AMMN_SAMPLE_ACTUALS,
      assumptions: baseAssumptions,
      sharesOutstanding: 72518217560,
      isFinancialModel: false,
    });

    expect(res.baseActualYear).toBe(2025);
    expect(res.actualYearsCount).toBe(2);
    expect(res.forecastYearsCount).toBe(5);
    expect(res.timeline).toHaveLength(10); // 2021..2025 + 2026..2030

    // Missing 2021-2023 must remain honestly unavailable
    const fy2021 = res.timeline.find((r) => r.fiscalYear === 2021)!;
    expect(fy2021.status).toBe("unavailable");
    expect(fy2021.revenue).toBeNull();

    // Actual 2025 matches audited input
    const fy2025 = res.timeline.find((r) => r.fiscalYear === 2025)!;
    expect(fy2025.status).toBe("actual");
    expect(fy2025.revenue).toBe(1846521000);
    expect(fy2025.incrementalDa).toBe(0);

    // Forecast 2026 separates CAPEX from P&L (only CAPEX / usefulLife enters P&L)
    const fy2026 = res.timeline.find((r) => r.fiscalYear === 2026)!;
    expect(fy2026.isForecast).toBe(true);
    expect(fy2026.capex).toBeGreaterThan(0);
    expect(fy2026.incrementalDa).toBeCloseTo(
      (fy2026.capex ?? 0) / baseAssumptions.depreciationLifeYears,
      2
    );
    expect(fy2026.eps).not.toBeNull();
  });

  it("computes Bull > Base > Bear Net Income, Profit Bridge Waterfall & 5x5 Sensitivity Matrix", () => {
    const bull = buildTenYearEarningsProjection({
      annualActuals: AMMN_SAMPLE_ACTUALS,
      assumptions: getPresetAssumptions("bull", null),
      sharesOutstanding: null,
      isFinancialModel: false,
    });
    const base = buildTenYearEarningsProjection({
      annualActuals: AMMN_SAMPLE_ACTUALS,
      assumptions: getPresetAssumptions("base", null),
      sharesOutstanding: null,
      isFinancialModel: false,
    });
    const bear = buildTenYearEarningsProjection({
      annualActuals: AMMN_SAMPLE_ACTUALS,
      assumptions: getPresetAssumptions("bear", null),
      sharesOutstanding: null,
      isFinancialModel: false,
    });

    const bullNi = bull.timeline.find((r) => r.fiscalYear === 2026)!.netIncome!;
    const baseNi = base.timeline.find((r) => r.fiscalYear === 2026)!.netIncome!;
    const bearNi = bear.timeline.find((r) => r.fiscalYear === 2026)!.netIncome!;
    expect(bullNi).toBeGreaterThan(baseNi);
    expect(baseNi).toBeGreaterThan(bearNi);

    const wf = buildProfitBridgeWaterfall(
      base.timeline.find((r) => r.fiscalYear === 2025)!,
      base.timeline.find((r) => r.fiscalYear === 2026)!
    );
    expect(wf.length).toBe(8);
    expect(wf[wf.length - 1].cumulative).toBeCloseTo(baseNi, 0);

    const sens = buildSensitivityMatrix({
      annualActuals: AMMN_SAMPLE_ACTUALS,
      baseAssumptions: getPresetAssumptions("base", null),
      sharesOutstanding: null,
      isFinancialModel: false,
    });
    expect(sens.rows).toHaveLength(5);
    expect(sens.rows[0]).toHaveLength(5);
    // Center cell (0% vol, 0% price) equals 0% delta vs base
    expect(sens.rows[2][2].deltaVsBasePct).toBe(0);
    // Top-right (+10% price, +10% vol) > bottom-left (-10% price, -10% vol)
    expect(sens.rows[4][4].projectedNetIncome!).toBeGreaterThan(
      sens.rows[0][0].projectedNetIncome!
    );
  });
});
