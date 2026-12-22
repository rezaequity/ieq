import { describe, expect, it } from "vitest";
import {
  buildBase100ComparisonSeries,
  buildPairedScatterPoints,
  computeFreshnessStatus,
  computePeriodChange,
  computeResponsiveAxisDomain,
  filterObservationsByRange,
  formatResponsiveAxisTick,
  getCompatibleChartTypes,
  parseLocaleNumber,
} from "@/lib/driver-analytics";
import {
  buildDriverObservationsCsvTemplate,
  buildImportErrorReportCsv,
  normalizeDriverObservationMatrix,
} from "@/lib/driver-import-parser";
import { parseCsvMatrix } from "@/lib/gics-import-parser";

describe("Sector Macro Driver Analytics Helpers", () => {
  it("parses Indonesian comma decimals and US dot decimals while rejecting garbage", () => {
    expect(parseLocaleNumber("5,75", "comma")).toEqual({ value: 5.75, valid: true });
    expect(parseLocaleNumber("15.850,25", "comma")).toEqual({ value: 15850.25, valid: true });
    expect(parseLocaleNumber("15,850.25", "dot")).toEqual({ value: 15850.25, valid: true });
    expect(parseLocaleNumber("6,25", "auto")).toEqual({ value: 6.25, valid: true });
    expect(parseLocaleNumber("-1.5", "auto")).toEqual({ value: -1.5, valid: true });
    expect(parseLocaleNumber("NA", "auto")).toEqual({ value: null, valid: true });
    expect(parseLocaleNumber("abc", "auto").valid).toBe(false);
    expect(parseLocaleNumber(Number.POSITIVE_INFINITY).valid).toBe(false);
  });

  it("computes frequency-aware freshness status honestly", () => {
    const now = new Date("2026-12-22T00:00:00Z");
    expect(computeFreshnessStatus(null, "monthly", now).status).toBe("no_data");
    expect(computeFreshnessStatus("2026-12-20", "daily", now).status).toBe("fresh");
    expect(computeFreshnessStatus("2026-12-01", "daily", now).status).toBe("stale");
    expect(computeFreshnessStatus("2026-11-15", "monthly", now).status).toBe("fresh");
    expect(computeFreshnessStatus("2026-08-01", "monthly", now).status).toBe("stale");
    expect(computeFreshnessStatus("2024-01-01", "event", now).status).toBe("fresh");
  });

  it("enforces chart compatibility rules and anchors range filters to actual data span", () => {
    const eventCompat = getCompatibleChartTypes("timeline", "event");
    expect(eventCompat.allowed).toEqual(["timeline", "step"]);
    expect(eventCompat.reasonByDisabled.bar).toBeDefined();

    const stepCompat = getCompatibleChartTypes("step", "monthly");
    expect(stepCompat.allowed).toContain("step");
    expect(stepCompat.allowed).toContain("line");

    const obs = [
      { observationDate: "2020-01-01", value: 4.5 },
      { observationDate: "2024-06-01", value: 6.25 },
      { observationDate: "2025-12-01", value: 5.75 },
    ];
    expect(filterObservationsByRange(obs, "1Y").map((o) => o.observationDate)).toEqual(["2025-12-01"]);
    expect(filterObservationsByRange(obs, "3Y").map((o) => o.observationDate)).toEqual([
      "2024-06-01",
      "2025-12-01",
    ]);
    expect(filterObservationsByRange(obs, "ALL").length).toBe(3);

    const change = computePeriodChange(obs);
    expect(change.latestValue).toBe(5.75);
    expect(change.absoluteChange).toBe(-0.5);
    expect(change.percentChange).toBe(-8);
  });

  it("builds exact-date scatter pairs and explicit Base-100 multi-line normalization", () => {
    const a = [
      { observationDate: "2025-01-01", value: 6.0 },
      { observationDate: "2025-02-01", value: 6.0 },
      { observationDate: "2025-03-01", value: 5.75 },
    ];
    const b = [
      { observationDate: "2025-01-01", value: 15000 },
      { observationDate: "2025-02-01", value: 15600 },
      { observationDate: "2025-03-01", value: 16500 },
    ];

    const scatter = buildPairedScatterPoints(a, b);
    expect(scatter.eligible).toBe(true);
    expect(scatter.points.length).toBe(3);

    const tooSmall = buildPairedScatterPoints(a.slice(0, 2), b.slice(0, 2));
    expect(tooSmall.eligible).toBe(false);

    const norm = buildBase100ComparisonSeries(a, b);
    expect(norm.eligible).toBe(true);
    expect(norm.baseDate).toBe("2025-01-01");
    expect(norm.points[0]).toEqual({ observationDate: "2025-01-01", valueA: 100, valueB: 100 });
    expect(norm.points[2].valueB).toBe(110);
  });

  it("computes dynamic data-driven upper and lower axis bounds instead of forcing 0 baseline", () => {
    const fxDomain = computeResponsiveAxisDomain([15200, 16100, 18412], { clampZeroFloor: true });
    expect(fxDomain[0]).toBeGreaterThan(13000);
    expect(fxDomain[0]).toBeLessThan(15200);
    expect(fxDomain[1]).toBeGreaterThan(18412);

    const biDomain = computeResponsiveAxisDomain([3.5, 4.75, 6.25], { clampZeroFloor: true });
    expect(biDomain[0]).toBeGreaterThanOrEqual(2.5);
    expect(biDomain[0]).toBeLessThan(3.5);
    expect(biDomain[1]).toBeGreaterThan(6.25);

    const flatDomain = computeResponsiveAxisDomain([5.75, 5.75], { clampZeroFloor: true });
    expect(flatDomain[0]).toBeLessThan(5.75);
    expect(flatDomain[1]).toBeGreaterThan(5.75);

    const negDomain = computeResponsiveAxisDomain([-2.1, 1.5, 5.3], { clampZeroFloor: false });
    expect(negDomain[0]).toBeLessThan(-2.1);
    expect(negDomain[1]).toBeGreaterThan(5.3);

    expect(formatResponsiveAxisTick(18400)).toBe("18.4k");
    expect(formatResponsiveAxisTick(6.25)).toBe("6.25");
  });
});

