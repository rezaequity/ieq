export type SupportedExchangeCode =
  | "IDX"
  | "NSE"
  | "NASDAQ"
  | "NYSE"
  | "BSE"
  | "SET"
  | "MYX";

export interface ExchangeConfig {
  code: SupportedExchangeCode;
  micCode: string;
  name: string;
  countryCode: string;
  countryName: string;
  region: "ASEAN" | "SOUTH_ASIA" | "NORTH_AMERICA";
  currencyCode: string;
  accountingStandard: "PSAK" | "IND_AS" | "US_GAAP" | "TFRS" | "MFRS";
  fiscalYearEndMonth: number;
  yahooSuffix: string;
  priorityOrder: number;
  defaultIndices: { code: string; name: string }[];
}

export const SUPPORTED_EXCHANGES: ExchangeConfig[] = [
  {
    code: "IDX",
    micCode: "XIDX",
    name: "Indonesia Stock Exchange",
    countryCode: "ID",
    countryName: "Indonesia",
    region: "ASEAN",
    currencyCode: "IDR",
    accountingStandard: "PSAK",
    fiscalYearEndMonth: 12,
    yahooSuffix: ".JK",
    priorityOrder: 1,
    defaultIndices: [
      { code: "LQ45", name: "IDX LQ45" },
      { code: "IDX80", name: "IDX80" },
    ],
  },
  {
    code: "NSE",
    micCode: "XNSE",
    name: "National Stock Exchange of India",
    countryCode: "IN",
    countryName: "India",
    region: "SOUTH_ASIA",
    currencyCode: "INR",
    accountingStandard: "IND_AS",
    fiscalYearEndMonth: 3,
    yahooSuffix: ".NS",
    priorityOrder: 2,
    defaultIndices: [
      { code: "NIFTY50", name: "NIFTY 50" },
      { code: "NIFTY500", name: "NIFTY 500" },
    ],
  },
  {
    code: "NASDAQ",
    micCode: "XNAS",
    name: "Nasdaq Stock Market",
    countryCode: "US",
    countryName: "United States",
    region: "NORTH_AMERICA",
    currencyCode: "USD",
    accountingStandard: "US_GAAP",
    fiscalYearEndMonth: 12,
    yahooSuffix: "",
    priorityOrder: 3,
    defaultIndices: [{ code: "NDX100", name: "NASDAQ-100" }],
  },
  {
    code: "NYSE",
    micCode: "XNYS",
    name: "New York Stock Exchange",
    countryCode: "US",
    countryName: "United States",
    region: "NORTH_AMERICA",
    currencyCode: "USD",
    accountingStandard: "US_GAAP",
    fiscalYearEndMonth: 12,
    yahooSuffix: "",
    priorityOrder: 4,
    defaultIndices: [{ code: "SP500", name: "S&P 500" }],
  },
  {
    code: "BSE",
    micCode: "XBOM",
    name: "BSE India (Bombay Stock Exchange)",
    countryCode: "IN",
    countryName: "India",
    region: "SOUTH_ASIA",
    currencyCode: "INR",
    accountingStandard: "IND_AS",
    fiscalYearEndMonth: 3,
    yahooSuffix: ".BO",
    priorityOrder: 5,
    defaultIndices: [{ code: "SENSEX", name: "BSE SENSEX 30" }],
  },
  {
    code: "SET",
    micCode: "XBKK",
    name: "Stock Exchange of Thailand",
    countryCode: "TH",
    countryName: "Thailand",
    region: "ASEAN",
    currencyCode: "THB",
    accountingStandard: "TFRS",
    fiscalYearEndMonth: 12,
    yahooSuffix: ".BK",
    priorityOrder: 6,
    defaultIndices: [
      { code: "SET50", name: "SET50" },
      { code: "SET100", name: "SET100" },
    ],
  },
  {
    code: "MYX",
    micCode: "XKLS",
    name: "Bursa Malaysia",
    countryCode: "MY",
    countryName: "Malaysia",
    region: "ASEAN",
    currencyCode: "MYR",
    accountingStandard: "MFRS",
    fiscalYearEndMonth: 12,
    yahooSuffix: ".KL",
    priorityOrder: 7,
    defaultIndices: [{ code: "KLCI", name: "FTSE Bursa KLCI" }],
  },
];

