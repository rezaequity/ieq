import { describe, expect, it } from "vitest";
import {
  buildUnifiedFinancialPeriods,
  type RawReportedPeriodInput,
} from "@/lib/financial-periods-engine";
import { computeMultiPeriodRatioMatrix } from "@/lib/financial-engine";
import {
  evaluateRatioRegistry,
  formatRatioDisplayValue,
  type MarketDataContext,
  type PeriodMetaContext,
} from "@/lib/ratio-registry";

function makePeriod(
  overrides: Partial<RawReportedPeriodInput> & {
    id: string;
    fiscalYear: number;
    fiscalQuarter: number | null;
    reportingFrequency: "quarterly" | "annual" | "ytd" | "ttm";
    periodBasis: "standalone" | "annual" | "ytd" | "ttm";
    periodEnd: string;
    metrics: Record<string, number | null>;
  }
): RawReportedPeriodInput {
  return {
    label: overrides.fiscalQuarter
      ? `Q${overrides.fiscalQuarter} ${overrides.fiscalYear}`
      : `FY ${overrides.fiscalYear}`,
    currencyCode: "IDR",
    unitScale: "IDR_FULL",
    isAudited: 0,
    isRestated: 0,
    versionNo: 1,
    versionType: "initial",
    qualityStatus: "complete",
    sourceName: "IDX Filing",
    ...overrides,
  };
}

