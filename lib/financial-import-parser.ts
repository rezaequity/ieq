import { parseCsvMatrix, parseXlsxMatrix } from "@/lib/gics-import-parser";
import { unitScaleToBaseMultiplier } from "@/lib/financial-engine";

export type FinancialStatementType = "IS" | "BS" | "CF";
export type DetectedCsvFormat = "long" | "wide" | "legacy";
export type ReportingFreq = "annual" | "quarterly" | "ytd" | "ttm";
export type PeriodBasisType = "standalone" | "ytd" | "annual" | "ttm" | "unclear";

export interface StagedFinancialRow {
  rowIndex: number;
  sourceFile: string;
  ticker: string;
  statementType: FinancialStatementType;
  sourceLabel: string;
  sourceLabelNormalized: string;
  rawValue: number | null;
  baseValue: number | null;
  suggestedMetricCode: string | null;
  mappingConfidence: number; // 0..100
  mappingSource: "saved_rule" | "builtin_alias" | "unmapped";
  isSubtotal: boolean;
  // Per-row period metadata
  periodKey: string;
  periodLabel: string;
  reportingFrequency: ReportingFreq;
  periodBasis: PeriodBasisType;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  sourceUnitScale: string;
  hasError?: boolean;
  errorMessage?: string;
}

export interface StagedPeriodGroup {
  periodKey: string;
  ticker: string;
  periodLabel: string;
  reportingFrequency: ReportingFreq;
  periodBasis: PeriodBasisType;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  sourceUnitScale: string;
  statementTypes: FinancialStatementType[];
  rows: StagedFinancialRow[];
  mappedCount: number;
  unmappedCount: number;
  errorCount: number;
  warningCount: number;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  code: string;
  messageId: string;
  messageEn: string;
  rowIndex?: number;
  periodKey?: string;
  sourceFile?: string;
}

export interface StagedFinancialImportPreview {
  detectedFormat: DetectedCsvFormat;
  detectedDelimiter: "," | ";" | "\t";
  multiPeriodDetected: boolean;
  detectedTickers: string[];
  detectedYears: number[];
  detectedQuarters: string[];
  detectedStatements: FinancialStatementType[];
  detectedMetadata: {
    filename: string;
    statementType: FinancialStatementType;
    reportingFrequency: ReportingFreq;
    periodBasis: PeriodBasisType;
    fiscalYear: number;
    fiscalQuarter: number | null;
    periodEnd: string;
    currencyCode: string;
    sourceUnitScale: string;
  };
  periodGroups: StagedPeriodGroup[];
  rows: StagedFinancialRow[];
  summary: {
    totalFiles: number;
    totalPeriods: number;
    totalRows: number;
    validRows: number;
    mappedRows: number;
    unmappedRows: number;
    errorCount: number;
    warningCount: number;
  };
  issues: ValidationIssue[];
}

