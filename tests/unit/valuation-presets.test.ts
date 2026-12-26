import { describe, expect, it } from "vitest";
import { runValuationEngine } from "@/lib/valuation-engine";
import {
  assessValuationInputReadiness,
  VALUATION_PRESETS,
  validateValuationInputRanges,
} from "@/lib/valuation-presets";

describe("Valuation presets, input range validation, and sensitivity matrix", () => {
  it("provides Bank (PB-ROE) and Non-Bank (DCF, EV/EBITDA) presets", () => {
    const ids = VALUATION_PRESETS.map((p) => p.id);
    expect(ids).toContain("bank_pb_roe");
    expect(ids).toContain("non_bank_dcf");
    expect(ids).toContain("non_bank_ev_ebitda");
  });

  it("rejects out-of-range DCF and PB-ROE inputs before execution", () => {
    const dcfErrs = validateValuationInputRanges({
      methodCode: "DCF",
      sharesOutstanding: 0,
      baseRevenue: -100,
      baseWaccPct: 4.0,
      terminalGrowthPct: 4.0,
      taxRatePct: 75,
    });
    expect(dcfErrs.length).toBeGreaterThanOrEqual(4);

    const bankErrs = validateValuationInputRanges({
      methodCode: "EXCESS_RETURN",
      sharesOutstanding: 1000,
      bvps: 0,
      baseCoePct: 5.0,
      erTermGrowthPct: 5.0,
    });
    expect(bankErrs.length).toBeGreaterThanOrEqual(2);
  });

  it("computes DCF WACC x Terminal Growth 5x5 sensitivity matrix monotonically", () => {
    const res = runValuationEngine(
      {
        methodCode: "DCF",
        sharesOutstanding: 10_000,
        baseRevenue: 50_000_000,
        daPctRevenue: 0.04,
        taxRate: 0.22,
        capexPctRevenue: 0.06,
        nwcPctDeltaRev: 0.02,
        netDebt: 5_000_000,
        projectionYears: 5,
        mode: "operating_drivers",
        terminalMethod: "gordon_growth",
        scenarios: {
          bear: { wacc: 0.115, terminalGrowth: 0.03, revenueGrowthRates: [0.04], ebitdaMargin: 0.22, probabilityWeight: 0.25 },
          base: { wacc: 0.105, terminalGrowth: 0.035, revenueGrowthRates: [0.08], ebitdaMargin: 0.26, probabilityWeight: 0.5 },
          bull: { wacc: 0.095, terminalGrowth: 0.04, revenueGrowthRates: [0.12], ebitdaMargin: 0.30, probabilityWeight: 0.25 },
        },
      },
      "non_financial"
    );

    expect(res.sensitivityMatrix.rowLabel.toLowerCase()).toContain("wacc");
    expect(res.sensitivityMatrix.colLabel.toLowerCase()).toContain("growth");
    expect(res.sensitivityMatrix.cells).toHaveLength(5);
    expect(res.sensitivityMatrix.cells[0]).toHaveLength(5);

    // Lower WACC (row 0) should produce strictly higher FV than higher WACC (row 4)
    const lowWaccCenter = res.sensitivityMatrix.cells[0][2]!;
    const highWaccCenter = res.sensitivityMatrix.cells[4][2]!;
    expect(lowWaccCenter).toBeGreaterThan(highWaccCenter);

    // Higher terminal growth (col 4) should produce strictly higher FV than lower growth (col 0)
    const lowGCenter = res.sensitivityMatrix.cells[2][0]!;
    const highGCenter = res.sensitivityMatrix.cells[2][4]!;
    expect(highGCenter).toBeGreaterThan(lowGCenter);
  });

  it("computes Bank PB-ROE (Excess Return) justified P/B accurately", () => {
    const res = runValuationEngine(
      {
        methodCode: "EXCESS_RETURN",
        sharesOutstanding: 123_275,
        bookValuePerShare: 2000,
        scenarios: {
          base: { sustainableRoe: 0.18, costOfEquity: 0.11, terminalGrowth: 0.05, probabilityWeight: 1 },
        },
      },
      "bank"
    );
    // Justified P/B = (0.18 - 0.05) / (0.11 - 0.05) = 0.13 / 0.06 = 2.1667x
    expect(res.scenarios.base?.justifiedPb).toBeCloseTo(13 / 6, 4);
    expect(res.baseFairValuePerShare).toBeCloseTo(2000 * (13 / 6), 1);
  });

  it("identifies incomplete financial inputs cleanly for empty states", () => {
    const emptyCheck = assessValuationInputReadiness("non_bank_dcf", undefined);
    expect(emptyCheck.ready).toBe(false);
    expect(emptyCheck.missingFields.length).toBeGreaterThan(0);

    const partialCheck = assessValuationInputReadiness("non_bank_dcf", {
      asOfPeriodLabel: "TTM Q3 2026",
      currencyCode: "USD",
      revenue: 5_000_000_000,
      ebitda: 1_200_000_000,
      netIncome: 700_000_000,
      totalEquity: 3_000_000_000,
      totalDebt: 1_000_000_000,
      cash: 500_000_000,
      netDebt: 500_000_000,
      fcf: 600_000_000,
      sharesOutstanding: null,
      bvps: null,
    });
    expect(partialCheck.ready).toBe(false);
    expect(partialCheck.missingFields).toContain("Shares Outstanding");
  });
});
