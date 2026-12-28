import { toYahooSymbol } from "@/lib/market-data-providers";

export interface YahooMetricSpec {
  yahooKey: string;
  metricCode: string;
  statementType: "IS" | "BS" | "CF";
  labelId: string;
  rowIndex: number;
  isSubtotal: number;
}

export const YAHOO_FINANCIAL_SPECS: YahooMetricSpec[] = [
  // Income Statement (IS)
  { yahooKey: "TotalRevenue", metricCode: "REV_TOTAL", statementType: "IS", labelId: "Total Pendapatan", rowIndex: 1, isSubtotal: 1 },
  { yahooKey: "CostOfRevenue", metricCode: "COGS", statementType: "IS", labelId: "Beban Pokok Penjualan", rowIndex: 2, isSubtotal: 0 },
  { yahooKey: "GrossProfit", metricCode: "GROSS_PROFIT", statementType: "IS", labelId: "Laba Kotor", rowIndex: 3, isSubtotal: 1 },
  { yahooKey: "OperatingExpense", metricCode: "OPEX_TOTAL", statementType: "IS", labelId: "Total Beban Usaha", rowIndex: 4, isSubtotal: 0 },
  { yahooKey: "OperatingIncome", metricCode: "EBIT", statementType: "IS", labelId: "Laba Usaha (EBIT)", rowIndex: 5, isSubtotal: 1 },
  { yahooKey: "EBITDA", metricCode: "EBITDA", statementType: "IS", labelId: "EBITDA", rowIndex: 6, isSubtotal: 1 },
  { yahooKey: "InterestExpense", metricCode: "FINANCE_COST", statementType: "IS", labelId: "Biaya Keuangan", rowIndex: 7, isSubtotal: 0 },
  { yahooKey: "PretaxIncome", metricCode: "EBT", statementType: "IS", labelId: "Laba Sebelum Pajak", rowIndex: 8, isSubtotal: 1 },
  { yahooKey: "TaxProvision", metricCode: "TAX_EXPENSE", statementType: "IS", labelId: "Beban Pajak Penghasilan", rowIndex: 9, isSubtotal: 0 },
  { yahooKey: "NetIncome", metricCode: "NET_INCOME", statementType: "IS", labelId: "Laba Bersih Tahun Berjalan", rowIndex: 10, isSubtotal: 1 },
  { yahooKey: "NetIncomeCommonStockholders", metricCode: "NET_INCOME_PARENT", statementType: "IS", labelId: "Laba Bersih Entitas Induk", rowIndex: 11, isSubtotal: 1 },
  // Balance Sheet (BS)
  { yahooKey: "CashAndCashEquivalents", metricCode: "CASH_AND_EQUIV", statementType: "BS", labelId: "Kas dan Setara Kas", rowIndex: 1, isSubtotal: 0 },
  { yahooKey: "AccountsReceivable", metricCode: "ACCOUNTS_RECEIVABLE", statementType: "BS", labelId: "Piutang Usaha", rowIndex: 2, isSubtotal: 0 },
  { yahooKey: "Inventory", metricCode: "INVENTORIES", statementType: "BS", labelId: "Persediaan", rowIndex: 3, isSubtotal: 0 },
  { yahooKey: "CurrentAssets", metricCode: "CURRENT_ASSETS", statementType: "BS", labelId: "Total Aset Lancar", rowIndex: 4, isSubtotal: 1 },
  { yahooKey: "TotalAssets", metricCode: "TOTAL_ASSETS", statementType: "BS", labelId: "Total Aset", rowIndex: 5, isSubtotal: 1 },
  { yahooKey: "CurrentLiabilities", metricCode: "CURRENT_LIABILITIES", statementType: "BS", labelId: "Total Liabilitas Jangka Pendek", rowIndex: 6, isSubtotal: 1 },
  { yahooKey: "TotalDebt", metricCode: "TOTAL_DEBT", statementType: "BS", labelId: "Total Utang Berbunga", rowIndex: 7, isSubtotal: 0 },
  { yahooKey: "TotalLiabilitiesNetMinorityInterest", metricCode: "TOTAL_LIABILITIES", statementType: "BS", labelId: "Total Liabilitas", rowIndex: 8, isSubtotal: 1 },
  { yahooKey: "StockholdersEquity", metricCode: "TOTAL_EQUITY", statementType: "BS", labelId: "Total Ekuitas", rowIndex: 9, isSubtotal: 1 },
  // Cash Flow (CF)
  { yahooKey: "OperatingCashFlow", metricCode: "OCF", statementType: "CF", labelId: "Arus Kas Dari Aktivitas Operasi", rowIndex: 1, isSubtotal: 1 },
  { yahooKey: "CapitalExpenditure", metricCode: "CAPEX", statementType: "CF", labelId: "Belanja Modal (CapEx)", rowIndex: 2, isSubtotal: 0 },
  { yahooKey: "FreeCashFlow", metricCode: "FCF", statementType: "CF", labelId: "Arus Kas Bebas (FCF)", rowIndex: 3, isSubtotal: 1 },
  { yahooKey: "CashDividendsPaid", metricCode: "DIVIDENDS_PAID", statementType: "CF", labelId: "Dividen Tunai Dibayar", rowIndex: 4, isSubtotal: 0 },
];