describe("financial-periods-engine: YTD conversion, Derived 4Q FY, Rolling TTM & Canonical Priority", () => {
  it("converts cumulative YTD (3M/6M/9M/12M) into standalone Q1-Q4 without differencing BS or EPS", () => {
    const reported: RawReportedPeriodInput[] = [
      makePeriod({
        id: "ytd_2025_q1",
        fiscalYear: 2025,
        fiscalQuarter: 1,
        reportingFrequency: "ytd",
        periodBasis: "ytd",
        periodEnd: "2025-03-31",
        metrics: { REV_TOTAL: 100, NET_INCOME_PARENT: 20, TOTAL_EQUITY: 500, EPS_BASIC: 10 },
      }),
      makePeriod({
        id: "ytd_2025_q2",
        fiscalYear: 2025,
        fiscalQuarter: 2,
        reportingFrequency: "ytd",
        periodBasis: "ytd",
        periodEnd: "2025-06-30",
        metrics: { REV_TOTAL: 230, NET_INCOME_PARENT: 50, TOTAL_EQUITY: 520, EPS_BASIC: 25 },
      }),
      makePeriod({
        id: "ytd_2025_q3",
        fiscalYear: 2025,
        fiscalQuarter: 3,
        reportingFrequency: "ytd",
        periodBasis: "ytd",
        periodEnd: "2025-09-30",
        metrics: { REV_TOTAL: 380, NET_INCOME_PARENT: 85, TOTAL_EQUITY: 550, EPS_BASIC: 42 },
      }),
      makePeriod({
        id: "ytd_2025_q4",
        fiscalYear: 2025,
        fiscalQuarter: 4,
        reportingFrequency: "ytd",
        periodBasis: "ytd",
        periodEnd: "2025-12-31",
        metrics: { REV_TOTAL: 550, NET_INCOME_PARENT: 120, TOTAL_EQUITY: 600, EPS_BASIC: 60 },
      }),
    ];

    const res = buildUnifiedFinancialPeriods({ companyId: "co_test", reportedPeriods: reported });

    expect(res.quarterly.map((q) => q.label)).toEqual(["Q4 2025", "Q3 2025", "Q2 2025", "Q1 2025"]);
    const qMap = new Map(res.quarterly.map((q) => [q.label, q]));

    // Additive flows strictly differenced
    expect(qMap.get("Q1 2025")!.metrics.REV_TOTAL).toBe(100);
    expect(qMap.get("Q2 2025")!.metrics.REV_TOTAL).toBe(130);
    expect(qMap.get("Q3 2025")!.metrics.REV_TOTAL).toBe(150);
    expect(qMap.get("Q4 2025")!.metrics.REV_TOTAL).toBe(170);

    // Balance sheet stocks use ending position, NEVER differenced
    expect(qMap.get("Q2 2025")!.metrics.TOTAL_EQUITY).toBe(520);
    expect(qMap.get("Q4 2025")!.metrics.TOTAL_EQUITY).toBe(600);

    // Non-additive EPS_BASIC is NOT differenced for Q2-Q4
    expect(qMap.get("Q2 2025")!.metrics.EPS_BASIC).toBeNull();
    expect(qMap.get("Q4 2025")!.metrics.EPS_BASIC).toBeNull();

    // Annual Derived 4Q formed automatically from Q1-Q4
    expect(res.annual.length).toBe(1);
    expect(res.annual[0].label).toBe("FY 2025");
    expect(res.annual[0].origin).toBe("derived_4q");
    expect(res.annual[0].originBadge).toBe("Derived 4Q");
    expect(res.annual[0].metrics.REV_TOTAL).toBe(550);
    expect(res.annual[0].metrics.TOTAL_EQUITY).toBe(600);
    expect(res.annual[0].metrics.EPS_BASIC).toBeNull();
  });

  it("prioritizes Official Audited Annual over Derived 4Q without overwriting original filing", () => {
    const quarters: RawReportedPeriodInput[] = [1, 2, 3, 4].map((q) =>
      makePeriod({
        id: `q_2025_${q}`,
        fiscalYear: 2025,
        fiscalQuarter: q,
        reportingFrequency: "quarterly",
        periodBasis: "standalone",
        periodEnd: `2025-${String(q * 3).padStart(2, "0")}-30`,
        metrics: { REV_TOTAL: 100, NET_INCOME_PARENT: 25, TOTAL_EQUITY: 400 + q * 10 },
      })
    );
    const officialFy = makePeriod({
      id: "fy_2025_audited",
      fiscalYear: 2025,
      fiscalQuarter: null,
      reportingFrequency: "annual",
      periodBasis: "annual",
      periodEnd: "2025-12-31",
      isAudited: 1,
      metrics: { REV_TOTAL: 412, NET_INCOME_PARENT: 104, TOTAL_EQUITY: 455, EPS_BASIC: 52 },
    });

    const res = buildUnifiedFinancialPeriods({
      companyId: "co_test",
      reportedPeriods: [...quarters, officialFy],
    });

    expect(res.annual.length).toBe(1);
    expect(res.annual[0].id).toBe("fy_2025_audited");
    expect(res.annual[0].origin).toBe("reported");
    expect(res.annual[0].originBadge).toBe("Reported · Audited");
    // Official audited numbers take strict priority over 4Q sum (412 vs 400)
    expect(res.annual[0].metrics.REV_TOTAL).toBe(412);
    expect(res.annual[0].metrics.EPS_BASIC).toBe(52);
  });

  it("does not fabricate incomplete FY or gapped TTM, and picks canonical snapshot priority TTM -> FY -> Annualized", () => {
    // 5 consecutive quarters (Q3 2025 .. Q3 2026) -> 2 rolling TTMs (Q3 2026, Q2 2026), NO complete FY (2025 missing Q1-Q2, 2026 missing Q4)
    const fiveQ: RawReportedPeriodInput[] = [
      makePeriod({ id: "q1", fiscalYear: 2026, fiscalQuarter: 3, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-09-30", metrics: { REV_TOTAL: 140, NET_INCOME_PARENT: 28, TOTAL_EQUITY: 500 } }),
      makePeriod({ id: "q2", fiscalYear: 2026, fiscalQuarter: 2, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-06-30", metrics: { REV_TOTAL: 130, NET_INCOME_PARENT: 26, TOTAL_EQUITY: 480 } }),
      makePeriod({ id: "q3", fiscalYear: 2026, fiscalQuarter: 1, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-03-31", metrics: { REV_TOTAL: 120, NET_INCOME_PARENT: 24, TOTAL_EQUITY: 460 } }),
      makePeriod({ id: "q4", fiscalYear: 2025, fiscalQuarter: 4, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2025-12-31", metrics: { REV_TOTAL: 110, NET_INCOME_PARENT: 22, TOTAL_EQUITY: 440 } }),
      makePeriod({ id: "q5", fiscalYear: 2025, fiscalQuarter: 3, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2025-09-30", metrics: { REV_TOTAL: 100, NET_INCOME_PARENT: 20, TOTAL_EQUITY: 420 } }),
    ];

    const resTtm = buildUnifiedFinancialPeriods({ companyId: "co_a", reportedPeriods: fiveQ });
    expect(resTtm.annual.length).toBe(0);
    expect(resTtm.ttm.length).toBe(2);
    expect(resTtm.ttm[0].label).toBe("TTM Q3 2026");
    expect(resTtm.ttm[0].metrics.REV_TOTAL).toBe(500); // 140+130+120+110
    expect(resTtm.ttm[0].metrics.TOTAL_EQUITY).toBe(500); // Ending BS of Q3 2026!
    expect(resTtm.canonicalSnapshot.basis).toBe("ttm");
    expect(resTtm.canonicalSnapshot.displayLabel).toBe("TTM Q3 2026");

    // Only 2 quarters (no TTM, no FY) -> canonical snapshot falls back to labeled Annualized
    const twoQ = fiveQ.slice(0, 2);
    const resAnn = buildUnifiedFinancialPeriods({ companyId: "co_b", reportedPeriods: twoQ });
    expect(resAnn.ttm.length).toBe(0);
    expect(resAnn.ttmStatus.available).toBe(false);
    expect(resAnn.canonicalSnapshot.basis).toBe("annualized");
    expect(resAnn.canonicalSnapshot.basisBadge).toBe("Annualized");
    expect(resAnn.canonicalSnapshot.recommendedFlowMode).toBe("annualized");
  });

  it("applies TTM / Annualized / Raw flow modes strictly to Flow/Stock & Stock/Flow ratios without distorting Flow/Flow or Stock/Stock", () => {
    const q3Period: PeriodMetaContext = {
      periodId: "q3_2026",
      label: "Q3 2026",
      reportingFrequency: "quarterly",
      periodBasis: "standalone",
      fiscalYear: 2026,
      fiscalQuarter: 3,
      currencyCode: "IDR",
      periodEnd: "2026-09-30",
    };
    const currMetrics = {
      REV_TOTAL: 100,
      GROSS_PROFIT: 40,
      EBITDA: 30,
      NET_INCOME_PARENT: 25,
      TOTAL_DEBT: 120,
      CASH_AND_EQUIV: 20,
      TOTAL_EQUITY: 500,
      EQUITY_PARENT: 500,
    };
    const ttmFlow = {
      REV_TOTAL: 440,
      EBITDA: 125,
      NET_INCOME_PARENT: 100,
    };
    const marketData: MarketDataContext = {
      marketCapBase: 1_000,
      closePrice: 100,
      sharesOutstanding: 10,
      marketCurrencyCode: "IDR",
    };

    // Mode 1: TTM with complete rolling 4Q flow -> ROE = 100/500 = 20%, P/E = 1000/100 = 10x
    const ttmMode = evaluateRatioRegistry({
      archetype: "non_financial",
      current: currMetrics,
      ttmFlow,
      currentPeriod: q3Period,
      flowMode: "ttm",
      marketData,
      fxRateToMarketCurrency: 1,
    });
    const mTtm = new Map(ttmMode.map((r) => [r.metricCode, r]));
    expect(mTtm.get("ROE")?.value).toBeCloseTo(20.0, 2);
    expect(mTtm.get("ROE")?.appliedFlowBasis).toBe("ttm");
    expect(mTtm.get("PE")?.value).toBeCloseTo(10.0, 2);
    expect(mTtm.get("GROSS_MARGIN")?.value).toBeCloseTo(40.0, 2); // Flow/Flow unaffected
    expect(mTtm.get("PB")?.value).toBeCloseTo(2.0, 2); // Stock/Stock unaffected

    // Mode 2: TTM WITHOUT rolling 4Q flow -> strictly N/A for Flow/Stock & Stock/Flow, while Flow/Flow & Stock/Stock remain valid!
    const ttmMissing = evaluateRatioRegistry({
      archetype: "non_financial",
      current: currMetrics,
      ttmFlow: null,
      currentPeriod: q3Period,
      flowMode: "ttm",
      marketData,
      fxRateToMarketCurrency: 1,
    });
    const mMiss = new Map(ttmMissing.map((r) => [r.metricCode, r]));
    expect(mMiss.get("ROE")?.status).toBe("unavailable_insufficient_periods");
    expect(formatRatioDisplayValue(mMiss.get("ROE")!.value, "percent", mMiss.get("ROE")!.status)).toBe("N/A");
    expect(mMiss.get("PE")?.status).toBe("unavailable_insufficient_periods");
    expect(mMiss.get("GROSS_MARGIN")?.value).toBeCloseTo(40.0, 2);
    expect(mMiss.get("DER")?.value).toBeCloseTo(0.24, 2);

    // Mode 3: Annualized on 3M standalone -> ONLY flow multiplied by 4 (NI = 25*4 = 100 -> ROE = 20%, P/E = 10x), BS & Market Cap untouched!
    const annMode = evaluateRatioRegistry({
      archetype: "non_financial",
      current: currMetrics,
      currentPeriod: q3Period,
      flowMode: "annualized",
      marketData,
      fxRateToMarketCurrency: 1,
    });
    const mAnn = new Map(annMode.map((r) => [r.metricCode, r]));
    expect(mAnn.get("ROE")?.value).toBeCloseTo(20.0, 2);
    expect(mAnn.get("ROE")?.appliedFlowBasis).toBe("annualized");
    expect(mAnn.get("ROE")?.annualizationFactor).toBe(4);
    expect(mAnn.get("PE")?.value).toBeCloseTo(10.0, 2);
    expect(mAnn.get("PB")?.value).toBeCloseTo(2.0, 2); // NOT multiplied by 4!
    expect(mAnn.get("GROSS_MARGIN")?.value).toBeCloseTo(40.0, 2);

    // Mode 4: Raw period -> single quarter NI=25 -> ROE = 5%, P/E = 40x
    const rawMode = evaluateRatioRegistry({
      archetype: "non_financial",
      current: currMetrics,
      currentPeriod: q3Period,
      flowMode: "raw",
      marketData,
      fxRateToMarketCurrency: 1,
    });
    const mRaw = new Map(rawMode.map((r) => [r.metricCode, r]));
    expect(mRaw.get("ROE")?.value).toBeCloseTo(5.0, 2);
    expect(mRaw.get("ROE")?.appliedFlowBasis).toBe("raw");
    expect(mRaw.get("PE")?.value).toBeCloseTo(40.0, 2);

    // Multi-period matrix consistency check with rollingTtmByPeriodId
    const matrix = computeMultiPeriodRatioMatrix({
      archetype: "non_financial",
      periodsDesc: [q3Period],
      metricsByPeriod: new Map([["q3_2026", currMetrics]]),
      rollingTtmByPeriodId: new Map([["q3_2026", { period: q3Period, metrics: ttmFlow }]]),
      flowMode: "ttm",
      latestMarketData: marketData,
      fxRateToMarketCurrency: 1,
    });
    expect(matrix.find((r) => r.code === "ROE")?.valuesByPeriod["q3_2026"]).toBeCloseTo(20.0, 2);
    expect(matrix.find((r) => r.code === "ROE")?.cellsByPeriod["q3_2026"].appliedFlowBasis).toBe("ttm");
  });
});
