import { describe, expect, it } from "vitest";
import {
  buildDefaultFigureCaption,
  buildDriverFigureFilename,
  buildDriverFigureSvg,
} from "@/lib/driver-figure-export";

const SAMPLE_OBS = [
  { observationDate: "2023-12-21", value: 6.0, unit: "%" },
  { observationDate: "2024-06-20", value: 6.25, unit: "%" },
  { observationDate: "2025-06-18", value: 5.5, unit: "%" },
  { observationDate: "2026-12-16", value: 6.25, unit: "%" },
];

describe("Driver Figure Exporter (SVG & PNG Pipeline)", () => {
  it("formats automatic filenames with driver code and YYYY-MM date range", () => {
    expect(
      buildDriverFigureFilename({
        driverCode: "BI_POLICY_RATE",
        startDate: "2023-12-21",
        endDate: "2026-12-16",
        mode: "annotated",
      })
    ).toBe("BI_POLICY_RATE_2023-12_2026-12_figure.png");

    expect(
      buildDriverFigureFilename({
        driverCode: "BI_POLICY_RATE",
        startDate: "2023-12-21",
        endDate: "2026-12-16",
        mode: "plain",
      })
    ).toBe("BI_POLICY_RATE_2023-12_2026-12_figure_plain.png");

    expect(
      buildDriverFigureFilename({
        driverCode: "BI_POLICY_RATE",
        startDate: "2024-01-01",
        endDate: "2026-12-01",
        mode: "annotated",
        compareCode: "USD_IDR_RATE",
      })
    ).toBe("BI_POLICY_RATE_vs_USD_IDR_RATE_2024-01_2026-12_figure.png");
  });

  it("refuses to export when no valid historical observations exist (Zero Fabrication)", () => {
    const res = buildDriverFigureSvg({
      driverCode: "ID_BANK_LOAN_YIELD",
      driverName: "Indonesia Bank Loan Yield",
      unit: "%",
      frequency: "quarterly",
      chartType: "line",
      compareMode: "none",
      observations: [],
      mode: "annotated",
      resolution: "high",
      background: "white",
    });
    expect(res).toBeNull();
  });

  it("renders Annotated Figure with title, metadata, source, editable caption, and High-Res 2x dimensions", () => {
    const caption = buildDefaultFigureCaption({
      driverName: "Bank Indonesia Policy Rate (BI-Rate)",
      driverCode: "BI_POLICY_RATE",
      unit: "%",
      frequency: "monthly",
      startDate: "2023-12-21",
      endDate: "2026-12-16",
      sourceLabel: "Bank Indonesia (BI)",
      compareMode: "none",
    });

    const out = buildDriverFigureSvg({
      driverCode: "BI_POLICY_RATE",
      driverName: "Bank Indonesia Policy Rate (BI-Rate)",
      unit: "%",
      frequency: "monthly",
      sourceLabel: "Bank Indonesia (BI)",
      chartType: "step",
      compareMode: "none",
      observations: SAMPLE_OBS,
      mode: "annotated",
      resolution: "high",
      background: "white",
      caption,
    });

    expect(out).not.toBeNull();
    expect(out?.filename).toBe("BI_POLICY_RATE_2023-12_2026-12_figure.png");
    expect(out?.dimensions.outputWidth).toBe(2400);
    expect(out?.dimensions.scale).toBe(2);
    expect(out?.svg).toContain("Bank Indonesia Policy Rate (BI-Rate)");
    expect(out?.svg).toContain("BI_POLICY_RATE");
    expect(out?.svg).toContain("Bank Indonesia (BI)");
    expect(out?.svg).toContain('fill="#FFFFFF"');
    expect(out?.svg).toContain("2023-12-21");
    expect(out?.svg).toContain("2026-12-16");
  });

  it("renders Plain Figure without title/caption/source and omits background rect when transparent", () => {
    const out = buildDriverFigureSvg({
      driverCode: "BI_POLICY_RATE",
      driverName: "Bank Indonesia Policy Rate (BI-Rate)",
      unit: "%",
      frequency: "monthly",
      sourceLabel: "Bank Indonesia (BI)",
      chartType: "bar",
      compareMode: "none",
      observations: SAMPLE_OBS,
      mode: "plain",
      resolution: "standard",
      background: "transparent",
      caption: "Should not appear in plain figure",
    });

    expect(out).not.toBeNull();
    expect(out?.filename).toBe("BI_POLICY_RATE_2023-12_2026-12_figure_plain.png");
    expect(out?.dimensions.outputWidth).toBe(1200);
    expect(out?.svg).not.toContain("Should not appear in plain figure");
    expect(out?.svg).not.toContain("Sumber:");
    expect(out?.svg).not.toContain('<rect x="0" y="0" width="1200"');
    expect(out?.svg).toContain("Bank Indonesia Policy Rate (BI-Rate) (%)");
  });

  it("supports Multi-Line comparison and Scatter export cleanly", () => {
    const ml = buildDriverFigureSvg({
      driverCode: "BI_POLICY_RATE",
      driverName: "BI-Rate",
      unit: "%",
      frequency: "monthly",
      chartType: "line",
      compareMode: "multiline",
      observations: SAMPLE_OBS,
      multiLine: {
        normalized: true,
        baseDate: "2023-12-21",
        compareCode: "USD_IDR_RATE",
        compareName: "USD/IDR Spot",
        compareUnit: "IDR/USD",
        points: [
          { observationDate: "2023-12-21", valueA: 100, valueB: 100 },
          { observationDate: "2024-06-20", valueA: 104.2, valueB: 106.1 },
        ],
      },
      mode: "annotated",
      resolution: "high",
      background: "white",
    });
    expect(ml?.filename).toBe("BI_POLICY_RATE_vs_USD_IDR_RATE_2023-12_2024-06_figure.png");
    expect(ml?.svg).toContain("USD/IDR Spot (Indeks 100)");

    const sc = buildDriverFigureSvg({
      driverCode: "BI_POLICY_RATE",
      driverName: "BI-Rate",
      unit: "%",
      frequency: "monthly",
      chartType: "line",
      compareMode: "scatter",
      observations: SAMPLE_OBS,
      scatter: {
        compareCode: "USD_IDR_RATE",
        compareName: "USD/IDR Spot",
        compareUnit: "IDR/USD",
        points: [
          { date: "2023-12-21", x: 6.0, y: 15500 },
          { date: "2024-06-20", x: 6.25, y: 16400 },
        ],
      },
      mode: "plain",
      resolution: "standard",
      background: "white",
    });
    expect(sc?.svg).toContain("<circle");
    expect(sc?.svg).toContain("USD/IDR Spot (IDR/USD)");
  });
});