export interface ParsedFinancialPeriodBundle {
  reportingFrequency: "annual" | "quarterly";
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  values: Array<{
    metricCode: string;
    statementType: "IS" | "BS" | "CF";
    labelId: string;
    rowIndex: number;
    isSubtotal: number;
    value: number;
  }>;
}

export function deriveFiscalPeriodFromDate(
  asOfDate: string,
  frequency: "annual" | "quarterly"
): { fiscalYear: number; fiscalQuarter: number | null } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asOfDate.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  if (frequency === "annual") {
    return { fiscalYear: year, fiscalQuarter: null };
  }
  const quarter = Math.ceil(month / 3);
  return { fiscalYear: year, fiscalQuarter: quarter };
}

export interface YahooTimeseriesResponse {
  timeseries?: {
    result?: Array<{
      meta?: { type?: string[] };
      [key: string]: unknown;
    }>;
  };
}

export function parseYahooTimeseriesToPeriods(
  payload: YahooTimeseriesResponse,
  defaultCurrency = "IDR"
): ParsedFinancialPeriodBundle[] {
  const results = payload.timeseries?.result ?? [];
  const specMap = new Map<string, { spec: YahooMetricSpec; freq: "annual" | "quarterly" }>();

  for (const spec of YAHOO_FINANCIAL_SPECS) {
    specMap.set(`annual${spec.yahooKey}`, { spec, freq: "annual" });
    specMap.set(`quarterly${spec.yahooKey}`, { spec, freq: "quarterly" });
  }

  const periodBuckets = new Map<string, ParsedFinancialPeriodBundle>();

  for (const entry of results) {
    const typeKey = entry.meta?.type?.[0];
    if (!typeKey) continue;
    const mapping = specMap.get(typeKey);
    if (!mapping) continue;

    const points = entry[typeKey];
    if (!Array.isArray(points)) continue;

    for (const pt of points as Array<{
      asOfDate?: string;
      currencyCode?: string;
      reportedValue?: { raw?: number };
    }>) {
      const asOfDate = pt?.asOfDate;
      const rawVal = pt?.reportedValue?.raw;
      if (!asOfDate || typeof rawVal !== "number" || !Number.isFinite(rawVal)) continue;

      const derived = deriveFiscalPeriodFromDate(asOfDate, mapping.freq);
      if (!derived) continue;

      const bucketKey = `${mapping.freq}_${derived.fiscalYear}_${derived.fiscalQuarter ?? "FY"}`;
      let bucket = periodBuckets.get(bucketKey);
      if (!bucket) {
        bucket = {
          reportingFrequency: mapping.freq,
          fiscalYear: derived.fiscalYear,
          fiscalQuarter: derived.fiscalQuarter,
          periodEnd: asOfDate,
          currencyCode: (pt.currencyCode || defaultCurrency).trim().toUpperCase(),
          values: [],
        };
        periodBuckets.set(bucketKey, bucket);
      }

      if (!bucket.values.some((v) => v.metricCode === mapping.spec.metricCode)) {
        bucket.values.push({
          metricCode: mapping.spec.metricCode,
          statementType: mapping.spec.statementType,
          labelId: mapping.spec.labelId,
          rowIndex: mapping.spec.rowIndex,
          isSubtotal: mapping.spec.isSubtotal,
          value: rawVal,
        });
      }
    }
  }

  // Only keep periods that have at least 3 valid line items
  return Array.from(periodBuckets.values())
    .filter((b) => b.values.length >= 3)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
}

const YAHOO_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function fetchYahooFinancialPeriods(params: {
  exchangeCode: string;
  bareTicker: string;
  defaultCurrency?: string;
}): Promise<ParsedFinancialPeriodBundle[]> {
  const yahooSym = toYahooSymbol(params.exchangeCode, params.bareTicker);
  const allTypes: string[] = [];
  for (const spec of YAHOO_FINANCIAL_SPECS) {
    allTypes.push(`annual${spec.yahooKey}`, `quarterly${spec.yahooKey}`);
  }

  const p1 = Math.floor(new Date("2020-01-01T00:00:00Z").getTime() / 1000);
  const p2 = Math.floor(Date.now() / 1000);
  const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(
    yahooSym
  )}?type=${encodeURIComponent(allTypes.join(","))}&period1=${p1}&period2=${p2}`;

  const res = await fetch(url, { headers: { "User-Agent": YAHOO_UA } });
  if (!res.ok) {
    throw new Error(`Yahoo Fundamentals HTTP ${res.status} untuk ${yahooSym}`);
  }

  const json = (await res.json()) as YahooTimeseriesResponse;
  return parseYahooTimeseriesToPeriods(json, params.defaultCurrency ?? "IDR");
}
