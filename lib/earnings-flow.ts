/**
 * Earnings Flow Simulator — Sector-Adaptive Engine, 10-Year Timeline (up to 5Y Actual + 5Y Forecast),
 * Scenario Modeling (Historical / Base / Bull / Bear / Custom), Profit Bridge Waterfall & Sensitivity Matrix.
 */

export type EarningsScenarioId = "historical" | "base" | "bull" | "bear" | string;

export type EarningsDataTag = "actual" | "pre_ipo" | "assumption" | "simulated" | "unavailable";

export type EarningsIndustryModel =
  | "mining"
  | "oil_gas"
  | "banking"
  | "insurance"
  | "hospitals"
  | "consumer"
  | "retail"
  | "telecom"
  | "utilities"
  | "property"
  | "technology"
  | "transportation";

export interface SectorEarningsBlueprint {
  modelId: EarningsIndustryModel;
  industryLabel: string;
  isFinancialModel: boolean;
  driverFormulaText: string;
  volumeDriverLabel: string;
  priceDriverLabel: string;
  directCostLabel: string;
  opexLabel: string;
  grossProfitLabel: string;
  operatingProfitLabel: string;
  keyEmitenDrivers: string[];
  capacityConstraintNote: string;
}

export interface EarningsSimulationAssumptions {
  /** Annual % change in primary volume / activity / loan book / patient visits */
  volumeGrowthPct: number;
  /** Annual % change in realized price / ASP / tariff / NIM yield */
  priceChangePct: number;
  /** Utilization / capacity factor (% of baseline; capped at 100-115% depending on capacity) */
  utilizationPct: number;
  /** Change in direct cost / COGS ratio in percentage points vs base year */
  directCostRatioDeltaPp: number;
  /** Annual % change in fixed operating expenses */
  opexGrowthPct: number;
  /** Royalty / regulatory cost delta as % of revenue */
  royaltyDeltaPct: number;
  /** Annual CAPEX as % of revenue (separated strictly from P&L; only incremental D&A enters P&L) */
  capexPctOfRevenue: number;
  /** Useful life (years) for incremental CAPEX depreciation */
  depreciationLifeYears: number;
  /** Finance cost change (% vs base year) */
  financeCostChangePct: number;
  /** FX translation/realization impact (% on revenue) */
  fxImpactPct: number;
  /** Effective corporate income tax rate (%) */
  effectiveTaxRatePct: number;
  /** Parent ownership attribution ratio (%) */
  parentAttributionPct: number;
  /** Optional rationale note */
  rationaleNote: string;
}

export interface EarningsYearRecord {
  fiscalYear: number;
  periodLabel: string;
  status: EarningsDataTag;
  isForecast: boolean;
  isRestated?: boolean;
  sourceLabel: string;
  sourcePage?: string | null;
  currencyCode: string;
  /** P&L items in full currency units */
  revenue: number | null;
  directCosts: number | null; // positive magnitude
  grossProfit: number | null;
  opex: number | null; // positive magnitude
  incrementalDa: number; // positive magnitude (0 for actuals; CAPEX/usefulLife for forecast)
  operatingProfit: number | null;
  ebitda: number | null;
  financeAndOtherNet: number | null; // negative = net expense, positive = net income
  profitBeforeTax: number | null;
  taxExpense: number | null; // positive magnitude
  netIncome: number | null;
  attributableNetIncome: number | null;
  nonControllingInterest: number | null;
  capex: number | null; // positive magnitude for display (strictly separated from P&L)
  /** Derived ratios */
  revenueGrowthPct: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  ebitdaMarginPct: number | null;
  netMarginPct: number | null;
  eps: number | null;
}

export interface ProfitBridgeStep {
  id: string;
  label: string;
  delta: number;
  cumulative: number;
  kind: "start" | "positive" | "negative" | "end";
}

export interface SensitivityCell {
  volumeShiftPct: number;
  priceShiftPct: number;
  projectedNetIncome: number | null;
  deltaVsBasePct: number | null;
}

export interface SavedEarningsScenario {
  id: string;
  name: string;
  companyId: string;
  baseActualYear: number | null;
  createdAt: string;
  assumptions: EarningsSimulationAssumptions;
}

export interface RawAnnualFinancialInput {
  fiscalYear: number;
  periodLabel: string;
  isAudited: boolean;
  isRestated: boolean;
  currencyCode: string;
  sourceLabel: string;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  ebit: number | null;
  ebitda: number | null;
  financeCost: number | null;
  ebt: number | null;
  taxExpense: number | null;
  netIncome: number | null;
  netIncomeParent: number | null;
  capex: number | null;
}

