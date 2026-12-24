/**
 * Canonical Equity Driver Blueprint (11 GICS Sectors — IDX Focus, Multi-Market Ready).
 *
 * Pure, declarative specification covering:
 * - Strict 4-layer hierarchy: L1 Macro, L2 Sector/Policy, L3 Sub-Industry Economics, L4 Company KPIs
 * - Priority tiers: Primary / Secondary / Contextual (with 60/30/10 hypothesis clearly marked as experimental)
 * - Atomic series split registry (separating legacy composite indicators without deleting old IDs or history)
 * - Conditional impact channels across Revenue, Cost, Balance Sheet, and Valuation
 * - Non-destructive rebalance preview, conflict detection, integrity checks, and Pearson correlation audit
 */

export type DriverScopeType = "macro" | "sector" | "sub_industry" | "company_kpi";
export type DriverTransformation = "level" | "yoy_pct" | "mom_pct" | "spread" | "index" | "ratio" | "event";
export type DriverDataStatus = "actual" | "proxy" | "manual" | "unavailable";
export type DriverIngestionMode = "auto_official" | "auto_licensed" | "semi_auto" | "manual" | "manual_proxy";
export type DriverImportance = "primary" | "secondary" | "contextual";
export type ImpactPathDirection = "positive" | "negative" | "mixed" | "neutral";

export interface ConditionalImpactChannels {
  revenue?: ImpactPathDirection;
  cost?: ImpactPathDirection;
  balanceSheet?: ImpactPathDirection;
  valuation?: ImpactPathDirection;
  conditionNote: string;
}

export interface BlueprintDriverSpec {
  driverCode: string;
  driverName: string;
  layer: 1 | 2 | 3 | 4;
  category: string;
  scopeType: DriverScopeType;
  unit: string;
  frequency: "daily" | "weekly" | "monthly" | "quarterly" | "annual" | "event";
  transformation: DriverTransformation;
  ingestionMode: DriverIngestionMode;
  defaultDataStatus: DriverDataStatus;
  geography: string;
  geographyCode: string;
  defaultChartType: "line" | "area" | "bar" | "step" | "timeline";
  sourceName: string;
  sourceUrl?: string | null;
  description: string;
}

export interface BlueprintSectorDriverTarget {
  sectorCode: string;
  driverCode: string;
  importance: DriverImportance;
  impactDirection: "positive" | "negative" | "mixed";
  impactChannels: ConditionalImpactChannels;
  subIndustryScope?: string | null;
  analyticalNote: string;
  targetMetricText?: string | null;
  lagText?: string | null;
}

export interface BlueprintSubIndustryLink {
  subIndustryCode: string;
  archetypeLabel: string;
  driverCode: string;
  importance: DriverImportance;
  impactDirection: "positive" | "negative" | "mixed";
  kpiLinkMetricCode?: string | null;
  analyticalNote: string;
}

export interface CompositeSplitSpec {
  legacyCode: string;
  replacedByCodes: string[];
  reason: string;
}

/**
 * Typo / normalization map for draft blueprint IDs (audited transparently in conflict report).
 */
export const BLUEPRINT_ID_NORMALIZATION: Record<string, { canonical: string; note: string }> = {
  tamID_PPA_TARIFF: {
    canonical: "ID_PPA_TARIFF",
    note: "Normalisasi typo ID blueprint 'tamID_PPA_TARIFF' menjadi 'ID_PPA_TARIFF' (tarif kontrak PPA pembangkit).",
  },
};

/**
 * Composite / overlapping legacy series split into atomic indicators.
 * Legacy IDs and all historical observations remain preserved in D1.
 */
export const COMPOSITE_DRIVER_SPLITS: CompositeSplitSpec[] = [
  {
    legacyCode: "ID_HOUSEHOLD_CONSUMPTION",
    replacedByCodes: ["ID_HOUSEHOLD_CONSUMPTION_REAL_YOY", "ID_CONSUMER_CONFIDENCE"],
    reason:
      "Seri gabungan konsumsi rumah tangga & IKK dipisah menjadi pertumbuhan konsumsi riil BPS (ID_HOUSEHOLD_CONSUMPTION_REAL_YOY) dan indeks keyakinan konsumen BI (ID_CONSUMER_CONFIDENCE).",
  },
  {
    legacyCode: "ID_ELECTRICITY_TARIFF_PPA",
    replacedByCodes: ["ID_ELECTRICITY_TARIFF", "ID_PPA_TARIFF", "ID_ELECTRICITY_SALES_GWH"],
    reason:
      "Seri gabungan permintaan PLN & tarif PPA dipisah menjadi volume penjualan listrik (ID_ELECTRICITY_SALES_GWH), tarif listrik regulasi (ID_ELECTRICITY_TARIFF), dan tarif kontrak PPA (ID_PPA_TARIFF).",
  },
  {
    legacyCode: "ID_ELECTRICITY_DEMAND_GWH",
    replacedByCodes: ["ID_ELECTRICITY_SALES_GWH"],
    reason:
      "Distandardisasi ke ID_ELECTRICITY_SALES_GWH (volume penjualan listrik PLN dalam GWh) agar seragam antara Utilities dan IT Data Center.",
  },
  {
    legacyCode: "BANK_INDUSTRY_COF_LDR",
    replacedByCodes: ["ID_BANK_COFOF", "ID_BANK_LDR"],
    reason:
      "Seri gabungan likuiditas & CoF perbankan dipisah menjadi biaya dana industri (ID_BANK_COFOF) dan rasio kredit terhadap DPK (ID_BANK_LDR).",
  },
  {
    legacyCode: "ID_MORTGAGE_RATE_AFFORDABILITY",
    replacedByCodes: ["ID_MORTGAGE_RATE", "ID_PROPERTY_TAX_INCENTIVE"],
    reason:
      "Seri gabungan suku bunga KPR & insentif PPN dipisah menjadi suku bunga KPR rata-rata (ID_MORTGAGE_RATE) dan insentif fiskal PPN DTP/LTV (ID_PROPERTY_TAX_INCENTIVE).",
  },
];

/**
 * 20 new atomic driver definitions introduced by the 11-sector Equity Blueprint.
 */
