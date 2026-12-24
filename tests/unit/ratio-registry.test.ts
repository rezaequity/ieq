import { describe, expect, it } from "vitest";
import { computeMultiPeriodRatioMatrix } from "@/lib/financial-engine";
import {
  evaluateRatioDefinitions,
  evaluateRatioRegistry,
  formatRatioDisplayValue,
  normalizeMetricsToBaseUnits,
  RATIO_REGISTRY,
  RATIO_SECTIONS,
  type MarketDataContext,
  type PeriodMetaContext,
  type RatioDefinition,
} from "@/lib/ratio-registry";

const Q3_2026: PeriodMetaContext = {
  periodId: "p_2026_q3",
  label: "Q3 2026",
  reportingFrequency: "quarterly",
  periodBasis: "standalone",
  fiscalYear: 2026,
  fiscalQuarter: 3,
  currencyCode: "IDR",
  unitScale: "IDR_FULL",
};

const Q2_2026: PeriodMetaContext = {
  periodId: "p_2026_q2",
  label: "Q2 2026",
  reportingFrequency: "quarterly",
  periodBasis: "standalone",
  fiscalYear: 2026,
  fiscalQuarter: 2,
  currencyCode: "IDR",
  unitScale: "IDR_FULL",
};

const Q3_2025: PeriodMetaContext = {
  periodId: "p_2025_q3",
  label: "Q3 2025",
  reportingFrequency: "quarterly",
  periodBasis: "standalone",
  fiscalYear: 2025,
  fiscalQuarter: 3,
  currencyCode: "IDR",
  unitScale: "IDR_FULL",
};

const FY_2025: PeriodMetaContext = {
  periodId: "p_2025_fy",
  label: "FY 2025",
  reportingFrequency: "annual",
  periodBasis: "annual",
  fiscalYear: 2025,
  fiscalQuarter: null,
  currencyCode: "IDR",
  unitScale: "IDR_FULL",
};