export function normalizeAccountLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[()[\].,:/\\\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BUILTIN_ACCOUNT_ALIASES: Array<{
  metricCode: string;
  statementType: FinancialStatementType;
  isSubtotal?: boolean;
  aliases: string[];
}> = [
  { metricCode: "REV_TOTAL", statementType: "IS", isSubtotal: true, aliases: ["total pendapatan", "pendapatan", "pendapatan usaha", "penjualan", "penjualan neto", "penjualan dan pendapatan usaha", "total revenue", "revenue", "net sales", "sales"] },
  { metricCode: "COGS", statementType: "IS", aliases: ["total beban pokok penjualan", "beban pokok penjualan", "beban pokok pendapatan", "harga pokok penjualan", "cost of revenue", "cost of goods sold", "cogs"] },
  { metricCode: "GROSS_PROFIT", statementType: "IS", isSubtotal: true, aliases: ["laba kotor", "laba bruto", "gross profit"] },
  { metricCode: "OPEX_TOTAL", statementType: "IS", aliases: ["total beban usaha", "beban usaha", "beban operasional", "total operating expenses", "operating expenses"] },
  { metricCode: "OPEX_SELLING", statementType: "IS", aliases: ["beban penjualan", "beban penjualan dan pemasaran", "selling expenses", "selling and marketing expenses"] },
  { metricCode: "OPEX_GA", statementType: "IS", aliases: ["beban umum dan administrasi", "general and administrative expenses", "g a expenses"] },
  { metricCode: "EBIT", statementType: "IS", isSubtotal: true, aliases: ["laba usaha", "laba operasional", "operating income", "operating profit", "ebit"] },
  { metricCode: "EBITDA", statementType: "IS", aliases: ["ebitda"] },
  { metricCode: "OTHER_INC_EXP", statementType: "IS", aliases: ["penghasilan beban lain lain", "pendapatan beban lain lain", "other income expenses"] },
  { metricCode: "INTEREST_INCOME_NF", statementType: "IS", aliases: ["pendapatan bunga", "penghasilan bunga", "interest income"] },
  { metricCode: "FINANCE_COST", statementType: "IS", aliases: ["biaya keuangan", "beban keuangan", "beban bunga", "finance costs", "interest expense"] },
  { metricCode: "EBT", statementType: "IS", isSubtotal: true, aliases: ["laba sebelum pajak", "laba sebelum pajak penghasilan", "income before tax", "profit before tax", "ebt"] },
  { metricCode: "TAX_EXPENSE", statementType: "IS", aliases: ["beban pajak penghasilan", "beban pajak", "income tax expense", "tax expense"] },
  { metricCode: "NET_INCOME", statementType: "IS", isSubtotal: true, aliases: ["laba bersih tahun berjalan", "laba bersih periode berjalan", "laba periode berjalan", "laba bersih", "net income", "profit for the period"] },
  { metricCode: "NET_INCOME_PARENT", statementType: "IS", isSubtotal: true, aliases: ["laba bersih yang dapat diatribusikan kepada pemilik entitas induk", "laba diatribusikan ke pemilik entitas induk", "net income attributable to parent", "net profit attributable to owners"] },
  { metricCode: "NCI_INCOME", statementType: "IS", aliases: ["hak minoritas", "kepentingan nonpengendali", "non controlling interest"] },
  { metricCode: "EPS_BASIC", statementType: "IS", aliases: ["laba per saham dasar", "eps dasar", "basic eps", "earnings per share"] },
  // Banking IS
  { metricCode: "BANK_NII", statementType: "IS", isSubtotal: true, aliases: ["pendapatan bunga bersih", "pendapatan bunga dan syariah bersih", "net interest income", "nii"] },
  { metricCode: "BANK_NON_INT_INCOME", statementType: "IS", aliases: ["pendapatan operasional selain bunga", "pendapatan non bunga", "non interest income", "fee and commission income"] },
  { metricCode: "BANK_PPOP", statementType: "IS", isSubtotal: true, aliases: ["ppop", "laba operasional sebelum pencadangan", "pre provision operating profit"] },
  { metricCode: "BANK_PROVISION", statementType: "IS", aliases: ["beban pencadangan kerugian kredit", "ckpn", "beban kerugian penurunan nilai", "provision for credit losses", "impairment losses"] },
  // Balance Sheet
  { metricCode: "CASH_AND_EQUIV", statementType: "BS", aliases: ["kas dan setara kas", "cash and cash equivalents", "cash equivalents"] },
  { metricCode: "ACCOUNTS_RECEIVABLE", statementType: "BS", aliases: ["piutang usaha", "trade receivables", "accounts receivable"] },
  { metricCode: "INVENTORIES", statementType: "BS", aliases: ["persediaan", "inventories", "inventory"] },
  { metricCode: "CURRENT_ASSETS", statementType: "BS", isSubtotal: true, aliases: ["total aset lancar", "jumlah aset lancar", "total current assets", "current assets"] },
  { metricCode: "PPE_NET", statementType: "BS", aliases: ["aset tetap", "aset tetap neto", "property plant and equipment"] },
  { metricCode: "BANK_GROSS_LOANS", statementType: "BS", aliases: ["kredit yang diberikan", "kredit yang diberikan bruto", "gross loans", "loans and financing"] },
  { metricCode: "BANK_DEPOSITS", statementType: "BS", aliases: ["dana pihak ketiga", "dpk", "simpanan nasabah", "customer deposits", "total deposits"] },
  { metricCode: "BANK_CASA", statementType: "BS", aliases: ["casa", "dana murah", "giro dan tabungan"] },
  { metricCode: "TOTAL_ASSETS", statementType: "BS", isSubtotal: true, aliases: ["total aset", "jumlah aset", "total assets"] },
  { metricCode: "CURRENT_LIABILITIES", statementType: "BS", isSubtotal: true, aliases: ["total liabilitas jangka pendek", "jumlah liabilitas jangka pendek", "total current liabilities", "current liabilities"] },
  { metricCode: "TOTAL_DEBT", statementType: "BS", aliases: ["total utang berbunga", "total utang", "total debt", "interest bearing debt"] },
  { metricCode: "TOTAL_LIABILITIES", statementType: "BS", isSubtotal: true, aliases: ["total liabilitas", "jumlah liabilitas", "total liabilities"] },
  { metricCode: "TOTAL_EQUITY", statementType: "BS", isSubtotal: true, aliases: ["total ekuitas", "jumlah ekuitas", "total equity"] },
  { metricCode: "EQUITY_PARENT", statementType: "BS", aliases: ["ekuitas yang dapat diatribusikan kepada pemilik entitas induk", "equity attributable to parent"] },
  { metricCode: "SHARES_OUTSTANDING", statementType: "BS", aliases: ["jumlah saham beredar", "saham beredar", "shares outstanding"] },
  // Cash Flow
  { metricCode: "OCF", statementType: "CF", isSubtotal: true, aliases: ["arus kas dari aktivitas operasi", "kas bersih diperoleh dari aktivitas operasi", "operating cash flow", "cash flows from operating activities"] },
  { metricCode: "CAPEX", statementType: "CF", aliases: ["belanja modal", "perolehan aset tetap", "capex", "capital expenditure"] },
  { metricCode: "ICF", statementType: "CF", isSubtotal: true, aliases: ["arus kas dari aktivitas investasi", "investing cash flow"] },
  { metricCode: "DIVIDENDS_PAID", statementType: "CF", aliases: ["pembayaran dividen", "dividen kas", "dividends paid"] },
  { metricCode: "CFF", statementType: "CF", isSubtotal: true, aliases: ["arus kas dari aktivitas pendanaan", "financing cash flow"] },
  { metricCode: "FCF", statementType: "CF", isSubtotal: true, aliases: ["arus kas bebas", "free cash flow", "fcf"] },
];

export function suggestMetricMapping(params: {
  sourceLabel: string;
  statementType: FinancialStatementType;
  archetype: string;
  savedRules?: Map<string, string>;
}): { metricCode: string | null; confidence: number; source: "saved_rule" | "builtin_alias" | "unmapped"; isSubtotal: boolean } {
  const norm = normalizeAccountLabel(params.sourceLabel);
  if (!norm) {
    return { metricCode: null, confidence: 0, source: "unmapped", isSubtotal: false };
  }

  const saved = params.savedRules?.get(`${params.statementType}|${norm}`) ?? params.savedRules?.get(norm);
  if (saved) {
    return { metricCode: saved, confidence: 100, source: "saved_rule", isSubtotal: false };
  }

  if (params.archetype === "bank" && params.statementType === "IS") {
    if (norm === "pendapatan bunga" || norm === "interest income") {
      return { metricCode: "BANK_INT_INCOME", confidence: 98, source: "builtin_alias", isSubtotal: false };
    }
    if (norm === "beban bunga" || norm === "interest expense") {
      return { metricCode: "BANK_INT_EXPENSE", confidence: 98, source: "builtin_alias", isSubtotal: false };
    }
    if (norm === "beban operasional lainnya" || norm === "beban operasional" || norm === "operating expenses") {
      return { metricCode: "BANK_OPEX", confidence: 96, source: "builtin_alias", isSubtotal: false };
    }
  }

  for (const entry of BUILTIN_ACCOUNT_ALIASES) {
    if (entry.statementType !== params.statementType) continue;
    if (entry.aliases.includes(norm)) {
      return {
        metricCode: entry.metricCode,
        confidence: 99,
        source: "builtin_alias",
        isSubtotal: Boolean(entry.isSubtotal),
      };
    }
  }
  for (const entry of BUILTIN_ACCOUNT_ALIASES) {
    if (entry.statementType !== params.statementType) continue;
    if (entry.aliases.some((a) => a.length >= 6 && (norm.includes(a) || a.includes(norm)))) {
      return {
        metricCode: entry.metricCode,
        confidence: 86,
        source: "builtin_alias",
        isSubtotal: Boolean(entry.isSubtotal),
      };
    }
  }

  return { metricCode: null, confidence: 0, source: "unmapped", isSubtotal: false };
}

/**
 * Detect CSV delimiter automatically among comma (','), semicolon (';'), or tab ('\t').
 */
export function detectCsvDelimiter(text: string): "," | ";" | "\t" {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  const counts: Record<"," | ";" | "\t", number> = {
    ",": (firstLine.match(/,/g) ?? []).length,
    ";": (firstLine.match(/;/g) ?? []).length,
    "\t": (firstLine.match(/\t/g) ?? []).length,
  };
  if (counts["\t"] > counts[","] && counts["\t"] >= counts[";"]) return "\t";
  if (counts[";"] > counts[","]) return ";";
  return ",";
}

/**
 * Parse delimited text respecting quoted cells for ',', ';', or '\t'.
 */
export function parseDelimitedMatrix(text: string, delimiter: "," | ";" | "\t"): string[][] {
  if (delimiter === ",") return parseCsvMatrix(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/**
 * Robust accounting number parser supporting:
 * - negatives: -49773
 * - accounting parentheses: (49,773) or (49.773,50)
 * - US thousands/decimal: 53,752.50
 * - Indonesian/EU thousands/decimal: 53.752,50
 */
export function parseAccountingInputNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "-" || s === "—" || s.toLowerCase() === "null" || s.toLowerCase() === "n/a") return null;
  const isParenNeg = s.startsWith("(") && s.endsWith(")");
  let inner = isParenNeg ? s.slice(1, -1).trim() : s;
  inner = inner.replace(/\s+/g, "");

  // Reject obviously non-numeric strings (URLs, text labels)
  if (!/^[+-]?[\d.,]+$/.test(inner)) return null;

  const hasComma = inner.includes(",");
  const hasDot = inner.includes(".");

  if (hasComma && hasDot) {
    const lastComma = inner.lastIndexOf(",");
    const lastDot = inner.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Indonesian/EU: 53.752,50 -> 53752.50
      inner = inner.replace(/\./g, "").replace(",", ".");
    } else {
      // US: 53,752.50 -> 53752.50
      inner = inner.replace(/,/g, "");
    }
  } else if (hasComma) {
    // Check if comma looks like decimal (1-2 digits after single comma) vs thousands (3 digits)
    const parts = inner.split(",");
    if (parts.length === 2 && parts[1].length <= 2 && parts[0].length <= 3) {
      inner = `${parts[0]}.${parts[1]}`;
    } else {
      inner = inner.replace(/,/g, "");
    }
  } else if (hasDot) {
    const parts = inner.split(".");
    if (parts.length > 2) {
      // Multiple dots => Indonesian thousands separator (e.g. 1.250.000)
      inner = inner.replace(/\./g, "");
    }
  }

  const n = Number(inner);
  if (!Number.isFinite(n)) return null;
  return isParenNeg ? -Math.abs(n) : n;
}

