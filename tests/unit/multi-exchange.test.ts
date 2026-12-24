import { describe, expect, it } from "vitest";
import {
  buildExchangeCsvTemplate,
  buildStorageKeys,
  isValidMultiExchangeTicker,
  normalizeIsin,
  resolveExchangeConfig,
  SUPPORTED_EXCHANGES,
} from "@/lib/exchange-registry";
import { normalizeGicsMatrix, parseCsvMatrix } from "@/lib/gics-import-parser";

describe("multi-exchange GICS foundation & CSV import templates", () => {
  it("registers all 7 supported exchanges with accurate currency, accounting standard, and FY calendar", () => {
    const codes = SUPPORTED_EXCHANGES.map((e) => e.code);
    expect(codes).toEqual(["IDX", "NSE", "NASDAQ", "NYSE", "BSE", "SET", "MYX"]);

    expect(resolveExchangeConfig("NSE")).toMatchObject({
      code: "NSE",
      currencyCode: "INR",
      accountingStandard: "IND_AS",
      fiscalYearEndMonth: 3,
    });
    expect(resolveExchangeConfig("NASDAQ")).toMatchObject({
      code: "NASDAQ",
      currencyCode: "USD",
      accountingStandard: "US_GAAP",
      fiscalYearEndMonth: 12,
    });
    expect(resolveExchangeConfig("KLSE").code).toBe("MYX");
  });

  it("produces collision-safe storage keys while preserving bare IDX primary tickers", () => {
    expect(buildStorageKeys("IDX", "bbca.jk")).toEqual({
      exchangeCode: "IDX",
      bareTicker: "BBCA",
      primaryTickerKey: "BBCA",
      canonicalSymbol: "IDX:BBCA",
    });
    expect(buildStorageKeys("NSE", "RELIANCE.NS")).toEqual({
      exchangeCode: "NSE",
      bareTicker: "RELIANCE",
      primaryTickerKey: "NSE:RELIANCE",
      canonicalSymbol: "NSE:RELIANCE",
    });
    expect(buildStorageKeys("NASDAQ", "AAPL")).toEqual({
      exchangeCode: "NASDAQ",
      bareTicker: "AAPL",
      primaryTickerKey: "NASDAQ:AAPL",
      canonicalSymbol: "NASDAQ:AAPL",
    });
    expect(buildStorageKeys("BSE", "500325")).toEqual({
      exchangeCode: "BSE",
      bareTicker: "500325",
      primaryTickerKey: "BSE:500325",
      canonicalSymbol: "BSE:500325",
    });
  });

  it("validates 1-letter US tickers, NSE ampersand tickers, BSE scrip codes, and ISO 6166 ISINs", () => {
    expect(isValidMultiExchangeTicker("F")).toBe(true);
    expect(isValidMultiExchangeTicker("T")).toBe(true);
    expect(isValidMultiExchangeTicker("M&M")).toBe(true);
    expect(isValidMultiExchangeTicker("500325")).toBe(true);
    expect(isValidMultiExchangeTicker("1155")).toBe(true);
    expect(isValidMultiExchangeTicker("BRK.B")).toBe(true);

    expect(normalizeIsin("ine002a01018")).toBe("INE002A01018");
    expect(normalizeIsin("US0378331005")).toBe("US0378331005");
    expect(normalizeIsin("INVALID")).toBeNull();
  });

  it("parses generated NSE and NASDAQ templates cleanly with ISIN, Index, and Local Industry", () => {
    const nseCsv = buildExchangeCsvTemplate("NSE");
    const nseParsed = normalizeGicsMatrix(parseCsvMatrix(nseCsv), "csv");
    expect(nseParsed.invalidRows).toBe(0);
    expect(nseParsed.rows.length).toBe(3);
    expect(nseParsed.rows[0]).toMatchObject({
      ticker: "RELIANCE",
      exchangeCode: "NSE",
      countryName: "India",
      isin: "INE002A01018",
      indexCode: "NIFTY50",
      subIndustryCode: "10102010",
    });

    const nasdaqCsv = buildExchangeCsvTemplate("NASDAQ");
    const nasdaqParsed = normalizeGicsMatrix(parseCsvMatrix(nasdaqCsv), "csv");
    expect(nasdaqParsed.invalidRows).toBe(0);
    expect(nasdaqParsed.rows[0]).toMatchObject({
      ticker: "AAPL",
      exchangeCode: "NASDAQ",
      countryName: "United States",
      isin: "US0378331005",
      indexCode: "NDX100",
    });

    // Also supports raw official NSE CSV without Exchange/Country columns via defaults
    const rawNse = `Company Name,Industry,Symbol,Series,ISIN Code\n"Infosys Limited","Computers - Software & Consulting",INFY,EQ,INE009A01021\n`;
    const rawParsed = normalizeGicsMatrix(parseCsvMatrix(rawNse), "csv", {
      exchangeCode: "NSE",
      indexCode: "NIFTY50",
    });
    expect(rawParsed.invalidRows).toBe(0);
    expect(rawParsed.rows[0]).toMatchObject({
      ticker: "INFY",
      exchangeCode: "NSE",
      countryName: "India",
      isin: "INE009A01021",
      indexCode: "NIFTY50",
      localIndustryName: "Computers - Software & Consulting",
    });
  });
});
