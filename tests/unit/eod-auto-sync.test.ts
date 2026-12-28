import { describe, expect, it } from "vitest";
import {
  extractBareTicker,
  normalizeYahooQuoteItem,
  toEodMarketRowInput,
  toYahooSymbol,
  type MarketSyncTarget,
} from "@/lib/market-data-providers";

describe("eod-auto-sync: multi-exchange symbol mapping & Yahoo quote normalization", () => {
  it("maps all 7 supported exchanges to accurate Yahoo Finance symbols", () => {
    expect(toYahooSymbol("IDX", "BBCA")).toBe("BBCA.JK");
    expect(toYahooSymbol("IDX", "AADI")).toBe("AADI.JK");
    expect(toYahooSymbol("NSE", "RELIANCE")).toBe("RELIANCE.NS");
    expect(toYahooSymbol("BSE", "500325")).toBe("500325.BO");
    expect(toYahooSymbol("NASDAQ", "AAPL")).toBe("AAPL");
    expect(toYahooSymbol("NYSE", "BRK.B")).toBe("BRK-B");
    expect(toYahooSymbol("SET", "PTT")).toBe("PTT.BK");
    expect(toYahooSymbol("MYX", "1155")).toBe("1155.KL");
  });

  it("extracts bare ticker and exchange prefix safely", () => {
    expect(extractBareTicker("AADI")).toEqual({ exchangeCode: "IDX", bareTicker: "AADI" });
    expect(extractBareTicker("NASDAQ:AAPL")).toEqual({ exchangeCode: "NASDAQ", bareTicker: "AAPL" });
    expect(extractBareTicker("NSE:TCS")).toEqual({ exchangeCode: "NSE", bareTicker: "TCS" });
  });

  it("normalizes valid Yahoo quote and derives missing sharesOutstanding from marketCap/price", () => {
    const target: MarketSyncTarget = {
      companyId: "cmp-aadi",
      primaryTicker: "AADI",
      exchangeCode: "IDX",
      bareTicker: "AADI",
      reportingCurrency: "IDR",
    };

    const q = normalizeYahooQuoteItem(target, "AADI.JK", {
      symbol: "AADI.JK",
      regularMarketPrice: 9075,
      marketCap: 70_666_044_833_792,
      sharesOutstanding: null,
      currency: "IDR",
      regularMarketTime: 1735376400, // 2024-12-28 UTC -> 2024-12-28 WIB
    });

    expect(q).not.toBeNull();
    expect(q!.closePrice).toBe(9075);
    expect(q!.marketCap).toBe(70_666_044_833_792);
    expect(q!.sharesOutstanding).toBe(Math.round(70_666_044_833_792 / 9075));
    expect(q!.currency).toBe("IDR");
    expect(q!.asOfDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const row = toEodMarketRowInput(q!);
    expect(row.ticker).toBe("AADI");
    expect(row.closePrice).toBe(9075);
  });

  it("rejects quotes with null, zero, or negative market price (no fabrication)", () => {
    const target: MarketSyncTarget = {
      companyId: "cmp-dead",
      primaryTicker: "DEAD",
      exchangeCode: "IDX",
      bareTicker: "DEAD",
      reportingCurrency: "IDR",
    };

    expect(
      normalizeYahooQuoteItem(target, "DEAD.JK", { regularMarketPrice: null, regularMarketPreviousClose: null })
    ).toBeNull();
    expect(
      normalizeYahooQuoteItem(target, "DEAD.JK", { regularMarketPrice: 0 })
    ).toBeNull();
    expect(
      normalizeYahooQuoteItem(target, "DEAD.JK", { regularMarketPrice: -50 })
    ).toBeNull();
  });
});