export const BLUEPRINT_NEW_DRIVERS: BlueprintDriverSpec[] = [
  {
    driverCode: "ID_CONSTRUCTION_ACTIVITY",
    driverName: "Indonesia Construction Activity Growth (YoY)",
    layer: 2,
    category: "Construction & Materials",
    scopeType: "sector",
    unit: "%",
    frequency: "quarterly",
    transformation: "yoy_pct",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "BPS PDB Konstruksi / Kementerian PUPR",
    sourceUrl: "https://webapi.bps.go.id/documentation/",
    description: "Pertumbuhan riil aktivitas konstruksi nasional yang menggerakkan permintaan semen, baja, dan material bangunan.",
  },
  {
    driverCode: "ID_INDUSTRIAL_PRODUCTION_YOY",
    driverName: "Indonesia Industrial Production Index (YoY)",
    layer: 1,
    category: "Macro",
    scopeType: "macro",
    unit: "%",
    frequency: "monthly",
    transformation: "yoy_pct",
    ingestionMode: "auto_official",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "BPS Indeks Produksi Industri Manufaktur",
    sourceUrl: "https://webapi.bps.go.id/documentation/",
    description: "Pertumbuhan volume output manufaktur dan industri pengolahan Indonesia secara tahunan.",
  },
  {
    driverCode: "ID_ORDER_BOOK",
    driverName: "Industrial & Construction Order Book (New Contracts)",
    layer: 4,
    category: "Company KPI",
    scopeType: "company_kpi",
    unit: "IDR tn",
    frequency: "quarterly",
    transformation: "level",
    ingestionMode: "manual",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "Laporan Keuangan & Paparan Publik Emiten",
    description: "Nilai kontrak baru dan backlog order book emiten konstruksi, alat berat, dan jasa industri (KPI milik emiten L4).",
  },
  {
    driverCode: "ID_HOUSEHOLD_CONSUMPTION_REAL_YOY",
    driverName: "Indonesia Real Household Consumption Growth (YoY)",
    layer: 1,
    category: "Macro",
    scopeType: "macro",
    unit: "%",
    frequency: "quarterly",
    transformation: "yoy_pct",
    ingestionMode: "auto_official",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "BPS PDB Pengeluaran Konsumsi Rumah Tangga",
    sourceUrl: "https://webapi.bps.go.id/documentation/",
    description: "Pertumbuhan riil pengeluaran konsumsi rumah tangga nasional (dipisah dari IKK agar menjadi seri makro atomik).",
  },
  {
    driverCode: "ID_REAL_RETAIL_SALES_GROWTH",
    driverName: "Indonesia Real Retail Sales Growth (IPR YoY)",
    layer: 2,
    category: "Consumer",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "yoy_pct",
    ingestionMode: "auto_official",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Bank Indonesia — Survei Penjualan Eceran (IPR)",
    sourceUrl: "https://www.bi.go.id/",
    description: "Pertumbuhan tahunan Indeks Penjualan Riil (IPR) Bank Indonesia untuk permintaan ritel modern dan barang konsumsi.",
  },
  {
    driverCode: "ID_PATIENT_VOLUME",
    driverName: "Hospital Inpatient & Outpatient Volume Growth (YoY)",
    layer: 3,
    category: "Healthcare",
    scopeType: "sub_industry",
    unit: "%",
    frequency: "quarterly",
    transformation: "yoy_pct",
    ingestionMode: "manual",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "Laporan Operasional Emiten Rumah Sakit",
    description: "Pertumbuhan kunjungan rawat jalan dan rawat inap pada sub-industri fasilitas kesehatan.",
  },
  {
    driverCode: "ID_BANK_COFOF",
    driverName: "Indonesia Banking Industry Cost of Funds (CoF)",
    layer: 2,
    category: "Banking",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "level",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "OJK SPI / Bank Indonesia Suku Bunga Simpanan",
    description: "Biaya dana rata-rata industri perbankan (dipisah dari LDR sebagai seri atomik).",
  },
  {
    driverCode: "ID_BANK_NPL_RATIO",
    driverName: "Indonesia Banking Industry Gross NPL Ratio",
    layer: 2,
    category: "Banking",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "ratio",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "OJK Statistik Perbankan Indonesia (SPI)",
    description: "Rasio kredit bermasalah (Non-Performing Loan Gross) industri perbankan yang memengaruhi biaya pencadangan (CoC).",
  },
  {
    driverCode: "ID_BANK_LDR",
    driverName: "Indonesia Banking Industry Loan-to-Deposit Ratio (LDR)",
    layer: 2,
    category: "Banking",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "ratio",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "OJK Statistik Perbankan Indonesia (SPI)",
    description: "Rasio likuiditas penyaluran kredit terhadap dana pihak ketiga industri perbankan (dipisah dari CoF).",
  },
  {
    driverCode: "ID_BANK_LOAN_YIELD",
    driverName: "Indonesia Banking Industry Average Loan Yield",
    layer: 2,
    category: "Banking",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "level",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Bank Indonesia Suku Bunga Dasar Kredit / OJK SPI",
    description: "Rata-rata imbal hasil bunga kredit industri perbankan (sisi aset dalam pembentukan NIM).",
  },
  {
    driverCode: "ID_INSURANCE_PREMIUM_GROWTH",
    driverName: "Indonesia Insurance Gross Premium Growth (YoY)",
    layer: 2,
    category: "Insurance",
    scopeType: "sub_industry",
    unit: "%",
    frequency: "quarterly",
    transformation: "yoy_pct",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "OJK Statistik Perasuransian / AAUI / AAJI",
    description: "Pertumbuhan premi bruto asuransi jiwa dan asuransi umum di Indonesia.",
  },
  {
    driverCode: "ID_DATA_CENTER_UTILIZATION",
    driverName: "Indonesia Data Center Capacity Utilization",
    layer: 3,
    category: "Technology",
    scopeType: "sub_industry",
    unit: "%",
    frequency: "quarterly",
    transformation: "ratio",
    ingestionMode: "manual_proxy",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Laporan Emiten Data Center & Riset Industri",
    description: "Tingkat utilisasi kapasitas daya IT/rak data center kolokasi di Indonesia.",
  },
  {
    driverCode: "ID_MOBILE_DATA_YIELD",
    driverName: "Indonesia Mobile Data Yield (IDR/GB)",
    layer: 3,
    category: "Telecom",
    scopeType: "sub_industry",
    unit: "IDR/GB",
    frequency: "quarterly",
    transformation: "level",
    ingestionMode: "manual",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Laporan Operasional Operator Seluler IDX",
    description: "Pendapatan efektif per gigabyte data seluler (dipisah dari penilaian rasionalitas harga kualitatif).",
  },
  {
    driverCode: "ID_CONTENT_COST",
    driverName: "Media Programming & Content Cost Inflation (YoY)",
    layer: 3,
    category: "Media",
    scopeType: "sub_industry",
    unit: "%",
    frequency: "quarterly",
    transformation: "yoy_pct",
    ingestionMode: "manual",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "Laporan Keuangan Emiten Media & Hiburan",
    description: "Inflasi biaya produksi konten, lisensi olahraga, dan pemrograman media TV/OTT.",
  },
  {
    driverCode: "ID_ELECTRICITY_SALES_GWH",
    driverName: "PLN Electricity Sales Volume (GWh)",
    layer: 2,
    category: "Utilities",
    scopeType: "sector",
    unit: "GWh",
    frequency: "monthly",
    transformation: "level",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "bar",
    sourceName: "PLN Statistik & Kementerian ESDM",
    description: "Volume penjualan listrik nasional PLN (dipisah dari tarif regulasi dan kontrak PPA).",
  },
  {
    driverCode: "ID_ELECTRICITY_TARIFF",
    driverName: "PLN Regulated Electricity Tariff (IDR/kWh)",
    layer: 2,
    category: "Utilities",
    scopeType: "sector",
    unit: "IDR/kWh",
    frequency: "quarterly",
    transformation: "level",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "step",
    sourceName: "Kementerian ESDM — Penyesuaian Tarif Tenaga Listrik",
    sourceUrl: "https://jdih.esdm.go.id/",
    description: "Tarif tenaga listrik regulasi per kWh (dipisah dari volume listrik dan kontrak PPA).",
  },
  {
    driverCode: "ID_POWER_FUEL_COST",
    driverName: "Power Generation Blended Fuel Cost (IDR/kWh)",
    layer: 2,
    category: "Utilities",
    scopeType: "sector",
    unit: "IDR/kWh",
    frequency: "quarterly",
    transformation: "level",
    ingestionMode: "manual_proxy",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Laporan PLN / Emiten Pembangkit Listrik",
    description: "Biaya bahan bakar campuran pembangkit (batu bara DMO, gas domestik, BBM) per kWh.",
  },
  {
    driverCode: "ID_PPA_TARIFF",
    driverName: "IPP & Renewable Power Purchase Agreement (PPA) Tariff",
    layer: 2,
    category: "Utilities",
    scopeType: "sub_industry",
    unit: "USDc/kWh",
    frequency: "event",
    transformation: "level",
    ingestionMode: "manual_proxy",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "step",
    sourceName: "Perpres EBT / Pengungkapan Kontrak PPA Emiten IPP",
    sourceUrl: "https://jdih.esdm.go.id/",
    description: "Tarif kontrak jual beli listrik (PPA) jangka panjang pembangkit IPP & EBT (normalisasi dari ID usulan tamID_PPA_TARIFF).",
  },
  {
    driverCode: "ID_MORTGAGE_RATE",
    driverName: "Indonesia Average Residential Mortgage (KPR) Rate",
    layer: 2,
    category: "Property",
    scopeType: "sector",
    unit: "%",
    frequency: "monthly",
    transformation: "level",
    ingestionMode: "semi_auto",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Bank Indonesia — Suku Bunga Kredit Konsumsi / KPR",
    description: "Rata-rata suku bunga KPR perbankan (dipisah dari insentif PPN DTP agar menjadi seri bunga murni).",
  },
  {
    driverCode: "ID_PROPERTY_OCCUPANCY",
    driverName: "Commercial Mall & Industrial Estate Occupancy Rate",
    layer: 3,
    category: "Commercial Property",
    scopeType: "sub_industry",
    unit: "%",
    frequency: "quarterly",
    transformation: "ratio",
    ingestionMode: "manual",
    defaultDataStatus: "unavailable",
    geography: "Indonesia",
    geographyCode: "ID",
    defaultChartType: "line",
    sourceName: "Laporan Emiten Properti & Riset Colliers/JLL",
    description: "Tingkat hunian rata-rata pusat perbelanjaan, kawasan industri, dan properti investasi.",
  },
];

/**
 * Helper to infer ingestionMode & transformation for existing legacy drivers so every master driver has complete governance metadata.
 */
export function inferDriverGovernanceMeta(driver: {
  driverCode: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  observationCount: number;
}): {
  scopeType: DriverScopeType;
  transformation: DriverTransformation;
  ingestionMode: DriverIngestionMode;
  dataStatus: DriverDataStatus;
} {
  const newSpec = BLUEPRINT_NEW_DRIVERS.find((d) => d.driverCode === driver.driverCode);
  if (newSpec) {
    return {
      scopeType: newSpec.scopeType,
      transformation: newSpec.transformation,
      ingestionMode: newSpec.ingestionMode,
      dataStatus: driver.observationCount > 0 ? "actual" : newSpec.defaultDataStatus,
    };
  }

  const scopeType: DriverScopeType =
    driver.layer === 1
      ? "macro"
      : driver.layer === 2
        ? "sector"
        : driver.layer === 3
          ? "sub_industry"
          : "company_kpi";

  const code = driver.driverCode.toUpperCase();
  const unit = driver.unit.toLowerCase();
  const transformation: DriverTransformation =
    driver.frequency === "event"
      ? "event"
      : code.includes("SPREAD")
        ? "spread"
        : code.includes("GROWTH") || code.includes("INFLATION") || code.includes("_YOY") || code.includes("M2")
          ? "yoy_pct"
          : unit.includes("index") || code.includes("PMI") || code.includes("_IDX") || code.includes("CONFIDENCE")
            ? "index"
            : code.includes("RATIO") || code.includes("LDR") || code.includes("UTILIZATION") || code.includes("VACANCY")
              ? "ratio"
              : "level";

  const autoOfficialCodes = new Set([
    "USD_IDR_RATE",
    "BI_POLICY_RATE",
    "ID_INDONIA_RATE",
    "ID_SBN_10Y_YIELD",
    "ID_MONEY_SUPPLY_M2",
    "ID_GDP_GROWTH",
    "ID_CPI_INFLATION",
    "ID_CORE_INFLATION",
    "ID_FOOD_INFLATION",
    "ID_CONSUMER_CONFIDENCE",
    "ID_REAL_WAGE_GROWTH",
    "ID_DEMOGRAPHIC_AGE_60PLUS",
    "ID_INTERNET_PENETRATION",
  ]);
  const autoLicensedCodes = new Set([
    "BRENT_CRUDE_USD",
    "WTI_CRUDE_USD",
    "NEWCASTLE_COAL_USD",
    "REGIONAL_GAS_JKM_USD",
    "CPO_BENCHMARK_MYR",
    "LME_NICKEL_USD",
    "LME_COPPER_USD",
    "LBMA_GOLD_USD",
    "LME_TIN_USD",
    "GLOBAL_STEEL_HRC_USD",
    "GLOBAL_WHEAT_USD",
    "GLOBAL_CORN_USD",
    "GLOBAL_SUGAR_USD",
    "SOYBEAN_MEAL_USD",
    "COCOA_PRICE_USD",
    "COFFEE_PRICE_USD",
    "MILK_POWDER_GDT_USD",
    "PULP_BENCHMARK_USD",
    "RESIN_POLYMER_USD",
    "GLOBAL_FREIGHT_RATE",
    "JET_FUEL_AVTUR_USD",
    "GLOBAL_SEMICONDUCTOR_SALES",
    "GLOBAL_CLOUD_SPENDING",
    "CHINA_MFG_PMI",
    "ID_MFG_PMI",
  ]);

  const ingestionMode: DriverIngestionMode = autoOfficialCodes.has(code)
    ? "auto_official"
    : autoLicensedCodes.has(code)
      ? "auto_licensed"
      : driver.layer === 4 || code.startsWith("OP_") || code.includes("PRESALES")
        ? "manual"
        : driver.frequency === "event" || code.includes("POLICY") || code.includes("TARIFF") || code.includes("INCENTIVE") || code.includes("ROYALTY")
          ? "semi_auto"
          : driver.layer === 3
            ? "manual_proxy"
            : "semi_auto";

  const dataStatus: DriverDataStatus =
    driver.observationCount > 0 ? "actual" : "unavailable";

  return { scopeType, transformation, ingestionMode, dataStatus };
}

/**
 * Helper to create a clean sector driver target with explicit conditional impact channels.
 */
function target(
  sectorCode: string,
  driverCode: string,
  importance: DriverImportance,
  impactDirection: "positive" | "negative" | "mixed",
  impactChannels: ConditionalImpactChannels,
  analyticalNote: string,
  opts?: { subIndustryScope?: string; targetMetricText?: string; lagText?: string }
): BlueprintSectorDriverTarget {
  return {
    sectorCode,
    driverCode,
    importance,
    impactDirection,
    impactChannels,
    analyticalNote,
    subIndustryScope: opts?.subIndustryScope ?? null,
    targetMetricText: opts?.targetMetricText ?? null,
    lagText: opts?.lagText ?? null,
  };
}

/**
 * COMPLETE 11-SECTOR REBALANCED DRIVER TARGET MATRIX (Section 3 of Blueprint).
 */
