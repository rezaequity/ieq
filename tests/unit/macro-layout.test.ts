import { describe, expect, it } from "vitest";
import {
  buildCausalChainsFromEdges,
  parseHomepageMacroLayout,
  type MacroTransmissionEdge,
} from "@/lib/macro-layout";

describe("Homepage Macro Layout Settings & Causal Chain Builder", () => {
  it("parses valid layout options A-F and defaults safely to E", () => {
    expect(parseHomepageMacroLayout("A")).toBe("A");
    expect(parseHomepageMacroLayout('"C"')).toBe("C");
    expect(parseHomepageMacroLayout("f")).toBe("F");
    expect(parseHomepageMacroLayout("INVALID")).toBe("E");
    expect(parseHomepageMacroLayout(null)).toBe("E");
  });

  it("composes multi-hop 5-Layer chains strictly from real edges without fabricating lags", () => {
    const edges: MacroTransmissionEdge[] = [
      {
        id: "e1",
        sourceDriverCode: "BI_POLICY_RATE",
        sourceDriverName: "BI Policy Rate",
        sourceLayer: 1,
        sourceDescription: "Benchmark rate",
        sourceUnit: "%",
        sourceFrequency: "monthly",
        targetDriverCode: "BANK_COF",
        targetDriverName: "Funding Cost",
        targetDriverLayer: 3,
        targetMetricCode: null,
        targetMetricName: null,
        sectorCode: "40",
        sectorName: "Financials",
        subIndustryCode: "40101010",
        direction: "positive",
        typicalLagQuarters: 1,
        mechanismDescription: "Raises deposit pricing.",
        confidenceLevel: "high",
      },
      {
        id: "e2",
        sourceDriverCode: "BANK_COF",
        sourceDriverName: "Funding Cost",
        sourceLayer: 3,
        sourceDescription: "System CoF",
        sourceUnit: "%",
        sourceFrequency: "quarterly",
        targetDriverCode: null,
        targetDriverName: null,
        targetDriverLayer: null,
        targetMetricCode: "BANK_NIM",
        targetMetricName: "Net Interest Margin",
        sectorCode: "40",
        sectorName: "Financials",
        subIndustryCode: "40101010",
        direction: "negative",
        typicalLagQuarters: 1,
        mechanismDescription: "Compresses bank NIM.",
        confidenceLevel: "high",
      },
      {
        id: "e3",
        sourceDriverCode: "USD_IDR_RATE",
        sourceDriverName: "USD/IDR",
        sourceLayer: 1,
        sourceDescription: null,
        sourceUnit: "IDR/USD",
        sourceFrequency: "daily",
        targetDriverCode: null,
        targetDriverName: null,
        targetDriverLayer: null,
        targetMetricCode: "GROSS_MARGIN",
        targetMetricName: "Gross Margin",
        sectorCode: "30",
        sectorName: "Consumer Staples",
        subIndustryCode: null,
        direction: "negative",
        typicalLagQuarters: null,
        mechanismDescription: "Raises imported raw material costs.",
        confidenceLevel: "medium",
      },
    ];

    const chains = buildCausalChainsFromEdges(edges);
    expect(chains.length).toBe(2);

    const bankChain = chains.find((c) => c.sectorCode === "40");
    expect(bankChain).toBeDefined();
    expect(bankChain?.nodes.map((n) => n.label)).toEqual([
      "BI Policy Rate",
      "Funding Cost",
      "Net Interest Margin",
      "Financials",
    ]);
    expect(bankChain?.totalLagQuarters).toBe(2);

    const fxChain = chains.find((c) => c.sectorCode === "30");
    expect(fxChain?.totalLagQuarters).toBeNull();
  });
});
