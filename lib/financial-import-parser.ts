import { parseCsvMatrix, parseXlsxMatrix } from "@/lib/gics-import-parser";
import { unitScaleToBaseMultiplier } from "@/lib/financial-engine";

export type FinancialStatementType = "IS" | "BS" | "CF";

export interface StagedFinancialRow {
  rowIndex: number;
  statementType: FinancialStatementType;
  sourceLabel: string;
  sourceLabelNormalized: string;
  rawValue: number | null;
  baseValue: number | null;
  suggestedMetricCode: string | null;
  mappingConfidence: number; // 0..100
  mappingSource: "saved_rule" | "builtin_alias" | "unmapped";
  isSubtotal: boolean;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  code: string;
  messageId: string;
  messageEn: string;
  rowIndex?: number;
}

export interface StagedFinancialImportPreview {
  detectedMetadata: {
    filename: string;
    statementType: FinancialStatementType;
    reportingFrequency: "annual" | "quarterly" | "ytd";
    periodBasis: "standalone" | "ytd" | "annual";
    fiscalYear: number;
    fiscalQuarter: number | null;
    periodEnd: string;
    currencyCode: string;
    sourceUnitScale: string;
  };
  rows: StagedFinancialRow[];
  summary: {
    totalRows: number;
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

/**
 * Bilingual Indonesian & English PSAK/IFRS alias dictionary for instant automatic Account Mapping suggestions.
 */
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

  // 1. Saved approved company/archetype mapping rules always win
  const saved = params.savedRules?.get(`${params.statementType}|${norm}`) ?? params.savedRules?.get(norm);
  if (saved) {
    return { metricCode: saved, confidence: 100, source: "saved_rule", isSubtotal: false };
  }

  // 2. Banking disambiguation for Interest Income / Expense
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

  // 3. Exact & contains matching against built-in bilingual PSAK dictionary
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

function parseAccountingInputNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "-" || s === "—" || s.toLowerCase() === "null" || s.toLowerCase() === "n/a") return null;
  const isParenNeg = s.startsWith("(") && s.endsWith(")");
  const cleaned = s.replace(/[(),\s]/g, "");
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return isParenNeg ? -Math.abs(n) : n;
}

/**
 * Parse uploaded Excel (.xlsx) or CSV financial statement, auto-suggest mappings, and run pre-commit validations.
 * Expected flexible columns:
 * - statement_type (optional: IS/BS/CF), account_label (or akun/account), value (or nilai), metric_code (optional override)
 */
