import { describe, expect, it } from "vitest";
import {
  computeCommonSizePct,
  computeFinancialRatiosForPeriod,
  computeGrowthPct,
  computeTtmFromQuarters,
  deriveStandaloneFromYtd,
  formatAccountingValue,
} from "@/lib/financial-engine";
import {
  buildFinancialTemplateCsv,
  parseAndStageFinancialReport,
} from "@/lib/financial-import-parser";

describe("financial-engine & financial-import-parser", () => {
  it("formats accounting numbers with parentheses for negatives and distinct em-dash for null", () => {
    expect(formatAccountingValue(-49_773_000_000_000, { scale: "B" })).toBe("(49,773) B");
    expect(formatAccountingValue(53_752_000_000_000, { scale: "B" })).toBe("53,752 B");
    expect(formatAccountingValue(0, { scale: "B" })).toBe("0 B");
    expect(formatAccountingValue(null, { scale: "B" })).toBe("—");
  });

  it("computes TTM strictly from 4 consecutive standalone quarters and rejects gaps/incomplete history", () => {
    const flowSet = new Set(["REV_TOTAL", "NET_INCOME"]);
    const ok = computeTtmFromQuarters(
      [
        { periodId: "4", label: "Q3 2026", fiscalYear: 2026, fiscalQuarter: 3, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-09-30", metrics: { REV_TOTAL: 100, TOTAL_ASSETS: 500 } },
        { periodId: "3", label: "Q2 2026", fiscalYear: 2026, fiscalQuarter: 2, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-06-30", metrics: { REV_TOTAL: 110, TOTAL_ASSETS: 490 } },
        { periodId: "2", label: "Q1 2026", fiscalYear: 2026, fiscalQuarter: 1, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-03-31", metrics: { REV_TOTAL: 90, TOTAL_ASSETS: 480 } },
        { periodId: "1", label: "Q4 2025", fiscalYear: 2025, fiscalQuarter: 4, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2025-12-31", metrics: { REV_TOTAL: 100, TOTAL_ASSETS: 470 } },
      ],
      flowSet
    );
    expect(ok.available).toBe(true);
    expect(ok.metrics.REV_TOTAL).toBe(400);
    expect(ok.metrics.TOTAL_ASSETS).toBe(500);

    const gapped = computeTtmFromQuarters(
      [
        { periodId: "4", label: "Q3 2026", fiscalYear: 2026, fiscalQuarter: 3, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-09-30", metrics: { REV_TOTAL: 100 } },
        { periodId: "2", label: "Q1 2026", fiscalYear: 2026, fiscalQuarter: 1, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2026-03-31", metrics: { REV_TOTAL: 90 } },
        { periodId: "1", label: "Q4 2025", fiscalYear: 2025, fiscalQuarter: 4, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2025-12-31", metrics: { REV_TOTAL: 100 } },
        { periodId: "0", label: "Q3 2025", fiscalYear: 2025, fiscalQuarter: 3, reportingFrequency: "quarterly", periodBasis: "standalone", periodEnd: "2025-09-30", metrics: { REV_TOTAL: 95 } },
      ],
      flowSet
    );
    expect(gapped.available).toBe(false);
    expect(gapped.reason).toContain("tidak berurutan");
  });

  it("derives standalone quarter flow from consecutive YTD filings without touching balance sheet positions", () => {
    const flowSet = new Set(["REV_TOTAL", "NET_INCOME"]);
    const derived = deriveStandaloneFromYtd(
      { REV_TOTAL: 300, NET_INCOME: 45, TOTAL_ASSETS: 900 },
      { REV_TOTAL: 190, NET_INCOME: 28, TOTAL_ASSETS: 860 },
      flowSet
    );
    expect(derived.REV_TOTAL).toBe(110);
    expect(derived.NET_INCOME).toBe(17);
    expect(derived.TOTAL_ASSETS).toBe(900);
  });

  it("computes Non-Financial & Banking ratios with DuPont and strict archetype suppression", () => {
    const bankRes = computeFinancialRatiosForPeriod({
      archetype: "bank",
      current: {
        BANK_NII: 82_450,
        BANK_NON_INT_INCOME: 25_840,
        BANK_OPEX: -37_210,
        NET_INCOME: 54_830,
        BANK_GROSS_LOANS: 921_500,
        BANK_DEPOSITS: 1_175_200,
        BANK_CASA: 940_160,
        BANK_EARNING_ASSETS: 1_421_550,
        TOTAL_ASSETS: 1_458_000,
        TOTAL_EQUITY: 262_400,
      },
      previous: {
        BANK_EARNING_ASSETS: 1_360_000,
        TOTAL_ASSETS: 1_408_100,
        TOTAL_EQUITY: 242_500,
      },
    });
    const gm = bankRes.ratios.find((r) => r.metricCode === "GROSS_MARGIN");
    const der = bankRes.ratios.find((r) => r.metricCode === "DER");
    const ldr = bankRes.ratios.find((r) => r.metricCode === "BANK_LDR");
    expect(gm?.status).toBe("suppressed");
    expect(der?.status).toBe("suppressed");
    expect(ldr?.value).toBeCloseTo(78.41, 1);
    expect(bankRes.dupont.available).toBe(true);
    expect(bankRes.dupont.roe).toBeGreaterThan(20);
  });

  it("handles zero/negative growth bases and validates Balance Sheet equations during CSV staging", async () => {
    expect(computeGrowthPct(100, 0).status).toBe("unavailable_zero_denom");
    expect(computeGrowthPct(100, -50).status).toBe("unavailable_zero_denom");
    expect(computeCommonSizePct(4000, 50000).value).toBe(8);

    const csv = buildFinancialTemplateCsv("non_financial");
    const staged = await parseAndStageFinancialReport({
      filename: "ASII_Q3_2026.csv",
      content: csv,
      archetype: "non_financial",
      sourceUnitScale: "IDR_BN",
    });
    expect(staged.summary.errorCount).toBe(0);
    expect(staged.summary.mappedRows).toBeGreaterThanOrEqual(20);

    const brokenBs = [
      "statement_type,account_label,value",
      "BS,Total Aset,1000",
      "BS,Total Liabilitas,400",
      "BS,Total Ekuitas,500",
    ].join("\n");
    const badStage = await parseAndStageFinancialReport({
      filename: "broken.csv",
      content: brokenBs,
      archetype: "non_financial",
      sourceUnitScale: "IDR_BN",
    });
    expect(badStage.summary.errorCount).toBe(1);
    expect(badStage.issues[0].code).toBe("BS_IMBALANCE");
  });
});
