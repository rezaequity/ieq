import { describe, expect, it } from "vitest";
import {
  computeSectorTileSummary,
  formatTileInteger,
  formatTilePct,
  getHeatmapVisualStyle,
  HEATMAP_NA_STYLE,
  safeRatioPct,
  type SectorTileInput,
} from "@/lib/sector-tiles";

const SAMPLE_SECTORS: SectorTileInput[] = [
  {
    code: "40",
    name: "Financials",
    totalIndustryGroups: 3,
    totalIndustries: 7,
    totalSubIndustries: 18,
    issuerCount: 89,
    representedIndustries: 5,
    representedSubIndustries: 10,
    mediumConfidenceCount: 85,
    lowConfidenceCount: 4,
  },
  {
    code: "30",
    name: "Consumer Staples",
    totalIndustryGroups: 3,
    totalIndustries: 6,
    totalSubIndustries: 12,
    issuerCount: 50,
    representedIndustries: 6,
    representedSubIndustries: 10,
    mediumConfidenceCount: 48,
    lowConfidenceCount: 2,
  },
  {
    code: "45",
    name: "Information Technology",
    totalIndustryGroups: 3,
    totalIndustries: 6,
    totalSubIndustries: 12,
    issuerCount: 0,
    representedIndustries: 0,
    representedSubIndustries: 0,
    mediumConfidenceCount: 0,
    lowConfidenceCount: 0,
  },
  {
    code: "99",
    name: "Missing Data Sector",
    totalIndustryGroups: null,
    totalIndustries: 0,
    totalSubIndustries: null,
    issuerCount: null,
    representedIndustries: null,
    representedSubIndustries: null,
    mediumConfidenceCount: null,
    lowConfidenceCount: null,
  },
];

describe("sector-tiles calculations and integrity", () => {
  it("separates issuer share denominator from industry coverage denominator", () => {
    const summary = computeSectorTileSummary(SAMPLE_SECTORS);
    expect(summary.totalMappedIssuers).toBe(139);
    expect(summary.maxIssuers).toBe(89);

    const fin = summary.items[0];
    // Share = 89 / 139 * 100 = 64.028...%
    expect(fin.issuerSharePct).toBeCloseTo((89 / 139) * 100, 3);
    // Industry Coverage = 5 / 7 * 100 = 71.428...%
    expect(fin.industryCoveragePct).toBeCloseTo((5 / 7) * 100, 3);
    // Sub-Industry Coverage = 10 / 18 * 100 = 55.555...%
    expect(fin.subIndustryCoveragePct).toBeCloseTo((10 / 18) * 100, 3);
  });

  it("distinguishes valid zero from N/A (null / zero denominator)", () => {
    const summary = computeSectorTileSummary(SAMPLE_SECTORS);

    // Valid zero issuer count
    const itSector = summary.items[2];
    expect(itSector.issuerSharePct).toBe(0);
    expect(formatTileInteger(itSector.issuerCount)).toBe("0");
    expect(formatTilePct(itSector.issuerSharePct)).toBe("0.0%");

    // Null & zero-denominator must return null -> "N/A", NEVER "0" or "0.0%"
    const missing = summary.items[3];
    expect(missing.issuerSharePct).toBeNull();
    expect(missing.industryCoveragePct).toBeNull();
    expect(missing.subIndustryCoveragePct).toBeNull();
    expect(formatTileInteger(missing.issuerCount)).toBe("N/A");
    expect(formatTilePct(missing.issuerSharePct)).toBe("N/A");
    expect(formatTilePct(missing.industryCoveragePct)).toBe("N/A");
    expect(safeRatioPct(5, 0)).toBeNull();
    expect(safeRatioPct(null, 10)).toBeNull();
  });

  it("returns neutral N/A style for null values and accessible intensity styles for valid values", () => {
    expect(getHeatmapVisualStyle(null, 89)).toEqual(HEATMAP_NA_STYLE);
    expect(getHeatmapVisualStyle(10, 0)).toEqual(HEATMAP_NA_STYLE);

    const low = getHeatmapVisualStyle(4, 89);
    expect(low.level).toBe(1);
    expect(low.textClass).toContain("text-[#172B4D]");

    const high = getHeatmapVisualStyle(89, 89);
    expect(high.level).toBe(5);
    expect(high.textClass).toBe("text-white");
  });
});
