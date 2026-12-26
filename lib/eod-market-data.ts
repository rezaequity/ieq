/**
 * Pure End-of-Day (EOD) Market Data Parsing, Validation & Sector Performance Engine.
 *
 * Required EOD fields: ticker, as_of_date, close_price, shares_outstanding, market_cap, currency.
 * Zero fabrication: returns null (`N/A`) whenever inputs or historical price horizons are insufficient.
 */

import { parseCsvMatrix } from "@/lib/gics-import-parser";

export interface EodMarketRowInput {
  rowNumber: number;
  ticker: string;
  asOfDate: string;
  closePrice: number | null;
  sharesOutstanding: number | null;
  marketCap: number | null;
  currency: string;
  sourceName?: string | null;
  avgDailyTurnover30d?: number | null;
}

export interface ValidatedEodMarketRow extends EodMarketRowInput {
  tickerNormalized: string;
  currencyNormalized: string;
  derivedMarketCap: boolean;
  status: "accepted" | "rejected";
  errors: string[];
  warnings: string[];
}

export const SUPPORTED_EOD_CURRENCIES = new Set([
  "IDR",
  "USD",
  "INR",
  "THB",
  "MYR",
  "SGD",
  "EUR",
  "GBP",
  "JPY",
  "HKD",
  "AUD",
]);

function parsePositiveNum(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).trim().replace(/,/g, "");
  if (!cleaned || cleaned === "-" || cleaned.toLowerCase() === "n/a") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  return d.toISOString().slice(0, 10) === dateStr;
}

/**
 * Parses a CSV payload containing EOD market data with flexible header names.
 */
export function parseEodMarketCsv(csvText: string): {
  rows: EodMarketRowInput[];
  missingRequiredHeaders: string[];
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { rows: [], missingRequiredHeaders: ["ticker", "as_of_date", "close_price", "currency"] };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase().replace(/[\s\-]+/g, "_"));
  const findCol = (aliases: string[]): number => {
    for (const a of aliases) {
      const idx = headers.indexOf(a);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const tickerIdx = findCol(["ticker", "symbol", "primary_ticker", "stock_code"]);
  const dateIdx = findCol(["as_of_date", "date", "trade_date", "price_date"]);
  const priceIdx = findCol(["close_price", "close", "price", "close_price_idr"]);
  const sharesIdx = findCol(["shares_outstanding", "shares", "outstanding_shares"]);
  const mcapIdx = findCol(["market_cap", "market_capitalization", "market_cap_full", "mcap"]);
  const currIdx = findCol(["currency", "currency_code", "ccy"]);
  const srcIdx = findCol(["source_name", "source", "data_source"]);
  const turnIdx = findCol(["avg_daily_turnover_30d", "turnover_30d", "avg_turnover"]);

  const missing: string[] = [];
  if (tickerIdx === -1) missing.push("ticker");
  if (dateIdx === -1) missing.push("as_of_date");
  if (priceIdx === -1) missing.push("close_price");
  if (sharesIdx === -1 && mcapIdx === -1) missing.push("shares_outstanding / market_cap");
  if (currIdx === -1) missing.push("currency");

  if (missing.length > 0) {
    return { rows: [], missingRequiredHeaders: missing };
  }

  const rows: EodMarketRowInput[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r || r.every((c) => !c.trim())) continue;
    rows.push({
      rowNumber: i + 1,
      ticker: (r[tickerIdx] ?? "").trim(),
      asOfDate: (r[dateIdx] ?? "").trim(),
      closePrice: parsePositiveNum(r[priceIdx]),
      sharesOutstanding: sharesIdx !== -1 ? parsePositiveNum(r[sharesIdx]) : null,
      marketCap: mcapIdx !== -1 ? parsePositiveNum(r[mcapIdx]) : null,
      currency: (r[currIdx] ?? "").trim(),
      sourceName: srcIdx !== -1 ? (r[srcIdx] ?? "").trim() || null : null,
      avgDailyTurnover30d: turnIdx !== -1 ? parsePositiveNum(r[turnIdx]) : null,
    });
  }

  return { rows, missingRequiredHeaders: [] };
}

/**
 * Validates EOD market rows: checks required fields, positive bounds, currency code,
 * duplicate (ticker, as_of_date) within the same batch, and market_cap consistency.
 */
