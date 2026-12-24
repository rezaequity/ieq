import { describe, expect, it } from "vitest";
import {
  detectCoverImageMime,
  focalPointToObjectPosition,
  MAX_SECTOR_COVER_BYTES,
  normalizeFocalPoint,
  sanitizeAltText,
  validateCoverUpload,
} from "@/lib/sector-cover";
import {
  computeCompressionSavingsPct,
  computeTargetCoverDimensions,
  formatFileSizeShort,
} from "@/lib/sector-cover-compressor";

const FAKE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const FAKE_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const FAKE_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const FAKE_TEXT = new Uint8Array([
  0x3c, 0x73, 0x76, 0x67, 0x3e, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x3c, 0x2f,
]);

describe("sector-cover validation and helpers", () => {
  it("detects valid JPG, PNG, and WebP magic bytes and rejects invalid/spoofed files", () => {
    expect(detectCoverImageMime(FAKE_PNG)).toBe("image/png");
    expect(detectCoverImageMime(FAKE_JPEG)).toBe("image/jpeg");
    expect(detectCoverImageMime(FAKE_WEBP)).toBe("image/webp");
    expect(detectCoverImageMime(FAKE_TEXT)).toBeNull();

    expect(validateCoverUpload(FAKE_PNG)).toEqual({ ok: true, mimeType: "image/png" });
    expect(validateCoverUpload(FAKE_TEXT).ok).toBe(false);
    expect(validateCoverUpload(new Uint8Array(0)).ok).toBe(false);
  });

  it("rejects files larger than 5 MB", () => {
    const oversized = new Uint8Array(MAX_SECTOR_COVER_BYTES + 1);
    oversized.set(FAKE_PNG, 0);
    const result = validateCoverUpload(oversized);
    expect(result.ok).toBe(false);
  });

  it("normalizes focal points and sanitizes alt text safely", () => {
    expect(normalizeFocalPoint("TOP")).toBe("top");
    expect(normalizeFocalPoint("unknown")).toBe("center");
    expect(focalPointToObjectPosition("top")).toBe("50% 15%");
    expect(focalPointToObjectPosition("right")).toBe("85% 50%");

    expect(sanitizeAltText("  Skyline   Jakarta  ", "Financials")).toBe("Skyline Jakarta");
    expect(sanitizeAltText("", "Financials")).toBe("Cover foto sektor Financials");
  });

  it("computes cover auto-compress target dimensions and savings percentage accurately", () => {
    // 1920x1080 -> 960x540 (resized = true)
    expect(computeTargetCoverDimensions(1920, 1080)).toEqual({
      width: 960,
      height: 540,
      resized: true,
    });
    // 600x400 -> unchanged (resized = false)
    expect(computeTargetCoverDimensions(600, 400)).toEqual({
      width: 600,
      height: 400,
      resized: false,
    });
    expect(computeCompressionSavingsPct(250_000, 50_000)).toBe(80);
    expect(computeCompressionSavingsPct(50_000, 60_000)).toBe(0);
    expect(formatFileSizeShort(512)).toBe("512 B");
    expect(formatFileSizeShort(42_500)).toBe("41.5 KB");
    expect(formatFileSizeShort(1_572_864)).toBe("1.50 MB");
  });
});