export interface ParsedPeriodSpec {
  reportingFrequency: ReportingFreq;
  periodBasis: PeriodBasisType;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  periodLabel: string;
}

export function defaultPeriodEnd(year: number, quarter: number | null): string {
  if (quarter === 1) return `${year}-03-31`;
  if (quarter === 2) return `${year}-06-30`;
  if (quarter === 3) return `${year}-09-30`;
  return `${year}-12-31`;
}

/**
 * Parse wide column headers or period strings such as:
 * "2026-Q1", "Q3 2026", "2026Q2", "FY2025", "2025-FY", "2025", "TTM 2026", "2026-Q3-YTD", "9M 2026", "6M2026"
 */
export function parsePeriodToken(raw: string): ParsedPeriodSpec | null {
  const s = raw.trim().toUpperCase().replace(/_/g, " ");
  if (!s) return null;

  // YTD patterns: "9M 2026", "2026-9M", "2026-Q3-YTD", "Q2 2026 YTD"
  const ytdM = s.match(/\b(3|6|9|12)M[\s-]*((?:19|20)\d{2})\b/) ?? s.match(/\b((?:19|20)\d{2})[\s-]*(3|6|9|12)M\b/);
  if (ytdM) {
    const isMonthFirst = ytdM[1].length <= 2;
    const months = Number(isMonthFirst ? ytdM[1] : ytdM[2]);
    const year = Number(isMonthFirst ? ytdM[2] : ytdM[1]);
    const q = Math.round(months / 3);
    return {
      reportingFrequency: "ytd",
      periodBasis: "ytd",
      fiscalYear: year,
      fiscalQuarter: q,
      periodEnd: defaultPeriodEnd(year, q),
      periodLabel: `Q${q} ${year} (YTD)`,
    };
  }

  const isYtdFlag = /\bYTD\b/.test(s);
  const isTtmFlag = /\bTTM\b/.test(s);

  // Quarter patterns: "2026-Q1", "2026 Q1", "2026Q1", "Q1 2026", "Q1-2026"
  const qMatchA = s.match(/\b((?:19|20)\d{2})[\s-]*Q([1-4])\b/);
  const qMatchB = s.match(/\bQ([1-4])[\s-]*((?:19|20)\d{2})\b/);
  if (qMatchA || qMatchB) {
    const year = Number(qMatchA ? qMatchA[1] : qMatchB![2]);
    const q = Number(qMatchA ? qMatchA[2] : qMatchB![1]);
    const freq: ReportingFreq = isYtdFlag ? "ytd" : isTtmFlag ? "ttm" : "quarterly";
    const basis: PeriodBasisType = isYtdFlag ? "ytd" : isTtmFlag ? "ttm" : "standalone";
    return {
      reportingFrequency: freq,
      periodBasis: basis,
      fiscalYear: year,
      fiscalQuarter: q,
      periodEnd: defaultPeriodEnd(year, q),
      periodLabel: isYtdFlag ? `Q${q} ${year} (YTD)` : isTtmFlag ? `TTM Q${q} ${year}` : `Q${q} ${year}`,
    };
  }

  // Annual / FY patterns: "FY2025", "FY 2025", "2025-FY", "2025 ANNUAL", or bare year "2025"
  const fyMatch = s.match(/^(?:FY[\s-]*)?((?:19|20)\d{2})(?:[\s-]*(?:FY|ANNUAL|TAHUNAN))?$/);
  if (fyMatch) {
    const year = Number(fyMatch[1]);
    return {
      reportingFrequency: isTtmFlag ? "ttm" : "annual",
      periodBasis: isTtmFlag ? "ttm" : "annual",
      fiscalYear: year,
      fiscalQuarter: null,
      periodEnd: `${year}-12-31`,
      periodLabel: `FY ${year}`,
    };
  }

  if (isTtmFlag) {
    const yMatch = s.match(/((?:19|20)\d{2})/);
    const year = yMatch ? Number(yMatch[1]) : new Date().getFullYear();
    return {
      reportingFrequency: "ttm",
      periodBasis: "ttm",
      fiscalYear: year,
      fiscalQuarter: null,
      periodEnd: `${year}-12-31`,
      periodLabel: `TTM ${year}`,
    };
  }

  return null;
}