describe("ratio-registry: LK-aligned automatic ratios, validation & extensibility", () => {
  it("computes IS, BS, ISxBS, CF, and Market valuation ratios accurately from normalized raw LK data", () => {
    const marketData: MarketDataContext = {
      marketCapBase: 1_000_000_000_000, // IDR 1,000 B
      closePrice: 2_000,
      sharesOutstanding: 500_000_000,
      marketCurrencyCode: "IDR",
      asOfDate: "2026-10-01",
    };

    const results = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        REV_TOTAL: 500_000_000_000,
        COGS: -300_000_000_000,
        GROSS_PROFIT: 200_000_000_000,
        EBIT: 120_000_000_000,
        EBITDA: 150_000_000_000,
        FINANCE_COST: -20_000_000_000,
        NET_INCOME_PARENT: 100_000_000_000,
        CURRENT_ASSETS: 400_000_000_000,
        INVENTORIES: 100_000_000_000,
        CASH_AND_EQUIV: 120_000_000_000,
        CURRENT_LIABILITIES: 200_000_000_000,
        TOTAL_ASSETS: 1_100_000_000_000,
        TOTAL_DEBT: 320_000_000_000,
        TOTAL_EQUITY: 550_000_000_000,
        EQUITY_PARENT: 550_000_000_000,
        OCF: 130_000_000_000,
        CAPEX: -30_000_000_000,
      },
      previous: {
        TOTAL_ASSETS: 900_000_000_000,
        TOTAL_EQUITY: 450_000_000_000,
        EQUITY_PARENT: 450_000_000_000,
      },
      yoyPrevious: {
        REV_TOTAL: 400_000_000_000,
        NET_INCOME_PARENT: 80_000_000_000,
      },
      currentPeriod: Q3_2026,
      previousPeriod: Q2_2026,
      yoyPeriod: Q3_2025,
      marketData,
      fxRateToMarketCurrency: 1,
    });

    const byCode = new Map(results.map((r) => [r.metricCode, r]));

    // IS ratios
    expect(byCode.get("GROSS_MARGIN")?.value).toBeCloseTo(40.0, 2);
    expect(byCode.get("OP_MARGIN")?.value).toBeCloseTo(24.0, 2);
    expect(byCode.get("EBITDA_MARGIN")?.value).toBeCloseTo(30.0, 2);
    expect(byCode.get("NET_MARGIN")?.value).toBeCloseTo(20.0, 2);
    expect(byCode.get("REV_GROWTH")?.value).toBeCloseTo(25.0, 2);
    expect(byCode.get("NI_GROWTH")?.value).toBeCloseTo(25.0, 2);

    // BS ratios
    expect(byCode.get("CURRENT_RATIO")?.value).toBeCloseTo(2.0, 2);
    expect(byCode.get("CASH_RATIO")?.value).toBeCloseTo(0.6, 2);
    expect(byCode.get("DER")?.value).toBeCloseTo(320 / 550, 2);
    expect(byCode.get("DEBT_TO_ASSETS")?.value).toBeCloseTo((320 / 1100) * 100, 1);
    expect(byCode.get("NET_DEBT")?.value).toBe(200_000_000_000);
    expect(byCode.get("INTEREST_COVERAGE")?.value).toBeCloseTo(6.0, 2);
    expect(byCode.get("NET_DEBT_EBITDA")?.value).toBeCloseTo(200 / 150, 2);

    // IS x BS (average balance: avg equity = 500B, avg assets = 1,000B)
    expect(byCode.get("ROE")?.value).toBeCloseTo(20.0, 2);
    expect(byCode.get("ROE")?.balanceBasis).toBe("average_balance");
    expect(byCode.get("ROA")?.value).toBeCloseTo(10.0, 2);
    expect(byCode.get("ASSET_TURNOVER")?.value).toBeCloseTo(0.5, 2);
    expect(byCode.get("EQUITY_MULTIPLIER")?.value).toBeCloseTo(2.0, 2);

    // CF ratios (FCF = 130B - 30B = 100B)
    expect(byCode.get("OCF_TO_NI")?.value).toBeCloseTo(1.3, 2);
    expect(byCode.get("FCF_TO_NI")?.value).toBeCloseTo(1.0, 2);
    expect(byCode.get("FCF_MARGIN")?.value).toBeCloseTo(20.0, 2);
    expect(byCode.get("CAPEX_TO_OCF")?.value).toBeCloseTo((30 / 130) * 100, 1);

    // Market valuation ratios
    expect(byCode.get("PE")?.value).toBeCloseTo(10.0, 2);
    expect(byCode.get("PB")?.value).toBeCloseTo(1000 / 550, 2);
    expect(byCode.get("PS")?.value).toBeCloseTo(2.0, 2);
    // EV = 1000 + 320 - 120 = 1200; EV/EBITDA = 1200 / 150 = 8.0x
    expect(byCode.get("EV_EBITDA")?.value).toBeCloseTo(8.0, 2);
    expect(byCode.get("FCF_YIELD")?.value).toBeCloseTo(10.0, 2);

    // Every section in RATIO_SECTIONS has metadata
    expect(RATIO_SECTIONS.length).toBe(6);
  });

  it("handles missing data, zero denominators, and negative earnings by returning N/A cleanly", () => {
    const results = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        REV_TOTAL: 0,
        GROSS_PROFIT: 100,
        NET_INCOME_PARENT: -50,
        TOTAL_EQUITY: 0,
        TOTAL_DEBT: 200,
        CURRENT_ASSETS: 100,
        CURRENT_LIABILITIES: 0,
      },
      marketData: {
        marketCapBase: 500,
        closePrice: 100,
        sharesOutstanding: 5,
        marketCurrencyCode: "IDR",
      },
      currentPeriod: Q3_2026,
      fxRateToMarketCurrency: 1,
    });

    const byCode = new Map(results.map((r) => [r.metricCode, r]));
    expect(byCode.get("GROSS_MARGIN")?.status).toBe("unavailable_zero_denom");
    expect(byCode.get("CURRENT_RATIO")?.status).toBe("unavailable_zero_denom");
    expect(byCode.get("DER")?.status).toBe("unavailable_zero_denom");
    expect(byCode.get("PE")?.status).toBe("unavailable_zero_denom");
    expect(byCode.get("PB")?.status).toBe("unavailable_zero_denom");
    expect(byCode.get("OCF_TO_NI")?.status).toBe("unavailable_missing_input");

    for (const code of ["GROSS_MARGIN", "CURRENT_RATIO", "DER", "PE", "PB", "OCF_TO_NI"]) {
      const r = byCode.get(code)!;
      expect(r.value).toBeNull();
      expect(formatRatioDisplayValue(r.value, r.valueFormat, r.status)).toBe("N/A");
    }
  });

  it("detects period mismatch (quarterly vs annual) and falls back / rejects growth cleanly as N/A", () => {
    const results = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        REV_TOTAL: 500,
        NET_INCOME_PARENT: 50,
        TOTAL_EQUITY: 250,
      },
      previous: {
        TOTAL_EQUITY: 200,
      },
      yoyPrevious: {
        REV_TOTAL: 1800,
      },
      currentPeriod: Q3_2026,
      previousPeriod: FY_2025, // mismatched frequency!
      yoyPeriod: FY_2025, // mismatched frequency!
    });

    const byCode = new Map(results.map((r) => [r.metricCode, r]));
    // YoY growth strictly rejected due to quarterly vs annual mismatch
    expect(byCode.get("REV_GROWTH")?.status).toBe("unavailable_period_mismatch");
    expect(byCode.get("REV_GROWTH")?.value).toBeNull();
    expect(formatRatioDisplayValue(null, "percent", "unavailable_period_mismatch")).toBe("N/A");

    // ROE safely avoids averaging mismatched annual & quarterly equity and uses ending_balance instead
    expect(byCode.get("ROE")?.status).toBe("available");
    expect(byCode.get("ROE")?.balanceBasis).toBe("ending_balance");
    expect(byCode.get("ROE")?.value).toBeCloseTo(20.0, 2);
  });

  it("normalizes differing unit scales and validates currency mismatch with FX conversion", () => {
    const inMillions = normalizeMetricsToBaseUnits({ REV_TOTAL: 500, NET_INCOME: 75 }, "IDR_MN");
    const inBillions = normalizeMetricsToBaseUnits({ REV_TOTAL: 0.5, NET_INCOME: 0.075 }, "IDR_BN");
    expect(inMillions.REV_TOTAL).toBe(inBillions.REV_TOTAL);
    expect(inMillions.NET_INCOME).toBe(inBillions.NET_INCOME);

    const usdPeriod: PeriodMetaContext = { ...Q3_2026, currencyCode: "USD" };
    const idrMarket: MarketDataContext = {
      marketCapBase: 16_000_000_000_000, // IDR 16 T
      closePrice: 4_000,
      sharesOutstanding: 4_000_000_000,
      marketCurrencyCode: "IDR",
    };

    // Without FX rate: USD LK vs IDR Market Cap -> unavailable_unit_mismatch (N/A)
    const noFx = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        NET_INCOME_PARENT: 100_000_000, // USD 100M
        EQUITY_PARENT: 500_000_000, // USD 500M
      },
      currentPeriod: usdPeriod,
      marketData: idrMarket,
      fxRateToMarketCurrency: null,
    });
    const peNoFx = noFx.find((r) => r.metricCode === "PE")!;
    expect(peNoFx.status).toBe("unavailable_unit_mismatch");
    expect(formatRatioDisplayValue(peNoFx.value, peNoFx.valueFormat, peNoFx.status)).toBe("N/A");

    // With FX rate = 16,000 IDR/USD -> Market Cap = USD 1,000M -> P/E = 10.0x, P/B = 2.0x
    const withFx = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        NET_INCOME_PARENT: 100_000_000,
        EQUITY_PARENT: 500_000_000,
      },
      currentPeriod: usdPeriod,
      marketData: idrMarket,
      fxRateToMarketCurrency: 16_000,
    });
    expect(withFx.find((r) => r.metricCode === "PE")?.value).toBeCloseTo(10.0, 2);
    expect(withFx.find((r) => r.metricCode === "PB")?.value).toBeCloseTo(2.0, 2);
  });

  it("supports extensibility: adding a new RatioDefinition computes automatically without modifying core engine", () => {
    const customRatio: RatioDefinition = {
      code: "CUSTOM_CASH_TO_DEBT",
      labelId: "Kas terhadap Total Utang",
      labelEn: "Cash to Total Debt",
      descriptionId: "Rasio kustom untuk uji ekstensibilitas registry.",
      sectionGroup: "balance_liquidity_leverage",
      legacyGroup: "liquidity",
      sourceStatements: ["BS"],
      formulaId: "Kas & Setara Kas / Total Utang",
      formulaEn: "Cash & Equivalents / Total Debt",
      valueFormat: "percent",
      archetypeScope: "all",
      isHigherBetter: true,
      evaluate: (ctx) => {
        const cash = ctx.current.CASH_AND_EQUIV ?? null;
        const debt = ctx.current.TOTAL_DEBT ?? null;
        if (cash === null || debt === null) {
          return { value: null, status: "unavailable_missing_input", balanceBasis: "ending_balance", inputs: { CASH_AND_EQUIV: cash, TOTAL_DEBT: debt } };
        }
        if (debt <= 0) {
          return { value: null, status: "unavailable_zero_denom", balanceBasis: "ending_balance", inputs: { CASH_AND_EQUIV: cash, TOTAL_DEBT: debt } };
        }
        return {
          value: Number(((cash / debt) * 100).toFixed(2)),
          status: "available",
          balanceBasis: "ending_balance",
          inputs: { CASH_AND_EQUIV: cash, TOTAL_DEBT: debt },
        };
      },
    };

    const evaluated = evaluateRatioDefinitions([...RATIO_REGISTRY, customRatio], {
      archetype: "non_financial",
      current: { CASH_AND_EQUIV: 150, TOTAL_DEBT: 300 },
      currentPeriod: Q3_2026,
    });

    const hit = evaluated.find((r) => r.metricCode === "CUSTOM_CASH_TO_DEBT");
    expect(hit).toBeDefined();
    expect(hit?.status).toBe("available");
    expect(hit?.value).toBe(50);
    expect(formatRatioDisplayValue(hit!.value, hit!.valueFormat, hit!.status)).toBe("50.0%");
  });

  it("automatically recomputes dependent multi-period ratios when raw LK values are updated", () => {
    const periodsDesc = [Q3_2026, Q2_2026, Q3_2025];
    const metricsBefore = new Map<string, Record<string, number | null>>([
      ["p_2026_q3", { REV_TOTAL: 500, NET_INCOME_PARENT: 100, EQUITY_PARENT: 500 }],
      ["p_2026_q2", { REV_TOTAL: 450, NET_INCOME_PARENT: 90, EQUITY_PARENT: 500 }],
      ["p_2025_q3", { REV_TOTAL: 400, NET_INCOME_PARENT: 80, EQUITY_PARENT: 400 }],
    ]);
    const marketData: MarketDataContext = {
      marketCapBase: 1_000,
      closePrice: 100,
      sharesOutstanding: 10,
      marketCurrencyCode: "IDR",
    };

    const matrixBefore = computeMultiPeriodRatioMatrix({
      archetype: "non_financial",
      periodsDesc,
      metricsByPeriod: metricsBefore,
      latestMarketData: marketData,
      fxRateToMarketCurrency: 1,
    });

    const revGrowthBefore = matrixBefore.find((r) => r.code === "REV_GROWTH")!;
    const roeBefore = matrixBefore.find((r) => r.code === "ROE")!;
    const peBefore = matrixBefore.find((r) => r.code === "PE")!;

    expect(revGrowthBefore.valuesByPeriod["p_2026_q3"]).toBeCloseTo(25.0, 2);
    expect(roeBefore.valuesByPeriod["p_2026_q3"]).toBeCloseTo(20.0, 2); // 100 / avg(500, 500)
    // Spot market cap only attaches to latest column (Q3 2026), never historical Q2 2026!
    expect(peBefore.valuesByPeriod["p_2026_q3"]).toBeCloseTo(10.0, 2);
    expect(peBefore.valuesByPeriod["p_2026_q2"]).toBeNull();

    // Now update raw LK data for prior periods (Q2 2026 equity & Q3 2025 revenue) -> dependent Q3 2026 ratios auto-update!
    const metricsAfter = new Map<string, Record<string, number | null>>([
      ["p_2026_q3", { REV_TOTAL: 500, NET_INCOME_PARENT: 100, EQUITY_PARENT: 500 }],
      ["p_2026_q2", { REV_TOTAL: 450, NET_INCOME_PARENT: 90, EQUITY_PARENT: 300 }], // avg equity changes from 500 -> 400!
      ["p_2025_q3", { REV_TOTAL: 250, NET_INCOME_PARENT: 80, EQUITY_PARENT: 400 }], // YoY rev changes from 400 -> 250!
    ]);

    const matrixAfter = computeMultiPeriodRatioMatrix({
      archetype: "non_financial",
      periodsDesc,
      metricsByPeriod: metricsAfter,
      latestMarketData: marketData,
      fxRateToMarketCurrency: 1,
    });

    expect(matrixAfter.find((r) => r.code === "REV_GROWTH")!.valuesByPeriod["p_2026_q3"]).toBeCloseTo(100.0, 2);
    expect(matrixAfter.find((r) => r.code === "ROE")!.valuesByPeriod["p_2026_q3"]).toBeCloseTo(25.0, 2);
  });
});
