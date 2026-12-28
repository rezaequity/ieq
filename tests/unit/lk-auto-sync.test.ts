import { describe, expect, it } from "vitest";
import {
  deriveFiscalPeriodFromDate,
  parseYahooTimeseriesToPeriods,
  type YahooTimeseriesResponse,
} from "@/lib/financials-sync-provider";

describe("lk-auto-sync: Yahoo fundamentals-timeseries parsing & period mapping", () => {
  it("derives annual FY and quarterly Q1-Q4 fiscal periods cleanly", () => {
    expect(deriveFiscalPeriodFromDate("2025-12-31", "annual")).toEqual({
      fiscalYear: 2025,
      fiscalQuarter: null,
    });
    expect(deriveFiscalPeriodFromDate("2026-03-31", "quarterly")).toEqual({
      fiscalYear: 2026,
      fiscalQuarter: 1,
    });
    expect(deriveFiscalPeriodFromDate("2026-09-30", "quarterly")).toEqual({
      fiscalYear: 2026,
      fiscalQuarter: 3,
    });
    expect(deriveFiscalPeriodFromDate("invalid", "annual")).toBeNull();
  });

  it("maps Yahoo timeseries payload into standardized IS/BS/CF period bundles", () => {
    const sample: YahooTimeseriesResponse = {
      timeseries: {
        result: [
          {
            meta: { type: ["annualTotalRevenue"] },
            annualTotalRevenue: [
              { asOfDate: "2025-12-31", currencyCode: "IDR", reportedValue: { raw: 20_000_000_000_000 } },
            ],
          },
          {
            meta: { type: ["annualNetIncome"] },
            annualNetIncome: [
              { asOfDate: "2025-12-31", currencyCode: "IDR", reportedValue: { raw: 1_500_000_000_000 } },
            ],
          },
          {
            meta: { type: ["annualTotalAssets"] },
            annualTotalAssets: [
              { asOfDate: "2025-12-31", currencyCode: "IDR", reportedValue: { raw: 27_000_000_000_000 } },
            ],
          },
          {
            meta: { type: ["annualStockholdersEquity"] },
            annualStockholdersEquity: [
              { asOfDate: "2025-12-31", currencyCode: "IDR", reportedValue: { raw: 23_500_000_000_000 } },
            ],
          },
        ],
      },
    };

    const periods = parseYahooTimeseriesToPeriods(sample, "IDR");
    expect(periods).toHaveLength(1);
    expect(periods[0].reportingFrequency).toBe("annual");
    expect(periods[0].fiscalYear).toBe(2025);
    expect(periods[0].values.map((v) => v.metricCode)).toEqual([
      "REV_TOTAL",
      "NET_INCOME",
      "TOTAL_ASSETS",
      "TOTAL_EQUITY",
    ]);
  });
});
