/**
 * Pure TypeScript CSV & Excel (.xlsx) parser + normalizer for GICS Database Management.
 * Works identically in Browser, Cloudflare Workers, and Node/Vitest with zero external dependencies.
 */

import {
  buildExchangeCsvTemplate,
  isValidMultiExchangeTicker,
  normalizeIsin,
  resolveExchangeConfig,
} from "@/lib/exchange-registry";

export interface NormalizedGicsImportRow {
  rowNumber: number;
  ticker: string;
  officialName: string;
  exchangeCode: string;
  countryName: string;
  isin: string | null;
  indexCode: string | null;
  localIndustryName: string | null;
  subIndustryCode: string | null;
  subIndustryName: string | null;
  sectorCode: string | null;
  sectorName: string | null;
  industryGroupCode: string | null;
  industryCode: string | null;
  officialWebsite: string | null;
  listingBoard: string | null;
  dataSourceLabel: string | null;
  isActive: boolean;
  validationErrors: string[];
  duplicateInFile: boolean;
}

export interface GicsImportParseDefaults {
  exchangeCode?: string;
  indexCode?: string;
}

export interface ParsedSpreadsheetResult {
  format: "csv" | "xlsx";
  headers: string[];
  rows: NormalizedGicsImportRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  inFileDuplicates: number;
}

/**
 * RFC-4180 CSV parser supporting comma or semicolon delimiters, UTF-8 BOM, and quoted newlines.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, "");
  if (!cleaned.trim()) return [];

  // Auto-detect delimiter from first non-empty line outside quotes
  const firstLine = cleaned.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  let commas = 0;
  let semis = 0;
  let inQ = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch === ",") commas++;
    else if (!inQ && ch === ";") semis++;
  }
  const delimiter = semis > commas ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Pure TypeScript ZIP + OOXML (.xlsx) parser using Web-standard DecompressionStream('deflate-raw').
 * Parses the first worksheet and sharedStrings.xml cleanly.
 */
export async function parseXlsxMatrix(
  input: ArrayBuffer | Uint8Array,
  sheetNumber = 1
): Promise<string[][]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const files = await unzipEntries(bytes);

  // Parse shared strings (if present)
  const sharedStrings: string[] = [];
  const ssBytes = files.get("xl/sharedStrings.xml");
  if (ssBytes) {
    const ssXml = new TextDecoder("utf-8").decode(ssBytes);
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRegex.exec(ssXml)) !== null) {
      const siBody = siMatch[1];
      const tParts: string[] = [];
      const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tRegex.exec(siBody)) !== null) {
        tParts.push(decodeXmlEntities(tMatch[1]));
      }
      sharedStrings.push(tParts.join(""));
    }
  }

  // Locate requested worksheet XML (defaults to sheet1.xml)
  const targetSheetPath = `xl/worksheets/sheet${sheetNumber}.xml`;
  let sheetBytes = files.get(targetSheetPath) ?? files.get("xl/worksheets/sheet1.xml");
  if (!sheetBytes) {
    for (const [name, content] of files.entries()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(name)) {
        sheetBytes = content;
        break;
      }
    }
  }
  if (!sheetBytes) {
    throw new Error("File Excel (.xlsx) tidak memiliki worksheet yang valid.");
  }

  const sheetXml = new TextDecoder("utf-8").decode(sheetBytes);
  const matrix: string[][] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowBody = rowMatch[1];
    const rowCells: string[] = [];
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    let fallbackColIdx = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1] ?? "";
      const inner = cellMatch[2] ?? "";

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? excelColLettersToIndex(refMatch[1]) : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : "n";

      let value = "";
      if (cellType === "s") {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const idx = vMatch ? Number(vMatch[1]) : -1;
        value = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
      } else if (cellType === "inlineStr") {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        const parts: string[] = [];
        let tm: RegExpExecArray | null;
        while ((tm = tRegex.exec(inner)) !== null) {
          parts.push(decodeXmlEntities(tm[1]));
        }
        value = parts.join("");
      } else if (cellType === "b") {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = vMatch?.[1] === "1" ? "TRUE" : "FALSE";
      } else {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = vMatch ? decodeXmlEntities(vMatch[1]) : "";
      }

      while (rowCells.length <= colIdx) rowCells.push("");
      rowCells[colIdx] = value.trim();
    }

    if (rowCells.some((c) => c.length > 0)) {
      matrix.push(rowCells);
    }
  }

  return matrix;
}

function excelColLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

