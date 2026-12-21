import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildGicsCsvTemplate,
  normalizeGicsMatrix,
  parseCsvMatrix,
  parseGicsImportFile,
} from "@/lib/gics-import-parser";
import {
  detectLogoMagicType,
  extractRasterDimensions,
  formatByteSize,
  inferTickerFromFilename,
  optimizeAndSanitizeSvg,
} from "@/lib/logo-optimizer";

describe("GICS Logo Optimizer & Sanitizer", () => {
  it("strips XML bloat, comments, Inkscape metadata, and XSS vectors while keeping SVG visual geometry", () => {
    const dirtySvg = `<?xml version="1.0" encoding="UTF-8"?>
      <!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
      <!-- Created with Inkscape -->
      <svg xmlns="http://www.w3.org/2000/svg"
           xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
           viewBox="0 0 120 120"
           width="120"
           height="120"
           onload="alert('xss')">
        <metadata><rdf:RDF>editor junk</rdf:RDF></metadata>
        <script>alert("bad")</script>
        <a href="javascript:alert(1)">
          <rect x="10" y="10" width="100" height="100" fill="#172B4D" inkscape:label="bg" onclick="evil()" />
        </a>
        <path d="M 20 60 L 100 60" stroke="#FFFFFF" stroke-width="6" />
      </svg>`;

    const result = optimizeAndSanitizeSvg(dirtySvg);
    expect(result.optimizedSvg).not.toMatch(/<script/i);
    expect(result.optimizedSvg).not.toMatch(/onload=/i);
    expect(result.optimizedSvg).not.toMatch(/onclick=/i);
    expect(result.optimizedSvg).not.toMatch(/javascript:/i);
    expect(result.optimizedSvg).not.toMatch(/inkscape/i);
    expect(result.optimizedSvg).not.toMatch(/<metadata/i);
    expect(result.optimizedSvg).toContain('viewBox="0 0 120 120"');
    expect(result.optimizedSvg).toContain('d="M 20 60 L 100 60"');
    expect(result.compressedBytes).toBeLessThan(result.originalBytes);
    expect(result.savingsPct).toBeGreaterThan(30);
    expect(result.width).toBe(120);
    expect(result.height).toBe(120);
  });

  it("detects genuine PNG, JPEG, WebP, and SVG magic bytes and rejects unknown binaries", () => {
    // Minimal 1x1 PNG header + IHDR
    const pngBytes = new Uint8Array(24);
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    // width=64, height=48 at offsets 16..23
    new DataView(pngBytes.buffer).setUint32(16, 64, false);
    new DataView(pngBytes.buffer).setUint32(20, 48, false);

    expect(detectLogoMagicType(pngBytes)).toBe("image/png");
    expect(extractRasterDimensions(pngBytes, "image/png")).toEqual({ width: 64, height: 48 });

    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    expect(detectLogoMagicType(jpgBytes)).toBe("image/jpeg");

    const webpBytes = new TextEncoder().encode("RIFF\x00\x00\x00\x00WEBP");
    expect(detectLogoMagicType(webpBytes)).toBe("image/webp");

    const svgBytes = new TextEncoder().encode('<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>');
    expect(detectLogoMagicType(svgBytes)).toBe("image/svg+xml");

    const bogusBytes = new TextEncoder().encode("MZ\x90\x00not-an-image-payload");
    expect(detectLogoMagicType(bogusBytes)).toBeNull();
  });

  it("infers uppercase ticker symbols from logo filenames and formats byte sizes", () => {
    expect(inferTickerFromFilename("BBCA.png")).toBe("BBCA");
    expect(inferTickerFromFilename("logo_tlkm_dark.svg")).toBe("TLKM");
    expect(inferTickerFromFilename("bmri-icon.webp")).toBe("BMRI");
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(2048)).toBe("2.0 KB");
  });
});

describe("GICS Bulk Import CSV & Excel (.xlsx) Parser", () => {
  it("parses CSV template, validates bad rows, and detects in-file duplicates by ticker+exchange", () => {
    const csv = [
      "Ticker;Nama Perusahaan;Bursa;Negara;GICS Sub-Industry Code;Website;Status",
      'BBCA;"Bank Central Asia Tbk.";IDX;Indonesia;40101010;https://www.bca.co.id;Aktif',
      'BBCA;"Bank Central Asia Duplicate";IDX;Indonesia;40101010;https://www.bca.co.id;Aktif',
      'BAD1;"Invalid Code Co.";IDX;Indonesia;4010;not-a-valid-url;Nonaktif',
    ].join("\n");

    const matrix = parseCsvMatrix(csv);
    const normalized = normalizeGicsMatrix(matrix, "csv");

    expect(normalized.totalRows).toBe(3);
    expect(normalized.inFileDuplicates).toBe(1);
    expect(normalized.validRows).toBe(2);
    expect(normalized.invalidRows).toBe(1);
    expect(normalized.rows[0].ticker).toBe("BBCA");
    expect(normalized.rows[0].isActive).toBe(true);
    expect(normalized.rows[1].duplicateInFile).toBe(true);
    expect(normalized.rows[2].isActive).toBe(false);
    expect(normalized.rows[2].validationErrors.length).toBeGreaterThanOrEqual(2);

    const template = buildGicsCsvTemplate();
    expect(template).toContain("GICS Sub-Industry Code");
    expect(template).toContain("BBCA");
  });

  it("parses the official 945-row IDX Excel workbook (.xlsx) natively without external dependencies", async () => {
    const xlsxPath = path.resolve(
      process.cwd(),
      "data/input/IDX_Daftar_Saham_2026-12-22.xlsx"
    );
    expect(fs.existsSync(xlsxPath)).toBe(true);

    const fileBuf = fs.readFileSync(xlsxPath);
    const parsed = await parseGicsImportFile("IDX_Daftar_Saham_2026-12-22.xlsx", fileBuf);

    expect(parsed.format).toBe("xlsx");
    expect(parsed.totalRows).toBe(945);
    expect(parsed.invalidRows).toBe(0);
    expect(parsed.inFileDuplicates).toBe(0);

    const bbca = parsed.rows.find((r) => r.ticker === "BBCA");
    expect(bbca).toBeDefined();
    expect(bbca?.officialName).toContain("Bank Central Asia");
    expect(bbca?.exchangeCode).toBe("IDX");
    expect(bbca?.countryName).toBe("Indonesia");
  });
});
