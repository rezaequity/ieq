export const MAX_SECTOR_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_SECTOR_COVER_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedCoverMime = (typeof ALLOWED_SECTOR_COVER_MIMES)[number];

export const SECTOR_FOCAL_POINTS = [
  "top",
  "center",
  "bottom",
  "left",
  "right",
] as const;

export type SectorFocalPoint = (typeof SECTOR_FOCAL_POINTS)[number];

export interface SectorCoverMeta {
  sectorCode: string;
  coverUrl: string;
  altText: string;
  focalPoint: SectorFocalPoint;
  mimeType: AllowedCoverMime;
  byteSize: number;
  updatedAt: string;
}

export function detectCoverImageMime(bytes: Uint8Array): AllowedCoverMime | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function extensionForCoverMime(mime: AllowedCoverMime): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
  }
}

export function validateCoverUpload(
  bytes: Uint8Array
): { ok: true; mimeType: AllowedCoverMime } | { ok: false; message: string } {
  if (!bytes || bytes.length === 0) {
    return { ok: false, message: "File foto kosong." };
  }
  if (bytes.length > MAX_SECTOR_COVER_BYTES) {
    return {
      ok: false,
      message: "Ukuran file melebihi batas maksimal 5 MB.",
    };
  }
  const detected = detectCoverImageMime(bytes);
  if (!detected) {
    return {
      ok: false,
      message: "Format file tidak didukung. Gunakan JPG, PNG, atau WebP yang valid.",
    };
  }
  return { ok: true, mimeType: detected };
}

export function normalizeFocalPoint(input?: string | null): SectorFocalPoint {
  const cleaned = String(input ?? "").trim().toLowerCase();
  if ((SECTOR_FOCAL_POINTS as readonly string[]).includes(cleaned)) {
    return cleaned as SectorFocalPoint;
  }
  return "center";
}

export function focalPointToObjectPosition(focalPoint: SectorFocalPoint): string {
  switch (focalPoint) {
    case "top":
      return "50% 15%";
    case "bottom":
      return "50% 85%";
    case "left":
      return "15% 50%";
    case "right":
      return "85% 50%";
    case "center":
    default:
      return "50% 50%";
  }
}

export function sanitizeAltText(input?: string | null, sectorName?: string): string {
  const cleaned = String(input ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
  if (cleaned.length > 0) return cleaned;
  return sectorName ? `Cover foto sektor ${sectorName}` : "Cover foto sektor GICS";
}

/** Institutional fallback gradient colors per GICS sector code */
export function getSectorPlaceholderPalette(code: string): { from: string; to: string } {
  switch (code) {
    case "40":
      return { from: "#0F294A", to: "#2563EB" };
    case "30":
      return { from: "#143D36", to: "#0F766E" };
    case "20":
      return { from: "#1E2F47", to: "#476996" };
    case "15":
      return { from: "#3B281E", to: "#9A4D1A" };
    case "10":
      return { from: "#1E293B", to: "#B45309" };
    case "25":
      return { from: "#2D214A", to: "#6D28D9" };
    case "60":
      return { from: "#1B354A", to: "#0369A1" };
    case "35":
      return { from: "#12383D", to: "#0D9488" };
    case "50":
      return { from: "#1D2447", to: "#4338CA" };
    case "45":
      return { from: "#112240", to: "#3973B9" };
    case "55":
      return { from: "#1A365D", to: "#0284C7" };
    default:
      return { from: "#172B4D", to: "#334155" };
  }
}
