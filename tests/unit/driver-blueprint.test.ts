import { describe, expect, it } from "vitest";
import {
  BLUEPRINT_NEW_DRIVERS,
  BLUEPRINT_SECTOR_TARGETS,
  BLUEPRINT_SUB_INDUSTRY_KPI_LINKS,
  COMPOSITE_DRIVER_SPLITS,
  computeDriverRebalancePreview,
  computePearsonCorrelation,
  detectHighCorrelationPairs,
  inferDriverGovernanceMeta,
} from "@/lib/driver-blueprint";

const ALL_11_SECTORS = [
  { code: "10", name: "Energy" },
  { code: "15", name: "Materials" },
  { code: "20", name: "Industrials" },
  { code: "25", name: "Consumer Discretionary" },
  { code: "30", name: "Consumer Staples" },
  { code: "35", name: "Health Care" },
  { code: "40", name: "Financials" },
  { code: "45", name: "Information Technology" },
  { code: "50", name: "Communication Services" },
  { code: "55", name: "Utilities" },
  { code: "60", name: "Real Estate" },
];

describe("driver-blueprint: 11-sector integrity, composite splits, rebalance diff & correlation audit", () => {
  it("covers all 11 GICS sectors with zero duplicate sector-driver links and conditional impact notes", () => {
    const seen = new Set<string>();
    const bySector = new Map<string, number>();

    for (const t of BLUEPRINT_SECTOR_TARGETS) {
      const k = `${t.sectorCode}|${t.driverCode}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
      bySector.set(t.sectorCode, (bySector.get(t.sectorCode) ?? 0) + 1);
      expect(t.impactChannels.conditionNote.length).toBeGreaterThan(10);
      expect(t.analyticalNote.length).toBeGreaterThan(10);
    }

    expect(bySector.size).toBe(11);
    for (const s of ALL_11_SECTORS) {
      expect(bySector.get(s.code) ?? 0).toBeGreaterThanOrEqual(8);
    }

    // All 20 new atomic drivers have valid units, frequency, and unavailable default data status (no fabricated data!)
    expect(BLUEPRINT_NEW_DRIVERS.length).toBe(20);
    const newCodeSet = new Set<string>();
    for (const d of BLUEPRINT_NEW_DRIVERS) {
      expect(newCodeSet.has(d.driverCode)).toBe(false);
      newCodeSet.add(d.driverCode);
      expect(d.unit.trim().length).toBeGreaterThan(0);
      expect(d.sourceName.trim().length).toBeGreaterThan(0);
      expect(d.defaultDataStatus).toBe("unavailable");
    }

    // Normalized typo ID exists cleanly
    expect(newCodeSet.has("ID_PPA_TARIFF")).toBe(true);
    expect(BLUEPRINT_SUB_INDUSTRY_KPI_LINKS.length).toBeGreaterThanOrEqual(35);
  });

  it("produces accurate kept/moved/added/deactivated diff and flags composite splits without losing legacy IDs", () => {
    const preview = computeDriverRebalancePreview({
      sectors: ALL_11_SECTORS,
      existingDrivers: [
        { driverCode: "BRENT_CRUDE_USD", driverName: "Brent", layer: 1, unit: "USD/bbl", frequency: "daily", observationCount: 48 },
        { driverCode: "WTI_CRUDE_USD", driverName: "WTI", layer: 1, unit: "USD/bbl", frequency: "daily", observationCount: 48 },
        { driverCode: "NEWCASTLE_COAL_USD", driverName: "Coal", layer: 1, unit: "USD/tonne", frequency: "weekly", observationCount: 48 },
        { driverCode: "BANK_INDUSTRY_COF_LDR", driverName: "Legacy CoF+LDR", layer: 3, unit: "%", frequency: "monthly", observationCount: 0 },
        { driverCode: "ID_HOUSEHOLD_CONSUMPTION", driverName: "Legacy HH+IKK", layer: 2, unit: "index", frequency: "monthly", observationCount: 0 },
      ],
      existingSectorLinks: [
        { sectorCode: "10", driverCode: "BRENT_CRUDE_USD", importance: "primary", isActive: 1 }, // kept
        { sectorCode: "10", driverCode: "WTI_CRUDE_USD", importance: "primary", isActive: 1 }, // moved primary -> contextual
        { sectorCode: "40", driverCode: "BANK_INDUSTRY_COF_LDR", importance: "primary", isActive: 1 }, // deactivated (split)
        { sectorCode: "25", driverCode: "ID_HOUSEHOLD_CONSUMPTION", importance: "primary", isActive: 1 }, // deactivated (split)
      ],
      observationsByDriver: new Map(),
    });

    expect(preview.integrityChecks.allElevenSectorsCovered).toBe(true);
    expect(preview.integrityChecks.zeroDuplicateTargetLinks).toBe(true);
    expect(preview.integrityChecks.zeroHistoricalObservationsDeleted).toBe(true);
    expect(preview.integrityChecks.legacyIdsPreserved).toBe(true);

    const energy = preview.perSector.find((s) => s.sectorCode === "10")!;
    expect(energy.kept.some((k) => k.driverCode === "BRENT_CRUDE_USD")).toBe(true);
    expect(energy.moved.some((m) => m.driverCode === "WTI_CRUDE_USD" && m.from === "primary" && m.to === "contextual")).toBe(true);

    const fin = preview.perSector.find((s) => s.sectorCode === "40")!;
    expect(fin.deactivated.some((d) => d.driverCode === "BANK_INDUSTRY_COF_LDR")).toBe(true);
    expect(fin.added.some((a) => a.driverCode === "ID_BANK_COFOF")).toBe(true);
    expect(fin.added.some((a) => a.driverCode === "ID_BANK_LDR")).toBe(true);

    // Conflicts explicitly audit composite splits & typo normalization
    expect(preview.conflicts.some((c) => c.code === "BLUEPRINT_ID_NORMALIZED")).toBe(true);
    expect(preview.conflicts.some((c) => c.code === "COMPOSITE_SERIES_SPLIT" && c.driverCode === "BANK_INDUSTRY_COF_LDR")).toBe(true);
    expect(COMPOSITE_DRIVER_SPLITS.length).toBeGreaterThanOrEqual(5);
  });

  it("detects high Pearson correlation pairs (e.g. Brent vs WTI) to prevent double-weighting", () => {
    expect(computePearsonCorrelation([1, 2, 3], [1, 2, 3])).toBeNull(); // < 6 points -> null

    const months = ["2024-01-01", "2024-02-01", "2024-03-01", "2024-04-01", "2024-05-01", "2024-06-01", "2024-07-01", "2024-08-01"];
    const obs = new Map<string, Array<{ date: string; value: number }>>([
      ["BRENT_CRUDE_USD", months.map((d, i) => ({ date: d, value: 72 + i * 2.5 }))],
      ["WTI_CRUDE_USD", months.map((d, i) => ({ date: d, value: 68 + i * 2.45 }))],
      ["USD_IDR_RATE", months.map((d, i) => ({ date: d, value: i % 2 === 0 ? 15500 : 16100 }))],
    ]);

    const alerts = detectHighCorrelationPairs(obs, BLUEPRINT_SECTOR_TARGETS, 0.85);
    const oilPair = alerts.find(
      (a) =>
        (a.driverA === "BRENT_CRUDE_USD" && a.driverB === "WTI_CRUDE_USD") ||
        (a.driverA === "WTI_CRUDE_USD" && a.driverB === "BRENT_CRUDE_USD")
    );
    expect(oilPair).toBeDefined();
    expect(oilPair!.pearsonR).toBeGreaterThan(0.99);
    expect(oilPair!.sharedSectors).toContain("10");
  });

  it("distinguishes actual vs unavailable data status without fabricating empty series", () => {
    const withObs = inferDriverGovernanceMeta({
      driverCode: "USD_IDR_RATE",
      layer: 1,
      category: "FX",
      unit: "IDR/USD",
      frequency: "daily",
      observationCount: 85,
    });
    expect(withObs.dataStatus).toBe("actual");
    expect(withObs.ingestionMode).toBe("auto_official");

    const empty = inferDriverGovernanceMeta({
      driverCode: "ID_BANK_COFOF",
      layer: 2,
      category: "Banking",
      unit: "%",
      frequency: "monthly",
      observationCount: 0,
    });
    expect(empty.dataStatus).toBe("unavailable");
    expect(empty.ingestionMode).toBe("semi_auto");
  });
});
