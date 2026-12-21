import { describe, expect, it } from "vitest";
import {
  VALUATION_FORMULA_VERSION,
  ValuationValidationError,
  runValuationEngine,
} from "@/lib/valuation-engine";
import { compareRequestSchema, valuationRequestSchema } from "@/validations/valuation";

describe("Phase 5 Valuation Engine (Python-TypeScript Golden Parity)", () => {
  it("matches Python Excess Return (Justified P/B) golden vector exactly", () => {
    const res = runValuationEngine({
      methodCode: "EXCESS_RETURN",
      sharesOutstanding: 10000,
      bookValuePerShare: 2000,
      currentPrice: 4000,
      scenarios: {
        bear: { sustainableRoe: 0.17, costOfEquity: 0.12, terminalGrowth: 0.04, probabilityWeight: 0.25 },
        base: { sustainableRoe: 0.20, costOfEquity: 0.11, terminalGrowth: 0.05, probabilityWeight: 0.50 },
        bull: { sustainableRoe: 0.23, costOfEquity: 0.10, terminalGrowth: 0.055, probabilityWeight: 0.25 },
      },
    });

    expect(res.formulaVersion).toBe(VALUATION_FORMULA_VERSION);
    expect(res.scenarios.base?.justifiedPb).toBeCloseTo(2.5, 6);
    expect(res.baseFairValuePerShare).toBeCloseTo(5000, 4);
    expect(res.scenarios.base?.upsideDownsidePct).toBeCloseTo(0.25, 6);
    expect(res.sensitivityMatrix.cells[2][2]).toBeCloseTo(5000, 4);
  });

  it("matches Python EV/EBITDA with NCI bridge and emits bank archetype warning", () => {
    const res = runValuationEngine(
      {
        methodCode: "EV_EBITDA",
        sharesOutstanding: 10,
        metricValue: 10000,
        netDebt: 12000,
        minorityInterest: 8000,
        currentPrice: 5000,
        scenarios: {
          bear: { targetMultiple: 6.5, probabilityWeight: 0.25 },
          base: { targetMultiple: 8.0, probabilityWeight: 0.5 },
          bull: { targetMultiple: 9.5, probabilityWeight: 0.25 },
        },
      },
      "bank"
    );

    expect(res.scenarios.base?.enterpriseValue).toBeCloseTo(80000, 4);
    expect(res.scenarios.base?.equityValue).toBeCloseTo(60000, 4);
    expect(res.baseFairValuePerShare).toBeCloseTo(6000, 4);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings[0]).toContain("Archetype Guard");
  });

  it("matches Python SOTP conglomerate discount & Two-Stage DDM golden vectors", () => {
    const sotp = runValuationEngine({
      methodCode: "SOTP",
      sharesOutstanding: 12,
      holdingNetDebt: 8000,
      minorityInterest: 0,
      segments: [
        { name: "Auto", metricOrAssetValue: 50000, multipleOrFactor: 1, ownershipPct: 1 },
        { name: "Heavy Equipment", metricOrAssetValue: 30000, multipleOrFactor: 1, ownershipPct: 0.6 },
      ],
      scenarios: {
        bear: { conglomerateDiscountPct: 0.3, segmentValueMultiplier: 0.9, probabilityWeight: 0.25 },
        base: { conglomerateDiscountPct: 0.2, segmentValueMultiplier: 1.0, probabilityWeight: 0.5 },
        bull: { conglomerateDiscountPct: 0.1, segmentValueMultiplier: 1.1, probabilityWeight: 0.25 },
      },
    });
    expect(sotp.baseFairValuePerShare).toBeCloseTo(4000, 4);

    const ddm = runValuationEngine({
      methodCode: "DDM",
      sharesOutstanding: 100,
      dps0: 200,
      stage1Years: 3,
      scenarios: {
        base: { costOfEquity: 0.11, terminalGrowth: 0.05, stage1Growth: 0.1, probabilityWeight: 1 },
      },
    });
    expect(ddm.baseFairValuePerShare).toBeCloseTo(3995.509023, 4);
  });

  it("enforces DCF guards (shares > 0, no negative FCF compounding, WACC > g + 50bps)", () => {
    expect(() =>
      runValuationEngine({
        methodCode: "DCF",
        sharesOutstanding: 0,
        mode: "direct_fcf",
        baseFcf: 1000,
        scenarios: { base: { wacc: 0.1, terminalGrowth: 0.03, fcfGrowthRates: [0.05] } },
      })
    ).toThrow(ValuationValidationError);

    expect(() =>
      runValuationEngine({
        methodCode: "DCF",
        sharesOutstanding: 100,
        mode: "direct_fcf",
        baseFcf: -200,
        scenarios: { base: { wacc: 0.1, terminalGrowth: 0.03, fcfGrowthRates: [0.05] } },
      })
    ).toThrow(ValuationValidationError);

    expect(() =>
      runValuationEngine({
        methodCode: "DCF",
        sharesOutstanding: 100,
        mode: "direct_fcf",
        baseFcf: 1000,
        scenarios: { base: { wacc: 0.052, terminalGrowth: 0.05, fcfGrowthRates: [0.05] } },
      })
    ).toThrow(ValuationValidationError);
  });

  it("validates Zod schemas for valuation and multi-dimension comparison", () => {
    const okCompare = compareRequestSchema.safeParse({
      dimension: "company",
      entityIds: ["BBCA", "PTBA"],
      frequency: "annual",
      currency: "IDR",
    });
    expect(okCompare.success).toBe(true);

    const badCompare = compareRequestSchema.safeParse({
      dimension: "company",
      entityIds: ["BBCA"],
    });
    expect(badCompare.success).toBe(false);

    const okVal = valuationRequestSchema.safeParse({
      methodCode: "EXCESS_RETURN",
      sharesOutstanding: 123275,
      bookValuePerShare: 2100,
      scenarios: {
        base: { sustainableRoe: 0.21, costOfEquity: 0.11, terminalGrowth: 0.05 },
      },
    });
    expect(okVal.success).toBe(true);
  });
});
