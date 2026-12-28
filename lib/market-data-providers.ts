import type { EodMarketRowInput } from "@/lib/eod-market-data";

export interface MarketSyncTarget {
  companyId: string;
  primaryTicker: string;
  exchangeCode: string;
  bareTicker: string;
  reportingCurrency: string;
}

export interface NormalizedMarketQuote {
  target: MarketSyncTarget;
  yahooSymbol: string;
  asOfDate: string;
  closePrice: number;
  sharesOutstanding: number | null;
  marketCap: number | null;
  currency: string;
  sourceName: string;
}

export interface MarketDataFetchResult {
  providerName: string;
  quotes: NormalizedMarketQuote[];
  failedSymbols: Array<{ ticker: string; yahooSymbol: string; reason: string }>;
}

export interface MarketDataProvider {
  readonly name: string;
  fetchBatchQuotes(targets: MarketSyncTarget[]): Promise<MarketDataFetchResult>;
}

export const EXCHANGE_YAHOO_SUFFIX: Record<string, string> = {
  IDX: ".JK",
  NSE: ".NS",
  BSE: ".BO",
  NASDAQ: "",
  NYSE: "",
  SET: ".BK",
  MYX: ".KL",
};

export const EXCHANGE_DEFAULT_CURRENCY: Record<string, string> = {
  IDX: "IDR",
  NSE: "INR",
  BSE: "INR",
  NASDAQ: "USD",
  NYSE: "USD",
  SET: "THB",
  MYX: "MYR",
};

export function extractBareTicker(primaryTicker: string): {
  exchangeCode: string;
  bareTicker: string;
} {
  const clean = primaryTicker.trim().toUpperCase();
  if (clean.includes(":")) {
    const [ex, tk] = clean.split(":");
    return { exchangeCode: ex || "IDX", bareTicker: tk || clean };
  }
  return { exchangeCode: "IDX", bareTicker: clean };
}

export function toYahooSymbol(exchangeCode: string, bareTicker: string): string {
  const ex = exchangeCode.trim().toUpperCase();
  let tk = bareTicker.trim().toUpperCase();
  if (tk.includes(":")) {
    tk = tk.split(":").pop() || tk;
  }
  // Yahoo Finance uses hyphens for class shares on US exchanges (e.g. BRK.B -> BRK-B)
  if (ex === "NASDAQ" || ex === "NYSE") {
    tk = tk.replace(/\./g, "-");
  }
  const suffix = EXCHANGE_YAHOO_SUFFIX[ex] ?? "";
  return `${tk}${suffix}`;
}

