export const ALLOWED_LOGO_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

export type AllowedLogoMimeType = (typeof ALLOWED_LOGO_MIME_TYPES)[number];

export const MAX_LOGO_BYTES = 5 * 1024 * 1024; // 5 MB raw upload cap
export const DEFAULT_MAX_LOGO_DIM = 256;

export interface SvgOptimizationResult {
  optimizedSvg: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  width: number | null;
  height: number | null;
}

export interface BrowserLogoCompressionResult {
  blob: Blob;
  filename: string;
  mimeType: AllowedLogoMimeType;
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  originalWidth: number | null;
  originalHeight: number | null;
  width: number | null;
  height: number | null;
  previewUrl: string;
  formatChanged: boolean;
}

export function formatByteSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function inferTickerFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  // Common patterns: "BBCA", "BBCA_logo", "logo-BBCA", "bbca-dark"
  const tokens = base
    .split(/[^A-Za-z0-9]+/)
    .map((t) => t.toUpperCase())
    .filter(Boolean);

  const exact4 = tokens.find((t) => /^[A-Z]{4}$/.test(t) && !["LOGO", "ICON", "DARK", "MONO"].includes(t));
  if (exact4) return exact4;

  const alnum = tokens.find((t) => /^[A-Z0-9]{2,6}$/.test(t) && !["LOGO", "ICON", "DARK", "MONO"].includes(t));
  if (alnum) return alnum;

  return base
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
}

