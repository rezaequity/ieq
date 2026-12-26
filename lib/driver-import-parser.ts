/**
 * Pure TypeScript CSV & Excel (.xlsx) parser for Economic Driver Observations.
 * Reuses the battle-tested RFC-4180 CSV & native OOXML .xlsx parsers from lib/gics-import-parser.ts.
 */
import { parseCsvMatrix, parseXlsxMatrix } from "@/lib/gics-import-parser";
import { parseLocaleNumber, type DecimalFormatMode } from "@/lib/driver-analytics";

export interface ParsedDriverObservationRow {
  rowNumber: number;
  driverCode: string;
  observationDate: string;
  publicationDate: string | null;
  value: number | null;
  rawValue: string;
  unit: string;
  sourceName: string | null;
  revisionReason: string | null;
  dataType: string;
  parseErrors: string[];
}

export interface ParsedDriverImportFileResult {
  format: "csv" | "xlsx";
  headers: string[];
  rows: ParsedDriverObservationRow[];
  totalRows: number;
  parseValidRows: number;
  parseInvalidRows: number;
}

function normKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function findCol(headers: string[], aliases: string[]): number {
  for (const a of aliases) {
    const exact = headers.indexOf(a);
    if (exact >= 0) return exact;
  }
  for (const a of aliases) {
    const partial = headers.findIndex((h) => h.includes(a));
    if (partial >= 0) return partial;
  }
  return -1;
}

