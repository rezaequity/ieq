import type { getArchetypeMetricPolicy } from "@/lib/archetypes";
import type {
  computeFinancialRatiosForPeriod,
  WorkstationRatioRow,
} from "@/lib/financial-engine";

export type { WorkstationRatioRow };

export interface DictionaryAccountRow {
  metricCode: string;
  metricName: string;
  labelId: string | null;
  category: string;
  statementGroup: string | null;
  archetypeScope: string;
  parentMetricCode: string | null;
  displayOrder: number;
  isSubtotal: number;
  isExpandable: number;
  valueFormat: string;
  signConvention: string;
  percentageBasis: string | null;
  description: string | null;
}

export interface WorkstationPeriodCol {
  id: string;
  label: string;
  reportingFrequency: string;
  periodBasis: string;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  unitScale: string;
  isAudited: number;
  isRestated: number;
  versionNo: number;
  versionType: string;
  qualityStatus: string;
  sourceName: string | null;
}

export interface WorkstationLineItem {
  code: string;
  labelId: string;
  labelEn: string;
  statementGroup: "IS" | "BS" | "CF";
  parentCode: string | null;
  displayOrder: number;
  isSubtotal: boolean;
  isExpandable: boolean;
  valueFormat: string;
  percentageBasis: string;
  description: string | null;
  valuesByPeriod: Record<string, number | null>;
}

export interface ValuationAutofillInputs {
  asOfPeriodLabel: string | null;
  currencyCode: string;
  revenue: number | null;
  ebitda: number | null;
  netIncome: number | null;
  totalEquity: number | null;
  totalDebt: number | null;
  cash: number | null;
  netDebt: number | null;
  sharesOutstanding: number | null;
  fcf: number | null;
  bvps: number | null;
}

export interface CompanyFinancialWorkstationPayload {
  company: {
    id: string;
    primaryTicker: string;
    officialName: string;
    reportingCurrency: string;
    sectorCode: string | null;
    sectorName: string | null;
    archetype: string;
    archetypeLabel: string;
  };
  archetypePolicy: ReturnType<typeof getArchetypeMetricPolicy>;
  requestedFrequency: "annual" | "quarterly" | "ttm" | "ytd";
  requestedView: "reported" | "standardized";
  requestedCurrency: "reported" | "IDR" | "USD";
  currencyConversionNote: string | null;
  lastUpdatedAt: string | null;
  latestQualityStatus: string;
  periods: WorkstationPeriodCol[];
  ttmStatus: {
    available: boolean;
    includedLabels: string[];
    reason?: string;
  };
  statements: {
    IS: WorkstationLineItem[];
    BS: WorkstationLineItem[];
    CF: WorkstationLineItem[];
  };
  reportedStatements: {
    IS: WorkstationLineItem[];
    BS: WorkstationLineItem[];
    CF: WorkstationLineItem[];
  };
  latestRatios: ReturnType<typeof computeFinancialRatiosForPeriod>["ratios"];
  ratioMatrix: WorkstationRatioRow[];
  dupont: ReturnType<typeof computeFinancialRatiosForPeriod>["dupont"];
  qualityOfEarnings: ReturnType<typeof computeFinancialRatiosForPeriod>["qualityOfEarnings"];
  valuationInputs: ValuationAutofillInputs;
  dictionary: DictionaryAccountRow[];
}