export function extractSvgDimensions(svgText: string): { width: number | null; height: number | null } {
  const openTagMatch = svgText.match(/<svg\b[^>]*>/i);
  if (!openTagMatch) return { width: null, height: null };
  const openTag = openTagMatch[0];

  const widthMatch = openTag.match(/\bwidth\s*=\s*["']\s*([0-9]+(?:\.[0-9]+)?)(?:px)?\s*["']/i);
  const heightMatch = openTag.match(/\bheight\s*=\s*["']\s*([0-9]+(?:\.[0-9]+)?)(?:px)?\s*["']/i);

  if (widthMatch && heightMatch) {
    return {
      width: Math.round(Number(widthMatch[1])),
      height: Math.round(Number(heightMatch[1])),
    };
  }

  const vbMatch = openTag.match(
    /\bviewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)\s*["']/i
  );
  if (vbMatch) {
    return {
      width: Math.round(Number(vbMatch[1])),
      height: Math.round(Number(vbMatch[2])),
    };
  }

  return { width: null, height: null };
}

/**
 * Safely optimizes and sanitizes an SVG logo without altering visual geometry.
 * - Removes XML prolog, DOCTYPE, comments, metadata/title/desc blocks, and editor namespaces.
 * - Strips XSS vectors (<script>, <foreignObject>, inline on*= handlers, javascript: URIs).
 * - Preserves viewBox, gradients, masks, paths, and transparency.
 */
export function optimizeAndSanitizeSvg(svgText: string): SvgOptimizationResult {
  const encoder = new TextEncoder();
  const originalBytes = encoder.encode(svgText).byteLength;

  if (!/<svg\b/i.test(svgText)) {
    throw new Error("Invalid SVG file: missing <svg> root element.");
  }

  let out = svgText.replace(/^\uFEFF/, "").trim();

  // Remove XML prolog, DOCTYPE, comments
  out = out.replace(/<\?xml[\s\S]*?\?>/gi, "");
  out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, "");
  out = out.replace(/<!--[\s\S]*?-->/g, "");

  // Remove dangerous elements and non-visual metadata blocks
  out = out.replace(/<(script|foreignObject|iframe|object|embed|metadata|title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  out = out.replace(/<(script|foreignObject|iframe|object|embed)\b[^>]*\/>/gi, "");

  // Strip inline event handlers (onclick, onload, onerror, etc.)
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Neutralize javascript:, vbscript:, or data:text/html URIs in href/xlink:href/src
  out = out.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*["']\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*["']/gi,
    ""
  );

  // Strip Inkscape / Sodipodi / Illustrator editor-only attributes & namespaces
  out = out.replace(/\s+xmlns:(?:inkscape|sodipodi|sketch|dc|cc|rdf)\s*=\s*["'][^"']*["']/gi, "");
  out = out.replace(/\s+(?:inkscape|sodipodi|sketch):[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
  out = out.replace(/\s+data-name\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
  out = out.replace(/<sodipodi:namedview\b[^>]*\/?>(?:<\/sodipodi:namedview>)?/gi, "");

  // Compact whitespace cleanly between tags and inside tag attributes
  out = out.replace(/>\s+</g, "><");
  out = out.replace(/\s{2,}/g, " ");
  out = out.replace(/\s+\/>/g, "/>");
  out = out.replace(/\s+>/g, ">");
  out = out.trim();

  if (!/<svg\b/i.test(out)) {
    throw new Error("SVG sanitization resulted in empty output.");
  }

  const dims = extractSvgDimensions(out);
  const compressedBytes = encoder.encode(out).byteLength;
  const savingsPct =
    originalBytes > 0
      ? Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1))
      : 0;

  return {
    optimizedSvg: out,
    originalBytes,
    compressedBytes,
    savingsPct,
    width: dims.width,
    height: dims.height,
  };
}

/**
 * Inspects file magic bytes to verify genuine image format (prevents spoofed MIME uploads).
 */
export function detectLogoMagicType(bytes: Uint8Array): AllowedLogoMimeType | null {
  if (bytes.byteLength < 8) return null;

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

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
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

  // SVG: UTF-8 text containing <svg
  const sample = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.byteLength, 2048)))
    .replace(/^\uFEFF/, "")
    .trimStart();
  if (/^(?:<\?xml|<!DOCTYPE|<!--|<svg)/i.test(sample) && /<svg\b/i.test(sample)) {
    return "image/svg+xml";
  }

  return null;
}

export function extractRasterDimensions(
  bytes: Uint8Array,
  mimeType: AllowedLogoMimeType
): { width: number | null; height: number | null } {
  // PNG IHDR chunk starts at byte 16 (width: uint32 BE, height: uint32 BE)
  if (mimeType === "image/png" && bytes.byteLength >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    };
  }
  return { width: null, height: null };
}

export function extensionForLogoMime(mimeType: AllowedLogoMimeType): string {
  switch (mimeType) {
    case "image/webp":
      return "webp";
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/svg+xml":
      return "svg";
  }
}

/**
 * Browser-side automatic logo compression, proportional resizing, transparency-preserving WebP
 * conversion, and SVG optimization. Returns preview URL + exact before/after metrics.
 */
export async function compressLogoFileInBrowser(
  file: File,
  maxDim = DEFAULT_MAX_LOGO_DIM
): Promise<BrowserLogoCompressionResult> {
  if (file.size <= 0) {
    throw new Error("File logo kosong (0 bytes).");
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error(`Ukuran file melebihi batas maksimum ${formatByteSize(MAX_LOGO_BYTES)}.`);
  }

  const lowerName = file.name.toLowerCase();
  const isSvg = file.type === "image/svg+xml" || lowerName.endsWith(".svg");

  if (isSvg) {
    const rawText = await file.text();
    const optimized = optimizeAndSanitizeSvg(rawText);
    const blob = new Blob([optimized.optimizedSvg], { type: "image/svg+xml" });
    const previewUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(optimized.optimizedSvg)}`;
    return {
      blob,
      filename: file.name.replace(/\.[^.]+$/, "") + ".svg",
      mimeType: "image/svg+xml",
      originalBytes: optimized.originalBytes,
      compressedBytes: blob.size,
      savingsPct: optimized.savingsPct,
      originalWidth: optimized.width,
      originalHeight: optimized.height,
      width: optimized.width,
      height: optimized.height,
      previewUrl,
      formatChanged: false,
    };
  }

  const isSupportedRaster =
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    file.type === "image/webp" ||
    /\.(png|jpe?g|webp)$/i.test(lowerName);

  if (!isSupportedRaster) {
    throw new Error("Format tidak didukung. Gunakan PNG, JPG, JPEG, SVG, atau WebP.");
  }

  const originalBytes = file.size;
  const bitmap = await loadImageBitmapOrElement(file);
  const origW = bitmap.width;
  const origH = bitmap.height;

  // Resize proportionally only if larger than maxDim (never upscale crisp logos)
  const scale = Math.min(1, maxDim / Math.max(origW, origH, 1));
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia di browser.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(bitmap.source, 0, 0, targetW, targetH);
  bitmap.cleanup();

  // Prefer WebP for raster logos (preserves full alpha transparency + high compression)
  const webpBlob = await canvasToBlob(canvas, "image/webp", 0.86);
  const origMime: AllowedLogoMimeType =
    file.type === "image/png" || lowerName.endsWith(".png")
      ? "image/png"
      : file.type === "image/webp" || lowerName.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";

  let chosenBlob: Blob;
  let chosenMime: AllowedLogoMimeType;

  if (webpBlob && webpBlob.type === "image/webp") {
    // If file was NOT resized and original is already smaller (e.g., tiny palette PNG/WebP), keep original
    if (scale === 1 && file.size < webpBlob.size) {
      chosenBlob = file;
      chosenMime = origMime;
    } else {
      chosenBlob = webpBlob;
      chosenMime = "image/webp";
    }
  } else {
    const fallbackMime = origMime === "image/jpeg" ? "image/jpeg" : "image/png";
    const fallbackBlob = await canvasToBlob(canvas, fallbackMime, 0.88);
    chosenBlob = fallbackBlob ?? file;
    chosenMime = fallbackBlob ? fallbackMime : origMime;
  }

  const previewUrl = await blobToDataUrl(chosenBlob);
  const compressedBytes = chosenBlob.size;
  const savingsPct =
    originalBytes > 0
      ? Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1))
      : 0;

  return {
    blob: chosenBlob,
    filename: `${file.name.replace(/\.[^.]+$/, "")}.${extensionForLogoMime(chosenMime)}`,
    mimeType: chosenMime,
    originalBytes,
    compressedBytes,
    savingsPct,
    originalWidth: origW,
    originalHeight: origH,
    width: targetW,
    height: targetH,
    previewUrl,
    formatChanged: chosenMime !== origMime,
  };
}

async function loadImageBitmapOrElement(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(file);
    return {
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      cleanup: () => bmp.close(),
    };
  }
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Gagal membaca gambar raster."));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Gagal membuat preview gambar."));
    reader.readAsDataURL(blob);
  });
}