function normalizeIsoDate(raw: string): { iso: string; valid: boolean } {
  const s = raw.trim();
  if (!s) return { iso: "", valid: false };
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00Z`);
    return { iso: s, valid: !Number.isNaN(d.getTime()) };
  }
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    const d = new Date(`${iso}T00:00:00Z`);
    return { iso, valid: !Number.isNaN(d.getTime()) };
  }
  // Excel serial number date fallback (e.g. 46000)
  if (/^\d{5}$/.test(s)) {
    const serial = Number(s);
    if (serial > 20000 && serial < 70000) {
      const epoch = Date.UTC(1899, 11, 30);
      const dt = new Date(epoch + serial * 86400000);
      return { iso: dt.toISOString().slice(0, 10), valid: true };
    }
  }
  return { iso: s, valid: false };
}

export function normalizeDriverObservationMatrix(
  matrix: string[][],
  format: "csv" | "xlsx",
  decimalMode: DecimalFormatMode = "auto"
): ParsedDriverImportFileResult {
  // Strip comment rows starting with '#'
  const cleanMatrix = matrix.filter(
    (row) => row.some((c) => c.trim().length > 0) && !row[0].trim().startsWith("#")
  );
  if (cleanMatrix.length === 0) {
    return {
      format,
      headers: [],
      rows: [],
      totalRows: 0,
      parseValidRows: 0,
      parseInvalidRows: 0,
    };
  }

  const headers = cleanMatrix[0];
  const norm = headers.map(normKey);

  const idxCode = findCol(norm, ["variable_code", "driver_code", "code", "kode_variabel", "kode"]);
  const idxDate = findCol(norm, ["observation_date", "tanggal_observasi", "date", "tanggal"]);
  const idxPubDate = findCol(norm, ["publication_date", "tanggal_publikasi", "published_at"]);
  const idxValue = findCol(norm, ["value", "nilai", "observation_value"]);
  const idxUnit = findCol(norm, ["unit", "satuan"]);
  const idxSource = findCol(norm, ["source", "source_name", "sumber", "source_id"]);
  const idxReason = findCol(norm, ["revision_reason", "revision", "alasan_revisi", "catatan"]);
  const idxDataType = findCol(norm, ["data_type", "tipe_data"]);

  const rows: ParsedDriverObservationRow[] = [];
  let parseValidRows = 0;
  let parseInvalidRows = 0;

  for (let i = 1; i < cleanMatrix.length; i++) {
    const r = cleanMatrix[i];
    const cell = (idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : "");

    const driverCode = cell(idxCode).toUpperCase();
    const rawDate = cell(idxDate);
    const rawPubDate = cell(idxPubDate);
    const rawValue = cell(idxValue);
    const unit = cell(idxUnit);
    const sourceName = cell(idxSource) || null;
    const revisionReason = cell(idxReason) || null;
    const dataType = (cell(idxDataType) || "reported").toLowerCase();

    const errors: string[] = [];
    if (!driverCode || !/^[A-Z0-9_]{2,64}$/.test(driverCode)) {
      errors.push("Kode variabel (variable_code) wajib diisi (huruf kapital/angka/underscore).");
    }

    const parsedDate = normalizeIsoDate(rawDate);
    if (!parsedDate.valid) {
      errors.push(`Tanggal observasi tidak valid: '${rawDate}' (gunakan YYYY-MM-DD).`);
    }

    let publicationDate: string | null = null;
    if (rawPubDate) {
      const parsedPub = normalizeIsoDate(rawPubDate);
      if (!parsedPub.valid) {
        errors.push(`Tanggal publikasi tidak valid: '${rawPubDate}'.`);
      } else {
        publicationDate = parsedPub.iso;
      }
    }

    const parsedVal = parseLocaleNumber(rawValue, decimalMode);
    if (!parsedVal.valid) {
      errors.push(parsedVal.error ?? `Nilai numerik tidak valid: '${rawValue}'.`);
    }

    if (!unit) {
      errors.push("Satuan (unit) wajib diisi.");
    }

    if (errors.length === 0) parseValidRows++;
    else parseInvalidRows++;

    rows.push({
      rowNumber: i + 1,
      driverCode,
      observationDate: parsedDate.iso,
      publicationDate,
      value: parsedVal.value,
      rawValue,
      unit,
      sourceName,
      revisionReason,
      dataType,
      parseErrors: errors,
    });
  }

  return {
    format,
    headers,
    rows,
    totalRows: rows.length,
    parseValidRows,
    parseInvalidRows,
  };
}

export async function parseDriverObservationsFile(
  filename: string,
  buffer: ArrayBuffer | Uint8Array,
  decimalMode: DecimalFormatMode = "auto"
): Promise<ParsedDriverImportFileResult> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    const matrix = await parseXlsxMatrix(buffer);
    return normalizeDriverObservationMatrix(matrix, "xlsx", decimalMode);
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const text = new TextDecoder("utf-8").decode(bytes);
    const matrix = parseCsvMatrix(text);
    return normalizeDriverObservationMatrix(matrix, "csv", decimalMode);
  }
  throw new Error("Format tidak didukung. Gunakan file .csv atau .xlsx.");
}

export interface PriorityMacroTemplateSpec {
  variableCode: string;
  driverLabel: string;
  unit: string;
  frequency: string;
  officialSource: string;
  notes: string;
}

export const PRIORITY_MACRO_DRIVER_TEMPLATES: PriorityMacroTemplateSpec[] = [
  {
    variableCode: "ID_BANK_COFOF",
    driverLabel: "Indonesia Banking Industry Cost of Funds (CoF)",
    unit: "%",
    frequency: "monthly",
    officialSource: "OJK SPI / Bank Indonesia Suku Bunga Simpanan",
    notes: "Masukkan rata-rata tertimbang biaya dana / suku bunga deposito bulanan (%)",
  },
  {
    variableCode: "ID_BANK_LDR",
    driverLabel: "Indonesia Banking Industry Loan-to-Deposit Ratio (LDR)",
    unit: "%",
    frequency: "monthly",
    officialSource: "OJK Statistik Perbankan Indonesia (SPI)",
    notes: "Rasio kredit terhadap DPK perbankan nasional (%)",
  },
  {
    variableCode: "ID_BANK_NPL_RATIO",
    driverLabel: "Indonesia Banking Industry Gross NPL Ratio",
    unit: "%",
    frequency: "monthly",
    officialSource: "OJK Statistik Perbankan Indonesia (SPI)",
    notes: "Non-Performing Loan Gross industri perbankan (%)",
  },
  {
    variableCode: "ID_BANK_CREDIT_GROWTH",
    driverLabel: "Indonesia Banking Industry Loan Growth (YoY)",
    unit: "%",
    frequency: "monthly",
    officialSource: "OJK / Bank Indonesia",
    notes: "Pertumbuhan kredit perbankan YoY (%)",
  },
  {
    variableCode: "ID_SBN_10Y_YIELD",
    driverLabel: "Indonesia 10-Year Government Bond (SBN) Yield",
    unit: "%",
    frequency: "daily",
    officialSource: "PHEI / DJPPR Kemenkeu",
    notes: "Yield obligasi pemerintah RI tenor 10 tahun (%)",
  },
  {
    variableCode: "ID_CPI_INFLATION",
    driverLabel: "Indonesia Headline CPI Inflation (YoY)",
    unit: "%",
    frequency: "monthly",
    officialSource: "Badan Pusat Statistik (BPS)",
    notes: "Inflasi Indeks Harga Konsumen (IHK) YoY (%)",
  },
  {
    variableCode: "ID_CONSUMER_CONFIDENCE",
    driverLabel: "Indonesia Consumer Confidence Index (IKK)",
    unit: "index",
    frequency: "monthly",
    officialSource: "Bank Indonesia",
    notes: "Indeks Keyakinan Konsumen BI (>100 = zona optimis)",
  },
  {
    variableCode: "ID_REAL_RETAIL_SALES_GROWTH",
    driverLabel: "Indonesia Real Retail Sales Growth (IPR YoY)",
    unit: "%",
    frequency: "monthly",
    officialSource: "Bank Indonesia — Survei Penjualan Eceran (IPR)",
    notes: "Pertumbuhan Indeks Penjualan Riil YoY (%)",
  },
];

export function buildPriorityMacroDriversCsvTemplate(): string {
  const lines = [
    "# Template Terstruktur 8 Driver Makroekonomi Prioritas — IEQ Intelligence",
    "# Petunjuk: Isi kolom observation_date (YYYY-MM-DD) dan value dengan angka aktual resmi (jangan gunakan angka estimasi/dummy).",
    "# Hapus baris yang belum memiliki data aktual sebelum mengunggah ke /drivers -> Kelola Data -> Import CSV/Excel.",
    "variable_code,driver_name,observation_date,publication_date,value,unit,frequency,source,revision_reason",
    ...PRIORITY_MACRO_DRIVER_TEMPLATES.map((t) =>
      [
        t.variableCode,
        `"${t.driverLabel}"`,
        "YYYY-MM-DD",
        "",
        "",
        t.unit,
        t.frequency,
        `"${t.officialSource}"`,
        `"${t.notes}"`,
      ].join(",")
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function buildDriverObservationsCsvTemplate(): string {
  const lines = [
    "# Template Import Observasi Economic Drivers — Indonesia Equity Intelligence",
    "# Gunakan tanggal ISO YYYY-MM-DD, nilai numerik aktual (bukan sintetis), dan satuan yang cocok dengan master variabel.",
    "variable_code,observation_date,publication_date,value,unit,source,revision_reason",
    "BI_POLICY_RATE,2026-10-16,2026-10-16,6.00,%,Bank Indonesia,Rilis RDG BI",
    "USD_IDR_RATE,2026-10-31,2026-10-31,15700,IDR/USD,Bank Indonesia JISDOR,Penutupan akhir bulan",
  ];
  return `${lines.join("\n")}\n`;
}

export function buildImportErrorReportCsv(
  rows: Array<{
    rowNumber: number;
    driverCode: string;
    observationDate: string;
    value: number | null;
    unit: string;
    action: string;
    errors: string[];
  }>
): string {
  const header = "row_number,variable_code,observation_date,value,unit,status,error_message";
  const body = rows
    .filter((r) => r.errors.length > 0 || r.action === "error")
    .map((r) =>
      [
        r.rowNumber,
        r.driverCode,
        r.observationDate,
        r.value ?? "",
        `"${(r.unit || "").replace(/"/g, '""')}"`,
        r.action,
        `"${r.errors.join("; ").replace(/"/g, '""')}"`,
      ].join(",")
    );
  return `${[header, ...body].join("\n")}\n`;
}
