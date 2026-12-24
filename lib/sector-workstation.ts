import { isMetricSuppressedForArchetype } from "@/lib/archetypes";
import type { SectorCoverMeta, SectorFocalPoint } from "@/lib/sector-cover";

export type SectorWorkstationTab =
  | "ringkasan"
  | "industri"
  | "emiten"
  | "driver"
  | "fundamental";

export const WORKSTATION_TABS: { id: SectorWorkstationTab; label: string }[] = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "industri", label: "Industri" },
  { id: "emiten", label: "Emiten" },
  { id: "driver", label: "Driver Makro" },
  { id: "fundamental", label: "Fundamental" },
];

export function normalizeWorkstationTab(raw?: string | null): SectorWorkstationTab {
  const val = String(raw ?? "").trim().toLowerCase();
  if (
    val === "ringkasan" ||
    val === "industri" ||
    val === "emiten" ||
    val === "driver" ||
    val === "fundamental"
  ) {
    return val;
  }
  return "ringkasan";
}

export interface WorkstationSectorNavItem {
  code: string;
  name: string;
  issuerCount: number;
}

export interface WorkstationRatioSummary {
  metricCode: string;
  label: string;
  category: string;
  format: "percent" | "ratio" | "multiple";
  median: number | null;
  min: number | null;
  max: number | null;
  validCount: number;
  totalIssuers: number;
  periodLabel: string | null;
  suppressed: boolean;
  suppressionReason?: string;
}

export interface WorkstationIndustryItem {
  code: string;
  name: string;
  taxonomyLevel: "industry" | "sub_industry";
  parentIndustryCode: string;
  parentIndustryName: string;
  industryGroupCode: string;
  industryGroupName: string;
  accountingArchetype: string;
  issuerCount: number;
  issuersWithFinancials: number;
  financialCoveragePct: number | null;
  hasLocalProfile: boolean;
  principalActivities: string | null;
  keyIndustryDrivers: string | null;
  relevantOperatingKpis: string | null;
  typicalFinancialMetrics: string | null;
  peerDifferentiationNotes: string | null;
  coverageLimitation: string | null;
  coverUrl: string | null;
  coverFocalPoint?: SectorFocalPoint;
  coverAltText?: string | null;
  driverNames: string[];
  catalysts: string[];
  risks: string[];
  fundamentalPeriodLabel: string | null;
  ratios: WorkstationRatioSummary[];
}

export interface WorkstationIssuerItem {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  logoUrl: string | null;
  sectorCode: string | null;
  industryGroupCode: string | null;
  industryCode: string | null;
  industryName: string | null;
  subIndustryCode: string | null;
  subIndustryName: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
  hasFinancials: boolean;
  latestPeriodLabel: string | null;
  revenueIdrBn: number | null;
  netIncomeIdrBn: number | null;
  roePct: number | null;
  derX: number | null;
  ebitdaMarginPct: number | null;
  dataCompletenessPct: number;
}

export interface WorkstationDriverItem {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  importance: string;
  impactDirection: string;
  analyticalNote: string | null;
  scenarioText: string | null;
  targetMetricText: string | null;
  lagText: string | null;
  evidenceNote: string | null;
  sourceName: string | null;
  dataStatus?: string | null;
  ingestionMode?: string | null;
  subIndustryScope?: string | null;
  impactChannels?: {
    revenue?: string;
    cost?: string;
    balanceSheet?: string;
    valuation?: string;
    conditionNote?: string;
  } | null;
  observationCount: number;
  latestValue: number | null;
  latestDate: string | null;
  sparkline: { date: string; value: number }[];
}

export interface WorkstationTransmissionItem {
  id: string | number;
  sourceDriverCode: string;
  sourceDriverName: string;
  sourceLayer: number;
  targetDriverCode: string | null;
  targetDriverName: string | null;
  targetMetricCode: string | null;
  targetMetricName: string | null;
  direction: string;
  typicalLagQuarters: number | null;
  mechanismDescription: string | null;
  confidenceLevel: string | null;
}

export interface WorkstationCatalystItem {
  id: string;
  title: string;
  description: string | null;
}

export interface WorkstationRiskItem {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  mitigantNote: string | null;
}

export interface SectorWorkstationData {
  sector: {
    code: string;
    name: string;
    definition: string | null;
    idxMarketNotes: string | null;
  };
  cover: SectorCoverMeta | null;
  allSectors: WorkstationSectorNavItem[];
  kpis: {
    uniqueIssuers: number;
    totalMappedIdxIssuers: number;
    issuerSharePct: number | null;
    totalIndustryGroups: number;
    representedIndustries: number;
    totalIndustries: number;
    industryCoveragePct: number | null;
    representedSubIndustries: number;
    totalSubIndustries: number;
    localProfilesCount: number;
    issuersWithFinancials: number;
    financialCoveragePct: number | null;
  };
  subIndustriesGallery: WorkstationIndustryItem[];
  industriesGallery: WorkstationIndustryItem[];
  issuerDistribution: { code: string; name: string; issuerCount: number }[];
  issuers: WorkstationIssuerItem[];
  drivers: WorkstationDriverItem[];
  transmissions: WorkstationTransmissionItem[];
  catalysts: WorkstationCatalystItem[];
  risks: WorkstationRiskItem[];
  fundamentals: {
    dominantPeriodLabel: string | null;
    issuersWithFinancials: number;
    totalIssuers: number;
    financialCoveragePct: number | null;
    isFinancialSector: boolean;
    ratios: WorkstationRatioSummary[];
  };
  marketDataReadiness: {
    hasPriceFeed: boolean;
    hasMarketCapFeed: boolean;
    hasBenchmarkIndex: boolean;
  };
}