describe("Driver Observation CSV Import Parser", () => {
  it("parses template, flags bad dates/numbers, and builds error report CSV", () => {
    const template = buildDriverObservationsCsvTemplate();
    const parsedTpl = normalizeDriverObservationMatrix(parseCsvMatrix(template), "csv", "auto");
    expect(parsedTpl.totalRows).toBe(2);
    expect(parsedTpl.parseValidRows).toBe(2);
    expect(parsedTpl.rows[0].driverCode).toBe("BI_POLICY_RATE");

    const dirtyCsv = [
      "variable_code,observation_date,value,unit,source",
      "BI_POLICY_RATE,2026-10-16,\"5,75\",%,BI",
      "BI_POLICY_RATE,bad-date,not-a-number,,BI",
    ].join("\n");
    const parsedDirty = normalizeDriverObservationMatrix(parseCsvMatrix(dirtyCsv), "csv", "comma");
    expect(parsedDirty.parseValidRows).toBe(1);
    expect(parsedDirty.parseInvalidRows).toBe(1);
    expect(parsedDirty.rows[0].value).toBe(5.75);
    expect(parsedDirty.rows[1].parseErrors.length).toBeGreaterThanOrEqual(3);

    const errCsv = buildImportErrorReportCsv([
      {
        rowNumber: 3,
        driverCode: "BI_POLICY_RATE",
        observationDate: "bad-date",
        value: null,
        unit: "",
        action: "error",
        errors: ["Tanggal tidak valid"],
      },
    ]);
    expect(errCsv).toContain("row_number,variable_code");
    expect(errCsv).toContain("Tanggal tidak valid");
  });
});
