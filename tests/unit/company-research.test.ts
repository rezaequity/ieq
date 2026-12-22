import { describe, expect, it } from "vitest";
import {
  ALL_SECTOR_MODULES,
  parseCompanyResearchImport,
  projectIndonesiaCoord,
  resolveSectorModules,
  unprojectIndonesiaSvg,
  validateIndonesiaCoordinates,
} from "@/lib/company-research";

describe("company-research (All 11 GICS Sectors)", () => {
  it("covers all 11 GICS sectors with recommended KPIs and asset/permit/product presets", () => {
    expect(ALL_SECTOR_MODULES).toHaveLength(11);
    const codes = new Set(ALL_SECTOR_MODULES.map((m) => m.sectorCode));
    for (const expected of ["10", "15", "20", "25", "30", "35", "40", "45", "50", "55", "60"]) {
      expect(codes.has(expected)).toBe(true);
    }
    for (const mod of ALL_SECTOR_MODULES) {
      expect(mod.recommendedKpis.length).toBeGreaterThanOrEqual(4);
      expect(mod.assetTypes.length).toBeGreaterThanOrEqual(4);
      expect(mod.permitTypes.length).toBeGreaterThanOrEqual(4);
      expect(mod.productCategories.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("resolves metals & mining under Materials (151040xx) to energy_mining and supports multi-module conglomerates", () => {
    const ptba = resolveSectorModules("10", "10102050");
    expect(ptba.primary.key).toBe("energy_mining");

    const anto = resolveSectorModules("15", "15104020");
    expect(anto.primary.key).toBe("energy_mining");

    const smgr = resolveSectorModules("15", "15102010");
    expect(smgr.primary.key).toBe("materials");

    const asii = resolveSectorModules("20", "20105010", ["financials", "energy_mining"]);
    expect(asii.primary.key).toBe("industrials");
    expect(asii.activeModules.map((m) => m.key)).toEqual(["industrials", "financials", "energy_mining"]);
  });

  it("enforces Indonesia coordinate bounds and Zero-Fabrication precision rules", () => {
    const okVerified = validateIndonesiaCoordinates({
      latitude: -3.744,
      longitude: 103.792,
      precision: "verified",
    });
    expect(okVerified.valid).toBe(true);

    const outOfBounds = validateIndonesiaCoordinates({
      latitude: 40.7128,
      longitude: -74.006,
      precision: "verified",
    });
    expect(outOfBounds.valid).toBe(false);

    const adminWithGps = validateIndonesiaCoordinates({
      latitude: -6.2,
      longitude: 106.8,
      precision: "administrative_only",
    });
    expect(adminWithGps.valid).toBe(false);

    const adminClean = validateIndonesiaCoordinates({
      latitude: null,
      longitude: null,
      precision: "administrative_only",
    });
    expect(adminClean.valid).toBe(true);
  });

  it("round-trips Indonesia SVG projection accurately", () => {
    const pt = projectIndonesiaCoord(-3.744, 103.792);
    const back = unprojectIndonesiaSvg(pt.x, pt.y);
    expect(Math.abs(back.lat - -3.744)).toBeLessThan(0.05);
    expect(Math.abs(back.lng - 103.792)).toBeLessThan(0.05);
  });

  it("parses CSV bulk imports for assets and operating_kpis with row-level error reporting", async () => {
    const assetCsv = [
      "asset_code,asset_name,asset_type,province,latitude,longitude,coordinate_precision,source_name",
      "TANJUNG_ENIM,Tambang Tanjung Enim,Tambang Terbuka,Sumatera Selatan,-3.744,103.792,verified,AR 2025",
      "BAD_COORD,Aset Luar Negeri,Tambang Terbuka,DKI Jakarta,51.5,-0.12,verified,AR 2025",
      "ADMIN_ONLY,Kantor Wilayah Medan,Kantor Wilayah,Sumatera Utara,,,administrative_only,Public Expose",
    ].join("\n");

    const parsedAssets = await parseCompanyResearchImport({
      datasetType: "assets",
      filename: "assets.csv",
      content: assetCsv,
    });
    expect(parsedAssets.totalRows).toBe(3);
    expect(parsedAssets.validRows).toHaveLength(2);
    expect(parsedAssets.errors).toHaveLength(1);
    expect(parsedAssets.errors[0].rowNumber).toBe(3);

    const kpiCsv = [
      "metric_code,metric_label,period_date,period_label,period_type,value,unit,source_name",
      "NIM_PCT,Net Interest Margin,2025-12-31,FY2025,annual,5.8,%,AR 2025",
      "BAD_DATE,Broken Row,2025/12/31,FY2025,annual,5.8,%,AR 2025",
    ].join("\n");

    const parsedKpis = await parseCompanyResearchImport({
      datasetType: "operating_kpis",
      filename: "kpis.csv",
      content: kpiCsv,
    });
    expect(parsedKpis.validRows).toHaveLength(1);
    expect(parsedKpis.errors).toHaveLength(1);
  });
});
