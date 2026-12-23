import { describe, expect, it } from "vitest";
import {
  buildFinancialTemplateCsv,
  detectCsvDelimiter,
  parseAccountingInputNumber,
  parseAndStageFinancialReports,
  parsePeriodToken,
} from "@/lib/financial-import-parser";

describe("Multi-Quarter Financial Upload Parser (All 8 Scenarios)", () => {
  it("1) parses single-file single-quarter CSV (legacy format without period metadata)", async () => {
    const csv = buildFinancialTemplateCsv("non_financial", "single");
    const res = await parseAndStageFinancialReports({
      files: [{ filename: "ASII_Q3_2026.csv", content: csv }],
      defaultTicker: "ASII",
      archetype: "non_financial",
      reportingFrequency: "quarterly",
      periodBasis: "standalone",
      fiscalYear: 2026,
      fiscalQuarter: 3,
    });
    expect(res.detectedFormat).toBe("legacy");
    expect(res.multiPeriodDetected).toBe(false);
    expect(res.periodGroups).toHaveLength(1);
    expect(res.periodGroups[0].periodLabel).toBe("Q3 2026");
    expect(res.summary.errorCount).toBe(0);
  });

  it("2) parses single-file multi-quarter WIDE CSV (2026-Q1, 2026-Q2, 2026-Q3)", async () => {
    const wideCsv = [
      "statement_type,account_label,2026-Q1,2026-Q2,2026-Q3",
      "IS,Revenue,25000,27000,29000",
      "IS,Net Income,1500,1800,2100",
      "BS,Total Assets,75000,80000,85000",
    ].join("\n");

    const res = await parseAndStageFinancialReports({
      files: [{ filename: "ASII_wide.csv", content: wideCsv }],
      defaultTicker: "ASII",
      archetype: "non_financial",
    });
    expect(res.detectedFormat).toBe("wide");
    expect(res.multiPeriodDetected).toBe(true);
    expect(res.periodGroups).toHaveLength(3);
    expect(res.detectedQuarters).toEqual(["Q3 2026", "Q2 2026", "Q1 2026"]);
    expect(res.summary.errorCount).toBe(0);
  });

  it("3) parses single-file multi-year LONG CSV (2025 Q4 + 2026 Q1..Q3)", async () => {
    const longCsv = [
      "ticker,year,quarter,statement_type,account_label,value",
      "ASII,2025,Q4,IS,Revenue,100000",
      "ASII,2026,Q1,IS,Revenue,25000",
      "ASII,2026,Q2,IS,Revenue,27000",
      "ASII,2026,Q3,IS,Revenue,29000",
      "ASII,2026,Q3,BS,Total Assets,85000",
      "ASII,2026,Q3,CF,Operating Cash Flow,4000",
    ].join("\n");

    const res = await parseAndStageFinancialReports({
      files: [{ filename: "ASII_multi_year.csv", content: longCsv }],
      defaultTicker: "ASII",
      archetype: "non_financial",
    });
    expect(res.detectedFormat).toBe("long");
    expect(res.multiPeriodDetected).toBe(true);
    expect(res.detectedYears).toEqual([2026, 2025]);
    expect(res.periodGroups).toHaveLength(4);
    expect(res.detectedStatements.sort()).toEqual(["BS", "CF", "IS"]);
  });

  it("4) merges multiple uploaded files cleanly across periods", async () => {
    const file1 = "statement_type,account_label,2026-Q1\nIS,Total Pendapatan,40000\nIS,Laba Bersih,3200\n";
    const file2 = "statement_type,account_label,2026-Q2\nIS,Total Pendapatan,44000\nIS,Laba Bersih,3600\n";
    const res = await parseAndStageFinancialReports({
      files: [
        { filename: "Q1.csv", content: file1 },
        { filename: "Q2.csv", content: file2 },
      ],
      defaultTicker: "PTBA",
      archetype: "non_financial",
    });
    expect(res.summary.totalFiles).toBe(2);
    expect(res.periodGroups).toHaveLength(2);
    expect(res.multiPeriodDetected).toBe(true);
  });

  it("5) distinguishes mixed YTD and standalone quarters without auto-deriving standalone", async () => {
    const mixedCsv = [
      "ticker,year,quarter,period_basis,statement_type,account_label,value",
      "ASII,2026,Q1,standalone,IS,Total Pendapatan,43330",
      "ASII,2026,Q2,ytd,IS,Total Pendapatan,97994",
      "ASII,2025,FY,annual,IS,Total Pendapatan,180000",
    ].join("\n");

    const res = await parseAndStageFinancialReports({
      files: [{ filename: "mixed_basis.csv", content: mixedCsv }],
      defaultTicker: "ASII",
      archetype: "non_financial",
    });
    expect(res.periodGroups).toHaveLength(3);
    const bases = new Set(res.periodGroups.map((g) => g.periodBasis));
    expect(bases.has("standalone")).toBe(true);
    expect(bases.has("ytd")).toBe(true);
    expect(bases.has("annual")).toBe(true);
    expect(res.issues.some((i) => i.code === "YTD_PERIOD_NOTICE")).toBe(true);
  });

  it("6) auto-detects semicolon/tab delimiters, accounting parentheses, and preserves valid rows on partial errors", async () => {
    const semiCsv = [
      "statement_type;account_label;2026-Q1;2026-Q2",
      "IS;Total Pendapatan;43.330,50;54.664,25",
      "IS;Total Beban Pokok Penjualan;(31,710);INVALID_NUM",
    ].join("\n");

    expect(detectCsvDelimiter(semiCsv)).toBe(";");
    expect(parseAccountingInputNumber("(49,773)")).toBe(-49773);
    expect(parseAccountingInputNumber("53.752,50")).toBe(53752.5);
    expect(parsePeriodToken("9M 2026")?.periodBasis).toBe("ytd");

    const res = await parseAndStageFinancialReports({
      files: [{ filename: "semi.csv", content: semiCsv }],
      defaultTicker: "ASII",
      archetype: "non_financial",
    });
    expect(res.detectedDelimiter).toBe(";");
    expect(res.summary.errorCount).toBe(1);
    expect(res.summary.validRows).toBe(3); // 3 valid cells preserved even though 1 cell failed!
  });
});