export const EXCHANGE_BY_CODE: Record<string, ExchangeConfig> = Object.fromEntries(
  SUPPORTED_EXCHANGES.map((e) => [e.code, e])
);

export function resolveExchangeConfig(rawCode?: string | null): ExchangeConfig {
  const clean = String(rawCode ?? "IDX").trim().toUpperCase();
  if (clean === "KLSE" || clean === "BURSA") return EXCHANGE_BY_CODE.MYX;
  if (clean === "XNAS" || clean === "NMS" || clean === "NGS") return EXCHANGE_BY_CODE.NASDAQ;
  if (clean === "XNYS") return EXCHANGE_BY_CODE.NYSE;
  if (clean === "XNSE") return EXCHANGE_BY_CODE.NSE;
  if (clean === "XBOM") return EXCHANGE_BY_CODE.BSE;
  if (clean === "XBKK") return EXCHANGE_BY_CODE.SET;
  return EXCHANGE_BY_CODE[clean] ?? EXCHANGE_BY_CODE.IDX;
}

/**
 * Computes collision-safe storage ticker for `companies.primary_ticker` & `canonical_symbol`.
 * - IDX keeps bare ticker ("BBCA") in primary_ticker for 100% backward compatibility with /companies/BBCA.
 * - Non-IDX exchanges store "EXCHANGE:TICKER" (e.g. "NSE:RELIANCE", "NASDAQ:AAPL") to prevent cross-exchange collisions.
 */
export function buildStorageKeys(exchangeCode: string, rawTicker: string): {
  exchangeCode: string;
  bareTicker: string;
  primaryTickerKey: string;
  canonicalSymbol: string;
} {
  const ex = resolveExchangeConfig(exchangeCode).code;
  const bareTicker = rawTicker
    .trim()
    .toUpperCase()
    .replace(/\.(JK|NS|BO|BK|KL)$/i, "");
  const canonicalSymbol = `${ex}:${bareTicker}`;
  const primaryTickerKey = ex === "IDX" ? bareTicker : canonicalSymbol;
  return {
    exchangeCode: ex,
    bareTicker,
    primaryTickerKey,
    canonicalSymbol,
  };
}

