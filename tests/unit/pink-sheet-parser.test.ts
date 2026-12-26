import { describe, expect, it } from "vitest";
import {
  parsePinkSheetPeriodDate,
  parseWorldBankPinkSheetMatrix,
  resolveUnitMultiplier,
  WORLD_BANK_COMMODITY_SPECS,
} from "@/lib/pink-sheet-parser";

function buildRepresentativePinkSheet(reordered = false): string[][] {
  const cols: Array<{ header: string; unit: string; v1: string; v2: string }> = [
    { header: "Crude oil, Brent", unit: "($/bbl)", v1: "76.4", v2: "74.2" },
    { header: "Crude oil, WTI", unit: "($/bbl)", v1: "72.1", v2: "70.3" },
    { header: "Coal, Australian", unit: "($/mt)", v1: "138.5", v2: "132.0" },
    { header: "Liquefied natural gas, Japan", unit: "($/mmbtu)", v1: "13.2", v2: "12.8" },
    { header: "Palm oil", unit: "($/mt)", v1: "995.0", v2: "1020.5" },
    { header: "Soybean meal", unit: "($/mt)", v1: "365.0", v2: "352.0" },
    { header: "Maize", unit: "($/mt)", v1: "198.4", v2: "201.1" },
    { header: "Wheat, US HRW", unit: "($/mt)", v1: "245.0", v2: "240.0" },
    { header: "Cocoa", unit: "($/kg)", v1: "8.25", v2: "8.60" },
    { header: "Coffee, Robusta", unit: "($/kg)", v1: "4.85", v2: "5.10" },
    { header: "Sugar, world", unit: "($/kg)", v1: "0.48", v2: "0.46" },
    { header: "Copper", unit: "($/mt)", v1: "9150", v2: "9320" },
    { header: "Tin", unit: "($/mt)", v1: "31200", v2: "30800" },
    { header: "Nickel", unit: "($/mt)", v1: "16200", v2: "15950" },
    { header: "Gold", unit: "($/troy oz)", v1: "2680", v2: "2725" },
  ];

  const ordered = reordered ? [...cols].reverse() : cols;

  return [
    ["World Bank Commodity Price Data (The Pink Sheet)"],
    ["Monthly Prices in Nominal US Dollars"],
    ["", ...ordered.map((c) => c.header)],
    ["", ...ordered.map((c) => c.unit)],
    ["2026M01", ...ordered.map((c) => c.v1)],
    ["2026M02", ...ordered.map((c) => c.v2)],
    ["2026M03", ...ordered.map((_, idx) => (idx === 0 ? "…" : idx === 1 ? ".." : ""))],
    ["2026M13", ...ordered.map(() => "999")],
    ["Source: World Bank", ...ordered.map(() => "")],
  ];
}

describe("World Bank Pink Sheet dynamic header matching", () => {
  it("supports all 15 configured commodity series in standard order", () => {
    expect(WORLD_BANK_COMMODITY_SPECS).toHaveLength(15);
    const parsed = parseWorldBankPinkSheetMatrix(buildRepresentativePinkSheet(false), {
      minYear: 2024,
    });

    expect(parsed.matchedColumns).toHaveLength(15);
    expect(parsed.missingDrivers).toHaveLength(0);
    expect(parsed.invalidDateRows).toBe(1);
    expect(parsed.latestObservationDate).toBe("2026-02-01");
    expect(parsed.observations).toHaveLength(30); // 15 series x 2 valid months

    const cocoaFeb = parsed.observations.find(
      (o) => o.driverCode === "COCOA_PRICE_USD" && o.observationDate === "2026-02-01"
    );
    expect(cocoaFeb?.value).toBeCloseTo(8600, 1); // $/kg -> $/mt x 1000

    const sugarFeb = parsed.observations.find(
      (o) => o.driverCode === "GLOBAL_SUGAR_USD" && o.observationDate === "2026-02-01"
    );
    expect(sugarFeb?.value).toBeCloseTo(0.46 * 45.359237, 2); // $/kg -> USc/lb
  });

  it("produces identical values when source columns are reordered", () => {
    const normal = parseWorldBankPinkSheetMatrix(buildRepresentativePinkSheet(false), {
      minYear: 2024,
    });
    const reordered = parseWorldBankPinkSheetMatrix(buildRepresentativePinkSheet(true), {
      minYear: 2024,
    });

    expect(reordered.matchedColumns).toHaveLength(15);
    expect(reordered.missingDrivers).toHaveLength(0);
    expect(reordered.observations).toHaveLength(normal.observations.length);

    for (const obs of normal.observations) {
      const match = reordered.observations.find(
        (r) => r.driverCode === obs.driverCode && r.observationDate === obs.observationDate
      );
      expect(match?.value).toBe(obs.value);
    }
  });

  it("reports missing headers cleanly without crashing", () => {
    const partialMatrix: string[][] = [
      ["", "Crude oil, Brent", "Coal, Australian"],
      ["", "($/bbl)", "($/mt)"],
      ["2026M05", "80.5", "140.0"],
    ];
    const res = parseWorldBankPinkSheetMatrix(partialMatrix, { minYear: 2024 });
    expect(res.matchedColumns).toHaveLength(2);
    expect(res.missingDrivers).toHaveLength(13);
    expect(res.observations).toHaveLength(2);
    expect(res.latestObservationDate).toBe("2026-05-01");
  });

  it("parses YYYYMM / YYYY-MM dates into YYYY-MM-01 and rejects invalid date strings", () => {
    expect(parsePinkSheetPeriodDate("2024M02")).toBe("2024-02-01");
    expect(parsePinkSheetPeriodDate("2025M02")).toBe("2025-02-01");
    expect(parsePinkSheetPeriodDate("2026-11")).toBe("2026-11-01");
    expect(parsePinkSheetPeriodDate("2026M13")).toBeNull();
    expect(parsePinkSheetPeriodDate("Total")).toBeNull();
  });

  it("applies dynamic unit multiplier when unit cell changes from $/kg to $/mt", () => {
    expect(resolveUnitMultiplier("($/kg)", "USD/tonne", 1000)).toBe(1000);
    expect(resolveUnitMultiplier("($/mt)", "USD/tonne", 1000)).toBe(1);
    expect(resolveUnitMultiplier("($/kg)", "USc/lb", 45.359237)).toBeCloseTo(45.359237, 4);
    expect(resolveUnitMultiplier("(c/lb)", "USc/lb", 45.359237)).toBe(1);
  });
});