export async function parseAndStageFinancialReport(params: {
  filename: string;
  content: string | Uint8Array;
  archetype: string;
  statementTypeHint?: FinancialStatementType;
  reportingFrequency?: "annual" | "quarterly" | "ytd";
  periodBasis?: "standalone" | "ytd" | "annual";
  fiscalYear?: number;
  fiscalQuarter?: number | null;
  periodEnd?: string;
  currencyCode?: string;
  sourceUnitScale?: string;
  savedRules?: Map<string, string>;
}): Promise<StagedFinancialImportPreview> {
  const lower = params.filename.toLowerCase();
  const matrix =
    lower.endsWith(".xlsx") && params.content instanceof Uint8Array
      ? await parseXlsxMatrix(params.content, 0)
      : parseCsvMatrix(
          typeof params.content === "string"
            ? params.content
            : new TextDecoder("utf-8").decode(params.content)
        );

  const issues: ValidationIssue[] = [];
  const defaultYear = params.fiscalYear ?? new Date().getFullYear() - 1;
  const freq = params.reportingFrequency ?? "annual";
  const quarter = freq === "annual" ? null : params.fiscalQuarter ?? 3;
  const periodBasis = params.periodBasis ?? (freq === "annual" ? "annual" : freq === "ytd" ? "ytd" : "standalone");
  const periodEnd =
    params.periodEnd ??
    (quarter === 1
      ? `${defaultYear}-03-31`
      : quarter === 2
        ? `${defaultYear}-06-30`
        : quarter === 3
          ? `${defaultYear}-09-30`
          : `${defaultYear}-12-31`);
  const currencyCode = (params.currencyCode ?? "IDR").toUpperCase();
  const sourceUnitScale = params.sourceUnitScale ?? "IDR_BN";
  const mult = unitScaleToBaseMultiplier(sourceUnitScale);

  if (matrix.length < 2) {
    issues.push({
      severity: "error",
      code: "EMPTY_FILE",
      messageId: "File laporan keuangan kosong atau tidak memiliki baris data di bawah header.",
      messageEn: "Uploaded financial report file is empty or has no data rows.",
    });
    return {
      detectedMetadata: {
        filename: params.filename,
        statementType: params.statementTypeHint ?? "IS",
        reportingFrequency: freq,
        periodBasis,
        fiscalYear: defaultYear,
        fiscalQuarter: quarter,
        periodEnd,
        currencyCode,
        sourceUnitScale,
      },
      rows: [],
      summary: { totalRows: 0, mappedRows: 0, unmappedRows: 0, errorCount: 1, warningCount: 0 },
      issues,
    };
  }

  const headers = matrix[0].map((h) => normalizeAccountLabel(h).replace(/\s+/g, "_"));
  const findCol = (aliases: string[]): number => {
    for (const a of aliases) {
      const i = headers.indexOf(a);
      if (i !== -1) return i;
    }
    return -1;
  };

  const labelIdx = findCol(["account_label", "account_name", "akun", "nama_akun", "account", "pos", "line_item"]);
  const valIdx = findCol(["value", "nilai", "amount", "nominal", "angka"]);
  const stmtIdx = findCol(["statement_type", "laporan", "statement", "jenis_laporan"]);
  const codeIdx = findCol(["metric_code", "kode_akun", "code"]);

  const effLabelIdx = labelIdx !== -1 ? labelIdx : 0;
  const effValIdx = valIdx !== -1 ? valIdx : 1;

  const rows: StagedFinancialRow[] = [];
  const bsCheck: { assets?: number; liab?: number; equity?: number } = {};

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r.some((c) => c.trim() !== "")) continue;
    const sourceLabel = (r[effLabelIdx] ?? "").trim();
    const rawStr = (r[effValIdx] ?? "").trim();
    if (!sourceLabel) continue;

    const rawStmt = stmtIdx !== -1 ? (r[stmtIdx] ?? "").trim().toUpperCase() : "";
    const statementType: FinancialStatementType =
      rawStmt === "BS" || rawStmt === "NERACA"
        ? "BS"
        : rawStmt === "CF" || rawStmt === "ARUS KAS"
          ? "CF"
          : rawStmt === "IS" || rawStmt === "LABA RUGI"
            ? "IS"
            : params.statementTypeHint ?? "IS";

    const rawValue = parseAccountingInputNumber(rawStr);
    if (rawStr && rawStr !== "-" && rawStr !== "—" && rawValue === null) {
      issues.push({
        severity: "error",
        code: "INVALID_NUMBER",
        rowIndex: i + 1,
        messageId: `Baris ${i + 1} ("${sourceLabel}"): format angka "${rawStr}" tidak valid.`,
        messageEn: `Row ${i + 1} ("${sourceLabel}"): invalid numeric format "${rawStr}".`,
      });
    }

    const explicitCode = codeIdx !== -1 ? (r[codeIdx] ?? "").trim().toUpperCase() : "";
    const suggestion = explicitCode
      ? { metricCode: explicitCode, confidence: 100, source: "saved_rule" as const, isSubtotal: false }
      : suggestMetricMapping({
          sourceLabel,
          statementType,
          archetype: params.archetype,
          savedRules: params.savedRules,
        });

    const baseValue = rawValue !== null ? rawValue * mult : null;

    if (suggestion.metricCode === "TOTAL_ASSETS" && baseValue !== null) bsCheck.assets = baseValue;
    if (suggestion.metricCode === "TOTAL_LIABILITIES" && baseValue !== null) bsCheck.liab = baseValue;
    if (suggestion.metricCode === "TOTAL_EQUITY" && baseValue !== null) bsCheck.equity = baseValue;

    rows.push({
      rowIndex: i,
      statementType,
      sourceLabel,
      sourceLabelNormalized: normalizeAccountLabel(sourceLabel),
      rawValue,
      baseValue,
      suggestedMetricCode: suggestion.metricCode,
      mappingConfidence: suggestion.confidence,
      mappingSource: suggestion.source,
      isSubtotal: suggestion.isSubtotal,
    });
  }

  // Balance Sheet equation validation (blocking error if all 3 present and difference > 1% or > 1B base)
  if (bsCheck.assets !== undefined && bsCheck.liab !== undefined && bsCheck.equity !== undefined) {
    const rhs = bsCheck.liab + bsCheck.equity;
    const diff = Math.abs(bsCheck.assets - rhs);
    const tol = Math.max(Math.abs(bsCheck.assets) * 0.005, 1_000_000); // 0.5% rounding tolerance
    if (diff > tol) {
      issues.push({
        severity: "error",
        code: "BS_IMBALANCE",
        messageId: `Persamaan Neraca tidak seimbang: Total Aset (${(bsCheck.assets / 1e9).toFixed(2)} B) ≠ Liabilitas + Ekuitas (${(rhs / 1e9).toFixed(2)} B, selisih ${(diff / 1e9).toFixed(2)} B).`,
        messageEn: `Balance Sheet equation imbalance: Total Assets ≠ Liabilities + Equity (diff ${(diff / 1e9).toFixed(2)} B).`,
      });
    }
  }

  const unmappedRows = rows.filter((r) => !r.suggestedMetricCode).length;
  if (unmappedRows > 0) {
    issues.push({
      severity: "warning",
      code: "UNMAPPED_ACCOUNTS",
      messageId: `${unmappedRows} akun sumber belum terpetakan ke akun standar. Anda dapat memetakannya pada Step 4 atau menyimpan sebagai 'As Reported' terlebih dahulu.`,
      messageEn: `${unmappedRows} source accounts are unmapped. Map them in Step 4 or save as 'As Reported' first.`,
    });
  }

  if (periodBasis === "ytd" && quarter && quarter > 1) {
    issues.push({
      severity: "warning",
      code: "YTD_PERIOD_NOTICE",
      messageId: `Laporan Q${quarter} ${defaultYear} bertipe YTD (${quarter * 3}M). Nilai kuartal standalone akan dihitung otomatis jika YTD Q${quarter - 1} tersedia.`,
      messageEn: `Q${quarter} ${defaultYear} is marked YTD (${quarter * 3}M). Standalone quarter values derive automatically when prior YTD exists.`,
    });
  }

  return {
    detectedMetadata: {
      filename: params.filename,
      statementType: rows[0]?.statementType ?? params.statementTypeHint ?? "IS",
      reportingFrequency: freq,
      periodBasis,
      fiscalYear: defaultYear,
      fiscalQuarter: quarter,
      periodEnd,
      currencyCode,
      sourceUnitScale,
    },
    rows,
    summary: {
      totalRows: rows.length,
      mappedRows: rows.length - unmappedRows,
      unmappedRows,
      errorCount: issues.filter((i) => i.severity === "error").length,
      warningCount: issues.filter((i) => i.severity === "warning").length,
    },
    issues,
  };
}

/**
 * Generates clean starter CSV templates tailored by sector archetype.
 */
export function buildFinancialTemplateCsv(archetype: string): string {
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