async function unzipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (signature 0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Format file Excel (.xlsx) tidak valid (ZIP header tidak ditemukan).");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const result = new Map<string, Uint8Array>();
  const decoder = new TextDecoder("utf-8");
  let ptr = cdOffset;

  for (let entry = 0; entry < totalEntries; entry++) {
    if (ptr + 46 > bytes.byteLength || view.getUint32(ptr, true) !== 0x02014b50) {
      break;
    }
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen));
    ptr += 46 + fileNameLen + extraLen + commentLen;

    // Only decompress XML files needed for XLSX reading
    if (
      fileName !== "xl/sharedStrings.xml" &&
      !/^xl\/worksheets\/sheet\d+\.xml$/i.test(fileName)
    ) {
      continue;
    }

    if (
      localHeaderOffset + 30 > bytes.byteLength ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      continue;
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      result.set(fileName, compressedSlice);
    } else if (compressionMethod === 8) {
      const inflated = await inflateRaw(compressedSlice);
      result.set(fileName, inflated);
    }
  }

  return result;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    // Copy into standalone ArrayBuffer to satisfy strict BufferSource typing
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    await writer.write(copy);
    await writer.close();

    const chunks: Uint8Array[] = [];
    const reader = ds.readable.getReader();
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }
  throw new Error("DecompressionStream tidak tersedia untuk membaca file .xlsx.");
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function findColumnIndex(normalizedHeaders: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const exact = normalizedHeaders.indexOf(alias);
    if (exact >= 0) return exact;
  }
  for (const alias of aliases) {
    const partial = normalizedHeaders.findIndex((h) => h.includes(alias));
    if (partial >= 0) return partial;
  }
  return -1;
}

function parseActiveStatus(raw: string | undefined): boolean {
  if (!raw) return true;
  const v = raw.trim().toLowerCase();
  if (["0", "false", "no", "inactive", "nonaktif", "non_aktif", "non-aktif", "delisted", "suspended"].includes(v)) {
    return false;
  }
  return true;
}

function normalizeWebsite(raw: string | undefined): { value: string | null; valid: boolean } {
  if (!raw || !raw.trim()) return { value: null, valid: true };
  let cleaned = raw.trim();
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }
  try {
    const parsed = new URL(cleaned);
    if (!parsed.hostname.includes(".")) return { value: cleaned, valid: false };
    return { value: parsed.toString(), valid: true };
  } catch {
    return { value: raw.trim(), valid: false };
  }
}