export function unixSecondsToIsoDate(
  unixSec: number | null | undefined,
  utcOffsetHours = 7
): string {
  if (!unixSec || !Number.isFinite(unixSec) || unixSec <= 0) {
    const now = new Date(Date.now() + utcOffsetHours * 3600 * 1000);
    return now.toISOString().slice(0, 10);
  }
  const shifted = new Date(unixSec * 1000 + utcOffsetHours * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export interface RawYahooQuoteItem {
  symbol?: string;
  regularMarketPrice?: number | null;
  regularMarketPreviousClose?: number | null;
  marketCap?: number | null;
  sharesOutstanding?: number | null;
  currency?: string | null;
  regularMarketTime?: number | null;
}

export function normalizeYahooQuoteItem(
  target: MarketSyncTarget,
  yahooSymbol: string,
  raw: RawYahooQuoteItem,
  sourceName = "Yahoo Finance EOD"
): NormalizedMarketQuote | null {
  const price =
    typeof raw.regularMarketPrice === "number" && Number.isFinite(raw.regularMarketPrice) && raw.regularMarketPrice > 0
      ? raw.regularMarketPrice
      : typeof raw.regularMarketPreviousClose === "number" &&
          Number.isFinite(raw.regularMarketPreviousClose) &&
          raw.regularMarketPreviousClose > 0
        ? raw.regularMarketPreviousClose
        : null;

  if (price === null) return null;

  let mcap =
    typeof raw.marketCap === "number" && Number.isFinite(raw.marketCap) && raw.marketCap > 0
      ? raw.marketCap
      : null;
  let shares =
    typeof raw.sharesOutstanding === "number" &&
    Number.isFinite(raw.sharesOutstanding) &&
    raw.sharesOutstanding > 0
      ? raw.sharesOutstanding
      : null;

  if (shares === null && mcap !== null) {
    shares = Math.round(mcap / price);
  } else if (mcap === null && shares !== null) {
    mcap = price * shares;
  }

  const currency = (
    raw.currency ||
    target.reportingCurrency ||
    EXCHANGE_DEFAULT_CURRENCY[target.exchangeCode.toUpperCase()] ||
    "IDR"
  )
    .trim()
    .toUpperCase();

  const offsetHours = target.exchangeCode.toUpperCase() === "IDX" ? 7 : 0;
  const asOfDate = unixSecondsToIsoDate(raw.regularMarketTime, offsetHours);

  return {
    target,
    yahooSymbol,
    asOfDate,
    closePrice: price,
    sharesOutstanding: shares,
    marketCap: mcap,
    currency,
    sourceName,
  };
}

export function toEodMarketRowInput(q: NormalizedMarketQuote, rowNumber = 1): EodMarketRowInput {
  return {
    rowNumber,
    ticker: q.target.primaryTicker,
    asOfDate: q.asOfDate,
    closePrice: q.closePrice,
    sharesOutstanding: q.sharesOutstanding,
    marketCap: q.marketCap,
    currency: q.currency,
    sourceName: q.sourceName,
  };
}

const YAHOO_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class YahooFinanceProvider implements MarketDataProvider {
  readonly name = "Yahoo Finance EOD";
  private readonly batchSize: number;
  private readonly throttleMs: number;

  constructor(options?: { batchSize?: number; throttleMs?: number }) {
    this.batchSize = Math.max(10, Math.min(80, options?.batchSize ?? 50));
    this.throttleMs = Math.max(0, options?.throttleMs ?? 250);
  }

  private async acquireCrumbSession(): Promise<{ cookie: string; crumb: string }> {
    const cookieRes = await fetch("https://fc.yahoo.com", {
      headers: { "User-Agent": YAHOO_UA },
      redirect: "manual",
    });
    const setCookie = cookieRes.headers.get("set-cookie") ?? "";
    const cookie = setCookie.split(";")[0]?.trim() ?? "";
    if (!cookie) {
      throw new Error("Yahoo Finance tidak mengembalikan sesi cookie.");
    }

    const crumbRes = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
      headers: { "User-Agent": YAHOO_UA, Cookie: cookie },
    });
    if (!crumbRes.ok) {
      throw new Error(`Gagal mengambil crumb Yahoo Finance (HTTP ${crumbRes.status}).`);
    }
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.startsWith("{")) {
      throw new Error("Crumb Yahoo Finance tidak valid.");
    }
    return { cookie, crumb };
  }

  async fetchBatchQuotes(targets: MarketSyncTarget[]): Promise<MarketDataFetchResult> {
    if (targets.length === 0) {
      return { providerName: this.name, quotes: [], failedSymbols: [] };
    }

    const { cookie, crumb } = await this.acquireCrumbSession();
    const quotes: NormalizedMarketQuote[] = [];
    const failedSymbols: Array<{ ticker: string; yahooSymbol: string; reason: string }> = [];

    for (let i = 0; i < targets.length; i += this.batchSize) {
      const chunk = targets.slice(i, i + this.batchSize);
      const symbolToTarget = new Map<string, MarketSyncTarget>();
      const symbols: string[] = [];

      for (const t of chunk) {
        const sym = toYahooSymbol(t.exchangeCode, t.bareTicker);
        symbolToTarget.set(sym.toUpperCase(), t);
        symbols.push(sym);
      }

      const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
        symbols.join(",")
      )}&crumb=${encodeURIComponent(crumb)}`;

      try {
        const res = await fetch(url, {
          headers: { "User-Agent": YAHOO_UA, Cookie: cookie },
        });
        if (!res.ok) {
          for (const t of chunk) {
            failedSymbols.push({
              ticker: t.primaryTicker,
              yahooSymbol: toYahooSymbol(t.exchangeCode, t.bareTicker),
              reason: `HTTP ${res.status}`,
            });
          }
          continue;
        }

        const json = (await res.json()) as {
          quoteResponse?: { result?: RawYahooQuoteItem[] };
        };
        const returned = json.quoteResponse?.result ?? [];
        const matchedSymbols = new Set<string>();

        for (const raw of returned) {
          const symKey = String(raw.symbol ?? "").trim().toUpperCase();
          const target = symbolToTarget.get(symKey);
          if (!target) continue;
          matchedSymbols.add(symKey);

          const normalized = normalizeYahooQuoteItem(target, symKey, raw, this.name);
          if (normalized) {
            quotes.push(normalized);
          } else {
            failedSymbols.push({
              ticker: target.primaryTicker,
              yahooSymbol: symKey,
              reason: "Harga pasar tidak tersedia",
            });
          }
        }

        for (const [symKey, target] of symbolToTarget.entries()) {
          if (!matchedSymbols.has(symKey)) {
            failedSymbols.push({
              ticker: target.primaryTicker,
              yahooSymbol: symKey,
              reason: "Simbol tidak ditemukan di sumber",
            });
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error";
        for (const t of chunk) {
          failedSymbols.push({
            ticker: t.primaryTicker,
            yahooSymbol: toYahooSymbol(t.exchangeCode, t.bareTicker),
            reason: msg,
          });
        }
      }

      if (this.throttleMs > 0 && i + this.batchSize < targets.length) {
        await new Promise((r) => setTimeout(r, this.throttleMs));
      }
    }

    return { providerName: this.name, quotes, failedSymbols };
  }
}
