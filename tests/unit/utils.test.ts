import { describe, expect, it } from "vitest";
import {
  archetypeLabel,
  classificationStatusLabel,
  formatNullableMultiple,
  formatNullableNumber,
  formatNullablePercent,
} from "@/lib/utils";
import { companyQuerySchema, searchQuerySchema } from "@/validations/universe";

describe("Institutional formatters (Zero vs Missing)", () => {
  it("renders em-dash for null/undefined/NaN and preserves true zero", () => {
    expect(formatNullableNumber(null)).toBe("—");
    expect(formatNullableNumber(undefined)).toBe("—");
    expect(formatNullableNumber(Number.NaN)).toBe("—");
    expect(formatNullableNumber(0)).toBe("0.0");
    expect(formatNullablePercent(0)).toBe("0.0%");
    expect(formatNullablePercent(null)).toBe("—");
    expect(formatNullableMultiple(12.34)).toBe("12.3x");
  });

  it("maps labels cleanly", () => {
    expect(classificationStatusLabel("provisional")).toBe("Provisional");
    expect(archetypeLabel("bank")).toBe("Banking / Finance");
  });
});

describe("API Zod validators", () => {
  it("enforces pagination upper bound and sector code format", () => {
    const ok = companyQuerySchema.safeParse({ sector: "10", page: "2", limit: "25" });
    expect(ok.success).toBe(true);

    const tooBig = companyQuerySchema.safeParse({ limit: "500" });
    expect(tooBig.success).toBe(false);

    const badSector = companyQuerySchema.safeParse({ sector: "ABC" });
    expect(badSector.success).toBe(false);

    const emptySearch = searchQuerySchema.safeParse({ q: "" });
    expect(emptySearch.success).toBe(false);
  });
});