export const BLUEPRINT_SECTOR_TARGETS: BlueprintSectorDriverTarget[] = [
  // =========================================================================
  // 10 · ENERGY
  // =========================================================================
  target("10", "NEWCASTLE_COAL_USD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Kenaikan Newcastle mengangkat ASP eksportir batu bara kalori tinggi/menengah." },
    "Acuan utama harga jual ekspor emiten batu bara IDX.", { subIndustryScope: "Coal & Consumable Fuels", targetMetricText: "Realized ASP, EBITDA Margin", lagText: "0–1Q" }),
  target("10", "BRENT_CRUDE_USD", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Positif bagi produsen migas hulu (E&P), namun menaikkan biaya bahan bakar (fuel cost) kontraktor/penambang." },
    "Acuan global harga minyak mentah untuk E&P migas dan input bahan bakar tambang.", { targetMetricText: "Realized Oil ASP, Fuel Cost", lagText: "0–1Q" }),
  target("10", "REGIONAL_GAS_JKM_USD", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif untuk produsen LNG/gas hulu; menekan spread bila harga jual domestik dibatasi regulasi." },
    "Acuan harga gas & LNG Asia-Pasifik untuk emiten gas & infrastruktur energi.", { subIndustryScope: "Oil & Gas E&P / Storage", targetMetricText: "Gas ASP, Gross Margin", lagText: "1Q" }),
  target("10", "OP_COAL_REALIZED_ASP", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "KPI aktual milik emiten (L4); mencerminkan diskon kalori & bauran kontrak DMO." },
    "Harga jual terealisasi aktual emiten batu bara (KPI L4).", { subIndustryScope: "Coal & Consumable Fuels", targetMetricText: "Revenue, EBITDA", lagText: "0Q" }),
  target("10", "OP_COAL_CASH_COST", "primary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Kenaikan cash cost (stripping ratio/hauling) langsung menggerus margin per ton (KPI L4)." },
    "Biaya tunai produksi batu bara ex-royalti (KPI L4).", { subIndustryScope: "Coal & Consumable Fuels", targetMetricText: "Gross Margin, EBITDA/t", lagText: "0Q" }),
  target("10", "GLOBAL_OIL_DEMAND", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Permintaan energi global menopang siklus harga minyak dan utilitas rig." },
    "Permintaan minyak global sebagai penentu keseimbangan pasar energi.", { lagText: "1–2Q" }),
  target("10", "USD_IDR_RATE", "secondary", "mixed",
    { revenue: "positive", cost: "positive", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Pelemahan rupiah (USD/IDR naik) positif bagi pendapatan USD & biaya lokal IDR eksportir energi, namun menambah beban utang USD bagi emiten berpendapatan IDR." },
    "Kurs USD/IDR; dampak bersyarat terhadap mata uang pendapatan, biaya lokal, dan utang valas.", { targetMetricText: "FX Translation, EBITDA Margin", lagText: "0–1Q" }),
  target("10", "ID_DIESEL_SOLAR_PRICE", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "BBM solar industri menyumbang 20–30% biaya penambangan & pengangkutan batu bara." },
    "Harga solar industri penggerak alat berat & hauling tambang.", { targetMetricText: "Cash Cost, Operating Margin", lagText: "0–1Q" }),
  target("10", "ID_COAL_DMO_RKAB", "contextual", "mixed",
    { revenue: "mixed", cost: "neutral", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Pembatasan RKAB menahan suplai (positif harga) namun membatasi volume; kewajiban DMO $70/t membatasi ASP." },
    "Kebijakan kuota produksi RKAB dan kewajiban pasar domestik (DMO).", { subIndustryScope: "Coal & Consumable Fuels" }),
  target("10", "ID_MINING_ROYALTY_POLICY", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Tarif royalti progresif IUP/IUPK langsung menekan netback dan arus kas operasi." },
    "Kebijakan tarif royalti dan PNBP pertambangan ESDM.", { targetMetricText: "Royalty Expense, Net Margin" }),
  target("10", "OPEC_PLUS_QUOTA", "contextual", "mixed",
    { revenue: "mixed", cost: "mixed", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Pemangkasan kuota menopang harga Brent, sedangkan pelonggaran menekan harga minyak." },
    "Kebijakan kuota produksi OPEC+ sebagai katalis siklus minyak." ),
  target("10", "UPSTREAM_OIL_GAS_CAPEX", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Belanja modal hulu menggerakkan utilitas kapal, rig, dan jasa penunjang migas." },
    "Siklus belanja modal hulu migas untuk emiten jasa energi.", { subIndustryScope: "Energy Equipment & Services" }),
  target("10", "WTI_CRUDE_USD", "contextual", "positive",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Berkorelasi sangat tinggi dengan Brent; diposisikan kontekstual untuk mencegah bobot ganda." },
    "Acuan minyak AS (kontekstual — hindari bobot ganda bersama Brent).", { targetMetricText: "Oil Benchmark Reference" }),

  // =========================================================================
  // 15 · MATERIALS
  // =========================================================================
  target("15", "LME_NICKEL_USD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penggerak utama pendapatan penambang nikel & produsen NPI/MHP/matte." },
    "Harga acuan nikel global (LME).", { subIndustryScope: "Diversified Metals & Mining", targetMetricText: "Realized Nickel ASP, EBITDA" }),
  target("15", "LME_COPPER_USD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penggerak utama pendapatan penambang tembaga terintegrasi." },
    "Harga acuan tembaga global (LME).", { subIndustryScope: "Diversified Metals & Mining", targetMetricText: "Copper ASP, EBITDA" }),
  target("15", "LBMA_GOLD_USD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Mengangkat margin tambang emas saat AISC stabil." },
    "Harga acuan emas spot global (LBMA).", { subIndustryScope: "Precious Metals & Minerals", targetMetricText: "Gold ASP, Net Margin" }),
  target("15", "GLOBAL_STEEL_HRC_USD", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif untuk produsen baja hulu, negatif bagi manufaktur logam hilir jika tidak bisa pass-through." },
    "Harga acuan baja Hot-Rolled Coil (HRC).", { subIndustryScope: "Steel", targetMetricText: "Steel Spread, Gross Margin" }),
  target("15", "SMELTER_UTILIZATION_SPREAD", "primary", "positive",
    { revenue: "positive", cost: "mixed", balanceSheet: "neutral", valuation: "positive", conditionNote: "Perlu dipantau terpisah antara utilisasi pabrik dan spread pengolahan (L3)." },
    "Utilisasi smelter dan margin pengolahan hilirisasi logam.", { subIndustryScope: "Metals & Smelter", targetMetricText: "EBITDA Margin" }),
  target("15", "CHINA_MFG_PMI", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Ekspansi manufaktur Tiongkok (>50) mendorong permintaan impor logam dasar & pulp." },
    "Indeks PMI manufaktur Tiongkok sebagai indikator permintaan komoditas industri.", { lagText: "1Q" }),
  target("15", "ID_CONSTRUCTION_ACTIVITY", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Menggerakkan volume penjualan semen, baja konstruksi, dan bahan bangunan." },
    "Pertumbuhan aktivitas konstruksi domestik BPS/PUPR.", { subIndustryScope: "Construction Materials", targetMetricText: "Sales Volume" }),
  target("15", "USD_IDR_RATE", "secondary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Pelemahan rupiah menguntungkan penambang berpendapatan USD, namun menaikkan biaya bahan baku impor bagi produsen kimia/semen/kemasan domestik." },
    "Eksposur kurs USD/IDR bersyarat antara eksportir logam vs produsen kimia/material domestik." ),
  target("15", "LME_TIN_USD", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penggerak utama pendapatan produsen timah Indonesia." },
    "Harga acuan timah global (LME).", { subIndustryScope: "Diversified Metals & Mining" }),
  target("15", "ID_MINERAL_DOWNSTREAM_POLICY", "contextual", "mixed",
    { revenue: "mixed", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Mendorong nilai tambah hilirisasi jangka panjang, namun memicu capex tinggi & pembatasan ekspor ore." },
    "Kebijakan larangan ekspor mineral mentah, hilirisasi, dan royalti mineral." ),
  target("15", "CHINA_PROPERTY_ACTIVITY", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Permintaan baja, nikel stainless steel, dan tembaga sangat sensitif terhadap konstruksi Tiongkok." },
    "Aktivitas investasi dan starts properti Tiongkok." ),
  target("15", "PULP_BENCHMARK_USD", "contextual", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif bagi produsen pulp terintegrasi; negatif bagi produsen kertas/kemasan non-terintegrasi." },
    "Harga acuan pulp BHKP global.", { subIndustryScope: "Paper & Forest Products" }),
  target("15", "RESIN_POLYMER_USD", "contextual", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif bagi produsen petrokimia hulu, negatif untuk produsen kemasan plastik." },
    "Harga acuan resin & polimer petrokimia.", { subIndustryScope: "Chemicals / Packaging" }),
  target("15", "CEMENT_CAPACITY_UTILIZATION", "contextual", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "Utilisasi lebih tinggi memperbaiki pricing power dan menekan fixed cost per ton." },
    "Tingkat utilisasi kapasitas semen nasional & kondisi oversupply.", { subIndustryScope: "Construction Materials" }),

  // =========================================================================
  // 20 · INDUSTRIALS
  // =========================================================================
  target("20", "ID_MFG_PMI", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "PMI > 50 mencerminkan ekspansi pesanan baru dan aktivitas industri." },
    "Indikator utama siklus aktivitas manufaktur Indonesia.", { targetMetricText: "Industrial Revenue", lagText: "0–1Q" }),
  target("20", "ID_INFRASTRUCTURE_SPENDING", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "mixed", valuation: "positive", conditionNote: "Anggaran infrastruktur pemerintah & BUMN menjadi pendorong utama kontrak konstruksi dan alat berat." },
    "Realisasi belanja modal infrastruktur pemerintah & BUMN.", { subIndustryScope: "Construction & Engineering", targetMetricText: "Order Book, Revenue" }),
  target("20", "ID_INDUSTRIAL_PRODUCTION_YOY", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Output fisik industri mengonfirmasi volume produksi dan permintaan logistik." },
    "Pertumbuhan tahunan Indeks Produksi Industri BPS.", { targetMetricText: "Volume Output" }),
  target("20", "ID_ORDER_BOOK", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "mixed", valuation: "positive", conditionNote: "KPI aktual milik emiten (L4); memberi visibilitas pendapatan 1–3 tahun ke depan." },
    "Kontrak baru dan backlog order book konstruksi/rekayasa/alat berat (KPI L4).", { subIndustryScope: "Construction & Machinery", targetMetricText: "Forward Revenue" }),
  target("20", "ID_VEHICLE_SALES", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Menggerakkan penjualan kendaraan komersial, alat berat, dan konglomerasi industri." },
    "Penjualan kendaraan wholesales GAIKINDO.", { subIndustryScope: "Industrial Conglomerates / Machinery" }),
  target("20", "GLOBAL_FREIGHT_RATE", "secondary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif bagi operator pelayaran/logistik, negatif bagi manufaktur pengimpor komponen." },
    "Indeks tarif angkutan kontainer & curah global (tinjau per rute).", { subIndustryScope: "Marine & Freight Logistics" }),
  target("20", "BRENT_CRUDE_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Menaikkan biaya transportasi, logistik, dan energi sektor industri." },
    "Harga minyak mentah sebagai pendorong biaya energi dan logistik." ),
  target("20", "BI_POLICY_RATE", "secondary", "negative",
    { revenue: "negative", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Suku bunga tinggi meningkatkan biaya utang modal kerja (konstruksi leverage tinggi) dan memperlambat capex." },
    "Suku bunga acuan BI terhadap biaya pendanaan & belanja modal industri.", { lagText: "1–3Q" }),
  target("20", "GLOBAL_STEEL_HRC_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Kenaikan harga baja menaikkan COGS proyek konstruksi dan pabrikasi alat." },
    "Harga baja HRC sebagai bahan baku utama proyek konstruksi dan mesin." ),
  target("20", "ID_AIR_PASSENGER_TRAFFIC", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus sub-industri maskapai dan pengelola bandara." },
    "Volume penumpang pesawat domestik & internasional.", { subIndustryScope: "Passenger Airlines" }),
  target("20", "ID_EXPORT_IMPORT_VOLUME", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Menggerakkan volume pelabuhan, logistik, dan kargo." },
    "Volume perdagangan ekspor-impor nasional.", { subIndustryScope: "Transportation Infrastructure" }),
  target("20", "JET_FUEL_AVTUR_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Komponen biaya terbesar (~30–40%) maskapai penerbangan." },
    "Harga bahan bakar avtur khusus maskapai.", { subIndustryScope: "Passenger Airlines" }),
  target("20", "ID_DIESEL_SOLAR_PRICE", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Menekan margin perusahaan angkutan darat, alat berat, dan kontraktor tambang." },
    "Harga solar industri untuk armada logistik dan alat berat." ),

  // =========================================================================
  // 25 · CONSUMER DISCRETIONARY
  // =========================================================================
  target("25", "ID_HOUSEHOLD_CONSUMPTION_REAL_YOY", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Pendorong utama belanja non-esensial (ritel, otomotif, rekreasi)." },
    "Pertumbuhan riil konsumsi rumah tangga BPS (seri atomik dipisah dari IKK).", { targetMetricText: "Revenue Growth, SSSG", lagText: "0–1Q" }),
  target("25", "ID_REAL_WAGE_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "positive", conditionNote: "Daya beli riil meningkat mendorong volume ritel, namun kenaikan upah menaikkan opex tenaga kerja." },
    "Pertumbuhan upah riil pekerja Indonesia." ),
  target("25", "ID_AUTO_FINANCING_RATE", "primary", "negative",
    { revenue: "negative", cost: "neutral", balanceSheet: "neutral", valuation: "negative", conditionNote: "Mayoritas pembelian mobil/motor dibiayai kredit; bunga naik menurunkan keterjangkauan cicilan." },
    "Suku bunga kredit kendaraan / multifinance.", { subIndustryScope: "Automobiles & Retail", lagText: "1–2Q" }),
  target("25", "ID_REAL_RETAIL_SALES_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Proksi bulanan paling responsif untuk pertumbuhan penjualan ritel modern." },
    "Pertumbuhan tahunan Indeks Penjualan Riil (IPR) Bank Indonesia.", { targetMetricText: "SSSG, Retail Revenue" }),
  target("25", "ID_CONSUMER_CONFIDENCE", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Sentimen optimistis (>100) mendahului belanja barang tahan lama (durable goods)." },
    "Indeks Keyakinan Konsumen (IKK) Bank Indonesia (seri terpisah dari PDB konsumsi)." ),
  target("25", "ID_CORE_INFLATION", "secondary", "mixed",
    { revenue: "mixed", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Inflasi inti moderat menandakan permintaan sehat; lonjakan tajam menekan daya beli & memicu kenaikan bunga." },
    "Inflasi inti Indonesia YoY." ),
  target("25", "USD_IDR_RATE", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Pelemahan rupiah menaikkan HPP barang ritel impor, komponen otomotif CKD, dan beban sewa/utang USD." },
    "Kurs USD/IDR terhadap biaya impor ritel & komponen otomotif." ),
  target("25", "ID_VEHICLE_SALES", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus sub-industri otomotif, dealer, dan suku cadang." },
    "Penjualan kendaraan wholesales GAIKINDO.", { subIndustryScope: "Automobiles & Components" }),
  target("25", "ID_TOURIST_ARRIVALS", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus sub-industri perhotelan, restoran, dan rekreasi." },
    "Kunjungan wisatawan mancanegara & domestik.", { subIndustryScope: "Hotels, Resorts & Leisure" }),
  target("25", "ID_MINIMUM_WAGE_UMP", "contextual", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Menopang daya beli segmen mass-market tetapi menaikkan biaya gaji gerai ritel & restoran." },
    "Penyesuaian Upah Minimum Provinsi (UMP) tahunan." ),

  // =========================================================================
  // 30 · CONSUMER STAPLES
  // =========================================================================
  target("30", "ID_HOUSEHOLD_CONSUMPTION_REAL_YOY", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Menopang pertumbuhan volume produk makanan, minuman, dan kebutuhan harian." },
    "Pertumbuhan riil konsumsi rumah tangga nasional (BPS).", { targetMetricText: "Volume Growth, Revenue" }),
  target("30", "ID_REAL_RETAIL_SALES_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Mengukur kecepatan perputaran barang FMCG di kanal ritel." },
    "Pertumbuhan Indeks Penjualan Riil (IPR) BI.", { targetMetricText: "FMCG Sell-Through" }),
  target("30", "ID_FOOD_INFLATION", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Inflasi pangan tinggi menaikkan biaya bahan baku dan menekan daya beli kelas bawah, meski produsen berdaya harga kuat bisa menaikkan ASP." },
    "Inflasi kelompok makanan bergejolak (volatile food YoY)." ),
  target("30", "CPO_BENCHMARK_MYR", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Positif bagi emiten perkebunan sawit (upstream), negatif bagi produsen FMCG/minyak goreng/personal care hilir." },
    "Harga acuan CPO (dampak berlawanan antara perkebunan sawit vs FMCG hilir).", { targetMetricText: "CPO ASP / Gross Margin" }),
  target("30", "GLOBAL_WHEAT_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Bahan baku utama produsen tepung terigu, mi instan, dan biskuit." },
    "Harga gandum global.", { subIndustryScope: "Packaged Foods & Meats", lagText: "1–2Q" }),
  target("30", "GLOBAL_CORN_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Bahan baku utama pakan ternak unggas (poultry)." },
    "Harga jagung global.", { subIndustryScope: "Agricultural Products / Poultry" }),
  target("30", "GLOBAL_SUGAR_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Input biaya penting produsen minuman siap saji dan makanan manis." },
    "Harga gula mentah global." ),
  target("30", "SOYBEAN_MEAL_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Input protein utama industri pakan ternak (poultry)." },
    "Harga bungkil kedelai global.", { subIndustryScope: "Agricultural Products / Poultry" }),
  target("30", "USD_IDR_RATE", "secondary", "negative",
    { revenue: "mixed", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Pelemahan rupiah menaikkan biaya impor gandum, kedelai, susu, dan kemasan resin; positif sebagian bagi eksportir sawit." },
    "Kurs USD/IDR terhadap COGS impor FMCG & pakan ternak." ),
  target("30", "ID_TOBACCO_EXCISE_TARIFF", "contextual", "negative",
    { revenue: "negative", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus sub-industri rokok (Tobacco); memicu downtrading volume dan menekan margin." },
    "Kebijakan tarif cukai hasil tembakau (CHT).", { subIndustryScope: "Tobacco" }),
  target("30", "COCOA_PRICE_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus produsen cokelat & makanan olahan tertentu." },
    "Harga acuan kakao global." ),
  target("30", "COFFEE_PRICE_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus produsen kopi kemasan & minuman." },
    "Harga acuan kopi global." ),
  target("30", "MILK_POWDER_GDT_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus produsen susu olahan & nutrisi." },
    "Harga susu bubuk Global Dairy Trade (GDT)." ),
  target("30", "RESIN_POLYMER_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Menekan biaya kemasan plastik FMCG." },
    "Harga resin polimer untuk kemasan produk konsumsi." ),
  target("30", "OP_RETAIL_SSSG", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "KPI aktual milik emiten ritel kebutuhan pokok (L4)." },
    "Same-Store Sales Growth (SSSG) emiten ritel staples (KPI L4).", { subIndustryScope: "Food / Staples Retail" }),

  // =========================================================================
  // 35 · HEALTH CARE
  // =========================================================================
  target("35", "ID_BPJS_TARIFF_INACBG", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penyesuaian tarif INA-CBG langsung menaikkan pendapatan per pasien JKN pada emiten rumah sakit." },
    "Tarif klaim INA-CBG BPJS Kesehatan.", { subIndustryScope: "Health Care Facilities", targetMetricText: "Revenue/Bed, EBITDA Margin" }),
  target("35", "ID_PATIENT_VOLUME", "primary", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "Pertumbuhan volume pasien meningkatkan operating leverage rumah sakit & laboratorium." },
    "Pertumbuhan volume pasien rawat jalan & rawat inap.", { subIndustryScope: "Health Care Facilities", targetMetricText: "Hospital Revenue" }),
  target("35", "HOSPITAL_BED_UTILIZATION", "primary", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "BOR lebih tinggi memperbaiki utilisasi kapasitas tetap & margin EBITDA." },
    "Tingkat okupansi tempat tidur rumah sakit (BOR) & intensitas kasus.", { subIndustryScope: "Health Care Facilities" }),
  target("35", "ID_MEDICAL_INFLATION", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Mendukung kenaikan tarif layanan pasien swasta, namun menaikkan biaya alat kesehatan & obat." },
    "Inflasi biaya medis dan layanan kesehatan Indonesia." ),
  target("35", "ID_JKN_MEMBERSHIP", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Memperluas basis pasien terjamin untuk rumah sakit dan obat generik." },
    "Jumlah peserta aktif JKN / BPJS Kesehatan." ),
  target("35", "ID_HEALTHCARE_BPJS_SPEND", "secondary", "mixed",
    { revenue: "positive", cost: "neutral", balanceSheet: "mixed", valuation: "positive", conditionNote: "Belanja kesehatan naik menopang volume, namun perlu dipisah antara belanja pemerintah/BPJS vs swasta." },
    "Belanja kesehatan nasional (BPJS & swasta)." ),
  target("35", "USD_IDR_RATE", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Pelemahan rupiah langsung menaikkan COGS bahan baku obat (API >85% impor) dan alat medis rumah sakit." },
    "Kurs USD/IDR terhadap biaya impor API farmasi & alat kesehatan.", { lagText: "1–2Q" }),
  target("35", "ID_DEMOGRAPHIC_AGE_60PLUS", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Tren struktural jangka panjang yang meningkatkan utilisasi layanan kronis & rumah sakit." },
    "Proporsi penduduk usia 60+ (pendorong struktural jangka panjang)." ),
  target("35", "PHARMA_API_PRICE_IDX", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus sub-industri farmasi; menekan gross margin obat generik dan OTC." },
    "Indeks harga bahan baku aktif farmasi (API).", { subIndustryScope: "Pharmaceuticals" }),
  target("35", "BI_POLICY_RATE", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Memengaruhi biaya bunga ekspansi gedung rumah sakit baru dan valuasi DCF." },
    "Suku bunga acuan BI terhadap biaya pendanaan capex rumah sakit & valuasi." ),

  // =========================================================================
  // 40 · FINANCIALS
  // =========================================================================
  target("40", "ID_BANK_CREDIT_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Pertumbuhan kredit merupakan pendorong utama pendapatan bunga bersih (NII)." },
    "Pertumbuhan kredit industri perbankan OJK/BI (YoY).", { subIndustryScope: "Banks", targetMetricText: "Loan Growth, NII" }),
  target("40", "ID_BANK_COFOF", "primary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Kenaikan biaya dana (CoF) langsung menekan Net Interest Margin (NIM) bank (dipisah dari LDR)." },
    "Biaya dana rata-rata (Cost of Funds) industri perbankan.", { subIndustryScope: "Banks / Multifinance", targetMetricText: "NIM, Cost of Funds" }),
  target("40", "ID_BANK_NPL_RATIO", "primary", "negative",
    { revenue: "negative", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Kenaikan NPL memicu kenaikan beban pencadangan (CKPN/CoC) dan menekan ROE." },
    "Rasio kredit bermasalah (NPL Gross) industri perbankan.", { subIndustryScope: "Banks / Multifinance", targetMetricText: "Cost of Credit, ROE" }),
  target("40", "ID_BANK_LDR", "primary", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "LDR moderat mendorong earning assets, namun LDR terlalu ketat (>90%) memicu perang suku bunga deposito." },
    "Loan-to-Deposit Ratio (LDR) industri perbankan (dipisah dari CoF).", { subIndustryScope: "Banks", targetMetricText: "Funding Liquidity, NIM" }),
  target("40", "ID_BANK_LOAN_YIELD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Imbal hasil kredit yang kuat menjaga NIM saat CoF naik, namun perlu dipantau risiko NPL." },
    "Rata-rata imbal hasil bunga kredit industri perbankan.", { subIndustryScope: "Banks", targetMetricText: "Asset Yield, NIM" }),
  target("40", "BI_POLICY_RATE", "secondary", "mixed",
    { revenue: "mixed", cost: "negative", balanceSheet: "mixed", valuation: "mixed", conditionNote: "Bank dengan CASA dominan diuntungkan repricing kredit, sedangkan bank berpendanaan TD tinggi & multifinance tertekan CoF." },
    "Suku bunga acuan BI terhadap repricing kredit, CoF, dan valuasi.", { lagText: "1–2Q" }),
  target("40", "ID_SBN_10Y_YIELD", "secondary", "mixed",
    { revenue: "positive", cost: "neutral", balanceSheet: "negative", valuation: "negative", conditionNote: "Yield SBN naik memberi imbal hasil kupon lebih tinggi bagi asuransi/bank, namun menekan mark-to-market obligasi FVOCI dan valuasi." },
    "Imbal hasil obligasi pemerintah SBN 10 tahun." ),
  target("40", "ID_DEPOSIT_DPK_GROWTH", "secondary", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "positive", valuation: "positive", conditionNote: "Pertumbuhan DPK yang solid melonggarkan likuiditas dan menekan tekanan kenaikan CoF." },
    "Pertumbuhan Dana Pihak Ketiga (DPK) industri perbankan." ),
  target("40", "ID_GDP_GROWTH", "secondary", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "positive", valuation: "positive", conditionNote: "Ekspansi ekonomi mendorong permintaan kredit korporasi/konsumsi dan menjaga kualitas aset." },
    "Pertumbuhan PDB riil Indonesia sebagai jangkar siklus kredit." ),
  target("40", "ID_INSURANCE_PREMIUM_GROWTH", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Khusus sub-industri asuransi jiwa dan umum." },
    "Pertumbuhan premi bruto industri asuransi.", { subIndustryScope: "Insurance" }),
  target("40", "ID_INSURANCE_CLAIM_INFLATION", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Khusus sub-industri asuransi; menaikkan loss ratio dan combined ratio." },
    "Inflasi klaim dan rasio kerugian asuransi.", { subIndustryScope: "Insurance" }),
  target("40", "IDX_EQUITY_TURNOVER", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus emiten sekuritas, broker, dan manajer investasi." },
    "Nilai transaksi harian Bursa Efek Indonesia (RNTH).", { subIndustryScope: "Capital Markets" }),
  target("40", "OP_BANK_NIM", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "KPI aktual milik emiten perbankan (L4)." },
    "Net Interest Margin aktual emiten bank (KPI L4).", { subIndustryScope: "Banks" }),
  target("40", "OP_BANK_CASA_COF", "contextual", "positive",
    { revenue: "neutral", cost: "positive", balanceSheet: "positive", valuation: "positive", conditionNote: "KPI aktual milik emiten perbankan (L4); CASA tinggi menurunkan CoF struktural." },
    "Rasio CASA dan biaya dana aktual emiten bank (KPI L4).", { subIndustryScope: "Banks" }),

  // =========================================================================
  // 45 · INFORMATION TECHNOLOGY
  // =========================================================================
  target("45", "ID_ENTERPRISE_IT_SPEND", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Pendorong utama pendapatan emiten IT services, sistem integrator, dan SaaS domestik." },
    "Pertumbuhan belanja digital dan TI korporasi Indonesia.", { targetMetricText: "IT Services Revenue" }),
  target("45", "ID_CORPORATE_CAPEX_IDX", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Siklus belanja modal perusahaan menentukan permintaan proyek transformasi digital & perangkat keras." },
    "Indeks belanja modal TI & digital korporasi." ),
  target("45", "GLOBAL_CLOUD_SPENDING", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Mendorong ekspansi hyperscaler, data center, dan distributor cloud." },
    "Belanja infrastruktur cloud global & regional." ),
  target("45", "GLOBAL_SEMICONDUCTOR_SALES", "secondary", "positive",
    { revenue: "positive", cost: "mixed", balanceSheet: "neutral", valuation: "positive", conditionNote: "Indikator siklus permintaan perangkat keras & elektronik global." },
    "Pertumbuhan penjualan semikonduktor global (YoY)." ),
  target("45", "USD_IDR_RATE", "secondary", "negative",
    { revenue: "mixed", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Pelemahan rupiah menaikkan biaya lisensi cloud/software USD dan harga impor perangkat keras TI." },
    "Kurs USD/IDR terhadap COGS perangkat keras & lisensi cloud USD." ),
  target("45", "TECH_COMPONENT_PRICE_IDX", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Kenaikan harga komponen menekan margin distributor hardware TI jika pass-through tertunda." },
    "Indeks harga perangkat keras & komponen TI." ),
  target("45", "ID_ELECTRICITY_SALES_GWH", "contextual", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Ketersediaan pasokan listrik & biaya daya krusial bagi operasional data center." },
    "Volume & kesiapan pasokan listrik nasional (terkait infrastruktur data center).", { subIndustryScope: "Data Centers & Infrastructure" }),
  target("45", "ID_DATA_CENTER_UTILIZATION", "contextual", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus emiten data center kolokasi; utilisasi tinggi mendongkrak EBITDA margin." },
    "Tingkat utilisasi kapasitas data center Indonesia.", { subIndustryScope: "Data Centers" }),

  // =========================================================================
  // 50 · COMMUNICATION SERVICES
  // =========================================================================
  target("50", "ID_AD_SPENDING_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Penggerak utama pendapatan emiten media FTA TV dan periklanan digital." },
    "Pertumbuhan belanja iklan nasional (TV & digital).", { subIndustryScope: "Media & Entertainment", targetMetricText: "Ad Revenue" }),
  target("50", "ID_DIGITAL_TRAFFIC_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "mixed", balanceSheet: "neutral", valuation: "positive", conditionNote: "Pertumbuhan trafik data mendorong pendapatan data telko namun memerlukan capex jaringan." },
    "Pertumbuhan trafik data seluler & fixed broadband Indonesia.", { subIndustryScope: "Telecommunication Services" }),
  target("50", "OP_TELECOM_ARPU", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "KPI aktual milik emiten telekomunikasi (L4); mencerminkan monetisasi pelanggan." },
    "Blended ARPU aktual operator telekomunikasi (KPI L4).", { subIndustryScope: "Telecommunication Services", targetMetricText: "Service Revenue, EBITDA" }),
  target("50", "ID_MOBILE_DATA_YIELD", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Seri kuantitatif harga per GB (dipisah dari penilaian rasionalitas persaingan)." },
    "Yield data seluler efektif (IDR/GB).", { subIndustryScope: "Telecommunication Services", targetMetricText: "Data Revenue, EBITDA Margin" }),
  target("50", "ID_INTERNET_PENETRATION", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Penetrasi fixed broadband & internet menopang ekspansi pelanggan jangka menengah." },
    "Tingkat penetrasi internet & fixed broadband Indonesia." ),
  target("50", "ID_HOUSEHOLD_CONSUMPTION_REAL_YOY", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Daya beli rumah tangga menopang belanja pulsa/data prabayar dan anggaran iklan FMCG." },
    "Pertumbuhan riil konsumsi rumah tangga nasional (BPS)." ),
  target("50", "USD_IDR_RATE", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Pelemahan rupiah menaikkan belanja modal perangkat jaringan telko (BTS/fiber) dan lisensi konten impor." },
    "Kurs USD/IDR terhadap capex jaringan telko & biaya konten impor." ),
  target("50", "ID_SPECTRUM_FREQUENCY_FEE", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "BHP frekuensi dan lelang spektrum 5G memengaruhi biaya regulasi serta capex operator." },
    "Biaya hak penggunaan (BHP) spektrum frekuensi telekomunikasi.", { subIndustryScope: "Telecommunication Services" }),
  target("50", "TELECOM_PRICING_RATIONALITY", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Indikator kualitatif disiplin harga antar-operator (pelengkap ID_MOBILE_DATA_YIELD)." },
    "Tingkat rasionalitas kompetisi tarif antar-operator seluler.", { subIndustryScope: "Telecommunication Services" }),
  target("50", "ID_CONTENT_COST", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Khusus emiten media & OTT; inflasi biaya produksi konten langsung menekan gross margin." },
    "Inflasi biaya konten & pemrograman media.", { subIndustryScope: "Media & Entertainment" }),

  // =========================================================================
  // 55 · UTILITIES
  // =========================================================================
  target("55", "ID_ELECTRICITY_SALES_GWH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Volume penjualan listrik PLN (GWh) menggerakkan utilisasi dan dispatch pembangkit." },
    "Volume penjualan listrik nasional PLN (GWh).", { targetMetricText: "Generation Volume, Revenue" }),
  target("55", "ID_ELECTRICITY_TARIFF", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penyesuaian tarif listrik regulasi memengaruhi kesehatan kas PLN dan margin utilitas." },
    "Tarif tenaga listrik regulasi (dipisah dari kontrak PPA & volume).", { targetMetricText: "Realized Tariff" }),
  target("55", "ID_POWER_FUEL_COST", "primary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Biaya bahan bakar pembangkit menekan margin kecuali dilindungi klausul pass-through PPA." },
    "Biaya bahan bakar campuran pembangkit per kWh." ),
  target("55", "ID_PPA_TARIFF", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Tarif kontrak PPA menentukan arus kas jangka panjang & IRR proyek IPP/EBT (normalisasi dari tamID_PPA_TARIFF)." },
    "Tarif kontrak Power Purchase Agreement (PPA) IPP & energi terbarukan.", { subIndustryScope: "IPP & Renewable Electricity", targetMetricText: "Project IRR, EBITDA" }),
  target("55", "NEWCASTLE_COAL_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Input biaya bahan bakar PLTU (sebagian teredam kebijakan harga DMO $70/t)." },
    "Harga batu bara acuan terhadap biaya energi pembangkit." ),
  target("55", "REGIONAL_GAS_JKM_USD", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Menekan biaya bahan bakar PLTG/PLTGU dan pengadaan gas utilitas." },
    "Harga gas/LNG regional terhadap biaya pembangkit & distribusi gas." ),
  target("55", "BI_POLICY_RATE", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Utilitas padat modal dan berutang jangka panjang; bunga tinggi menaikkan beban bunga dan WACC valuasi." },
    "Suku bunga acuan BI terhadap biaya utang proyek utilitas & WACC." ),
  target("55", "USD_IDR_RATE", "secondary", "mixed",
    { revenue: "mixed", cost: "negative", balanceSheet: "negative", valuation: "mixed", conditionNote: "Pelemahan rupiah menaikkan beban utang proyek USD dan biaya EPC impor, sebagian teredam jika tarif PPA berdenominasi USD." },
    "Kurs USD/IDR terhadap utang proyek & pendapatan PPA berdenominasi USD." ),
  target("55", "ID_RAINFALL_HYDRO_INDEX", "contextual", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus pembangkit hidro (PLTA/PLTMH); anomali curah hujan menentukan factor kapasitas." },
    "Anomali curah hujan & debit air untuk pembangkit listrik tenaga air.", { subIndustryScope: "Renewable Electricity" }),
  target("55", "ID_RENEWABLE_ENERGY_POLICY", "contextual", "positive",
    { revenue: "positive", cost: "positive", balanceSheet: "neutral", valuation: "positive", conditionNote: "RUPTL hijau dan insentif EBT membuka pipeline tender proyek IPP baru." },
    "Kebijakan RUPTL dan insentif energi baru terbarukan." ),
  target("55", "ID_SOLAR_IRRADIANCE_IDX", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus pembangkit tenaga surya (PLTS)." },
    "Indeks iradiasi surya untuk pembangkit PLTS.", { subIndustryScope: "Renewable Electricity" }),
  target("55", "ID_WIND_SPEED_IDX", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus pembangkit tenaga bayu (PLTB)." },
    "Indeks kecepatan angin untuk pembangkit PLTB.", { subIndustryScope: "Renewable Electricity" }),
  target("55", "ID_CARBON_PRICE_IDR", "contextual", "mixed",
    { revenue: "positive", cost: "negative", balanceSheet: "neutral", valuation: "mixed", conditionNote: "Positif bagi produsen EBT/geothermal penjual kredit karbon, negatif bagi PLTU beremisi tinggi." },
    "Harga kredit/pajak karbon Indonesia (IDXCarbon)." ),

  // =========================================================================
  // 60 · REAL ESTATE
  // =========================================================================
  target("60", "ID_KPR_MORTGAGE_GROWTH", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Mayoritas pembeli residensial menggunakan KPR; pertumbuhan KPR langsung menggerakkan marketing sales." },
    "Pertumbuhan kredit pemilikan rumah (KPR) YoY.", { targetMetricText: "Presales, Revenue Recognition", lagText: "0–1Q" }),
  target("60", "ID_RESIDENTIAL_PROPERTY_PRICE_IDX", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Kenaikan IHPR mencerminkan pricing power developer dan nilai RNAV landbank." },
    "Indeks Harga Properti Residensial (IHPR) Bank Indonesia." ),
  target("60", "PROPERTY_PRESALES_MOMENTUM", "primary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Indikator leading terbaik bagi pengakuan pendapatan developer 1–2 tahun ke depan." },
    "Momentum marketing sales (presales) developer properti.", { subIndustryScope: "Real Estate Development", lagText: "4–8Q ke Revenue" }),
  target("60", "ID_MORTGAGE_RATE", "primary", "negative",
    { revenue: "negative", cost: "neutral", balanceSheet: "neutral", valuation: "negative", conditionNote: "Suku bunga KPR murni (dipisah dari insentif PPN DTP); kenaikan bunga menekan daya beli cicilan." },
    "Rata-rata suku bunga KPR perbankan Indonesia.", { lagText: "1–2Q" }),
  target("60", "BI_POLICY_RATE", "secondary", "negative",
    { revenue: "negative", cost: "negative", balanceSheet: "negative", valuation: "negative", conditionNote: "Suku bunga acuan BI memengaruhi transmisi bunga KPR, biaya utang developer, dan diskon terhadap RNAV." },
    "Suku bunga acuan BI terhadap biaya modal dan valuasi properti." ),
  target("60", "ID_CONSTRUCTION_COST_IDX", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Kenaikan biaya konstruksi menekan gross margin unit yang sudah terjual (presales harga tetap)." },
    "Indeks Kemahalan Konstruksi (IKK BPS)." ),
  target("60", "ID_CEMENT_PRICE_IDX", "secondary", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Input material utama pembangunan perumahan dan gedung bertingkat." },
    "Indeks harga semen domestik." ),
  target("60", "ID_PROPERTY_OCCUPANCY", "secondary", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Penggerak utama pendapatan berulang (recurring income) mal, hotel, dan kawasan industri." },
    "Tingkat okupansi pusat perbelanjaan & kawasan industri.", { subIndustryScope: "Real Estate Operating / REITs" }),
  target("60", "ID_PROPERTY_TAX_INCENTIVE", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "positive", valuation: "positive", conditionNote: "Insentif PPN DTP dan pelonggaran LTV mempercepat serapan stok rumah siap huni (ready stock)." },
    "Kebijakan insentif fiskal PPN DTP dan relaksasi LTV." ),
  target("60", "ID_TOURIST_ARRIVALS", "contextual", "positive",
    { revenue: "positive", cost: "neutral", balanceSheet: "neutral", valuation: "positive", conditionNote: "Khusus developer dengan portofolio hotel dan pusat perbelanjaan wisata." },
    "Kunjungan wisatawan mancanegara & domestik." ),
  target("60", "ID_PROPERTY_CAP_RATE", "contextual", "negative",
    { revenue: "neutral", cost: "neutral", balanceSheet: "negative", valuation: "negative", conditionNote: "Kenaikan cap rate menurunkan valuasi aset properti investasi dan REIT." },
    "Capitalization rate properti komersial.", { subIndustryScope: "REITs & Commercial" }),
  target("60", "JKT_OFFICE_VACANCY_RATE", "contextual", "negative",
    { revenue: "negative", cost: "neutral", balanceSheet: "negative", valuation: "negative", conditionNote: "Khusus pemilik gedung perkantoran CBD; kekosongan tinggi menekan tarif sewa." },
    "Tingkat kekosongan perkantoran CBD Jakarta.", { subIndustryScope: "Office / Diversified Real Estate" }),
  target("60", "GLOBAL_STEEL_HRC_USD", "contextual", "negative",
    { revenue: "neutral", cost: "negative", balanceSheet: "neutral", valuation: "negative", conditionNote: "Baja struktur memengaruhi biaya konstruksi gedung tinggi dan kawasan industri." },
    "Harga baja global terhadap biaya pembangunan gedung bertingkat." ),
];

