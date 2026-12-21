import { describe, expect, it } from "vitest";
import {
  type PillarDefinition,
  SCORING_FORMULA_VERSION,
  ScoringValidationError,
  linearPercentile,
  runScoringEngine,
  validateNonOverlappingPillars,
} from "@/lib/scoring-engine";

const GOLDEN_PILLARS: PillarDefinition[] = [
  { pillarCode: "business_quality", weightPct: 12, metrics: ["ROIC", "GROSS_MARGIN"] },
  { pillarCode: "growth", weightPct: 14, metrics: ["REV_GROWTH", "EBITDA_GROWTH", "NI_GROWTH"] },
  { pillarCode: "profitability", weightPct: 14, metrics: ["ROE", "EBITDA_MARGIN", "NET_MARGIN"] },
  { pillarCode: "financial_strength", weightPct: 12, metrics: ["DER", "NET_DEBT_EBITDA"] },
  { pillarCode: "cash_flow_quality", weightPct: 10, metrics: ["FCF_CONVERSION", "FCF_YIELD"] },
  { pillarCode: "valuation", weightPct: 16, metrics: ["EV_EBITDA", "PE", "PB"] },
  { pillarCode: "industry_positioning", weightPct: 8, metrics: ["PEER_REL_MARGIN_SPREAD", "SEGMENT_SCALE_RANK"] },
  { pillarCode: "catalysts", weightPct: 6, metrics: ["CATALYST_SCORE", "EARNINGS_MOMENTUM"] },
  { pillarCode: "risk_assessment", weightPct: 8, metrics: ["DATA_QUALITY_SCORE", "CLASSIFICATION_CONFIDENCE_SCORE"] },
];

const GOLDEN_DIRECTIONS: Record<string, number> = {
  ROIC: 1,
  GROSS_MARGIN: 1,
  REV_GROWTH: 1,
  EBITDA_GROWTH: 1,
  NI_GROWTH: 1,
  ROE: 1,
  EBITDA_MARGIN: 1,
  NET_MARGIN: 1,
  DER: 0,
  NET_DEBT_EBITDA: 0,
  FCF_CONVERSION: 1,
  FCF_YIELD: 1,
  EV_EBITDA: 0,
  PE: 0,
  PB: 0,
  PEER_REL_MARGIN_SPREAD: 1,
  SEGMENT_SCALE_RANK: 1,
  CATALYST_SCORE: 1,
  EARNINGS_MOMENTUM: 1,
  DATA_QUALITY_SCORE: 1,
  CLASSIFICATION_CONFIDENCE_SCORE: 1,
};