export interface RatioDefinitionSpec {
  metricCode: string;
  label: string;
  category: string;
  format: "percent" | "ratio" | "multiple";
  bankOnly?: boolean;
}

export const SECTOR_FUNDAMENTAL_SPECS: RatioDefinitionSpec[] = [
  { metricCode: "ROE", label: "ROE", category: "Profitabilitas", format: "percent" },
  { metricCode: "ROA", label: "ROA", category: "Profitabilitas", format: "percent" },
  { metricCode: "REV_GROWTH", label: "Pertumbuhan Pendapatan", category: "Pertumbuhan", format: "percent" },
  { metricCode: "NET_MARGIN", label: "Net Profit Margin", category: "Profitabilitas", format: "percent" },
  { metricCode: "GROSS_MARGIN", label: "Gross Margin", category: "Profitabilitas", format: "percent" },
  { metricCode: "EBITDA_MARGIN", label: "EBITDA Margin", category: "Profitabilitas", format: "percent" },
  { metricCode: "DER", label: "Debt-to-Equity (DER)", category: "Struktur Modal", format: "ratio" },
  { metricCode: "EV_EBITDA", label: "EV / EBITDA", category: "Valuasi", format: "multiple" },
  { metricCode: "BANK_NIM", label: "Net Interest Margin (NIM)", category: "Perbankan", format: "percent", bankOnly: true },
  { metricCode: "BANK_CASA", label: "Rasio CASA", category: "Perbankan", format: "percent", bankOnly: true },
  { metricCode: "BANK_NPL", label: "NPL Gross", category: "Perbankan", format: "percent", bankOnly: true },
  { metricCode: "BANK_LDR", label: "Loan-to-Deposit (LDR)", category: "Perbankan", format: "percent", bankOnly: true },
  { metricCode: "BANK_CAR", label: "Capital Adequacy (CAR)", category: "Perbankan", format: "percent", bankOnly: true },
];

export function computeMedian(values: Array<number | null | undefined>): number | null {
  const clean = values
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 === 0 ? (clean[mid - 1] + clean[mid]) / 2 : clean[mid];
}

export function computeMinMax(values: Array<number | null | undefined>): {
  min: number | null;
  max: number | null;
  count: number;
} {
  const clean = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (clean.length === 0) return { min: null, max: null, count: 0 };
  let min = clean[0];
  let max = clean[0];
  for (let i = 1; i < clean.length; i++) {
    if (clean[i] < min) min = clean[i];
    if (clean[i] > max) max = clean[i];
  }
  return { min, max, count: clean.length };
}

export function computeSectorFundamentalSummaries(params: {
  sectorCode: string;
  archetype?: string;
  totalIssuers: number;
  periodLabel: string | null;
  valuesByMetric: Record<string, number[]>;
}): WorkstationRatioSummary[] {
  const isFinancial = params.sectorCode === "40" || params.archetype === "bank";

  const specs = SECTOR_FUNDAMENTAL_SPECS.filter((spec) => {
    if (spec.bankOnly && !isFinancial) return false;
    return true;
  });

  return specs.map((spec) => {
    const suppressed =
      isFinancial &&
      (spec.metricCode === "DER" ||
        spec.metricCode === "EV_EBITDA" ||
        isMetricSuppressedForArchetype("bank", spec.metricCode));

    if (suppressed) {
      return {
        metricCode: spec.metricCode,
        label: spec.label,
        category: spec.category,
        format: spec.format,
        median: null,
        min: null,
        max: null,
        validCount: 0,
        totalIssuers: params.totalIssuers,
        periodLabel: params.periodLabel,
        suppressed: true,
        suppressionReason:
          "Tidak relevan secara struktural untuk sektor Financials / lembaga keuangan.",
      };
    }

    const vals = params.valuesByMetric[spec.metricCode] ?? [];
    const stats = computeMinMax(vals);
    return {
      metricCode: spec.metricCode,
      label: spec.label,
      category: spec.category,
      format: spec.format,
      median: computeMedian(vals),
      min: stats.min,
      max: stats.max,
      validCount: stats.count,
      totalIssuers: params.totalIssuers,
      periodLabel: params.periodLabel,
      suppressed: false,
    };
  });
}

export function formatRatioMetricValue(
  value: number | null | undefined,
  format: "percent" | "ratio" | "multiple"
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "N/A";
  if (format === "percent") {
    // Ratios stored in financial_ratios use decimal (e.g. 0.185 -> 18.5%), while snapshot fallback is already normalized to decimal
    const pct = Math.abs(value) <= 2 ? value * 100 : value;
    return `${pct.toFixed(1)}%`;
  }
  return `${value.toFixed(2)}x`;
}