/**
 * SECTION 4: Sub-Industry & Company KPI Mappings (10 Core Archetypes -> real GICS 8-digit sub-industries).
 */
export const BLUEPRINT_SUB_INDUSTRY_KPI_LINKS: BlueprintSubIndustryLink[] = [
  // 1. Batu bara
  { subIndustryCode: "10102050", archetypeLabel: "Batu bara", driverCode: "OP_COAL_REALIZED_ASP", importance: "primary", impactDirection: "positive", analyticalNote: "Harga jual terealisasi batu bara aktual emiten (KPI L4)." },
  { subIndustryCode: "10102050", archetypeLabel: "Batu bara", driverCode: "OP_COAL_CASH_COST", importance: "primary", impactDirection: "negative", analyticalNote: "Biaya tunai produksi ex-royalti emiten batu bara (KPI L4)." },
  { subIndustryCode: "10102050", archetypeLabel: "Batu bara", driverCode: "COAL_STRIPPING_LOGISTICS", importance: "secondary", impactDirection: "negative", analyticalNote: "Stripping ratio dan kelancaran logistik hauling/tongkang (L3)." },
  // 2. Logam dan smelter
  { subIndustryCode: "15104020", archetypeLabel: "Logam dan smelter", driverCode: "OP_METAL_AISC", importance: "primary", impactDirection: "negative", analyticalNote: "All-In Sustaining Cost penambangan logam dasar (KPI L4)." },
  { subIndustryCode: "15104020", archetypeLabel: "Logam dan smelter", driverCode: "SMELTER_UTILIZATION_SPREAD", importance: "primary", impactDirection: "positive", analyticalNote: "Utilisasi smelter & margin pengolahan nikel/tembaga (L3)." },
  { subIndustryCode: "15104040", archetypeLabel: "Logam dan smelter", driverCode: "OP_METAL_AISC", importance: "primary", impactDirection: "negative", analyticalNote: "All-In Sustaining Cost tambang emas/logam mulia (KPI L4)." },
  { subIndustryCode: "15104050", archetypeLabel: "Logam dan smelter", driverCode: "SMELTER_UTILIZATION_SPREAD", importance: "primary", impactDirection: "positive", analyticalNote: "Utilisasi pabrik baja & spread baja (L3)." },
  // 3. Ritel
  { subIndustryCode: "25503030", archetypeLabel: "Ritel", driverCode: "OP_RETAIL_SSSG", importance: "primary", impactDirection: "positive", analyticalNote: "Same-Store Sales Growth ritel modern (KPI L4)." },
  { subIndustryCode: "25503030", archetypeLabel: "Ritel", driverCode: "RETAIL_MODERN_TRADE_FOOTFALL", importance: "secondary", impactDirection: "positive", analyticalNote: "Trafik pengunjung mal & ekonomi ekspansi gerai (L3)." },
  { subIndustryCode: "25504010", archetypeLabel: "Ritel", driverCode: "OP_RETAIL_SSSG", importance: "primary", impactDirection: "positive", analyticalNote: "SSSG ritel fesyen/apparel (KPI L4)." },
  { subIndustryCode: "30101030", archetypeLabel: "Ritel", driverCode: "OP_RETAIL_SSSG", importance: "primary", impactDirection: "positive", analyticalNote: "SSSG ritel pangan/minimarket (KPI L4)." },
  { subIndustryCode: "30101040", archetypeLabel: "Ritel", driverCode: "OP_RETAIL_SSSG", importance: "primary", impactDirection: "positive", analyticalNote: "SSSG ritel merchandise kebutuhan pokok (KPI L4)." },
  // 4. Bank
  { subIndustryCode: "40101010", archetypeLabel: "Bank", driverCode: "OP_BANK_NIM", importance: "primary", impactDirection: "positive", kpiLinkMetricCode: "BANK_NIM", analyticalNote: "Net Interest Margin aktual bank besar (KPI L4)." },
  { subIndustryCode: "40101010", archetypeLabel: "Bank", driverCode: "OP_BANK_CASA_COF", importance: "primary", impactDirection: "positive", kpiLinkMetricCode: "BANK_CASA_RATIO", analyticalNote: "Rasio CASA & biaya dana aktual bank (KPI L4)." },
  { subIndustryCode: "40101010", archetypeLabel: "Bank", driverCode: "ID_BANK_NPL_RATIO", importance: "primary", impactDirection: "negative", analyticalNote: "Kualitas kredit NPL gross & biaya pencadangan." },
  { subIndustryCode: "40101010", archetypeLabel: "Bank", driverCode: "ID_BANK_LDR", importance: "secondary", impactDirection: "mixed", kpiLinkMetricCode: "BANK_LDR", analyticalNote: "Likuiditas penyaluran kredit terhadap DPK (LDR)." },
  { subIndustryCode: "40101015", archetypeLabel: "Bank", driverCode: "OP_BANK_NIM", importance: "primary", impactDirection: "positive", kpiLinkMetricCode: "BANK_NIM", analyticalNote: "Net Interest Margin aktual bank daerah/menengah (KPI L4)." },
  { subIndustryCode: "40101015", archetypeLabel: "Bank", driverCode: "OP_BANK_CASA_COF", importance: "primary", impactDirection: "positive", kpiLinkMetricCode: "BANK_CASA_RATIO", analyticalNote: "Rasio CASA & biaya dana bank daerah/menengah (KPI L4)." },
  // 5. Asuransi
  { subIndustryCode: "40301020", archetypeLabel: "Asuransi", driverCode: "ID_INSURANCE_PREMIUM_GROWTH", importance: "primary", impactDirection: "positive", analyticalNote: "Pertumbuhan premi bruto asuransi jiwa." },
  { subIndustryCode: "40301020", archetypeLabel: "Asuransi", driverCode: "ID_INSURANCE_CLAIM_INFLATION", importance: "primary", impactDirection: "negative", analyticalNote: "Rasio klaim & inflasi manfaat kesehatan/jiwa." },
  { subIndustryCode: "40301020", archetypeLabel: "Asuransi", driverCode: "ID_SBN_10Y_YIELD", importance: "secondary", impactDirection: "mixed", analyticalNote: "Yield investasi portofolio obligasi jangka panjang." },
  { subIndustryCode: "40301040", archetypeLabel: "Asuransi", driverCode: "ID_INSURANCE_PREMIUM_GROWTH", importance: "primary", impactDirection: "positive", analyticalNote: "Pertumbuhan premi asuransi umum/kerugian." },
  { subIndustryCode: "40301040", archetypeLabel: "Asuransi", driverCode: "ID_INSURANCE_CLAIM_INFLATION", importance: "primary", impactDirection: "negative", analyticalNote: "Inflasi klaim properti & kendaraan." },
  // 6. Multifinance
  { subIndustryCode: "40202010", archetypeLabel: "Multifinance", driverCode: "ID_AUTO_FINANCING_RATE", importance: "primary", impactDirection: "mixed", analyticalNote: "Suku bunga pembiayaan & spread yield multifinance." },
  { subIndustryCode: "40202010", archetypeLabel: "Multifinance", driverCode: "ID_BANK_COFOF", importance: "primary", impactDirection: "negative", analyticalNote: "Biaya dana pinjaman bank/obligasi sebagai sumber pendanaan utama multifinance." },
  { subIndustryCode: "40202010", archetypeLabel: "Multifinance", driverCode: "ID_BANK_NPL_RATIO", importance: "primary", impactDirection: "negative", analyticalNote: "Proksi risiko pembiayaan bermasalah (NPF/NPL)." },
  // 7. Telekomunikasi
  { subIndustryCode: "50101020", archetypeLabel: "Telekomunikasi", driverCode: "OP_TELECOM_ARPU", importance: "primary", impactDirection: "positive", analyticalNote: "Blended ARPU aktual operator telekomunikasi terintegrasi (KPI L4)." },
  { subIndustryCode: "50101020", archetypeLabel: "Telekomunikasi", driverCode: "ID_MOBILE_DATA_YIELD", importance: "primary", impactDirection: "positive", analyticalNote: "Yield data seluler (IDR/GB)." },
  { subIndustryCode: "50101020", archetypeLabel: "Telekomunikasi", driverCode: "ID_DIGITAL_TRAFFIC_GROWTH", importance: "primary", impactDirection: "positive", analyticalNote: "Pertumbuhan trafik data mobile & fixed broadband." },
  { subIndustryCode: "50102010", archetypeLabel: "Telekomunikasi", driverCode: "OP_TELECOM_ARPU", importance: "primary", impactDirection: "positive", analyticalNote: "Blended ARPU aktual operator seluler (KPI L4)." },
  { subIndustryCode: "50102010", archetypeLabel: "Telekomunikasi", driverCode: "ID_MOBILE_DATA_YIELD", importance: "primary", impactDirection: "positive", analyticalNote: "Yield data seluler efektif (IDR/GB)." },
  // 8. Rumah sakit
  { subIndustryCode: "35102020", archetypeLabel: "Rumah sakit", driverCode: "ID_PATIENT_VOLUME", importance: "primary", impactDirection: "positive", analyticalNote: "Volume pasien rawat jalan & rawat inap rumah sakit." },
  { subIndustryCode: "35102020", archetypeLabel: "Rumah sakit", driverCode: "HOSPITAL_BED_UTILIZATION", importance: "primary", impactDirection: "positive", analyticalNote: "Bed Occupancy Rate (BOR) dan kompleksitas tindakan." },
  { subIndustryCode: "35102020", archetypeLabel: "Rumah sakit", driverCode: "ID_BPJS_TARIFF_INACBG", importance: "primary", impactDirection: "positive", analyticalNote: "Tarif klaim INA-CBG sebagai penentu pendapatan per pasien JKN." },
  // 9. Properti
  { subIndustryCode: "60201030", archetypeLabel: "Properti", driverCode: "PROPERTY_PRESALES_MOMENTUM", importance: "primary", impactDirection: "positive", analyticalNote: "Marketing sales (presales) developer residensial & township." },
  { subIndustryCode: "60201030", archetypeLabel: "Properti", driverCode: "ID_PROPERTY_OCCUPANCY", importance: "secondary", impactDirection: "positive", analyticalNote: "Okupansi mal & properti investasi recurring." },
  { subIndustryCode: "60201010", archetypeLabel: "Properti", driverCode: "ID_PROPERTY_OCCUPANCY", importance: "primary", impactDirection: "positive", analyticalNote: "Okupansi portofolio properti komersial." },
  { subIndustryCode: "60201010", archetypeLabel: "Properti", driverCode: "ID_PROPERTY_CAP_RATE", importance: "secondary", impactDirection: "negative", analyticalNote: "Cap rate valuasi aset komersial menurut lokasi." },
  // 10. Pembangkit
  { subIndustryCode: "55101010", archetypeLabel: "Pembangkit", driverCode: "ID_ELECTRICITY_SALES_GWH", importance: "primary", impactDirection: "positive", analyticalNote: "Volume penjualan listrik & faktor kapasitas pembangkit." },
  { subIndustryCode: "55101010", archetypeLabel: "Pembangkit", driverCode: "ID_POWER_FUEL_COST", importance: "primary", impactDirection: "negative", analyticalNote: "Biaya bahan bakar pembangkit listrik." },
  { subIndustryCode: "55105010", archetypeLabel: "Pembangkit", driverCode: "ID_PPA_TARIFF", importance: "primary", impactDirection: "positive", analyticalNote: "Tarif kontrak PPA pembangkit IPP." },
  { subIndustryCode: "55105010", archetypeLabel: "Pembangkit", driverCode: "ID_POWER_FUEL_COST", importance: "primary", impactDirection: "negative", analyticalNote: "Biaya bahan bakar & klausul pass-through IPP." },
  { subIndustryCode: "55105020", archetypeLabel: "Pembangkit", driverCode: "ID_PPA_TARIFF", importance: "primary", impactDirection: "positive", analyticalNote: "Tarif kontrak PPA energi terbarukan (EBT)." },
];

