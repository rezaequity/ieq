export interface ArchetypeMetricPolicy {
  archetype: string;
  label: string;
  primaryRatioCodes: string[];
  suppressedMetricCodes: string[];
  recommendedValuationMethods: string[];
  note: string;
}

export const BANK_SUPPRESSED_METRIC_CODES = [
  "GROSS_MARGIN",
  "EBITDA_MARGIN",
  "ROIC",
  "DER",
  "NET_DEBT",
  "NET_DEBT_EBITDA",
  "FCF",
  "FCF_YIELD",
  "EV",
  "EV_EBITDA",
  "EV_EBIT",
] as const;

export function getArchetypeMetricPolicy(archetype: string): ArchetypeMetricPolicy {
  switch (archetype) {
    case "bank":
      return {
        archetype: "bank",
        label: "Banking / Multifinance",
        primaryRatioCodes: [
          "ROE",
          "ROA",
          "PB",
          "PE",
          "BANK_NIM",
          "BANK_CASA",
          "BANK_COF",
          "BANK_COC",
          "BANK_NPL",
          "BANK_LDR",
          "BANK_CAR",
          "BANK_LOAN_GROWTH",
        ],
        suppressedMetricCodes: [...BANK_SUPPRESSED_METRIC_CODES],
        recommendedValuationMethods: ["PB", "EXCESS_RETURN", "PE", "DDM"],
        note: "Enterprise Value, EV/EBITDA, Net Debt, DER, ROIC, and FCF are structurally suppressed for deposit-taking banks and credit lenders.",
      };
    case "mining_energy":
      return {
        archetype: "mining_energy",
        label: "Mining & Energy",
        primaryRatioCodes: [
          "REV_GROWTH",
          "EBITDA_MARGIN",
          "NET_MARGIN",
          "ROIC",
          "ROE",
          "NET_DEBT_EBITDA",
          "EV_EBITDA",
          "PE",
          "FCF_YIELD",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["EV_EBITDA", "NAV", "DCF", "PE"],
        note: "Requires strict USD/IDR FX normalization when IDX IDR market cap is paired with USD-denominated audited financials.",
      };
    case "property_reit":
      return {
        archetype: "property_reit",
        label: "Property & Real Estate",
        primaryRatioCodes: [
          "REV_GROWTH",
          "GROSS_MARGIN",
          "EBITDA_MARGIN",
          "ROE",
          "DER",
          "NET_DEBT_EBITDA",
          "PB",
          "PE",
          "EV_EBITDA",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["NAV", "PB", "EV_EBITDA", "DCF"],
        note: "Pair accounting revenue with quarterly marketing presales and RNAV landbank valuation.",
      };
    case "telecom":
      return {
        archetype: "telecom",
        label: "Telecommunications",
        primaryRatioCodes: [
          "REV_GROWTH",
          "EBITDA_MARGIN",
          "ROIC",
          "NET_DEBT_EBITDA",
          "EV_EBITDA",
          "FCF_YIELD",
          "PE",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["EV_EBITDA", "DCF", "PE"],
        note: "Evaluate ARPU, subscribers, capex intensity, and lease-adjusted leverage (PSAK 73 / IFRS 16).",
      };
    case "retail_consumer":
      return {
        archetype: "retail_consumer",
        label: "Consumer & Retail",
        primaryRatioCodes: [
          "REV_GROWTH",
          "GROSS_MARGIN",
          "EBITDA_MARGIN",
          "NET_MARGIN",
          "ROIC",
          "ROE",
          "PE",
          "EV_EBITDA",
          "FCF_YIELD",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["PE", "EV_EBITDA", "DCF"],
        note: "Combine SSSG, gross margin, inventory turns, and ROIC with lease-adjusted leverage.",
      };
    case "multifinance":
      return {
        archetype: "multifinance",
        label: "Multifinance / Consumer Financing",
        primaryRatioCodes: [
          "ROE",
          "ROA",
          "NET_MARGIN",
          "PB",
          "PE",
          "OCF_TO_NI",
        ],
        suppressedMetricCodes: ["GROSS_MARGIN", "EBITDA_MARGIN", "EV_EBITDA", "EV_EBIT", "FCF_YIELD"],
        recommendedValuationMethods: ["PB", "EXCESS_RETURN", "PE", "DDM"],
        note: "Focus on financing receivables growth, funding cost spread, NPF asset quality, gearing ratio, and ROE.",
      };
    case "insurance":
      return {
        archetype: "insurance",
        label: "Insurance (PSAK 117 / IFRS 17)",
        primaryRatioCodes: [
          "ROE",
          "ROA",
          "NET_MARGIN",
          "PB",
          "PE",
        ],
        suppressedMetricCodes: ["GROSS_MARGIN", "EBITDA_MARGIN", "EV_EBITDA", "EV_EBIT", "DER", "NET_DEBT", "NET_DEBT_EBITDA"],
        recommendedValuationMethods: ["PB", "EXCESS_RETURN", "DDM", "PE"],
        note: "Evaluate insurance revenue, claims/service expense, investment yield, combined ratio, and RBC solvency.",
      };
    case "healthcare":
      return {
        archetype: "healthcare",
        label: "Healthcare",
        primaryRatioCodes: [
          "REV_GROWTH",
          "GROSS_MARGIN",
          "EBITDA_MARGIN",
          "ROIC",
          "ROE",
          "EV_EBITDA",
          "PE",
          "FCF_YIELD",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["EV_EBITDA", "DCF", "PE"],
        note: "Track bed occupancy, ARPOB, BPJS vs. private mix, and BPJS receivable days.",
      };
    default:
      return {
        archetype: archetype || "non_financial",
        label: "Non-Financial Corporate",
        primaryRatioCodes: [
          "REV_GROWTH",
          "GROSS_MARGIN",
          "EBITDA_MARGIN",
          "NET_MARGIN",
          "ROE",
          "ROA",
          "ROIC",
          "DER",
          "NET_DEBT_EBITDA",
          "EV_EBITDA",
          "PE",
          "PB",
          "FCF_YIELD",
        ],
        suppressedMetricCodes: [],
        recommendedValuationMethods: ["DCF", "EV_EBITDA", "PE", "SOTP"],
        note: "Standard PSAK non-financial corporate framework.",
      };
  }
}

export function isMetricSuppressedForArchetype(archetype: string, metricCode: string): boolean {
  const policy = getArchetypeMetricPolicy(archetype);
  return policy.suppressedMetricCodes.includes(metricCode.toUpperCase());
}