function parseStatementType(raw: string, fallback: FinancialStatementType): FinancialStatementType {
  const s = raw.trim().toUpperCase();
  if (s === "BS" || s === "NERACA" || s === "BALANCE SHEET" || s === "POSISI KEUANGAN") return "BS";
  if (s === "CF" || s === "ARUS KAS" || s === "CASH FLOW") return "CF";
  if (s === "IS" || s === "LABA RUGI" || s === "INCOME STATEMENT") return "IS";
  return fallback;
}

function buildPeriodKey(ticker: string, freq: ReportingFreq, basis: PeriodBasisType, fy: number, fq: number | null): string {
  return `${ticker}|${freq}|${basis}|${fy}|${fq ?? 0}`;
}

export interface MultiFileImportInput {
  filename: string;
  content: string | Uint8Array;
}

/**
 * Multi-file, multi-quarter, long/wide/legacy CSV & Excel parser and validator.
 */
export async function parseAndStageFinancialReports(params: {
  files: MultiFileImportInput[];
  defaultTicker: string;
  archetype: string;
  statementTypeHint?: FinancialStatementType;
  reportingFrequency?: ReportingFreq;
  periodBasis?: PeriodBasisType;
  fiscalYear?: number;
  fiscalQuarter?: number | null;
  periodEnd?: string;
  currencyCode?: string;
  sourceUnitScale?: string;
  savedRules?: Map<string, string>;
}): Promise<StagedFinancialImportPreview> {
  const defaultTicker = params.defaultTicker.trim().toUpperCase() || "UNKNOWN";
  const defaultYear = params.fiscalYear ?? new Date().getFullYear();
  const defaultFreq: ReportingFreq = params.reportingFrequency ?? "quarterly";
  const defaultQuarter = defaultFreq === "annual" || defaultFreq === "ttm" ? null : params.fiscalQuarter ?? 3;
  const defaultBasis: PeriodBasisType =
    params.periodBasis ??
    (defaultFreq === "annual" ? "annual" : defaultFreq === "ytd" ? "ytd" : defaultFreq === "ttm" ? "ttm" : "standalone");
  const defaultEnd = params.periodEnd ?? defaultPeriodEnd(defaultYear, defaultQuarter);
  const defaultCurrency = (params.currencyCode ?? "IDR").toUpperCase();
  const defaultScale = params.sourceUnitScale ?? "IDR_BN";
  const stmtFallback = params.statementTypeHint ?? "IS";

  const allRows: StagedFinancialRow[] = [];
  const issues: ValidationIssue[] = [];
  let detectedFormat: DetectedCsvFormat = "legacy";
  let detectedDelimiter: "," | ";" | "\t" = ",";

  for (const file of params.files) {
    const lower = file.filename.toLowerCase();
    let matrix: string[][] = [];
    if (lower.endsWith(".xlsx") && file.content instanceof Uint8Array) {
      matrix = await parseXlsxMatrix(file.content, 0);
    } else {
      const text =
        typeof file.content === "string"
          ? file.content
          : new TextDecoder("utf-8").decode(file.content);
      detectedDelimiter = detectCsvDelimiter(text);
      matrix = parseDelimitedMatrix(text, detectedDelimiter);
    }

    if (matrix.length < 2) {
      issues.push({
        severity: "error",
        code: "EMPTY_FILE",
        sourceFile: file.filename,
        messageId: `File "${file.filename}" kosong atau tidak memiliki baris data di bawah header.`,
        messageEn: `File "${file.filename}" is empty or has no data rows.`,
      });
      continue;
    }

    const rawHeaders = matrix[0];
    const headers = rawHeaders.map((h) => normalizeAccountLabel(h).replace(/\s+/g, "_"));
    const findCol = (aliases: string[]): number => {
      for (const a of aliases) {
        const i = headers.indexOf(a);
        if (i !== -1) return i;
      }
      return -1;
    };

    const tickerIdx = findCol(["ticker", "symbol", "emiten", "kode_saham"]);
    const yearIdx = findCol(["year", "fiscal_year", "tahun", "fy"]);
    const quarterIdx = findCol(["quarter", "fiscal_quarter", "kuartal", "q", "periode_kuartal"]);
    const periodColIdx = findCol(["period", "periode", "fiscal_period"]);
    const periodEndIdx = findCol(["period_end", "tanggal_akhir", "end_date"]);
    const basisIdx = findCol(["period_basis", "basis", "basis_periode"]);
    const currIdx = findCol(["currency", "currency_code", "mata_uang"]);
    const unitIdx = findCol(["unit_scale", "unit", "satuan", "skala"]);
    const stmtIdx = findCol(["statement_type", "laporan", "statement", "jenis_laporan"]);
    const labelIdx = findCol(["account_label", "account_name", "akun", "nama_akun", "account", "pos", "line_item"]);
    const valIdx = findCol(["value", "nilai", "amount", "nominal", "angka"]);
    const codeIdx = findCol(["metric_code", "kode_akun", "code"]);

    // Detect WIDE format: >= 1 column header parses as a valid period token (e.g. "2026-Q1", "FY2025", "Q3 2026")
    const widePeriodCols: Array<{ colIndex: number; spec: ParsedPeriodSpec }> = [];
    for (let c = 0; c < rawHeaders.length; c++) {
      if (c === tickerIdx || c === stmtIdx || c === labelIdx || c === codeIdx || c === currIdx || c === unitIdx) {
        continue;
      }
      const spec = parsePeriodToken(rawHeaders[c]);
      if (spec) widePeriodCols.push({ colIndex: c, spec });
    }

    const isWide = widePeriodCols.length >= 1 && valIdx === -1;
    const isLong = !isWide && (yearIdx !== -1 || quarterIdx !== -1 || periodColIdx !== -1 || tickerIdx !== -1);

    if (isWide) detectedFormat = "wide";
    else if (isLong && detectedFormat !== "wide") detectedFormat = "long";

    const effLabelIdx = labelIdx !== -1 ? labelIdx : stmtIdx === 0 ? 1 : 0;

    for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
      const r = matrix[rIdx];
      if (!r.some((c) => c.trim() !== "")) continue;

      const sourceLabel = (r[effLabelIdx] ?? "").trim();
      if (!sourceLabel) continue;

      const rowTicker = (tickerIdx !== -1 ? r[tickerIdx] : "").trim().toUpperCase() || defaultTicker;
      const statementType = parseStatementType(stmtIdx !== -1 ? (r[stmtIdx] ?? "") : "", stmtFallback);
      const rowCurr = (currIdx !== -1 ? r[currIdx] : "").trim().toUpperCase() || defaultCurrency;
      const rowScale = (unitIdx !== -1 ? r[unitIdx] : "").trim() || defaultScale;
      const mult = unitScaleToBaseMultiplier(rowScale);
      const explicitCode = codeIdx !== -1 ? (r[codeIdx] ?? "").trim().toUpperCase() : "";

      const suggestion = explicitCode
        ? { metricCode: explicitCode, confidence: 100, source: "saved_rule" as const, isSubtotal: false }
        : suggestMetricMapping({
            sourceLabel,
            statementType,
            archetype: params.archetype,
            savedRules: params.savedRules,
          });

      if (isWide) {
        for (const wc of widePeriodCols) {
          const rawStr = (r[wc.colIndex] ?? "").trim();
          const rawValue = parseAccountingInputNumber(rawStr);
          let hasError = false;
          let errorMessage: string | undefined;

          if (rawStr && rawStr !== "-" && rawStr !== "—" && rawValue === null) {
            hasError = true;
            errorMessage = `Baris ${rIdx + 1} (${wc.spec.periodLabel}, "${sourceLabel}"): format angka "${rawStr}" tidak valid.`;
            issues.push({
              severity: "error",
              code: "INVALID_NUMBER",
              rowIndex: rIdx + 1,
              sourceFile: file.filename,
              periodKey: buildPeriodKey(rowTicker, wc.spec.reportingFrequency, wc.spec.periodBasis, wc.spec.fiscalYear, wc.spec.fiscalQuarter),
              messageId: errorMessage,
              messageEn: errorMessage,
            });
          }

          const pKey = buildPeriodKey(
            rowTicker,
            wc.spec.reportingFrequency,
            wc.spec.periodBasis,
            wc.spec.fiscalYear,
            wc.spec.fiscalQuarter
          );
          allRows.push({
            rowIndex: rIdx,
            sourceFile: file.filename,
            ticker: rowTicker,
            statementType,
            sourceLabel,
            sourceLabelNormalized: normalizeAccountLabel(sourceLabel),
            rawValue,
            baseValue: rawValue !== null ? rawValue * mult : null,
            suggestedMetricCode: suggestion.metricCode,
            mappingConfidence: suggestion.confidence,
            mappingSource: suggestion.source,
            isSubtotal: suggestion.isSubtotal,
            periodKey: pKey,
            periodLabel: wc.spec.periodLabel,
            reportingFrequency: wc.spec.reportingFrequency,
            periodBasis: wc.spec.periodBasis,
            fiscalYear: wc.spec.fiscalYear,
            fiscalQuarter: wc.spec.fiscalQuarter,
            periodEnd: wc.spec.periodEnd,
            currencyCode: rowCurr,
            sourceUnitScale: rowScale,
            hasError,
            errorMessage,
          });
        }
      } else {
        // LONG or LEGACY format
        const effValIdx = valIdx !== -1 ? valIdx : effLabelIdx + 1;
        const rawStr = (r[effValIdx] ?? "").trim();
        const rawValue = parseAccountingInputNumber(rawStr);

        let fy = defaultYear;
        let fq: number | null = defaultQuarter;
        let freq: ReportingFreq = defaultFreq;
        let basis: PeriodBasisType = defaultBasis;
        let pEnd = defaultEnd;
        let pLabel = fq ? `Q${fq} ${fy}` : `FY ${fy}`;
        let hasError = false;
        let errorMessage: string | undefined;

        if (periodColIdx !== -1 && (r[periodColIdx] ?? "").trim()) {
          const parsedP = parsePeriodToken(r[periodColIdx]);
          if (parsedP) {
            fy = parsedP.fiscalYear;
            fq = parsedP.fiscalQuarter;
            freq = parsedP.reportingFrequency;
            basis = parsedP.periodBasis;
            pEnd = parsedP.periodEnd;
            pLabel = parsedP.periodLabel;
          } else {
            hasError = true;
            errorMessage = `Baris ${rIdx + 1}: periode "${r[periodColIdx]}" tidak dikenali.`;
            issues.push({
              severity: "error",
              code: "INVALID_PERIOD",
              rowIndex: rIdx + 1,
              sourceFile: file.filename,
              messageId: errorMessage,
              messageEn: errorMessage,
            });
          }
        } else if (yearIdx !== -1 || quarterIdx !== -1) {
          const yRaw = yearIdx !== -1 ? (r[yearIdx] ?? "").trim() : "";
          const qRaw = quarterIdx !== -1 ? (r[quarterIdx] ?? "").trim().toUpperCase() : "";
          if (yRaw) {
            const parsedY = Number(yRaw);
            if (!Number.isInteger(parsedY) || parsedY < 1990 || parsedY > 2100) {
              hasError = true;
              errorMessage = `Baris ${rIdx + 1}: tahun fiskal "${yRaw}" tidak valid.`;
              issues.push({
                severity: "error",
                code: "INVALID_PERIOD",
                rowIndex: rIdx + 1,
                sourceFile: file.filename,
                messageId: errorMessage,
                messageEn: errorMessage,
              });
            } else {
              fy = parsedY;
            }
          }
          if (qRaw) {
            if (qRaw === "FY" || qRaw === "ANNUAL" || qRaw === "TAHUNAN") {
              freq = "annual";
              basis = "annual";
              fq = null;
              pLabel = `FY ${fy}`;
            } else if (qRaw === "TTM") {
              freq = "ttm";
              basis = "ttm";
              fq = null;
              pLabel = `TTM ${fy}`;
            } else if (/^Q?[1-4](?:[\s-]*YTD)?$/.test(qRaw)) {
              const qNum = Number(qRaw.replace(/[^1-4]/g, ""));
              const isYtd = qRaw.includes("YTD");
              freq = isYtd ? "ytd" : "quarterly";
              basis = isYtd ? "ytd" : "standalone";
              fq = qNum;
              pLabel = isYtd ? `Q${qNum} ${fy} (YTD)` : `Q${qNum} ${fy}`;
            } else if (/^(3|6|9|12)M$/.test(qRaw)) {
              const qNum = Math.round(Number(qRaw.replace("M", "")) / 3);
              freq = "ytd";
              basis = "ytd";
              fq = qNum;
              pLabel = `Q${qNum} ${fy} (YTD)`;
            } else {
              hasError = true;
              errorMessage = `Baris ${rIdx + 1}: kuartal "${qRaw}" tidak valid (gunakan Q1-Q4, FY, YTD, atau TTM).`;
              issues.push({
                severity: "error",
                code: "INVALID_PERIOD",
                rowIndex: rIdx + 1,
                sourceFile: file.filename,
                messageId: errorMessage,
                messageEn: errorMessage,
              });
            }
          } else if (yearIdx !== -1 && quarterIdx === -1) {
            freq = "annual";
            basis = "annual";
            fq = null;
            pLabel = `FY ${fy}`;
          }
          pEnd = defaultPeriodEnd(fy, fq);
        }

        if (basisIdx !== -1 && (r[basisIdx] ?? "").trim()) {
          const b = r[basisIdx].trim().toLowerCase();
          if (b === "ytd" || b === "kumulatif") {
            basis = "ytd";
            freq = "ytd";
            if (fq) pLabel = `Q${fq} ${fy} (YTD)`;
          } else if (b === "standalone" || b === "kuartal" || b === "individual") {
            basis = "standalone";
            freq = "quarterly";
            if (fq) pLabel = `Q${fq} ${fy}`;
          } else if (b === "annual" || b === "fy") {
            basis = "annual";
            freq = "annual";
            fq = null;
            pLabel = `FY ${fy}`;
          }
        }

        if (periodEndIdx !== -1 && /^\d{4}-\d{2}-\d{2}$/.test((r[periodEndIdx] ?? "").trim())) {
          pEnd = r[periodEndIdx].trim();
        }

        if (rawStr && rawStr !== "-" && rawStr !== "—" && rawValue === null) {
          hasError = true;
          errorMessage = `Baris ${rIdx + 1} ("${sourceLabel}"): format angka "${rawStr}" tidak valid.`;
          issues.push({
            severity: "error",
            code: "INVALID_NUMBER",
            rowIndex: rIdx + 1,
            sourceFile: file.filename,
            periodKey: buildPeriodKey(rowTicker, freq, basis, fy, fq),
            messageId: errorMessage,
            messageEn: errorMessage,
          });
        }

        const pKey = buildPeriodKey(rowTicker, freq, basis, fy, fq);
        allRows.push({
          rowIndex: rIdx,
          sourceFile: file.filename,
          ticker: rowTicker,
          statementType,
          sourceLabel,
          sourceLabelNormalized: normalizeAccountLabel(sourceLabel),
          rawValue,
          baseValue: rawValue !== null ? rawValue * mult : null,
          suggestedMetricCode: suggestion.metricCode,
          mappingConfidence: suggestion.confidence,
          mappingSource: suggestion.source,
          isSubtotal: suggestion.isSubtotal,
          periodKey: pKey,
          periodLabel: pLabel,
          reportingFrequency: freq,
          periodBasis: basis,
          fiscalYear: fy,
          fiscalQuarter: fq,
          periodEnd: pEnd,
          currencyCode: rowCurr,
          sourceUnitScale: rowScale,
          hasError,
          errorMessage,
        });
      }
    }
  }

  // Group rows by (ticker, period) and run per-period validations (duplicates, unit conflicts, Balance Sheet check)
  const groupMap = new Map<string, StagedPeriodGroup>();
  for (const row of allRows) {
    if (!groupMap.has(row.periodKey)) {
      groupMap.set(row.periodKey, {
        periodKey: row.periodKey,
        ticker: row.ticker,
        periodLabel: row.periodLabel,
        reportingFrequency: row.reportingFrequency,
        periodBasis: row.periodBasis,
        fiscalYear: row.fiscalYear,
        fiscalQuarter: row.fiscalQuarter,
        periodEnd: row.periodEnd,
        currencyCode: row.currencyCode,
        sourceUnitScale: row.sourceUnitScale,
        statementTypes: [],
        rows: [],
        mappedCount: 0,
        unmappedCount: 0,
        errorCount: 0,
        warningCount: 0,
      });
    }
    const g = groupMap.get(row.periodKey)!;
    if (!g.statementTypes.includes(row.statementType)) g.statementTypes.push(row.statementType);
    g.rows.push(row);
  }

  const periodGroups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker);
    if (a.fiscalYear !== b.fiscalYear) return b.fiscalYear - a.fiscalYear;
    return (b.fiscalQuarter ?? 4) - (a.fiscalQuarter ?? 4);
  });

  for (const grp of periodGroups) {
    const seenAccounts = new Set<string>();
    const scales = new Set<string>();
    const bsCheck: { assets?: number; liab?: number; equity?: number } = {};

    for (const r of grp.rows) {
      scales.add(r.sourceUnitScale);
      const acctKey = `${r.statementType}|${r.sourceLabelNormalized}`;
      if (seenAccounts.has(acctKey)) {
        grp.warningCount++;
        issues.push({
          severity: "warning",
          code: "DUPLICATE_ACCOUNT_IN_PERIOD",
          periodKey: grp.periodKey,
          rowIndex: r.rowIndex + 1,
          messageId: `${grp.ticker} ${grp.periodLabel}: akun duplikat "${r.sourceLabel}" terdeteksi (baris terakhir akan digunakan).`,
          messageEn: `${grp.ticker} ${grp.periodLabel}: duplicate account "${r.sourceLabel}" detected.`,
        });
      }
      seenAccounts.add(acctKey);

      if (r.hasError) grp.errorCount++;
      if (r.suggestedMetricCode) grp.mappedCount++;
      else grp.unmappedCount++;

      if (r.suggestedMetricCode === "TOTAL_ASSETS" && r.baseValue !== null) bsCheck.assets = r.baseValue;
      if (r.suggestedMetricCode === "TOTAL_LIABILITIES" && r.baseValue !== null) bsCheck.liab = r.baseValue;
      if (r.suggestedMetricCode === "TOTAL_EQUITY" && r.baseValue !== null) bsCheck.equity = r.baseValue;
    }

    if (scales.size > 1) {
      grp.warningCount++;
      issues.push({
        severity: "warning",
        code: "UNIT_CONFLICT",
        periodKey: grp.periodKey,
        messageId: `${grp.ticker} ${grp.periodLabel}: terdeteksi lebih dari 1 satuan (${Array.from(scales).join(", ")}); seluruh angka dinormalisasi ke satuan dasar.`,
        messageEn: `${grp.ticker} ${grp.periodLabel}: multiple unit scales detected.`,
      });
    }

    if (bsCheck.assets !== undefined && bsCheck.liab !== undefined && bsCheck.equity !== undefined) {
      const rhs = bsCheck.liab + bsCheck.equity;
      const diff = Math.abs(bsCheck.assets - rhs);
      const tol = Math.max(Math.abs(bsCheck.assets) * 0.005, 1_000_000);
      if (diff > tol) {
        grp.errorCount++;
        issues.push({
          severity: "error",
          code: "BS_IMBALANCE",
          periodKey: grp.periodKey,
          messageId: `${grp.ticker} ${grp.periodLabel} — Persamaan Neraca tidak seimbang: Total Aset (${(bsCheck.assets / 1e9).toFixed(2)} B) ≠ Liabilitas + Ekuitas (${(rhs / 1e9).toFixed(2)} B).`,
          messageEn: `${grp.ticker} ${grp.periodLabel} — Balance Sheet imbalance.`,
        });
      }
    }

    if (grp.periodBasis === "ytd" && grp.fiscalQuarter && grp.fiscalQuarter > 1) {
      grp.warningCount++;
      issues.push({
        severity: "warning",
        code: "YTD_PERIOD_NOTICE",
        periodKey: grp.periodKey,
        messageId: `${grp.ticker} ${grp.periodLabel} bertipe YTD kumulatif (${grp.fiscalQuarter * 3}M). Kuartal standalone tidak dihitung otomatis tanpa data pembanding YTD sebelumnya.`,
        messageEn: `${grp.ticker} ${grp.periodLabel} is cumulative YTD.`,
      });
    }
  }

  const detectedTickers = Array.from(new Set(periodGroups.map((g) => g.ticker)));
  const detectedYears = Array.from(new Set(periodGroups.map((g) => g.fiscalYear))).sort((a, b) => b - a);
  const detectedQuarters = Array.from(new Set(periodGroups.map((g) => g.periodLabel)));
  const detectedStatements = Array.from(new Set(allRows.map((r) => r.statementType)));

  const unmappedTotal = allRows.filter((r) => !r.suggestedMetricCode).length;
  if (unmappedTotal > 0) {
    issues.push({
      severity: "warning",
      code: "UNMAPPED_ACCOUNTS",
      messageId: `${unmappedTotal} baris akun belum terpetakan ke akun standar. Anda dapat memetakannya pada Step 4 atau menyimpan sebagai 'As Reported'.`,
      messageEn: `${unmappedTotal} account rows are unmapped.`,
    });
  }

  const primaryGroup = periodGroups[0];

  return {
    detectedFormat,
    detectedDelimiter,
    multiPeriodDetected: periodGroups.length > 1 || detectedTickers.length > 1,
    detectedTickers,
    detectedYears,
    detectedQuarters,
    detectedStatements,
    detectedMetadata: {
      filename: params.files.map((f) => f.filename).join(", "),
      statementType: primaryGroup?.statementTypes[0] ?? stmtFallback,
      reportingFrequency: primaryGroup?.reportingFrequency ?? defaultFreq,
      periodBasis: primaryGroup?.periodBasis ?? defaultBasis,
      fiscalYear: primaryGroup?.fiscalYear ?? defaultYear,
      fiscalQuarter: primaryGroup?.fiscalQuarter ?? defaultQuarter,
      periodEnd: primaryGroup?.periodEnd ?? defaultEnd,
      currencyCode: primaryGroup?.currencyCode ?? defaultCurrency,
      sourceUnitScale: primaryGroup?.sourceUnitScale ?? defaultScale,
    },
    periodGroups,
    rows: allRows,
    summary: {
      totalFiles: params.files.length,
      totalPeriods: periodGroups.length,
      totalRows: allRows.length,
      validRows: allRows.filter((r) => !r.hasError).length,
      mappedRows: allRows.length - unmappedTotal,
      unmappedRows: unmappedTotal,
      errorCount: issues.filter((i) => i.severity === "error").length,
      warningCount: issues.filter((i) => i.severity === "warning").length,
    },
    issues,
  };
}