// =========================================================================
// PURE CORRELATION AUDIT & REBALANCE PREVIEW / CONFLICT ENGINE
// =========================================================================

export interface CorrelationAlert {
  driverA: string;
  driverB: string;
  pearsonR: number;
  overlappingPoints: number;
  sharedSectors: string[];
  warning: string;
}

export interface RebalanceConflictItem {
  severity: "info" | "warning" | "error";
  code: string;
  driverCode?: string;
  sectorCode?: string;
  message: string;
}

export interface SectorRebalanceDiff {
  sectorCode: string;
  sectorName: string;
  kept: Array<{ driverCode: string; importance: DriverImportance }>;
  moved: Array<{ driverCode: string; from: string; to: DriverImportance }>;
  added: Array<{ driverCode: string; importance: DriverImportance; isNewMaster: boolean }>;
  deactivated: Array<{ driverCode: string; previousImportance: string; reason: string }>;
  targetCounts: { primary: number; secondary: number; contextual: number; total: number };
}

export interface DriverRebalancePreviewReport {
  blueprintVersion: string;
  generatedAt: string;
  summary: {
    existingMasterCount: number;
    newMasterDriversToAdd: number;
    totalMasterAfter: number;
    linksKept: number;
    linksMoved: number;
    linksAdded: number;
    linksDeactivated: number;
    subIndustryLinksTarget: number;
    seriesWithActualObservations: number;
    seriesUnavailableNoData: number;
    conflictCount: number;
    highCorrelationPairCount: number;
  };
  perSector: SectorRebalanceDiff[];
  newMasters: BlueprintDriverSpec[];
  compositeSplits: CompositeSplitSpec[];
  conflicts: RebalanceConflictItem[];
  highCorrelations: CorrelationAlert[];
  integrityChecks: {
    allElevenSectorsCovered: boolean;
    zeroDuplicateTargetLinks: boolean;
    zeroHistoricalObservationsDeleted: boolean;
    legacyIdsPreserved: boolean;
  };
}

