import { describe, expect, it } from "vitest";
import {
  computeSectorPerformanceFromPrices,
  parseEodMarketCsv,
  validateEodMarketRows,
} from "@/lib/eod-market-data";
import { evaluateRatioRegistry, type PeriodMetaContext } from "@/lib/ratio-registry";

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

describe("EOD Market Data CSV parsing, validation, ratios, and sector performance", () => {
  it("parses CSV, derives market_cap when omitted, and flags invalid/duplicate rows", () => {
    const csv = [
      "ticker,as_of_date,close_price,shares_outstanding,market_cap,currency",
      "AADI,2026-10-30,7800,7786891760,,IDR",
      "AADI,2026-10-30,7850,7786891760,,IDR",
      "UNKNOWN,2026-10-30,1000,1000000,1000000000,IDR",
      "BBCA,bad-date,9500,123275050000,,IDR",
      "BBCA,2026-10-30,-50,123275050000,,IDR",
    ].join("\n");

    const parsed = parseEodMarketCsv(csv);
    expect(parsed.missingRequiredHeaders).toHaveLength(0);
    expect(parsed.rows).toHaveLength(5);

    const validated = validateEodMarketRows(parsed.rows, new Set(["AADI", "BBCA"]));
    const accepted = validated.filter((r) => r.status === "accepted");
    const rejected = validated.filter((r) => r.status === "rejected");

    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    expect(accepted[0].tickerNormalized).toBe("AADI");
    expect(accepted[0].derivedMarketCap).toBe(true);
    expect(accepted[0].marketCap).toBeCloseTo(7800 * 7786891760, 0);
    expect(rejected[0].errors[0].toLowerCase()).toContain("duplikat");
    expect(rejected[1].errors[0]).toContain("tidak ditemukan");
  });

  it("computes P/E, P/B, EV/EBITDA, Dividend Yield, and FCF Yield accurately via RATIO_REGISTRY", () => {
    const results = evaluateRatioRegistry({
      archetype: "non_financial",
      current: {
        REV_TOTAL: 5_000,
        EBITDA: 2_500,
        NET_INCOME_PARENT: 1_000,
        TOTAL_EQUITY: 5_000,
        EQUITY_PARENT: 5_000,
        TOTAL_DEBT: 3_000,
        CASH_AND_EQUIV: 1_000,
        OCF: 1_100,
        CAPEX: -300, // FCF = 800
        DIVIDENDS_PAID: -400, // cash outflow
      },
      currentPeriod: FY_2025,
      marketData: {
        marketCapBase: 10_000,
        closePrice: 1_000,
        sharesOutstanding: 10,
        marketCurrencyCode: "IDR",
        asOfDate: "2026-10-30",
      },
      fxRateToMarketCurrency: 1,
    });

    const byCode = new Map(results.map((r) => [r.metricCode, r]));
    expect(byCode.get("PE")?.value).toBeCloseTo(10.0, 2);
    expect(byCode.get("PB")?.value).toBeCloseTo(2.0, 2);
    // EV = 10000 + 3000 - 1000 = 12000; EV/EBITDA = 12000 / 2500 = 4.8x
    expect(byCode.get("EV_EBITDA")?.value).toBeCloseTo(4.8, 2);
    // FCF Yield = (800 / 10000) * 100 = 8.0%
    expect(byCode.get("FCF_YIELD")?.value).toBeCloseTo(8.0, 2);
    // Dividend Yield = (|-400| / 10000) * 100 = 4.0%
    expect(byCode.get("DIVIDEND_YIELD")?.value).toBeCloseTo(4.0, 2);

    // Missing market cap yields null (N/A), never coerced to zero
    const noMcapRes = evaluateRatioRegistry({
      archetype: "non_financial",
      current: { DIVIDENDS_PAID: -400, NET_INCOME_PARENT: 1_000 },
      currentPeriod: FY_2025,
    });
    const dyNoMcap = noMcapRes.find((r) => r.metricCode === "DIVIDEND_YIELD");
    expect(dyNoMcap?.value).toBeNull();
    expect(dyNoMcap?.status).toBe("unavailable_missing_input");
  });

  it("aggregates sector performance (1D, 1W, 1M, YTD, 1Y) and returns null when insufficient", () => {
    const prices = [
      { companyId: "c1", sectorCode: "10", asOfDate: "2025-10-30", closePrice: 100, marketCap: 1000 },
      { companyId: "c1", sectorCode: "10", asOfDate: "2025-12-30", closePrice: 110, marketCap: 1100 },
      { companyId: "c1", sectorCode: "10", asOfDate: "2026-09-30", closePrice: 120, marketCap: 1200 },
      { companyId: "c1", sectorCode: "10", asOfDate: "2026-10-23", closePrice: 125, marketCap: 1250 },
      { companyId: "c1", sectorCode: "10", asOfDate: "2026-10-29", closePrice: 128, marketCap: 1280 },
      { companyId: "c1", sectorCode: "10", asOfDate: "2026-10-30", closePrice: 130, marketCap: 1300 },
      // Sector 40: only 1 observation -> all horizon returns must be null
      { companyId: "c2", sectorCode: "40", asOfDate: "2026-10-30", closePrice: 9000, marketCap: 500000 },
    ];

    const perfMap = computeSectorPerformanceFromPrices(prices);
    const energy = perfMap.get("10")!;
    expect(energy.latestPriceDate).toBe("2026-10-30");
    expect(energy.returns["1D"].equalWeightReturnPct).toBeCloseTo(((130 - 128) / 128) * 100, 1);
    expect(energy.returns["1W"].equalWeightReturnPct).toBeCloseTo(((130 - 125) / 125) * 100, 1);
    expect(energy.returns["1M"].equalWeightReturnPct).toBeCloseTo(((130 - 120) / 120) * 100, 1);
    expect(energy.returns["YTD"].equalWeightReturnPct).toBeCloseTo(((130 - 110) / 110) * 100, 1);
    expect(energy.returns["1Y"].equalWeightReturnPct).toBeCloseTo(((130 - 100) / 100) * 100, 1);

    const financials = perfMap.get("40")!;
    expect(financials.returns["1D"].equalWeightReturnPct).toBeNull();
    expect(financials.returns["1M"].equalWeightReturnPct).toBeNull();
    expect(financials.returns["1Y"].equalWeightReturnPct).toBeNull();
  });
});