export interface IssuerFilterState {
  q: string;
  industryCode: string;
  subIndustryCode: string;
  status: string;
  confidence: string;
  hasFinancials: "all" | "yes" | "no";
  sortBy: "ticker" | "name" | "subIndustry" | "status" | "confidence" | "completeness";
  sortDir: "asc" | "desc";
}

export const DEFAULT_ISSUER_FILTERS: IssuerFilterState = {
  q: "",
  industryCode: "",
  subIndustryCode: "",
  status: "",
  confidence: "",
  hasFinancials: "all",
  sortBy: "ticker",
  sortDir: "asc",
};

const CONFIDENCE_RANK: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export function filterAndSortIssuers(
  issuers: WorkstationIssuerItem[],
  filters: IssuerFilterState
): WorkstationIssuerItem[] {
  const q = filters.q.trim().toLowerCase();

  const filtered = issuers.filter((item) => {
    if (q) {
      const hay = `${item.primaryTicker} ${item.officialName} ${item.subIndustryName ?? ""} ${item.industryName ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.industryCode && item.industryCode !== filters.industryCode) {
      return false;
    }
    if (filters.subIndustryCode && item.subIndustryCode !== filters.subIndustryCode) {
      return false;
    }
    if (filters.status && item.classificationStatus !== filters.status) {
      return false;
    }
    if (filters.confidence && item.confidenceLevel !== filters.confidence) {
      return false;
    }
    if (filters.hasFinancials === "yes" && !item.hasFinancials) {
      return false;
    }
    if (filters.hasFinancials === "no" && item.hasFinancials) {
      return false;
    }
    return true;
  });

  const dir = filters.sortDir === "desc" ? -1 : 1;
  return [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (filters.sortBy) {
      case "name":
        cmp = a.officialName.localeCompare(b.officialName);
        break;
      case "subIndustry":
        cmp = (a.subIndustryName ?? "").localeCompare(b.subIndustryName ?? "");
        break;
      case "status":
        cmp = a.classificationStatus.localeCompare(b.classificationStatus);
        break;
      case "confidence":
        cmp =
          (CONFIDENCE_RANK[a.confidenceLevel] ?? 0) -
          (CONFIDENCE_RANK[b.confidenceLevel] ?? 0);
        break;
      case "completeness":
        cmp = a.dataCompletenessPct - b.dataCompletenessPct;
        break;
      case "ticker":
      default:
        cmp = a.primaryTicker.localeCompare(b.primaryTicker);
        break;
    }
    if (cmp !== 0) return cmp * dir;
    return a.primaryTicker.localeCompare(b.primaryTicker);
  });
}

export function toggleBoundedSelection(
  current: string[],
  id: string,
  maxItems = 4
): { next: string[]; limitReached: boolean } {
  if (current.includes(id)) {
    return { next: current.filter((x) => x !== id), limitReached: false };
  }
  if (current.length >= maxItems) {
    return { next: current, limitReached: true };
  }
  return { next: [...current, id], limitReached: false };
}

export function buildCompareIssuersUrl(tickers: string[], sectorCode?: string): string {
  const unique = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))).slice(
    0,
    4
  );
  const qs = new URLSearchParams();
  if (unique.length > 0) qs.set("tickers", unique.join(","));
  if (sectorCode) qs.set("sector", sectorCode);
  return `/compare?${qs.toString()}`;
}

/** Curated subtle visual palette per industry/sub-industry for deterministic cover fallback */
export function getIndustryFallbackTheme(code: string, sectorCode: string): {
  from: string;
  to: string;
  accent: string;
} {
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) % 997;
  }
  const palettes: Record<string, Array<{ from: string; to: string; accent: string }>> = {
    "40": [
      { from: "#0F294A", to: "#1D4ED8", accent: "#60A5FA" },
      { from: "#142D4C", to: "#2563EB", accent: "#93C5FD" },
      { from: "#172B4D", to: "#0284C7", accent: "#7DD3FC" },
    ],
    "30": [
      { from: "#133C35", to: "#0F766E", accent: "#5EEAD4" },
      { from: "#163B2F", to: "#15803D", accent: "#86EFAC" },
    ],
    "20": [
      { from: "#1E2F47", to: "#3B5E8C", accent: "#93C5FD" },
      { from: "#263449", to: "#475569", accent: "#CBD5E1" },
    ],
    "15": [
      { from: "#3B281E", to: "#9A4D1A", accent: "#FDBA74" },
      { from: "#332A24", to: "#78350F", accent: "#FCD34D" },
    ],
    "10": [
      { from: "#1E293B", to: "#B45309", accent: "#FBBF24" },
      { from: "#172336", to: "#92400E", accent: "#FDE68A" },
    ],
  };
  const list = palettes[sectorCode] ?? [
    { from: "#172B4D", to: "#294765", accent: "#93C5FD" },
    { from: "#1E293B", to: "#334155", accent: "#CBD5E1" },
    { from: "#16314D", to: "#3973B9", accent: "#BFDBFE" },
  ];
  return list[hash % list.length];
}
