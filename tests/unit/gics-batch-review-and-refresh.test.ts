import { describe, expect, it } from "vitest";
import { evaluateGicsBatchReview } from "@/lib/gics-batch-review";
import {
  buildPriorityMacroDriversCsvTemplate,
  PRIORITY_MACRO_DRIVER_TEMPLATES,
} from "@/lib/driver-import-parser";
import {
  evaluateRefreshFreshness,
  resolveProvidersForCadence,
  SCHEDULED_REFRESH_SPECS,
} from "@/lib/scheduled-refresh";

describe("GICS batch review governance, Priority 8 macro templates, and scheduled refresh", () => {
  it("blocks verifying companies without mapped sub-industry and requires source reference", () => {
    const badRef = evaluateGicsBatchReview({
      candidates: [
        {
          companyId: "c1",
          primaryTicker: "BBCA",
          officialName: "Bank Central Asia",
          subIndustryCode: "40101010",
          classificationStatus: "provisional",
        },
      ],
      decision: "verified",
      confidenceLevel: "high",
      sourceReference: "IDX",
    });
    expect(badRef.ok).toBe(false);

    const mixed = evaluateGicsBatchReview({
      candidates: [
        {
          companyId: "c1",
          primaryTicker: "BBCA",
          officialName: "Bank Central Asia",
          subIndustryCode: "40101010",
          classificationStatus: "provisional",
        },
        {
          companyId: "c2",
          primaryTicker: "PEND",
          officialName: "Pending Issuer",
          subIndustryCode: null,
          classificationStatus: "pending",
        },
      ],
      decision: "verified",
      confidenceLevel: "high",
      sourceReference: "IDX Annual Report 2025 + MSCI GICS",
    });

    expect(mixed.ok).toBe(true);
    expect(mixed.evaluation?.eligible).toHaveLength(1);
    expect(mixed.evaluation?.eligible[0].primaryTicker).toBe("BBCA");
    expect(mixed.evaluation?.eligible[0].nextStatus).toBe("verified");
    expect(mixed.evaluation?.skipped).toHaveLength(1);
    expect(mixed.evaluation?.skipped[0].primaryTicker).toBe("PEND");
  });

  it("preserves provisional status when confidence is low even if verified is requested", () => {
    const lowConf = evaluateGicsBatchReview({
      candidates: [
        {
          companyId: "c1",
          primaryTicker: "ABCD",
          officialName: "Test Corp",
          subIndustryCode: "20105010",
          classificationStatus: "provisional",
        },
      ],
      decision: "verified",
      confidenceLevel: "low",
      sourceReference: "IDX Company Profile 2026",
    });
    expect(lowConf.ok).toBe(true);
    expect(lowConf.evaluation?.eligible[0].nextStatus).toBe("provisional");
  });

  it("includes all 8 required priority macro drivers in structured CSV template", () => {
    expect(PRIORITY_MACRO_DRIVER_TEMPLATES).toHaveLength(8);
    const csv = buildPriorityMacroDriversCsvTemplate();
    for (const code of [
      "ID_BANK_COFOF",
      "ID_BANK_LDR",
      "ID_BANK_NPL_RATIO",
      "ID_BANK_CREDIT_GROWTH",
      "ID_SBN_10Y_YIELD",
      "ID_CPI_INFLATION",
      "ID_CONSUMER_CONFIDENCE",
      "ID_REAL_RETAIL_SALES_GROWTH",
    ]) {
      expect(csv).toContain(code);
    }
  });

  it("maps daily, monthly, and annual scheduled refresh cadences and evaluates staleness", () => {
    expect(SCHEDULED_REFRESH_SPECS).toHaveLength(3);
    expect(resolveProvidersForCadence("daily")).toEqual(["frankfurter_fx"]);
    expect(resolveProvidersForCadence("monthly")).toEqual(["worldbank_commodities"]);
    expect(resolveProvidersForCadence("annual")).toEqual(["worldbank_macro"]);

    expect(evaluateRefreshFreshness("2026-10-29", 4, "2026-10-30")).toEqual({
      status: "fresh",
      ageDays: 1,
    });
    expect(evaluateRefreshFreshness("2026-08-01", 45, "2026-10-30")).toEqual({
      status: "stale",
      ageDays: 90,
    });
    expect(evaluateRefreshFreshness(null, 45, "2026-10-30")).toEqual({
      status: "missing",
      ageDays: null,
    });
  });
});