export function validateEodMarketRows(
  rows: EodMarketRowInput[],
  knownTickers?: Set<string>
): ValidatedEodMarketRow[] {
  const seenKeys = new Set<string>();
  const out: ValidatedEodMarketRow[] = [];

  for (const row of rows) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const tickerNorm = row.ticker.trim().toUpperCase();
    const dateStr = row.asOfDate.trim();
    const currNorm = row.currency.trim().toUpperCase();

    if (!tickerNorm) {
      errors.push("Ticker wajib diisi.");
    } else if (knownTickers && !knownTickers.has(tickerNorm)) {
      errors.push(`Ticker '${tickerNorm}' tidak ditemukan di database perusahaan.`);
    }

    if (!isValidIsoDate(dateStr)) {
      errors.push(`Tanggal '${dateStr}' tidak valid (gunakan format YYYY-MM-DD).`);
    }

    if (!currNorm || !SUPPORTED_EOD_CURRENCIES.has(currNorm)) {
      errors.push(`Mata uang '${currNorm || "(kosong)"}' tidak didukung (contoh: IDR, USD, INR, THB, MYR).`);
    }

    const price = row.closePrice;
    if (price === null || !Number.isFinite(price) || price <= 0) {
      errors.push("close_price harus berupa angka positif (> 0).");
    }

    let shares = row.sharesOutstanding;
    let mcap = row.marketCap;
    let derivedMarketCap = false;

    if (shares !== null && (!Number.isFinite(shares) || shares <= 0)) {
      errors.push("shares_outstanding harus > 0 bila diisi.");
    }
    if (mcap !== null && (!Number.isFinite(mcap) || mcap <= 0)) {
      errors.push("market_cap harus > 0 bila diisi.");
    }

    if (mcap === null && price !== null && price > 0 && shares !== null && shares > 0) {
      mcap = Number((price * shares).toFixed(2));
      derivedMarketCap = true;
      warnings.push("market_cap dihitung otomatis dari close_price × shares_outstanding.");
    } else if (shares === null && price !== null && price > 0 && mcap !== null && mcap > 0) {
      shares = Math.round(mcap / price);
      warnings.push("shares_outstanding diturunkan dari market_cap ÷ close_price.");
    } else if (mcap === null && shares === null) {
      errors.push("Minimal salah satu dari shares_outstanding atau market_cap wajib diisi (> 0).");
    } else if (price !== null && price > 0 && shares !== null && shares > 0 && mcap !== null && mcap > 0) {
      const expected = price * shares;
      const relDiff = Math.abs(mcap - expected) / expected;
      if (relDiff > 0.05) {
        warnings.push(
          `Selisih market_cap vs (close_price × shares_outstanding) sebesar ${(relDiff * 100).toFixed(1)}% — pastikan satuan penuh (bukan dalam miliar).`
        );
      }
    }

    const key = `${tickerNorm}::${dateStr}`;
    if (tickerNorm && dateStr) {
      if (seenKeys.has(key)) {
        errors.push(`Duplikat baris untuk ${tickerNorm} pada tanggal ${dateStr} dalam batch yang sama.`);
      } else {
        seenKeys.add(key);
      }
    }

    out.push({
      ...row,
      tickerNormalized: tickerNorm,
      currencyNormalized: currNorm,
      sharesOutstanding: shares,
      marketCap: mcap,
      derivedMarketCap,
      status: errors.length === 0 ? "accepted" : "rejected",
      errors,
      warnings,
    });
  }

  return out;
}

export interface PriceSeriesPoint {
  companyId: string;
  sectorCode: string;
  asOfDate: string; // YYYY-MM-DD
  closePrice: number;
  marketCap: number | null;
}

export type ReturnHorizon = "1D" | "1W" | "1M" | "3M" | "YTD" | "1Y";

export interface SectorHorizonReturn {
  horizon: ReturnHorizon;
  equalWeightReturnPct: number | null;
  mcapWeightReturnPct: number | null;
  validCompanyCount: number;
  referenceDate: string | null;
}

export interface SectorPerformanceRow {
  sectorCode: string;
  returns: Record<ReturnHorizon, SectorHorizonReturn>;
  latestPriceDate: string | null;
  pricedCompanyCount: number;
}

function horizonTargetDate(refDateIso: string, horizon: ReturnHorizon): string {
  const d = new Date(`${refDateIso}T00:00:00Z`);
  if (horizon === "YTD") {
    // Compare against last available trading day of previous calendar year (<= Dec 31 of prev year)
    return `${d.getUTCFullYear() - 1}-12-31`;
  }
  const daysBack: Record<Exclude<ReturnHorizon, "YTD">, number> = {
    "1D": 1,
    "1W": 7,
    "1M": 30,
    "3M": 90,
    "1Y": 365,
  };
  d.setUTCDate(d.getUTCDate() - daysBack[horizon]);
  return d.toISOString().slice(0, 10);
}

function maxGapDaysForHorizon(horizon: ReturnHorizon): number {
  switch (horizon) {
    case "1D":
      return 7; // weekends/holidays tolerance
    case "1W":
      return 14;
    case "1M":
      return 20;
    case "3M":
      return 30;
    case "YTD":
      return 35;
    case "1Y":
      return 45;
  }
}