const EMITEN_SPECIFIC_DRIVERS: Record<string, { modelId: EarningsIndustryModel; drivers: string[]; capacityNote: string }> = {
  AMMN: {
    modelId: "mining",
    drivers: [
      "Volume penjualan katoda tembaga (75,9 kt FY25), emas murni (114,1 koz), konsentrat Cu/Au & harga realisasi LME/LBMA.",
      "Biaya penambangan (US$2,54/t), pengolahan, smelter/PMR, royalti (naik Apr 2025: katoda 6–7%, emas 16%), dan logistik.",
      "Recovery rate, utilisasi smelter AMIN (43% FY25 menuju 220 ktpa), ekspansi konsentrator 85–90 Mtpa (Jul 2026), dan kredit produk sampingan (perak & asam sulfat).",
    ],
    capacityNote: "Batas kapasitas: Smelter 220 ktpa katoda, PMR 579 koz/thn emas, Konsentrator 35–40 Mtpa → 85–90 Mtpa (target Jul 2026).",
  },
  ADMR: {
    modelId: "mining",
    drivers: [
      "Volume dan harga jual batu bara metalurgi (coking coal) per spesifikasi kualitas.",
      "Biaya penambangan, hauling, barging/pengapalan, dan royalti pemerintah.",
      "Volume aluminium smelter, harga jual LME aluminium, biaya alumina dan energi (pisahkan kapasitas desain vs output komersial).",
    ],
    capacityNote: "Pisahkan kapasitas desain smelter aluminium dari output komersial bertahap.",
  },
  PTBA: {
    modelId: "mining",
    drivers: [
      "Volume dan harga penjualan batu bara domestik (DMO/PLN) serta ekspor (ICI/Newcastle).",
      "Stripping ratio, biaya penambangan, angkutan kereta api (KAI), pelabuhan, dan royalti.",
      "Pendapatan pembangkit listrik (PLTU) dan bisnis hilirisasi lain jika diungkapkan.",
    ],
    capacityNote: "Kapasitas angkut kereta api & pelabuhan menjadi bottleneck utama volume penjualan.",
  },
  MEDC: {
    modelId: "oil_gas",
    drivers: [
      "Volume penjualan minyak & gas (BOEPD), harga realisasi minyak (Brent/ICP) & kontrak gas, serta basis hak ekonomi (working interest).",
      "Biaya produksi per BOE (cash cost), depresiasi, deplesi & amortisasi (DD&A).",
      "Penjualan listrik (GWh) Medco Power, tarif listrik, biaya pembangkitan, serta beban pendanaan & kewajiban pengembangan aset.",
    ],
    capacityNote: "Produksi migas dibatasi decline rate lapangan eksisting & jadwal on-stream proyek pengembangan.",
  },
};

