/**
 * Multi-Currency FX Conversion & Triangulation Engine.
 *
 * - Converts ONLY monetary values (Revenue, Net Income, EBITDA, Market Cap, Close Price).
 * - NEVER modifies dimensionless ratios (ROE, ROA, ROIC, Margins, Growth, P/E, P/B, EV/EBITDA, DER, Yields).
 * - Uses verified FX quotes from `fx_rates` with explicit observation dates; returns explicit
 *   missing-rate metadata when no verified rate path exists (zero fabricated fallback rates).
 */

export interface FxQuoteRecord {
  baseCurrency: string; // e.g., 'USD'
  quoteCurrency: string; // e.g., 'IDR'
  rateValue: number; // 1 baseCurrency = rateValue quoteCurrency
  rateDate: string; // YYYY-MM-DD
  rateType?: string;
}

export interface FxRateResolution {
  fromCurrency: string;
  toCurrency: string;
  rate: number | null;
  rateDate: string | null;
  path: "identity" | "direct" | "inverse" | "triangulated_usd" | "missing";
  note: string;
}

export type DisplayCurrencyOption = "reported" | "USD" | "IDR";

/**
 * Selects the latest valid quote per (baseCurrency, quoteCurrency) pair.
 */
export function buildLatestFxLookup(quotes: FxQuoteRecord[]): Map<string, FxQuoteRecord> {
  const map = new Map<string, FxQuoteRecord>();
  for (const q of quotes) {
    const base = q.baseCurrency.trim().toUpperCase();
    const quote = q.quoteCurrency.trim().toUpperCase();
    if (!base || !quote || !Number.isFinite(q.rateValue) || q.rateValue <= 0) continue;
    const key = `${base}->${quote}`;
    const prev = map.get(key);
    if (!prev || q.rateDate > prev.rateDate) {
      map.set(key, { ...q, baseCurrency: base, quoteCurrency: quote });
    }
  }
  return map;
}

/**
 * Resolves the exchange rate to convert 1 unit of `fromCurrency` into `toCurrency`.
 * Supports identity, direct quote, inverse quote, and USD-pivot triangulation.
 */
export function resolveFxRate(
  fromCurrencyRaw: string | null | undefined,
  toCurrencyRaw: string | null | undefined,
  latestQuotes: Map<string, FxQuoteRecord>
): FxRateResolution {
  const from = (fromCurrencyRaw ?? "").trim().toUpperCase();
  const to = (toCurrencyRaw ?? "").trim().toUpperCase();

  if (!from || !to) {
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: null,
      rateDate: null,
      path: "missing",
      note: "Mata uang asal atau tujuan tidak tersedia.",
    };
  }

  if (from === to) {
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: 1,
      rateDate: null,
      path: "identity",
      note: `Mata uang sama (${from}).`,
    };
  }

  const direct = latestQuotes.get(`${from}->${to}`);
  if (direct) {
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: direct.rateValue,
      rateDate: direct.rateDate,
      path: "direct",
      note: `1 ${from} = ${direct.rateValue.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${to} (${direct.rateDate})`,
    };
  }

  const inverse = latestQuotes.get(`${to}->${from}`);
  if (inverse && inverse.rateValue > 0) {
    const invRate = 1 / inverse.rateValue;
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: invRate,
      rateDate: inverse.rateDate,
      path: "inverse",
      note: `1 ${to} = ${inverse.rateValue.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${from} (invers, ${inverse.rateDate})`,
    };
  }

  // Triangulate via USD pivot (e.g., INR -> IDR = (USD->IDR) / (USD->INR))
  if (from !== "USD" && to !== "USD") {
    const usdToFrom = latestQuotes.get(`USD->${from}`);
    const usdToTo = latestQuotes.get(`USD->${to}`);
    if (usdToFrom && usdToTo && usdToFrom.rateValue > 0) {
      const crossRate = usdToTo.rateValue / usdToFrom.rateValue;
      const olderDate =
        usdToFrom.rateDate <= usdToTo.rateDate ? usdToFrom.rateDate : usdToTo.rateDate;
      return {
        fromCurrency: from,
        toCurrency: to,
        rate: crossRate,
        rateDate: olderDate,
        path: "triangulated_usd",
        note: `Triangulasi USD: 1 ${from} = ${crossRate.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${to} (${olderDate})`,
      };
    }
  }

  return {
    fromCurrency: from,
    toCurrency: to,
    rate: null,
    rateDate: null,
    path: "missing",
    note: `Kurs ${from}/${to} belum tersedia di fx_rates.`,
  };
}

/**
 * Converts a monetary amount between currencies. Returns null when rate or amount is unavailable.
 */
export function convertMonetaryAmount(
  amount: number | null | undefined,
  fromCurrency: string,
  toCurrency: string,
  latestQuotes: Map<string, FxQuoteRecord>
): { value: number | null; resolution: FxRateResolution } {
  const resolution = resolveFxRate(fromCurrency, toCurrency, latestQuotes);
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return { value: null, resolution };
  }
  if (resolution.rate === null) {
    return { value: null, resolution };
  }
  return {
    value: Number((amount * resolution.rate).toFixed(4)),
    resolution,
  };
}

/**
 * Determines whether a comparison row is monetary (subject to FX conversion) or dimensionless
 * (ratio/multiple/percent/text that MUST remain invariant across display currencies).
 */
export function isMonetaryMetricFormat(
  valueFormat: "currency" | "percent" | "ratio" | "multiple" | "integer" | "decimal" | "text"
): boolean {
  return valueFormat === "currency";
}
