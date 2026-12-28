import { parseCsvMatrix } from "@/lib/gics-import-parser";

export type ShareholderType =
  | "controlling"
  | "institution"
  | "insider"
  | "treasury"
  | "public"
  | "other";

export interface ShareholderRowInput {
  ticker: string;
  holderName: string;
  holderType: ShareholderType;
  sharesHeld: number | null;
  ownershipPct: number;
  asOfDate: string;
  sourceName: string;
}

export interface ShareholderRecord {
  id: string;
  companyId: string;
  holderName: string;
  holderType: ShareholderType;
  sharesHeld: number | null;
  ownershipPct: number;
  asOfDate: string;
  sourceName: string;
  updatedAt: string;
}

export function classifyHolderType(rawType: string | null | undefined, holderName: string): ShareholderType {
  const combined = `${rawType ?? ""} ${holderName}`.toLowerCase();
  if (combined.includes("treasury") || combined.includes("saham treasuri")) return "treasury";
  if (
    combined.includes("pengendali") ||
    combined.includes("controlling") ||
    combined.includes("promoter") ||
    combined.includes("negara republik indonesia")
  ) {
    return "controlling";
  }
  if (/\b(publik|public|masyarakat)\b/.test(combined)) return "public";
  if (
    combined.includes("direksi") ||
    combined.includes("komisaris") ||
    combined.includes("insider") ||
    combined.includes("management")
  ) {
    return "insider";
  }
  if (
    combined.includes("pt ") ||
    combined.includes("corp") ||
    combined.includes("ltd") ||
    combined.includes("inc") ||
    combined.includes("bank") ||
    combined.includes("fund") ||
    combined.includes("capital") ||
    combined.includes("asset management") ||
    combined.includes("vanguard") ||
    combined.includes("blackrock") ||
    combined.includes("institu")
  ) {
    return "institution";
  }
  return "other";
}

export function holderTypeLabelId(t: ShareholderType): string {
  switch (t) {
    case "controlling":
      return "Pengendali";
    case "institution":
      return "Institusi";
    case "insider":
      return "Manajemen";
    case "treasury":
      return "Treasuri";
    case "public":
      return "Publik";
    default:
      return "Lainnya";
  }
}

export function buildShareholdersCsvTemplate(): string {
  return [
    "ticker,holder_name,holder_type,shares_held,ownership_pct,as_of_date,source_name",
    "AADI,PT Adaro Strategic Investments,controlling,3200000000,41.10,2026-12-28,KSEI 5% IDX",
    "AADI,Masyarakat (<5%),public,1850000000,23.76,2026-12-28,KSEI 5% IDX",
    "BBCA,PT Dwimuria Investama Andalan,controlling,67729950000,54.94,2026-12-28,KSEI 5% IDX",
  ].join("\n");
}

function parseNum(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[%\s]/g, "").replace(/,/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseShareholdersCsv(
  csvText: string,
  defaultSourceName = "KSEI / Laporan Pemegang Saham"
): { rows: ShareholderRowInput[]; rejected: Array<{ rowNumber: number; reason: string }> } {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { rows: [], rejected: [{ rowNumber: 1, reason: "CSV kosong atau hanya header." }] };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  const findCol = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const idxTicker = findCol(["ticker", "kode", "kode_efek", "emiten", "symbol"]);
  const idxHolder = findCol(["holder_name", "nama_pemegang_saham", "shareholder", "investor_name", "pemegang_saham"]);
  const idxType = findCol(["holder_type", "tipe", "kategori", "status", "type"]);
  const idxShares = findCol(["shares_held", "jumlah_saham", "shares", "lembar_saham", "holding"]);
  const idxPct = findCol(["ownership_pct", "persentase", "pct", "percentage", "kepemilikan_pct"]);
  const idxDate = findCol(["as_of_date", "tanggal", "date", "periode"]);
  const idxSource = findCol(["source_name", "sumber", "source"]);

  if (idxTicker === -1 || idxHolder === -1 || idxPct === -1) {
    return {
      rows: [],
      rejected: [
        {
          rowNumber: 1,
          reason: "Kolom wajib minimal: ticker, holder_name, ownership_pct (atau format KSEI).",
        },
      ],
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const rows: ShareholderRowInput[] = [];
  const rejected: Array<{ rowNumber: number; reason: string }> = [];

  for (let i = 1; i < matrix.length; i++) {
    const cols = matrix[i];
    if (!cols || cols.every((c) => !c.trim())) continue;

    const ticker = (cols[idxTicker] ?? "").trim().toUpperCase();
    const holderName = (cols[idxHolder] ?? "").trim();
    const pct = parseNum(cols[idxPct]);
    const shares = idxShares >= 0 ? parseNum(cols[idxShares]) : null;
    const rawType = idxType >= 0 ? cols[idxType] : "";
    const asOfDate = (idxDate >= 0 ? (cols[idxDate] ?? "").trim() : "") || today;
    const sourceName = (idxSource >= 0 ? (cols[idxSource] ?? "").trim() : "") || defaultSourceName;

    if (!ticker || !holderName) {
      rejected.push({ rowNumber: i + 1, reason: "Ticker atau nama pemegang saham kosong." });
      continue;
    }
    if (pct === null || pct < 0 || pct > 100) {
      rejected.push({ rowNumber: i + 1, reason: `Persentase kepemilikan tidak valid (${cols[idxPct]}).` });
      continue;
    }

    rows.push({
      ticker,
      holderName,
      holderType: classifyHolderType(rawType, holderName),
      sharesHeld: shares !== null && shares >= 0 ? Math.round(shares) : null,
      ownershipPct: Number(pct.toFixed(4)),
      asOfDate,
      sourceName,
    });
  }

  return { rows, rejected };
}