export function normalizeIsin(raw?: string | null): string | null {
  const cleaned = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (!cleaned) return null;
  // Standard ISO 6166 ISIN: 2-letter country + 9 alphanumeric + 1 check digit = 12 chars
  if (/^[A-Z]{2}[A-Z0-9]{10}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function isValidMultiExchangeTicker(ticker: string): boolean {
  // Supports 1-letter US tickers (F, T, V, C), NSE ampersand (M&M), BSE 6-digit (500325), MYX 4-digit (1155)
  return /^[A-Z0-9.&-]{1,16}$/.test(ticker);
}

/**
 * Generates an official, ready-to-import CSV template tailored for each exchange.
 */
export function buildExchangeCsvTemplate(exchangeCodeRaw?: string | null): string {
  const ex = resolveExchangeConfig(exchangeCodeRaw);
  const header = [
    "Ticker",
    "Company Name",
    "Stock Exchange",
    "Country",
    "ISIN",
    "Index",
    "Local Industry",
    "GICS Sub-Industry Code",
    "Website",
    "Listing Board",
    "Data Source",
    "Status",
  ].join(",");

  const samplesByExchange: Record<SupportedExchangeCode, string[][]> = {
    NSE: [
      ["RELIANCE", '"Reliance Industries Limited"', "NSE", "India", "INE002A01018", "NIFTY50", '"Integrated Oil & Gas"', "10102010", "https://www.ril.com", "EQ", '"NSE NIFTY 50 Official CSV"', "Active"],
      ["TCS", '"Tata Consultancy Services Limited"', "NSE", "India", "INE467B01029", "NIFTY50", '"Computers - Software & Consulting"', "45102010", "https://www.tcs.com", "EQ", '"NSE NIFTY 50 Official CSV"', "Active"],
      ["HDFCBANK", '"HDFC Bank Limited"', "NSE", "India", "INE040A01034", "NIFTY50", '"Private Sector Bank"', "40101010", "https://www.hdfcbank.com", "EQ", '"NSE NIFTY 50 Official CSV"', "Active"],
    ],
    NASDAQ: [
      ["AAPL", '"Apple Inc."', "NASDAQ", "United States", "US0378331005", "NDX100", '"Computer Manufacturing"', "45202030", "https://www.apple.com", "Global Select", '"NASDAQ-100 Constituents CSV"', "Active"],
      ["MSFT", '"Microsoft Corporation"', "NASDAQ", "United States", "US5949181045", "NDX100", '"Computer Software: Prepackaged Software"', "45103020", "https://www.microsoft.com", "Global Select", '"NASDAQ-100 Constituents CSV"', "Active"],
      ["NVDA", '"NVIDIA Corporation"', "NASDAQ", "United States", "US67066G1040", "NDX100", '"Semiconductors"', "45301020", "https://www.nvidia.com", "Global Select", '"NASDAQ-100 Constituents CSV"', "Active"],
    ],
    NYSE: [
      ["JPM", '"JPMorgan Chase & Co."', "NYSE", "United States", "US46625H1005", "SP500", '"Major Banks"', "40101010", "https://www.jpmorganchase.com", "Main", '"NYSE S&P 500 Constituents CSV"', "Active"],
      ["XOM", '"Exxon Mobil Corporation"', "NYSE", "United States", "US30231G1022", "SP500", '"Integrated oil Companies"', "10102010", "https://corporate.exxonmobil.com", "Main", '"NYSE S&P 500 Constituents CSV"', "Active"],
    ],
    BSE: [
      ["500325", '"Reliance Industries Limited"', "BSE", "India", "INE002A01018", "SENSEX", '"Integrated Oil & Gas"', "10102010", "https://www.ril.com", "Group A", '"BSE SENSEX CSV (Auto-Merge ISIN w/ NSE)"', "Active"],
      ["532540", '"Tata Consultancy Services Limited"', "BSE", "India", "INE467B01029", "SENSEX", '"Computers - Software & Consulting"', "45102010", "https://www.tcs.com", "Group A", '"BSE SENSEX CSV (Auto-Merge ISIN w/ NSE)"', "Active"],
    ],
    SET: [
      ["PTT", '"PTT Public Company Limited"', "SET", "Thailand", "TH0646010Z00", "SET50", '"Energy & Utilities"', "10102010", "https://www.pttplc.com", "SET", '"SET50 Official CSV"', "Active"],
      ["BBL", '"Bangkok Bank Public Company Limited"', "SET", "Thailand", "TH0001010006", "SET50", '"Banking"', "40101010", "https://www.bangkokbank.com", "SET", '"SET50 Official CSV"', "Active"],
    ],
    MYX: [
      ["1155", '"Malayan Banking Berhad"', "MYX", "Malaysia", "MYL1155OO000", "KLCI", '"Financial Services"', "40101010", "https://www.maybank.com", "Main Market", '"FBM KLCI Official CSV"', "Active"],
      ["1295", '"Public Bank Berhad"', "MYX", "Malaysia", "MYL1295OO004", "KLCI", '"Financial Services"', "40101010", "https://www.publicbankgroup.com", "Main Market", '"FBM KLCI Official CSV"', "Active"],
    ],
    IDX: [
      ["BBCA", '"Bank Central Asia Tbk."', "IDX", "Indonesia", "ID1000109507", "LQ45", '"Banks"', "40101010", "https://www.bca.co.id", "Utama", '"IDX LQ45 Official CSV"', "Active"],
      ["TLKM", '"Telkom Indonesia (Persero) Tbk."', "IDX", "Indonesia", "ID1000129000", "LQ45", '"Telecommunication"', "50101020", "https://www.telkom.co.id", "Utama", '"IDX LQ45 Official CSV"', "Active"],
    ],
  };

  const rows = (samplesByExchange[ex.code] ?? samplesByExchange.IDX).map((cols) => cols.join(","));
  return `${header}\n${rows.join("\n")}\n`;
}