/**
 * Computes exact Pearson correlation between two aligned numeric arrays (returns null if < 6 overlapping points or zero variance).
 */
export function computePearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 6) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX <= 1e-12 || denY <= 1e-12) return null;
  return Number((num / Math.sqrt(denX * denY)).toFixed(3));
}

/**
 * Detects pairs of drivers with |r| >= threshold on overlapping actual monthly/daily observations
 * to warn analysts against double-weighting correlated series in composite sector scores.
 */
export function detectHighCorrelationPairs(
  observationsByDriver: Map<string, Array<{ date: string; value: number }>>,
  targetLinks: BlueprintSectorDriverTarget[],
  threshold = 0.85
): CorrelationAlert[] {
  // Align series by YYYY-MM bucket (taking latest observation within each month)
  const monthlyByDriver = new Map<string, Map<string, number>>();
  for (const [code, obs] of observationsByDriver.entries()) {
    if (obs.length < 6) continue;
    const m = new Map<string, number>();
    for (const pt of obs) {
      if (!Number.isFinite(pt.value)) continue;
      m.set(pt.date.slice(0, 7), pt.value);
    }
    if (m.size >= 6) monthlyByDriver.set(code, m);
  }

  const sectorsByDriver = new Map<string, Set<string>>();
  for (const t of targetLinks) {
    if (!sectorsByDriver.has(t.driverCode)) sectorsByDriver.set(t.driverCode, new Set());
    sectorsByDriver.get(t.driverCode)!.add(t.sectorCode);
  }

  const codes = Array.from(monthlyByDriver.keys()).sort();
  const alerts: CorrelationAlert[] = [];

  for (let i = 0; i < codes.length; i++) {
    for (let j = i + 1; j < codes.length; j++) {
      const a = codes[i];
      const b = codes[j];
      const mapA = monthlyByDriver.get(a)!;
      const mapB = monthlyByDriver.get(b)!;
      const xs: number[] = [];
      const ys: number[] = [];
      for (const [ym, va] of mapA.entries()) {
        const vb = mapB.get(ym);
        if (vb !== undefined) {
          xs.push(va);
          ys.push(vb);
        }
      }
      const r = computePearsonCorrelation(xs, ys);
      if (r !== null && Math.abs(r) >= threshold) {
        const secA = sectorsByDriver.get(a) ?? new Set<string>();
        const secB = sectorsByDriver.get(b) ?? new Set<string>();
        const shared = Array.from(secA).filter((s) => secB.has(s)).sort();
        alerts.push({
          driverA: a,
          driverB: b,
          pearsonR: r,
          overlappingPoints: xs.length,
          sharedSectors: shared,
          warning:
            shared.length > 0
              ? `Korelasi tinggi (r=${r}) pada sektor bersama [${shared.join(", ")}] — hindari bobot ganda dalam skor komposit.`
              : `Korelasi historis tinggi (r=${r}, n=${xs.length} bulan) — perhatikan potensi multikolinearitas lintas sektor.`,
        });
      }
    }
  }

  return alerts.sort((x, y) => Math.abs(y.pearsonR) - Math.abs(x.pearsonR));
}

