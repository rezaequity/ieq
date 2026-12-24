export const COVER_MAX_WIDTH = 960;
export const COVER_MAX_HEIGHT = 540;
export const COVER_TARGET_MAX_BYTES = 400 * 1024; // 400 KB target after compression
export const COVER_MAX_RAW_INPUT_BYTES = 20 * 1024 * 1024; // Allow up to 20 MB raw before auto-compress

export interface CoverCompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  savedPct: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  mimeType: string;
  wasCompressed: boolean;
}

export function computeTargetCoverDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth = COVER_MAX_WIDTH,
  maxHeight = COVER_MAX_HEIGHT
): { width: number; height: number; resized: boolean } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxWidth, height: maxHeight, resized: false };
  }
  const scale = Math.min(1, maxWidth / srcWidth, maxHeight / srcHeight);
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));
  return { width, height, resized: scale < 1 };
}

export function computeCompressionSavingsPct(
  originalBytes: number,
  compressedBytes: number
): number {
  if (originalBytes <= 0 || compressedBytes >= originalBytes) return 0;
  return Math.round(((originalBytes - compressedBytes) / originalBytes) * 100);
}

export function formatFileSizeShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function loadImageFromFile(file: File): Promise<{
  img: HTMLImageElement;
  objectUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca file gambar untuk dikompresi."));
    };
    img.src = objectUrl;
  });
}

/**
 * Automatically resizes (max 960x540) and compresses sector cover photos to WebP
 * (with JPEG fallback) before uploading to R2.
 */
export async function autoCompressSectorCover(
  inputFile: File
): Promise<CoverCompressionResult> {
  const originalBytes = inputFile.size;

  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      file: inputFile,
      originalBytes,
      compressedBytes: originalBytes,
      savedPct: 0,
      originalWidth: 0,
      originalHeight: 0,
      width: 0,
      height: 0,
      mimeType: inputFile.type,
      wasCompressed: false,
    };
  }

  const { img, objectUrl } = await loadImageFromFile(inputFile);
  try {
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;
    const { width, height, resized } = computeTargetCoverDimensions(
      originalWidth,
      originalHeight
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        file: inputFile,
        originalBytes,
        compressedBytes: originalBytes,
        savedPct: 0,
        originalWidth,
        originalHeight,
        width: originalWidth,
        height: originalHeight,
        mimeType: inputFile.type,
        wasCompressed: false,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    // Try WebP first with adaptive quality; fallback to JPEG if WebP unsupported
    const qualities = [0.82, 0.72, 0.62];
    let bestBlob: Blob | null = null;
    let targetMime = "image/webp";

    for (const q of qualities) {
      const candidate = await canvasToBlob(canvas, "image/webp", q);
      if (candidate && candidate.type === "image/webp") {
        bestBlob = candidate;
        targetMime = "image/webp";
        if (candidate.size <= COVER_TARGET_MAX_BYTES) break;
      } else {
        break;
      }
    }

    if (!bestBlob) {
      for (const q of qualities) {
        const candidate = await canvasToBlob(canvas, "image/jpeg", q);
        if (candidate) {
          bestBlob = candidate;
          targetMime = "image/jpeg";
          if (candidate.size <= COVER_TARGET_MAX_BYTES) break;
        }
      }
    }

    // Keep original if compression did not shrink and no resize was needed
    if (!bestBlob || (!resized && bestBlob.size >= originalBytes)) {
      return {
        file: inputFile,
        originalBytes,
        compressedBytes: originalBytes,
        savedPct: 0,
        originalWidth,
        originalHeight,
        width: originalWidth,
        height: originalHeight,
        mimeType: inputFile.type,
        wasCompressed: false,
      };
    }

    const baseName = inputFile.name.replace(/\.[^.]+$/, "") || "sector-cover";
    const ext = targetMime === "image/webp" ? "webp" : "jpg";
    const compressedFile = new File([bestBlob], `${baseName}.${ext}`, {
      type: targetMime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalBytes,
      compressedBytes: compressedFile.size,
      savedPct: computeCompressionSavingsPct(originalBytes, compressedFile.size),
      originalWidth,
      originalHeight,
      width,
      height,
      mimeType: targetMime,
      wasCompressed: true,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