/**
 * Backward-compatible single-file wrapper.
 */
export async function parseAndStageFinancialReport(params: {
  filename: string;
  content: string | Uint8Array;
  archetype: string;
  ticker?: string;
  statementTypeHint?: FinancialStatementType;
  reportingFrequency?: ReportingFreq;
  periodBasis?: PeriodBasisType;
  fiscalYear?: number;
  fiscalQuarter?: number | null;
  periodEnd?: string;
  currencyCode?: string;
  sourceUnitScale?: string;
  savedRules?: Map<string, string>;
}): Promise<StagedFinancialImportPreview> {
  return parseAndStageFinancialReports({
    files: [{ filename: params.filename, content: params.content }],
    defaultTicker: params.ticker ?? "UNKNOWN",
    archetype: params.archetype,
    statementTypeHint: params.statementTypeHint,
    reportingFrequency: params.reportingFrequency,
    periodBasis: params.periodBasis,
    fiscalYear: params.fiscalYear,
    fiscalQuarter: params.fiscalQuarter,
    periodEnd: params.periodEnd,
    currencyCode: params.currencyCode,
    sourceUnitScale: params.sourceUnitScale,
    savedRules: params.savedRules,
  });
}

/**
 * Generates clean starter CSV templates (single quarter, multi-quarter long, or multi-quarter wide).
 */