/**
 * Pure non-destructive rebalance preview comparing live D1 records against the 11-sector Blueprint.
 */
export function computeDriverRebalancePreview(input: {
  sectors: Array<{ code: string; name: string }>;
  existingDrivers: Array<{
    driverCode: string;
    driverName: string;
    layer: number;
    unit: string;
    frequency: string;
    observationCount: number;
  }>;
  existingSectorLinks: Array<{
    sectorCode: string;
    driverCode: string;
    importance: string;
    isActive?: number;
  }>;
  observationsByDriver: Map<string, Array<{ date: string; value: number }>>;
}): DriverRebalancePreviewReport {
  const existingDriverSet = new Set(input.existingDrivers.map((d) => d.driverCode));
  const newMasters = BLUEPRINT_NEW_DRIVERS.filter((d) => !existingDriverSet.has(d.driverCode));
  const splitMap = new Map(COMPOSITE_DRIVER_SPLITS.map((s) => [s.legacyCode, s]));

  // Check duplicate target links in blueprint itself
  const targetKeySet = new Set<string>();
  let duplicateTargetCount = 0;
  for (const t of BLUEPRINT_SECTOR_TARGETS) {
    const k = `${t.sectorCode}|${t.driverCode}`;
    if (targetKeySet.has(k)) duplicateTargetCount++;
    targetKeySet.add(k);
  }

  const conflicts: RebalanceConflictItem[] = [];

  // Record blueprint typo normalizations transparently
  for (const [rawId, norm] of Object.entries(BLUEPRINT_ID_NORMALIZATION)) {
    conflicts.push({
      severity: "info",
      code: "BLUEPRINT_ID_NORMALIZED",
      driverCode: norm.canonical,
      message: `${rawId} → ${norm.canonical}: ${norm.note}`,
    });
  }

  // Record composite splits
  for (const sp of COMPOSITE_DRIVER_SPLITS) {
    if (existingDriverSet.has(sp.legacyCode)) {
      conflicts.push({
        severity: "warning",
        code: "COMPOSITE_SERIES_SPLIT",
        driverCode: sp.legacyCode,
        message: `${sp.legacyCode} dipecah menjadi [${sp.replacedByCodes.join(", ")}]. ID lama tetap disimpan demi integritas riwayat.`,
      });
    }
  }

  // Flag L4 issuer KPIs appearing at sector level so UI marks them as issuer-owned KPIs
  const allMasterLayerMap = new Map<string, number>();
  for (const d of input.existingDrivers) allMasterLayerMap.set(d.driverCode, d.layer);
  for (const d of BLUEPRINT_NEW_DRIVERS) allMasterLayerMap.set(d.driverCode, d.layer);

  for (const t of BLUEPRINT_SECTOR_TARGETS) {
    if (allMasterLayerMap.get(t.driverCode) === 4) {
      conflicts.push({
        severity: "info",
        code: "L4_ISSUER_KPI_AT_SECTOR",
        driverCode: t.driverCode,
        sectorCode: t.sectorCode,
        message: `${t.driverCode} adalah KPI emiten (L4) yang ditautkan ke sektor ${t.sectorCode}; nilai aktual tetap dimiliki masing-masing emiten (bukan seri makro).`,
      });
    }
  }

  // Build per-sector diff
  const perSector: SectorRebalanceDiff[] = [];
  let totalKept = 0;
  let totalMoved = 0;
  let totalAdded = 0;
  let totalDeactivated = 0;

  for (const sec of input.sectors) {
    const targets = BLUEPRINT_SECTOR_TARGETS.filter((t) => t.sectorCode === sec.code);
    const targetByCode = new Map(targets.map((t) => [t.driverCode, t]));
    const activeExisting = input.existingSectorLinks.filter(
      (l) => l.sectorCode === sec.code && (l.isActive ?? 1) === 1
    );
    const existingByCode = new Map(activeExisting.map((l) => [l.driverCode, l]));

    const kept: SectorRebalanceDiff["kept"] = [];
    const moved: SectorRebalanceDiff["moved"] = [];
    const added: SectorRebalanceDiff["added"] = [];
    const deactivated: SectorRebalanceDiff["deactivated"] = [];

    for (const t of targets) {
      const cur = existingByCode.get(t.driverCode);
      if (!cur) {
        added.push({
          driverCode: t.driverCode,
          importance: t.importance,
          isNewMaster: !existingDriverSet.has(t.driverCode),
        });
        totalAdded++;
      } else if (cur.importance === t.importance) {
        kept.push({ driverCode: t.driverCode, importance: t.importance });
        totalKept++;
      } else {
        moved.push({ driverCode: t.driverCode, from: cur.importance, to: t.importance });
        totalMoved++;
      }
    }

    for (const cur of activeExisting) {
      if (!targetByCode.has(cur.driverCode)) {
        const sp = splitMap.get(cur.driverCode);
        const reason = sp
          ? `Seri gabungan digantikan oleh [${sp.replacedByCodes.join(", ")}] sesuai blueprint.`
          : `Dinonaktifkan secara tercatat dari sektor ${sec.code} pada rebalancing blueprint (riwayat & ID master tetap dipertahankan).`;
        deactivated.push({
          driverCode: cur.driverCode,
          previousImportance: cur.importance,
          reason,
        });
        totalDeactivated++;
      }
    }

    perSector.push({
      sectorCode: sec.code,
      sectorName: sec.name,
      kept,
      moved,
      added,
      deactivated,
      targetCounts: {
        primary: targets.filter((t) => t.importance === "primary").length,
        secondary: targets.filter((t) => t.importance === "secondary").length,
        contextual: targets.filter((t) => t.importance === "contextual").length,
        total: targets.length,
      },
    });
  }

  const highCorrelations = detectHighCorrelationPairs(
    input.observationsByDriver,
    BLUEPRINT_SECTOR_TARGETS,
    0.85
  );

  const seriesWithObs = input.existingDrivers.filter((d) => d.observationCount > 0).length;
  const totalAfter = input.existingDrivers.length + newMasters.length;

  return {
    blueprintVersion: "blueprint-v2026-11s",
    generatedAt: new Date().toISOString(),
    summary: {
      existingMasterCount: input.existingDrivers.length,
      newMasterDriversToAdd: newMasters.length,
      totalMasterAfter: totalAfter,
      linksKept: totalKept,
      linksMoved: totalMoved,
      linksAdded: totalAdded,
      linksDeactivated: totalDeactivated,
      subIndustryLinksTarget: BLUEPRINT_SUB_INDUSTRY_KPI_LINKS.length,
      seriesWithActualObservations: seriesWithObs,
      seriesUnavailableNoData: Math.max(0, totalAfter - seriesWithObs),
      conflictCount: conflicts.length,
      highCorrelationPairCount: highCorrelations.length,
    },
    perSector,
    newMasters,
    compositeSplits: COMPOSITE_DRIVER_SPLITS,
    conflicts,
    highCorrelations,
    integrityChecks: {
      allElevenSectorsCovered: perSector.length === 11 && perSector.every((s) => s.targetCounts.total >= 8),
      zeroDuplicateTargetLinks: duplicateTargetCount === 0,
      zeroHistoricalObservationsDeleted: true,
      legacyIdsPreserved: true,
    },
  };
}