describe("Phase 6 Scoring Engine (Python-TypeScript Golden Parity)", () => {
  it("enforces strict non-overlapping pillar metrics and 100% weight sum", () => {
    expect(() =>
      validateNonOverlappingPillars([
        { pillarCode: "growth", weightPct: 50, metrics: ["ROE"] },
        { pillarCode: "profitability", weightPct: 50, metrics: ["ROE"] },
      ])
    ).toThrow(ScoringValidationError);

    expect(() =>
      validateNonOverlappingPillars([
        { pillarCode: "growth", weightPct: 40, metrics: ["REV_GROWTH"] },
        { pillarCode: "valuation", weightPct: 40, metrics: ["PE"] },
      ])
    ).toThrow(ScoringValidationError);
  });

  it("enforces Cohort Isolation and strict NULL market_cap filtering", () => {
    const res = runScoringEngine({
      candidates: [
        {
          companyId: "c1",
          primaryTicker: "AAA1",
          officialName: "Top Co",
          sectorCode: "20",
          sectorName: "Industrials",
          accountingArchetype: "non_financial",
          classificationStatus: "verified",
          confidenceLevel: "high",
          marketCapIdrBn: 50000,
          metrics: { ROIC: 0.25, GROSS_MARGIN: 0.45, REV_GROWTH: 0.2, EBITDA_GROWTH: 0.22, ROE: 0.25, EBITDA_MARGIN: 0.35, NET_MARGIN: 0.18, DER: 0.2, NET_DEBT_EBITDA: 0.3, FCF_CONVERSION: 0.9, FCF_YIELD: 0.1, EV_EBITDA: 6, PE: 10, PB: 1.5, DATA_QUALITY_SCORE: 95, CLASSIFICATION_CONFIDENCE_SCORE: 100 },
        },
        {
          companyId: "c2",
          primaryTicker: "BBB2",
          officialName: "Mid Co",
          sectorCode: "20",
          sectorName: "Industrials",
          accountingArchetype: "non_financial",
          classificationStatus: "verified",
          confidenceLevel: "medium",
          marketCapIdrBn: 20000,
          metrics: { ROIC: 0.15, GROSS_MARGIN: 0.3, REV_GROWTH: 0.1, EBITDA_GROWTH: 0.11, ROE: 0.15, EBITDA_MARGIN: 0.22, NET_MARGIN: 0.11, DER: 0.6, NET_DEBT_EBITDA: 1.2, FCF_CONVERSION: 0.7, FCF_YIELD: 0.06, EV_EBITDA: 9, PE: 15, PB: 2.2, DATA_QUALITY_SCORE: 80, CLASSIFICATION_CONFIDENCE_SCORE: 75 },
        },
        {
          companyId: "c3",
          primaryTicker: "CCC3",
          officialName: "Low Co",
          sectorCode: "20",
          sectorName: "Industrials",
          accountingArchetype: "non_financial",
          classificationStatus: "provisional",
          confidenceLevel: "low",
          marketCapIdrBn: 15000,
          metrics: { ROIC: 0.05, GROSS_MARGIN: 0.15, REV_GROWTH: 0.02, EBITDA_GROWTH: 0.01, ROE: 0.05, EBITDA_MARGIN: 0.1, NET_MARGIN: 0.04, DER: 1.5, NET_DEBT_EBITDA: 3.0, FCF_CONVERSION: 0.4, FCF_YIELD: 0.02, EV_EBITDA: 14, PE: 25, PB: 3.5, DATA_QUALITY_SCORE: 65, CLASSIFICATION_CONFIDENCE_SCORE: 45 },
        },
        {
          companyId: "c_sparse",
          primaryTicker: "SPRS",
          officialName: "Sparse Outlier",
          sectorCode: "20",
          sectorName: "Industrials",
          accountingArchetype: "non_financial",
          classificationStatus: "provisional",
          confidenceLevel: "low",
          marketCapIdrBn: 18000,
          metrics: { ROIC: 9.99, DATA_QUALITY_SCORE: 20 },
        },
        {
          companyId: "c_null",
          primaryTicker: "NMCP",
          officialName: "Null Mcap Co",
          sectorCode: "20",
          sectorName: "Industrials",
          accountingArchetype: "non_financial",
          classificationStatus: "verified",
          confidenceLevel: "high",
          marketCapIdrBn: null,
          metrics: { ROIC: 0.3, ROE: 0.3, EBITDA_MARGIN: 0.4, EV_EBITDA: 5, PE: 8 },
        },
      ],
      pillars: GOLDEN_PILLARS,
      metricDirections: GOLDEN_DIRECTIONS,
      filters: { minMarketCapIdrBn: 10000 },
      minCompletenessPct: 60,
      lens: "best_overall",
    });

    expect(res.formulaVersion).toBe(SCORING_FORMULA_VERSION);
    expect(res.filteredOutCount).toBe(1);
    expect(res.eligibleCount).toBe(3);
    expect(res.ineligibleCount).toBe(1);
    expect(res.ineligible[0].primaryTicker).toBe("SPRS");
    expect(res.winsorizationActive).toBe(false);

    const aaa1 = res.eligible[0];
    expect(aaa1.primaryTicker).toBe("AAA1");
    expect(aaa1.metricContributions.find((m) => m.metricCode === "ROIC")?.normalizedScore).toBeCloseTo(100, 4);
    expect(aaa1.metricContributions.find((m) => m.metricCode === "EV_EBITDA")?.normalizedScore).toBeCloseTo(100, 4);
  });

  it("matches Python P5-P95 linear winsorization golden vector at n >= 10", () => {
    const vals = [...Array.from({ length: 9 }, (_, i) => (i + 1) * 0.03), 5.0];
    expect(linearPercentile(vals, 0.95)).toBeCloseTo(2.8715, 4);

    const candidates = Array.from({ length: 10 }, (_, idx) => {
      const i = idx + 1;
      return {
        companyId: `w${i}`,
        primaryTicker: `W${String(i).padStart(3, "0")}`,
        officialName: `Issuer ${i}`,
        sectorCode: "10",
        sectorName: "Energy",
        accountingArchetype: "non_financial",
        classificationStatus: "verified",
        confidenceLevel: "high",
        marketCapIdrBn: 20000,
        metrics: {
          ROIC: i === 10 ? 5.0 : i * 0.03,
          GROSS_MARGIN: 0.2 + i * 0.02,
          REV_GROWTH: 0.05 + i * 0.01,
          EBITDA_GROWTH: 0.05 + i * 0.01,
          NI_GROWTH: 0.04 + i * 0.01,
          ROE: 0.1 + i * 0.015,
          EBITDA_MARGIN: 0.2 + i * 0.015,
          NET_MARGIN: 0.1 + i * 0.01,
          DER: 1.2 - i * 0.08,
          NET_DEBT_EBITDA: 2.5 - i * 0.2,
          FCF_CONVERSION: 0.5 + i * 0.04,
          FCF_YIELD: 0.02 + i * 0.01,
          EV_EBITDA: 12 - i * 0.6,
          PE: 18 - i * 0.8,
          PB: 3.0 - i * 0.15,
          DATA_QUALITY_SCORE: 70 + i * 2,
          CLASSIFICATION_CONFIDENCE_SCORE: 70 + i * 2,
        },
      };
    });

    const res = runScoringEngine({
      candidates,
      pillars: GOLDEN_PILLARS,
      metricDirections: GOLDEN_DIRECTIONS,
      minCompletenessPct: 60,
      lens: "best_overall",
    });

    expect(res.winsorizationActive).toBe(true);
    expect(res.eligibleCount).toBe(10);
    expect(res.eligible[0].primaryTicker).toBe("W010");
    expect(res.eligible[0].overallScore).toBeCloseTo(100, 2);
  });
});
