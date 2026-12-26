import { describe, expect, it } from "vitest";
import {
  buildLatestFxLookup,
  convertMonetaryAmount,
  isMonetaryMetricFormat,
  resolveFxRate,
  type FxQuoteRecord,
} from "@/lib/fx-converter";

const FIXED_RATES: FxQuoteRecord[] = [
  { baseCurrency: "USD", quoteCurrency: "IDR", rateValue: 16000, rateDate: "2026-10-30", rateType: "spot" },
  { baseCurrency: "USD", quoteCurrency: "INR", rateValue: 84, rateDate: "2026-10-30", rateType: "spot" },
  { baseCurrency: "USD", quoteCurrency: "MYR", rateValue: 4.4, rateDate: "2026-10-30", rateType: "spot" },
];

const LOOKUP = buildLatestFxLookup(FIXED_RATES);

describe("Multi-currency FX converter (fixed example rates)", () => {
  it("converts USD -> IDR directly and IDR -> USD via inverse rate", () => {
    const usdToIdr = convertMonetaryAmount(100, "USD", "IDR", LOOKUP);
    expect(usdToIdr.value).toBeCloseTo(1_600_000, 2);
    expect(usdToIdr.resolution.path).toBe("direct");
    expect(usdToIdr.resolution.rateDate).toBe("2026-10-30");

    const idrToUsd = convertMonetaryAmount(16_000_000, "IDR", "USD", LOOKUP);
    expect(idrToUsd.value).toBeCloseTo(1000, 2);
    expect(idrToUsd.resolution.path).toBe("inverse");
  });

  it("triangulates INR -> IDR accurately via USD bridge", () => {
    const inrToIdr = convertMonetaryAmount(84, "INR", "IDR", LOOKUP);
    expect(inrToIdr.value).toBeCloseTo(16000, 2);
    expect(inrToIdr.resolution.path).toBe("triangulated_usd");
    expect(inrToIdr.resolution.note).toContain("USD");
  });

  it("flags missing currency pairs without fabricating rates", () => {
    const thbToIdr = resolveFxRate("THB", "IDR", LOOKUP);
    expect(thbToIdr.rate).toBeNull();
    expect(thbToIdr.path).toBe("missing");

    const conv = convertMonetaryAmount(500, "THB", "IDR", LOOKUP);
    expect(conv.value).toBeNull();
    expect(conv.resolution.path).toBe("missing");
  });

  it("keeps dimensionless ratios (multiple, percent, ratio) invariant across display currencies", () => {
    expect(isMonetaryMetricFormat("currency")).toBe(true);
    expect(isMonetaryMetricFormat("percent")).toBe(false);
    expect(isMonetaryMetricFormat("multiple")).toBe(false);
    expect(isMonetaryMetricFormat("ratio")).toBe(false);
    expect(isMonetaryMetricFormat("text")).toBe(false);
  });
});
