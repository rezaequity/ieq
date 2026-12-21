import { describe, expect, it } from "vitest";
import { getArchetypeMetricPolicy, isMetricSuppressedForArchetype } from "@/lib/archetypes";
import { companyFinancialsQuerySchema } from "@/validations/financials";

describe("Accounting Archetype Metric Gating", () => {
  it("suppresses EV/EBITDA, Net Debt, DER, ROIC, and FCF for banks", () => {
    expect(isMetricSuppressedForArchetype("bank", "EV_EBITDA")).toBe(true);
    expect(isMetricSuppressedForArchetype("bank", "NET_DEBT_EBITDA")).toBe(true);
    expect(isMetricSuppressedForArchetype("bank", "FCF_YIELD")).toBe(true);
    expect(isMetricSuppressedForArchetype("bank", "ROIC")).toBe(true);

    expect(isMetricSuppressedForArchetype("bank", "ROE")).toBe(false);
    expect(isMetricSuppressedForArchetype("bank", "PB")).toBe(false);
    expect(isMetricSuppressedForArchetype("bank", "BANK_NIM")).toBe(false);
  });

  it("keeps EV/EBITDA and FCF active for mining_energy and non_financial", () => {
    expect(isMetricSuppressedForArchetype("mining_energy", "EV_EBITDA")).toBe(false);
    expect(isMetricSuppressedForArchetype("non_financial", "ROIC")).toBe(false);
    const mining = getArchetypeMetricPolicy("mining_energy");
    expect(mining.recommendedValuationMethods).toContain("EV_EBITDA");
    expect(mining.recommendedValuationMethods).toContain("NAV");
  });
});

describe("Financials API Zod Validator", () => {
  it("accepts valid frequencies and currencies and rejects invalid ones", () => {
    expect(companyFinancialsQuerySchema.safeParse({ frequency: "ttm", currency: "IDR" }).success).toBe(true);
    expect(companyFinancialsQuerySchema.safeParse({ frequency: "monthly" }).success).toBe(false);
    expect(companyFinancialsQuerySchema.safeParse({ currency: "EUR" }).success).toBe(false);
  });
});