export function normalizeGicsMatrix(
  matrix: string[][],
  format: "csv" | "xlsx",
  defaults?: GicsImportParseDefaults
): ParsedSpreadsheetResult {
  if (matrix.length === 0) {
    return {
      format,
      headers: [],
      rows: [],
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      inFileDuplicates: 0,
    };
  }

  // Find header row (first row containing ticker/symbol/kode/security_code)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 5); i++) {
    const norm = matrix[i].map(normalizeHeaderKey);
    if (
      norm.some((h) =>
        [
          "ticker",
          "kode",
          "symbol",
          "stock_symbol",
          "kode_saham",
          "primary_ticker",
          "security_code",
          "scrip_code",
          "stock_code",
        ].includes(h)
      )
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = matrix[headerRowIdx];
  const normHeaders = headers.map(normalizeHeaderKey);

  const idxTicker = findColumnIndex(normHeaders, [
    "ticker",
    "primary_ticker",
    "stock_symbol",
    "symbol",
    "security_code",
    "scrip_code",
    "stock_code",
    "kode",
    "kode_saham",
    "emiten",
  ]);
  const idxName = findColumnIndex(normHeaders, [
    "company_name",
    "security_name",
    "counter_name",
    "nama_perusahaan",
    "official_name",
    "nama_emiten",
    "nama",
    "name",
  ]);
  const idxExchange = findColumnIndex(normHeaders, [
    "exchange_code",
    "stock_exchange",
    "exchange",
    "bursa",
  ]);
  const idxCountry = findColumnIndex(normHeaders, ["country_name", "country", "negara"]);
  const idxIsin = findColumnIndex(normHeaders, [
    "isin",
    "isin_code",
    "isin_no",
    "isin_number",
  ]);
  const idxIndexCode = findColumnIndex(normHeaders, [
    "index_code",
    "index",
    "market_index",
    "indeks",
    "benchmark",
  ]);
  const idxLocalIndustry = findColumnIndex(normHeaders, [
    "local_industry",
    "local_industry_name",
    "basic_industry",
    "industry_new_name",
    "industry",
    "sub_sector",
  ]);
  const idxSubCode = findColumnIndex(normHeaders, [
    "gics_sub_industry_code",
    "sub_industry_code",
    "kode_sub_industri",
    "subindustry_code",
    "gics_code",
  ]);
  const idxSubName = findColumnIndex(normHeaders, [
    "gics_sub_industry",
    "gics_sub_industry_name",
    "sub_industry",
    "sub_industry_name",
    "sub_industri",
  ]);
  const idxSectorCode = findColumnIndex(normHeaders, [
    "gics_sector_code",
    "sector_code",
    "kode_sektor",
  ]);
  const idxSectorName = findColumnIndex(normHeaders, [
    "gics_sector",
    "gics_sector_name",
    "sector_name",
    "sector",
    "sektor",
  ]);
  const idxGroupCode = findColumnIndex(normHeaders, [
    "gics_industry_group_code",
    "industry_group_code",
  ]);
  const idxIndCode = findColumnIndex(normHeaders, [
    "gics_industry_code",
    "industry_code",
    "kode_industri",
  ]);
  const idxWebsite = findColumnIndex(normHeaders, [
    "official_website",
    "company_website",
    "website",
    "situs",
    "url",
  ]);
  const idxBoard = findColumnIndex(normHeaders, [
    "listing_board",
    "papan_pencatatan",
    "board",
    "papan",
  ]);
  const idxSource = findColumnIndex(normHeaders, [
    "data_source_label",
    "data_source",
    "sumber_data",
    "source",
    "sumber",
  ]);
  const idxStatus = findColumnIndex(normHeaders, [
    "is_active",
    "status_aktif",
    "status",
    "active",
  ]);

  const seenKeys = new Set<string>();
  const rows: NormalizedGicsImportRow[] = [];
  let validRows = 0;
  let invalidRows = 0;
  let inFileDuplicates = 0;

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!rawRow.some((cell) => cell.trim().length > 0)) continue;

    const getCell = (idx: number) => (idx >= 0 && idx < rawRow.length ? rawRow[idx].trim() : "");
    const rawTicker = getCell(idxTicker)
      .toUpperCase()
      .replace(/\.(JK|NS|BO|BK|KL)$/i, "");
    const officialName = getCell(idxName);
    const rawEx = getCell(idxExchange) || defaults?.exchangeCode || "IDX";
    const exCfg = resolveExchangeConfig(rawEx);
    const exchangeCode = exCfg.code;
    const countryName = getCell(idxCountry) || exCfg.countryName;
    const rawIsin = getCell(idxIsin);
    const isin = normalizeIsin(rawIsin);
    const rawIndexCode = (getCell(idxIndexCode) || defaults?.indexCode || "")
      .trim()
      .toUpperCase();
    const indexCode = rawIndexCode || null;
    const localIndustryName = getCell(idxLocalIndustry) || null;
    const subIndustryCodeRaw = getCell(idxSubCode).replace(/\.0$/, "");
    const subIndustryCode = subIndustryCodeRaw || null;
    const subIndustryName = getCell(idxSubName) || null;
    const sectorCode = getCell(idxSectorCode).replace(/\.0$/, "") || null;
    const sectorName = getCell(idxSectorName) || null;
    const industryGroupCode = getCell(idxGroupCode).replace(/\.0$/, "") || null;
    const industryCode = getCell(idxIndCode).replace(/\.0$/, "") || null;
    const websiteCheck = normalizeWebsite(getCell(idxWebsite));
    const listingBoard = getCell(idxBoard) || null;
    const dataSourceLabel = getCell(idxSource) || null;
    const isActive = parseActiveStatus(getCell(idxStatus));

    const errors: string[] = [];
    if (!rawTicker || !isValidMultiExchangeTicker(rawTicker)) {
      errors.push("Ticker wajib diisi (1–16 karakter alfanumerik/simbol bursa).");
    }
    if (!officialName || officialName.length < 2) {
      errors.push("Nama perusahaan wajib diisi.");
    }
    if (rawIsin && !isin) {
      errors.push(`Format ISIN '${rawIsin}' tidak valid (harus 12 karakter ISO 6166).`);
    }
    if (subIndustryCode && !/^\d{8}$/.test(subIndustryCode)) {
      errors.push(`Kode GICS Sub-Industry '${subIndustryCode}' harus 8 digit numerik.`);
    }
    if (!websiteCheck.valid) {
      errors.push(`URL website tidak valid: '${getCell(idxWebsite)}'.`);
    }

    const dedupeKey = `${rawTicker}::${exchangeCode}`;
    let duplicateInFile = false;
    if (rawTicker) {
      if (seenKeys.has(dedupeKey)) {
        duplicateInFile = true;
        inFileDuplicates++;
      } else {
        seenKeys.add(dedupeKey);
      }
    }

    if (errors.length === 0) validRows++;
    else invalidRows++;

    rows.push({
      rowNumber: r + 1,
      ticker: rawTicker,
      officialName,
      exchangeCode,
      countryName,
      isin,
      indexCode,
      localIndustryName,
      subIndustryCode,
      subIndustryName,
      sectorCode,
      sectorName,
      industryGroupCode,
      industryCode,
      officialWebsite: websiteCheck.value,
      listingBoard,
      dataSourceLabel,
      isActive,
      validationErrors: errors,
      duplicateInFile,
    });
  }

  return {
    format,
    headers,
    rows,
    totalRows: rows.length,
    validRows,
    invalidRows,
    inFileDuplicates,
  };
}

export async function parseGicsImportFile(
  filename: string,
  buffer: ArrayBuffer | Uint8Array,
  defaults?: GicsImportParseDefaults
): Promise<ParsedSpreadsheetResult> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    const matrix = await parseXlsxMatrix(buffer);
    return normalizeGicsMatrix(matrix, "xlsx", defaults);
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const text = new TextDecoder("utf-8").decode(bytes);
    const matrix = parseCsvMatrix(text);
    return normalizeGicsMatrix(matrix, "csv", defaults);
  }
  throw new Error("Format file tidak didukung. Gunakan file .csv atau .xlsx.");
}

export function buildGicsCsvTemplate(exchangeCode = "IDX"): string {
  return buildExchangeCsvTemplate(exchangeCode);
}
