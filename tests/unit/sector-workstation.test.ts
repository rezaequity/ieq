import { describe, expect, it } from "vitest";
import {
  buildCompareIssuersUrl,
  computeMedian,
  computeSectorFundamentalSummaries,
  DEFAULT_ISSUER_FILTERS,
  filterAndSortIssuers,
  formatRatioMetricValue,
  normalizeWorkstationTab,
  toggleBoundedSelection,
  type WorkstationIssuerItem,
} from "@/lib/sector-workstation";

const SAMPLE_ISSUERS: WorkstationIssuerItem[] = [
  {
    companyId: "c1",
    primaryTicker: "BBCA",
    officialName: "Bank Central Asia Tbk",
    logoUrl: null,
    sectorCode: "40",
    industryGroupCode: "4010",
    industryCode: "401010",
    industryName: "Banks",
    subIndustryCode: "40101010",
    subIndustryName: "Diversified Banks",
    accountingArchetype: "bank",
    classificationStatus: "provisional",
    confidenceLevel: "medium",
    hasFinancials: true,
    latestPeriodLabel: "FY2025",
    revenueIdrBn: 110000,
    netIncomeIdrBn: 54000,
    roePct: 21.5,
    derX: null,
    ebitdaMarginPct: null,
    dataCompletenessPct: 92,
  },
  {
    companyId: "c2",
    primaryTicker: "BMRI",
    officialName: "Bank Mandiri (Persero) Tbk",
    logoUrl: null,
    sectorCode: "40",
    industryGroupCode: "4010",
    industryCode: "401010",
    industryName: "Banks",
    subIndustryCode: "40101010",
    subIndustryName: "Diversified Banks",
    accountingArchetype: "bank",
    classificationStatus: "provisional",
    confidenceLevel: "medium",
    hasFinancials: false,
    latestPeriodLabel: null,
    revenueIdrBn: null,
    netIncomeIdrBn: null,
    roePct: null,
    derX: null,
    ebitdaMarginPct: null,
    dataCompletenessPct: 55,
  },
  {
    companyId: "c3",
    primaryTicker: "ADMF",
    officialName: "Adira Dinamika Multi Finance Tbk",
    logoUrl: null,
    sectorCode: "40",
    industryGroupCode: "4020",
    industryCode: "402020",
    industryName: "Consumer Finance",
    subIndustryCode: "40202010",
    subIndustryName: "Consumer Finance",
    accountingArchetype: "bank",
    classificationStatus: "provisional",
    confidenceLevel: "low",
    hasFinancials: false,
    latestPeriodLabel: null,
    revenueIdrBn: null,
    netIncomeIdrBn: null,
    roePct: null,
    derX: null,
    ebitdaMarginPct: null,
    dataCompletenessPct: 40,
  },
];

describe("sector-workstation logic and data integrity", () => {
  it("computes median safely ignoring null/NaN and handling negative values", () => {
    expect(computeMedian([null, undefined, Number.NaN])).toBeNull();
    expect(computeMedian([-0.05, 0.12, 0.2])).toBeCloseTo(0.12, 5);
    expect(computeMedian([0.1, 0.2, 0.3, 0.4])).toBeCloseTo(0.25, 5);
    expect(formatRatioMetricValue(null, "percent")).toBe("N/A");
    expect(formatRatioMetricValue(0.185, "percent")).toBe("18.5%");
    expect(formatRatioMetricValue(1.42, "ratio")).toBe("1.42x");
  });

  it("suppresses DER and EV_EBITDA for Financials (40) and includes banking KPIs", () => {
    const finSummary = computeSectorFundamentalSummaries({
      sectorCode: "40",
      totalIssuers: 89,
      periodLabel: "FY2025",
      valuesByMetric: {
        ROE: [0.18, 0.22],
        DER: [5.5, 6.2],
        EV_EBITDA: [12.1],
        BANK_NIM: [0.055, 0.061],
      },
    });

    const der = finSummary.find((r) => r.metricCode === "DER");
    const ev = finSummary.find((r) => r.metricCode === "EV_EBITDA");
    const roe = finSummary.find((r) => r.metricCode === "ROE");
    const nim = finSummary.find((r) => r.metricCode === "BANK_NIM");

    expect(der?.suppressed).toBe(true);
    expect(der?.median).toBeNull();
    expect(ev?.suppressed).toBe(true);
    expect(roe?.suppressed).toBe(false);
    expect(roe?.median).toBeCloseTo(0.2, 5);
    expect(roe?.validCount).toBe(2);
    expect(nim?.suppressed).toBe(false);
    expect(nim?.median).toBeCloseTo(0.058, 5);

    // Non-financial sector must keep DER and exclude BANK_NIM
    const energySummary = computeSectorFundamentalSummaries({
      sectorCode: "10",
      totalIssuers: 30,
      periodLabel: null,
      valuesByMetric: { DER: [0.45, 0.85] },
    });
    expect(energySummary.find((r) => r.metricCode === "DER")?.suppressed).toBe(false);
    expect(energySummary.find((r) => r.metricCode === "DER")?.median).toBeCloseTo(0.65, 5);
    expect(energySummary.find((r) => r.metricCode === "BANK_NIM")).toBeUndefined();
  });

  it("filters and sorts issuers accurately including LK availability and cross-industry filters", () => {
    expect(
      filterAndSortIssuers(SAMPLE_ISSUERS, { ...DEFAULT_ISSUER_FILTERS, q: "bca" })
    ).toHaveLength(1);
    expect(
      filterAndSortIssuers(SAMPLE_ISSUERS, { ...DEFAULT_ISSUER_FILTERS, hasFinancials: "yes" })
    ).toHaveLength(1);
    expect(
      filterAndSortIssuers(SAMPLE_ISSUERS, {
        ...DEFAULT_ISSUER_FILTERS,
        industryCode: "402020",
      }).map((i) => i.primaryTicker)
    ).toEqual(["ADMF"]);
    expect(
      filterAndSortIssuers(SAMPLE_ISSUERS, {
        ...DEFAULT_ISSUER_FILTERS,
        q: "ZZZZ_NONEXISTENT",
      })
    ).toHaveLength(0);
  });

  it("enforces 2-4 bounded selection cap, compare URL builder, and tab normalization", () => {
    const s1 = toggleBoundedSelection(["A", "B", "C", "D"], "E", 4);
    expect(s1.limitReached).toBe(true);
    expect(s1.next).toEqual(["A", "B", "C", "D"]);

    const s2 = toggleBoundedSelection(["A", "B", "C", "D"], "B", 4);
    expect(s2.limitReached).toBe(false);
    expect(s2.next).toEqual(["A", "C", "D"]);

    expect(buildCompareIssuersUrl(["bbca", "bmri", "bbca"], "40")).toBe(
      "/compare?tickers=BBCA%2CBMRI&sector=40"
    );
    expect(normalizeWorkstationTab("industri")).toBe("industri");
    expect(normalizeWorkstationTab("unknown")).toBe("ringkasan");
  });
});