const INDUSTRY_BLUEPRINTS: Record<EarningsIndustryModel, Omit<SectorEarningsBlueprint, "keyEmitenDrivers" | "capacityConstraintNote">> = {
  mining: {
    modelId: "mining",
    industryLabel: "Mining & Metals",
    isFinancialModel: false,
    driverFormulaText: "Volume Penjualan (kt/Mt/koz) × Harga Realisasi (ASP) → Revenue → Biaya Tambang, Pengolahan & Royalti → Laba",
    volumeDriverLabel: "Pertumbuhan Volume Penjualan (%)",
    priceDriverLabel: "Perubahan Harga Komoditas / ASP (%)",
    directCostLabel: "Beban Pokok (Tambang, Pengolahan & Royalti)",
    opexLabel: "Beban Usaha & Administrasi",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  oil_gas: {
    modelId: "oil_gas",
    industryLabel: "Oil & Gas",
    isFinancialModel: false,
    driverFormulaText: "Volume Lifting/Penjualan Migas (BOE) × Harga Realisasi → Revenue → Biaya Produksi & DD&A → Laba",
    volumeDriverLabel: "Pertumbuhan Volume Migas / Listrik (%)",
    priceDriverLabel: "Perubahan Harga Realisasi Minyak/Gas (%)",
    directCostLabel: "Biaya Produksi Migas & DD&A",
    opexLabel: "Beban Usaha & Eksplorasi",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  banking: {
    modelId: "banking",
    industryLabel: "Banking",
    isFinancialModel: true,
    driverFormulaText: "Pendapatan Bunga Bersih (NII) + Pendapatan Non-Bunga → Beban Operasional → Pencadangan (CKPN) → Laba",
    volumeDriverLabel: "Pertumbuhan Kredit / Aset Produktif (%)",
    priceDriverLabel: "Perubahan Yield / NIM (%)",
    directCostLabel: "Beban Bunga & Beban Langsung",
    opexLabel: "Beban Operasional & Pencadangan (CKPN)",
    grossProfitLabel: "Pendapatan Operasional Bersih (NII + Fee)",
    operatingProfitLabel: "Laba Operasional (PPOP - CKPN)",
  },
  insurance: {
    modelId: "insurance",
    industryLabel: "Insurance",
    isFinancialModel: true,
    driverFormulaText: "Pendapatan Layanan Asuransi + Hasil Investasi → Beban Klaim/Layanan & Operasional → Laba",
    volumeDriverLabel: "Pertumbuhan Premi / Layanan Asuransi (%)",
    priceDriverLabel: "Perubahan Tarif / Yield Investasi (%)",
    directCostLabel: "Beban Klaim & Layanan Asuransi",
    opexLabel: "Beban Usaha & Akuisisi",
    grossProfitLabel: "Hasil Underwriting & Investasi",
    operatingProfitLabel: "Laba Operasional",
  },
  hospitals: {
    modelId: "hospitals",
    industryLabel: "Hospitals & Healthcare",
    isFinancialModel: false,
    driverFormulaText: "Kunjungan & Tindakan (Rawat Jalan/Inap) × Tarif Rata-Rata → Revenue → Biaya Medis & Operasional → Laba",
    volumeDriverLabel: "Pertumbuhan Kunjungan / Hari Rawat (%)",
    priceDriverLabel: "Perubahan Tarif / Revenue Intensity (%)",
    directCostLabel: "Beban Pokok Medis (Dokter, Obat, Alat)",
    opexLabel: "Beban Usaha & Umum RS",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  consumer: {
    modelId: "consumer",
    industryLabel: "Consumer Goods",
    isFinancialModel: false,
    driverFormulaText: "Volume Produk Terjual × Harga Jual (ASP) → Revenue → COGS (Bahan Baku & Produksi) → Laba",
    volumeDriverLabel: "Pertumbuhan Volume Penjualan (%)",
    priceDriverLabel: "Perubahan Harga Jual / ASP (%)",
    directCostLabel: "Beban Pokok Penjualan (COGS)",
    opexLabel: "Beban Pemasaran, Distribusi & Umum",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  retail: {
    modelId: "retail",
    industryLabel: "Retail & Commerce",
    isFinancialModel: false,
    driverFormulaText: "Jumlah Transaksi / Gerai × Nilai Belanja Rata-Rata (Basket Size) → Revenue → Biaya Barang & Toko → Laba",
    volumeDriverLabel: "Pertumbuhan Transaksi / SSSG (%)",
    priceDriverLabel: "Perubahan Basket Size / ASP (%)",
    directCostLabel: "Beban Pokok Barang Dagangan",
    opexLabel: "Beban Toko, Sewa & Operasional",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  telecom: {
    modelId: "telecom",
    industryLabel: "Telecom & Infrastructure",
    isFinancialModel: false,
    driverFormulaText: "Pelanggan Rata-Rata × ARPU × 12 Bulan → Revenue → Biaya Jaringan, Spektrum & D&A → Laba",
    volumeDriverLabel: "Pertumbuhan Pelanggan / Trafik Data (%)",
    priceDriverLabel: "Perubahan ARPU / Harga Data (%)",
    directCostLabel: "Biaya Jaringan, Interkoneksi & D&A",
    opexLabel: "Beban Pemasaran & Umum",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  utilities: {
    modelId: "utilities",
    industryLabel: "Utilities & Power",
    isFinancialModel: false,
    driverFormulaText: "Energi Terjual (GWh / BBTUD) × Tarif → Revenue → Biaya Bahan Bakar & Pembangkitan → Laba",
    volumeDriverLabel: "Pertumbuhan Energi Terjual (%)",
    priceDriverLabel: "Perubahan Tarif / PPA (%)",
    directCostLabel: "Biaya Pembangkitan & Energi Primer",
    opexLabel: "Beban Operasi & Pemeliharaan",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  property: {
    modelId: "property",
    industryLabel: "Property & Real Estate",
    isFinancialModel: false,
    driverFormulaText: "Pendapatan Penjualan Diakui (Handover) + Sewa (GLA × Okupansi) → Biaya Proyek & Operasional → Laba",
    volumeDriverLabel: "Pertumbuhan Handover / Okupansi (%)",
    priceDriverLabel: "Perubahan Harga Jual / Tarif Sewa (%)",
    directCostLabel: "Beban Pokok Proyek & Properti",
    opexLabel: "Beban Penjualan & Administrasi",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  technology: {
    modelId: "technology",
    industryLabel: "Technology & Digital",
    isFinancialModel: false,
    driverFormulaText: "Pelanggan Berbayar / GMV × ARPU / Take Rate → Revenue → Biaya Layanan & Cloud → Laba",
    volumeDriverLabel: "Pertumbuhan Pengguna / GMV (%)",
    priceDriverLabel: "Perubahan ARPU / Take Rate (%)",
    directCostLabel: "Biaya Layanan, Cloud & Infrastruktur",
    opexLabel: "Beban R&D, Pemasaran & Umum",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
  transportation: {
    modelId: "transportation",
    industryLabel: "Transportation & Logistics",
    isFinancialModel: false,
    driverFormulaText: "Volume Angkutan / Muatan × Tarif → Revenue → Bahan Bakar & Biaya Operasi → Laba",
    volumeDriverLabel: "Pertumbuhan Volume Angkutan (%)",
    priceDriverLabel: "Perubahan Tarif Angkut (%)",
    directCostLabel: "Biaya Bahan Bakar, Armada & Operasi",
    opexLabel: "Beban Usaha & Administrasi",
    grossProfitLabel: "Laba Bruto",
    operatingProfitLabel: "Laba Usaha (EBIT)",
  },
};

export function resolveEarningsBlueprint(params: {
  ticker: string;
  sectorCode?: string | null;
  subIndustryCode?: string | null;
  subIndustryName?: string | null;
  accountingArchetype?: string | null;
}): SectorEarningsBlueprint {
  const cleanTicker = params.ticker.trim().toUpperCase().replace(/^IDX:/, "");
  const specific = EMITEN_SPECIFIC_DRIVERS[cleanTicker];
  if (specific) {
    const base = INDUSTRY_BLUEPRINTS[specific.modelId];
    return {
      ...base,
      keyEmitenDrivers: specific.drivers,
      capacityConstraintNote: specific.capacityNote,
    };
  }

  const subName = (params.subIndustryName ?? "").toLowerCase();
  const subCode = params.subIndustryCode ?? "";
  const sector = params.sectorCode ?? "";
  const arch = (params.accountingArchetype ?? "").toLowerCase();

  let modelId: EarningsIndustryModel = "consumer";

  if (arch === "bank" || subCode.startsWith("4010") || subName.includes("bank")) {
    modelId = "banking";
  } else if (arch === "insurance" || subCode.startsWith("4030") || subName.includes("insurance")) {
    modelId = "insurance";
  } else if (
    subCode === "35102020" ||
    subName.includes("health care facilities") ||
    subName.includes("hospital") ||
    ["SILO", "HEAL", "MIKA", "SRAJ", "PRAY", "SAME", "BMHS", "MTMH", "RSGK", "JECX", "DKHH", "RSCH", "CARE", "PRIM"].includes(cleanTicker)
  ) {
    modelId = "hospitals";
  } else if (sector === "10" && (subName.includes("oil") || subName.includes("gas"))) {
    modelId = "oil_gas";
  } else if (sector === "10" || sector === "15") {
    modelId = "mining";
  } else if (sector === "20" && (subName.includes("transport") || subName.includes("airline") || subName.includes("marine") || subName.includes("freight"))) {
    modelId = "transportation";
  } else if (sector === "25" && subName.includes("retail")) {
    modelId = "retail";
  } else if (sector === "30" || sector === "25" || sector === "20" || sector === "35") {
    modelId = "consumer";
  } else if (sector === "45") {
    modelId = "technology";
  } else if (sector === "50") {
    modelId = "telecom";
  } else if (sector === "55") {
    modelId = "utilities";
  } else if (sector === "60") {
    modelId = "property";
  } else if (sector === "40") {
    modelId = "banking";
  }

  const base = INDUSTRY_BLUEPRINTS[modelId];
  return {
    ...base,
    keyEmitenDrivers: [
      base.driverFormulaText,
      "Sesuaikan volume, harga/tarif, efisiensi biaya langsung, belanja modal (CAPEX), bunga, dan tarif pajak efektif.",
    ],
    capacityConstraintNote: "Utilisasi fasilitas dibatasi kapasitas terpasang atau ekspansi CAPEX yang diungkapkan pada Annual Report.",
  };
}

export function getPresetAssumptions(
  preset: "base" | "bull" | "bear",
  baseActual: EarningsYearRecord | null
): EarningsSimulationAssumptions {
  const impliedTax =
    baseActual?.profitBeforeTax && baseActual.profitBeforeTax > 0 && baseActual.taxExpense !== null
      ? Math.min(Math.max(Math.round((baseActual.taxExpense / baseActual.profitBeforeTax) * 1000) / 10, 10), 40)
      : 22;
  const impliedCapexPct =
    baseActual?.revenue && baseActual.revenue > 0 && baseActual.capex !== null
      ? Math.min(Math.max(Math.round((Math.abs(baseActual.capex) / baseActual.revenue) * 1000) / 10, 2), 45)
      : 10;
  const impliedParentPct =
    baseActual?.netIncome && baseActual.netIncome !== 0 && baseActual.attributableNetIncome !== null
      ? Math.min(Math.max(Math.round((baseActual.attributableNetIncome / baseActual.netIncome) * 1000) / 10, 50), 100)
      : 100;

  if (preset === "bull") {
    return {
      volumeGrowthPct: 12,
      priceChangePct: 6,
      utilizationPct: 105,
      directCostRatioDeltaPp: -1.5,
      opexGrowthPct: 4,
      royaltyDeltaPct: 0,
      capexPctOfRevenue: impliedCapexPct,
      depreciationLifeYears: 10,
      financeCostChangePct: -5,
      fxImpactPct: 1,
      effectiveTaxRatePct: impliedTax,
      parentAttributionPct: impliedParentPct,
      rationaleNote: "Bull Case: akselerasi volume/utilisasi, penguatan harga realisasi, dan efisiensi biaya langsung.",
    };
  }
  if (preset === "bear") {
    return {
      volumeGrowthPct: -5,
      priceChangePct: -6,
      utilizationPct: 92,
      directCostRatioDeltaPp: 2.0,
      opexGrowthPct: 5,
      royaltyDeltaPct: 1.0,
      capexPctOfRevenue: impliedCapexPct,
      depreciationLifeYears: 10,
      financeCostChangePct: 10,
      fxImpactPct: -2,
      effectiveTaxRatePct: impliedTax,
      parentAttributionPct: impliedParentPct,
      rationaleNote: "Bear Case: tekanan volume/utilisasi, pelemahan harga realisasi, kenaikan biaya langsung & beban bunga.",
    };
  }
  return {
    volumeGrowthPct: 6,
    priceChangePct: 2,
    utilizationPct: 100,
    directCostRatioDeltaPp: 0,
    opexGrowthPct: 4,
    royaltyDeltaPct: 0,
    capexPctOfRevenue: impliedCapexPct,
    depreciationLifeYears: 10,
    financeCostChangePct: 0,
    fxImpactPct: 0,
    effectiveTaxRatePct: impliedTax,
    parentAttributionPct: impliedParentPct,
    rationaleNote: "Base Case: pertumbuhan volume moderat dengan harga dan struktur biaya stabil dari tahun aktual terakhir.",
  };
}

function safePct(num: number | null, den: number | null): number | null {
  if (num === null || den === null || !Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    return null;
  }
  return Math.round((num / den) * 10000) / 100;
}

/**
 * Build up to 5 actual fiscal years + 5 rolling forecast fiscal years (10-year timeline).
 * Never fabricates missing historical years; marks gaps transparently.
 */
export function buildTenYearEarningsProjection(params: {
  annualActuals: RawAnnualFinancialInput[];
  assumptions: EarningsSimulationAssumptions;
  sharesOutstanding: number | null;
  isFinancialModel: boolean;
}): {
  timeline: EarningsYearRecord[];
  baseActualYear: number | null;
  actualYearsCount: number;
  forecastYearsCount: number;
} {
  const sorted = [...params.annualActuals]
    .filter((r) => Number.isFinite(r.fiscalYear))
    .sort((a, b) => a.fiscalYear - b.fiscalYear);

  // Take up to last 5 actual fiscal years
  const recentActuals = sorted.slice(-5);
  const latestActual = recentActuals[recentActuals.length - 1] ?? null;

  if (!latestActual) {
    return {
      timeline: [],
      baseActualYear: null,
      actualYearsCount: 0,
      forecastYearsCount: 0,
    };
  }

  const baseYear = latestActual.fiscalYear;
  const startActualWindow = baseYear - 4;
  const actualByYear = new Map(recentActuals.map((r) => [r.fiscalYear, r]));
  const shares = params.sharesOutstanding && params.sharesOutstanding > 0 ? params.sharesOutstanding : null;

  const actualRecords: EarningsYearRecord[] = [];
  for (let yr = startActualWindow; yr <= baseYear; yr++) {
    const raw = actualByYear.get(yr);
    if (!raw) {
      actualRecords.push({
        fiscalYear: yr,
        periodLabel: `FY ${yr}`,
        status: "unavailable",
        isForecast: false,
        sourceLabel: "Data belum tersedia",
        currencyCode: latestActual.currencyCode,
        revenue: null,
        directCosts: null,
        grossProfit: null,
        opex: null,
        incrementalDa: 0,
        operatingProfit: null,
        ebitda: null,
        financeAndOtherNet: null,
        profitBeforeTax: null,
        taxExpense: null,
        netIncome: null,
        attributableNetIncome: null,
        nonControllingInterest: null,
        capex: null,
        revenueGrowthPct: null,
        grossMarginPct: null,
        operatingMarginPct: null,
        ebitdaMarginPct: null,
        netMarginPct: null,
        eps: null,
      });
      continue;
    }

    const rev = raw.revenue;
    const directCosts =
      raw.cogs !== null
        ? Math.abs(raw.cogs)
        : rev !== null && raw.grossProfit !== null
        ? Math.max(0, rev - raw.grossProfit)
        : null;
    const grossProfit =
      raw.grossProfit !== null
        ? raw.grossProfit
        : rev !== null && directCosts !== null
        ? rev - directCosts
        : null;
    const operatingProfit = raw.ebit;
    const opex =
      raw.opex !== null
        ? Math.abs(raw.opex)
        : grossProfit !== null && operatingProfit !== null
        ? Math.max(0, grossProfit - operatingProfit)
        : null;
    const netIncome = raw.netIncome;
    const attributable = raw.netIncomeParent ?? netIncome;
    const nci =
      netIncome !== null && attributable !== null ? netIncome - attributable : null;
    const taxExpense = raw.taxExpense !== null ? Math.abs(raw.taxExpense) : null;
    const pbt =
      raw.ebt !== null
        ? raw.ebt
        : netIncome !== null && taxExpense !== null
        ? netIncome + taxExpense
        : null;
    const financeAndOtherNet =
      pbt !== null && operatingProfit !== null
        ? pbt - operatingProfit
        : raw.financeCost !== null
        ? -Math.abs(raw.financeCost)
        : null;

    const prevRev = actualByYear.get(yr - 1)?.revenue ?? null;
    const revenueGrowthPct =
      rev !== null && prevRev !== null && prevRev !== 0
        ? Math.round(((rev - prevRev) / Math.abs(prevRev)) * 10000) / 100
        : null;

    actualRecords.push({
      fiscalYear: yr,
      periodLabel: `FY ${yr}`,
      status: "actual",
      isForecast: false,
      isRestated: raw.isRestated,
      sourceLabel: raw.sourceLabel,
      currencyCode: raw.currencyCode,
      revenue: rev,
      directCosts,
      grossProfit,
      opex,
      incrementalDa: 0,
      operatingProfit,
      ebitda: raw.ebitda,
      financeAndOtherNet,
      profitBeforeTax: pbt,
      taxExpense,
      netIncome,
      attributableNetIncome: attributable,
      nonControllingInterest: nci,
      capex: raw.capex !== null ? Math.abs(raw.capex) : null,
      revenueGrowthPct,
      grossMarginPct: safePct(grossProfit, rev),
      operatingMarginPct: safePct(operatingProfit, rev),
      ebitdaMarginPct: safePct(raw.ebitda, rev),
      netMarginPct: safePct(netIncome, rev),
      eps: shares && attributable !== null ? Math.round((attributable / shares) * 100) / 100 : null,
    });
  }

  // Rolling 5-year Forecast (baseYear + 1 ... baseYear + 5)
  const baseRec = actualRecords[actualRecords.length - 1];
  const a = params.assumptions;
  const forecastRecords: EarningsYearRecord[] = [];

  if (baseRec && baseRec.revenue !== null && baseRec.revenue > 0) {
    const baseDirectRatio =
      baseRec.directCosts !== null ? baseRec.directCosts / baseRec.revenue : params.isFinancialModel ? 0.3 : 0.55;
    const baseOpex =
      baseRec.opex !== null
        ? baseRec.opex
        : baseRec.grossProfit !== null && baseRec.operatingProfit !== null
        ? Math.max(0, baseRec.grossProfit - baseRec.operatingProfit)
        : baseRec.revenue * 0.1;
    const baseDaGap =
      baseRec.ebitda !== null && baseRec.operatingProfit !== null
        ? Math.max(0, baseRec.ebitda - baseRec.operatingProfit)
        : 0;
    const baseFinanceNet = baseRec.financeAndOtherNet ?? 0;

    let prevRevenue = baseRec.revenue;
    let prevOpex = baseOpex;
    let cumulativeIncrementalDa = 0;

    for (let step = 1; step <= 5; step++) {
      const yr = baseYear + step;
      // Apply volume, price, FX, and utilization (utilization applies cleanly on step 1 as level shift)
      const utilFactor = step === 1 ? Math.max(0.5, Math.min(a.utilizationPct / 100, 1.3)) : 1;
      const revMultiplier =
        (1 + a.volumeGrowthPct / 100) *
        (1 + a.priceChangePct / 100) *
        (1 + a.fxImpactPct / 100) *
        utilFactor;
      const revenue = Math.max(0, prevRevenue * revMultiplier);

      // Direct costs (ratio adjusted by delta pp + royalty delta)
      const adjDirectRatio = Math.min(
        Math.max(baseDirectRatio + a.directCostRatioDeltaPp / 100 + a.royaltyDeltaPct / 100, 0.05),
        0.95
      );
      const directCosts = revenue * adjDirectRatio;
      const grossProfit = revenue - directCosts;

      // Operating expenses
      const opex = Math.max(0, prevOpex * (1 + a.opexGrowthPct / 100));

      // CAPEX (separated from P&L) -> only incremental depreciation (CAPEX / life) enters P&L
      const capex = Math.max(0, revenue * (a.capexPctOfRevenue / 100));
      const usefulLife = Math.max(1, a.depreciationLifeYears);
      cumulativeIncrementalDa += capex / usefulLife;

      const operatingProfit = grossProfit - opex - cumulativeIncrementalDa;
      const ebitda = operatingProfit + baseDaGap + cumulativeIncrementalDa;

      const financeAndOtherNet =
        baseFinanceNet * Math.pow(1 + a.financeCostChangePct / 100, step);
      const profitBeforeTax = operatingProfit + financeAndOtherNet;
      const taxExpense =
        profitBeforeTax > 0 ? profitBeforeTax * (Math.max(0, Math.min(a.effectiveTaxRatePct, 50)) / 100) : 0;
      const netIncome = profitBeforeTax - taxExpense;
      const parentRatio = Math.max(0, Math.min(a.parentAttributionPct / 100, 1));
      const attributableNetIncome = netIncome * parentRatio;
      const nonControllingInterest = netIncome - attributableNetIncome;

      const revenueGrowthPct =
        prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 10000) / 100 : null;

      forecastRecords.push({
        fiscalYear: yr,
        periodLabel: `FY ${yr}E`,
        status: "simulated",
        isForecast: true,
        sourceLabel: "Proyeksi Simulator (Asumsi)",
        currencyCode: baseRec.currencyCode,
        revenue,
        directCosts,
        grossProfit,
        opex,
        incrementalDa: cumulativeIncrementalDa,
        operatingProfit,
        ebitda,
        financeAndOtherNet,
        profitBeforeTax,
        taxExpense,
        netIncome,
        attributableNetIncome,
        nonControllingInterest,
        capex,
        revenueGrowthPct,
        grossMarginPct: safePct(grossProfit, revenue),
        operatingMarginPct: safePct(operatingProfit, revenue),
        ebitdaMarginPct: safePct(ebitda, revenue),
        netMarginPct: safePct(netIncome, revenue),
        eps: shares ? Math.round((attributableNetIncome / shares) * 100) / 100 : null,
      });

      prevRevenue = revenue;
      prevOpex = opex;
    }
  }

  return {
    timeline: [...actualRecords, ...forecastRecords],
    baseActualYear: baseYear,
    actualYearsCount: recentActuals.length,
    forecastYearsCount: forecastRecords.length,
  };
}

/**
 * Compute Net Income Bridge Waterfall from Base Actual Year to Selected Forecast Year.
 */
export function buildProfitBridgeWaterfall(
  base: EarningsYearRecord | null,
  target: EarningsYearRecord | null
): ProfitBridgeStep[] {
  if (
    !base ||
    !target ||
    base.netIncome === null ||
    target.netIncome === null ||
    base.revenue === null ||
    target.revenue === null
  ) {
    return [];
  }

  const dRev = target.revenue - base.revenue;
  const dDirect = -((target.directCosts ?? 0) - (base.directCosts ?? 0));
  const dOpex = -((target.opex ?? 0) - (base.opex ?? 0));
  const dIncDa = -(target.incrementalDa - base.incrementalDa);
  const dFin = (target.financeAndOtherNet ?? 0) - (base.financeAndOtherNet ?? 0);
  const dTax = -((target.taxExpense ?? 0) - (base.taxExpense ?? 0));

  const steps: ProfitBridgeStep[] = [];
  let running = base.netIncome;
  steps.push({
    id: "base",
    label: `Aktual ${base.fiscalYear}`,
    delta: base.netIncome,
    cumulative: running,
    kind: "start",
  });

  const drivers: Array<[string, string, number]> = [
    ["rev", "Δ Revenue", dRev],
    ["direct", "Δ Biaya Langsung", dDirect],
    ["opex", "Δ OPEX", dOpex],
    ["da", "Δ Depresiasi CAPEX", dIncDa],
    ["fin", "Δ Bunga & Lainnya", dFin],
    ["tax", "Δ Pajak", dTax],
  ];

  for (const [id, label, delta] of drivers) {
    running += delta;
    steps.push({
      id,
      label,
      delta,
      cumulative: running,
      kind: delta >= 0 ? "positive" : "negative",
    });
  }

  steps.push({
    id: "target",
    label: `Proyeksi ${target.periodLabel}`,
    delta: target.netIncome,
    cumulative: target.netIncome,
    kind: "end",
  });

  return steps;
}

/**
 * 5×5 Price vs Volume Sensitivity Matrix on Year-1 Forecast Net Income.
 */
export function buildSensitivityMatrix(params: {
  annualActuals: RawAnnualFinancialInput[];
  baseAssumptions: EarningsSimulationAssumptions;
  sharesOutstanding: number | null;
  isFinancialModel: boolean;
  shifts?: number[];
}): {
  shifts: number[];
  baseYear1NetIncome: number | null;
  rows: SensitivityCell[][];
} {
  const shifts = params.shifts ?? [-10, -5, 0, 5, 10];
  const baseProj = buildTenYearEarningsProjection({
    annualActuals: params.annualActuals,
    assumptions: params.baseAssumptions,
    sharesOutstanding: params.sharesOutstanding,
    isFinancialModel: params.isFinancialModel,
  });
  const baseYr1 = baseProj.timeline.find((r) => r.isForecast) ?? null;
  const baseNi = baseYr1?.netIncome ?? null;

  const rows: SensitivityCell[][] = shifts.map((volShift) =>
    shifts.map((priceShift) => {
      const proj = buildTenYearEarningsProjection({
        annualActuals: params.annualActuals,
        assumptions: {
          ...params.baseAssumptions,
          volumeGrowthPct: params.baseAssumptions.volumeGrowthPct + volShift,
          priceChangePct: params.baseAssumptions.priceChangePct + priceShift,
        },
        sharesOutstanding: params.sharesOutstanding,
        isFinancialModel: params.isFinancialModel,
      });
      const yr1 = proj.timeline.find((r) => r.isForecast) ?? null;
      const ni = yr1?.netIncome ?? null;
      const deltaVsBasePct =
        ni !== null && baseNi !== null && baseNi !== 0
          ? Math.round(((ni - baseNi) / Math.abs(baseNi)) * 1000) / 10
          : null;
      return {
        volumeShiftPct: volShift,
        priceShiftPct: priceShift,
        projectedNetIncome: ni,
        deltaVsBasePct,
      };
    })
  );

  return { shifts, baseYear1NetIncome: baseNi, rows };
}

export function formatCompactCurrency(
  val: number | null | undefined,
  currencyCode = "IDR"
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "N/A";
  const prefix = currencyCode === "USD" ? "US$" : currencyCode === "IDR" ? "Rp" : `${currencyCode} `;
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1e12) return `${sign}${prefix}${(abs / 1e12).toLocaleString("id-ID", { maximumFractionDigits: 2 })} T`;
  if (abs >= 1e9) return `${sign}${prefix}${(abs / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 2 })} B`;
  if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1e3) return `${sign}${prefix}${(abs / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 })} K`;
  return `${sign}${prefix}${abs.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;
}