function dateDiffDays(aIso: string, bIso: string): number {
  const a = new Date(`${aIso}T00:00:00Z`).getTime();
  const b = new Date(`${bIso}T00:00:00Z`).getTime();
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

/**
 * Deterministically aggregates internal sector price returns from historical company EOD prices.
 * Returns null (`N/A`) for any horizon without sufficient valid historical price pairs.
 */
export function computeSectorPerformanceFromPrices(
  points: PriceSeriesPoint[]
): Map<string, SectorPerformanceRow> {
  const byCompany = new Map<string, { sectorCode: string; pts: Array<{ date: string; price: number; mcap: number | null }> }>();

  for (const pt of points) {
    if (!Number.isFinite(pt.closePrice) || pt.closePrice <= 0) continue;
    let entry = byCompany.get(pt.companyId);
    if (!entry) {
      entry = { sectorCode: pt.sectorCode, pts: [] };
      byCompany.set(pt.companyId, entry);
    }
    entry.pts.push({ date: pt.asOfDate, price: pt.closePrice, mcap: pt.marketCap });
  }

  for (const entry of byCompany.values()) {
    entry.pts.sort((a, b) => a.date.localeCompare(b.date));
  }

  const sectorsMap = new Map<string, Array<{ companyId: string; pts: Array<{ date: string; price: number; mcap: number | null }> }>>();
  for (const [companyId, entry] of byCompany.entries()) {
    const arr = sectorsMap.get(entry.sectorCode) ?? [];
    arr.push({ companyId, pts: entry.pts });
    sectorsMap.set(entry.sectorCode, arr);
  }

  const horizons: ReturnHorizon[] = ["1D", "1W", "1M", "3M", "YTD", "1Y"];
  const result = new Map<string, SectorPerformanceRow>();

  for (const [sectorCode, companies] of sectorsMap.entries()) {
    let latestPriceDate: string | null = null;
    for (const c of companies) {
      const last = c.pts[c.pts.length - 1]?.date;
      if (last && (!latestPriceDate || last > latestPriceDate)) latestPriceDate = last;
    }

    const returnsObj = {} as Record<ReturnHorizon, SectorHorizonReturn>;

    for (const horizon of horizons) {
      const companyReturns: Array<{ ret: number; weight: number | null }> = [];

      for (const c of companies) {
        if (c.pts.length < 2) continue;
        const latest = c.pts[c.pts.length - 1];
        const target = horizonTargetDate(latest.date, horizon);
        const maxGap = maxGapDaysForHorizon(horizon);

        // Find the latest observation on or before target date within acceptable window
        let basePt: { date: string; price: number; mcap: number | null } | null = null;
        for (let i = c.pts.length - 2; i >= 0; i--) {
          const cand = c.pts[i];
          if (cand.date <= target) {
            const gap = dateDiffDays(target, cand.date);
            if (gap <= maxGap) basePt = cand;
            break;
          }
        }
        // Special tolerance for 1D: allow immediately preceding trading day if within 5 days
        if (!basePt && horizon === "1D") {
          const prev = c.pts[c.pts.length - 2];
          if (dateDiffDays(latest.date, prev.date) <= 5) {
            basePt = prev;
          }
        }

        if (!basePt || basePt.price <= 0) continue;
        const retPct = ((latest.price - basePt.price) / basePt.price) * 100;
        if (!Number.isFinite(retPct)) continue;
        companyReturns.push({
          ret: retPct,
          weight: basePt.mcap ?? latest.mcap,
        });
      }

      if (companyReturns.length === 0) {
        returnsObj[horizon] = {
          horizon,
          equalWeightReturnPct: null,
          mcapWeightReturnPct: null,
          validCompanyCount: 0,
          referenceDate: latestPriceDate,
        };
      } else {
        const eqAvg =
          companyReturns.reduce((s, x) => s + x.ret, 0) / companyReturns.length;
        const withWeight = companyReturns.filter(
          (x) => x.weight !== null && x.weight > 0
        );
        const totalW = withWeight.reduce((s, x) => s + (x.weight ?? 0), 0);
        const mcapAvg =
          totalW > 0
            ? withWeight.reduce((s, x) => s + x.ret * (x.weight ?? 0), 0) / totalW
            : null;

        returnsObj[horizon] = {
          horizon,
          equalWeightReturnPct: Number(eqAvg.toFixed(2)),
          mcapWeightReturnPct: mcapAvg !== null ? Number(mcapAvg.toFixed(2)) : null,
          validCompanyCount: companyReturns.length,
          referenceDate: latestPriceDate,
        };
      }
    }

    result.set(sectorCode, {
      sectorCode,
      returns: returnsObj,
      latestPriceDate,
      pricedCompanyCount: companies.length,
    });
  }

  return result;
}