export function buildFinancialTemplateCsv(
  archetype: string,
  mode: "single" | "multi_long" | "multi_wide" = "single"
): string {
  if (mode === "multi_wide") {
    if (archetype === "bank") {
      return [
        "statement_type,account_label,2026-Q1,2026-Q2,2026-Q3",
        "IS,Pendapatan Bunga,23100,23800,24500",
        "IS,Beban Bunga,-3100,-3200,-3250",
        "IS,Pendapatan Bunga Bersih,20000,20600,21250",
        "IS,Laba Bersih Tahun Berjalan,13100,13600,14150",
        "BS,Kredit Yang Diberikan (Bruto),860000,890000,921500",
        "BS,Dana Pihak Ketiga (DPK),1120000,1150000,1175200",
        "BS,Total Aset,1410000,1435000,1458000",
        "BS,Total Liabilitas,1160000,1180000,1195600",
        "BS,Total Ekuitas,250000,255000,262400",
      ].join("\n");
    }
    return [
      "statement_type,account_label,2026-Q1,2026-Q2,2026-Q3",
      "IS,Total Pendapatan,43330,54664,53752",
      "IS,Total Beban Pokok Penjualan,-31710,-45447,-49773",
      "IS,Laba Kotor,11619,9217,3980",
      "IS,Total Beban Usaha,-1409,-1538,-1567",
      "IS,Laba Usaha,10210,7679,2412",
      "IS,Laba Bersih Tahun Berjalan,4566,4344,1747",
      "BS,Total Aset,439200,446800,452100",
      "BS,Total Liabilitas,190800,194200,196400",
      "BS,Total Ekuitas,248400,252600,255700",
      "CF,Arus Kas Dari Aktivitas Operasi,5120,4980,4850",
    ].join("\n");
  }

  if (mode === "multi_long") {
    return [
      "ticker,year,quarter,period_basis,statement_type,account_label,value",
      "ASII,2025,Q4,standalone,IS,Total Pendapatan,34453",
      "ASII,2025,Q4,standalone,IS,Laba Bersih Tahun Berjalan,2156",
      "ASII,2026,Q1,standalone,IS,Total Pendapatan,43330",
      "ASII,2026,Q1,standalone,IS,Laba Bersih Tahun Berjalan,4566",
      "ASII,2026,Q2,standalone,IS,Total Pendapatan,54664",
      "ASII,2026,Q2,standalone,IS,Laba Bersih Tahun Berjalan,4344",
      "ASII,2026,Q3,standalone,IS,Total Pendapatan,53752",
      "ASII,2026,Q3,standalone,IS,Laba Bersih Tahun Berjalan,1747",
      "ASII,2026,Q3,standalone,BS,Total Aset,452100",
      "ASII,2026,Q3,standalone,BS,Total Liabilitas,196400",
      "ASII,2026,Q3,standalone,BS,Total Ekuitas,255700",
      "ASII,2026,Q3,standalone,CF,Arus Kas Dari Aktivitas Operasi,4850",
    ].join("\n");
  }

  if (archetype === "bank") {
    return [
      "statement_type,account_label,value",
      "IS,Pendapatan Bunga,95120",
      "IS,Beban Bunga,-12670",
      "IS,Pendapatan Bunga Bersih,82450",
      "IS,Pendapatan Operasional Selain Bunga,25840",
      "IS,Beban Operasional Lainnya,-37210",
      "IS,Laba Operasional Sebelum Pencadangan (PPOP),71080",
      "IS,Beban Pencadangan Kerugian Kredit (CKPN),-2340",
      "IS,Laba Bersih Tahun Berjalan,54830",
      "BS,Kas dan Setara Kas,142000",
      "BS,Kredit Yang Diberikan (Bruto),921500",
      "BS,Total Aset,1458000",
      "BS,Dana Pihak Ketiga (DPK),1175200",
      "BS,Dana Murah (CASA),940160",
      "BS,Total Liabilitas,1195600",
      "BS,Total Ekuitas,262400",
      "CF,Arus Kas Dari Aktivitas Operasi,61200",
    ].join("\n");
  }

  return [
    "statement_type,account_label,value",
    "IS,Total Pendapatan,53752",
    "IS,Total Beban Pokok Penjualan,-49773",
    "IS,Laba Kotor,3980",
    "IS,Total Beban Usaha,-1567",
    "IS,Beban Penjualan dan Pemasaran,-892",
    "IS,Beban Umum dan Administrasi,-675",
    "IS,Laba Usaha,2412",
    "IS,Penghasilan/Beban Lain-Lain,-816",
    "IS,Pendapatan Bunga,312",
    "IS,Biaya Keuangan,-948",
    "IS,Laba Sebelum Pajak,1596",
    "IS,Beban Pajak Penghasilan,151",
    "IS,Laba Bersih Tahun Berjalan,1747",
    "BS,Kas dan Setara Kas,48200",
    "BS,Piutang Usaha,31400",
    "BS,Persediaan,28600",
    "BS,Total Aset Lancar,128400",
    "BS,Total Aset,452100",
    "BS,Total Liabilitas Jangka Pendek,98200",
    "BS,Total Utang Berbunga,107400",
    "BS,Total Liabilitas,196400",
    "BS,Total Ekuitas,255700",
    "CF,Arus Kas Dari Aktivitas Operasi,4850",
    "CF,Belanja Modal (CapEx),-1920",
  ].join("\n");
}
