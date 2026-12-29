import { parseCsvMatrix } from "@/lib/gics-import-parser";

export type MarketMeasurementBasis =
  | "volume"
  | "revenue"
  | "units"
  | "loans"
  | "deposits"
  | "premiums"
  | "subscribers"
  | "mwh"
  | "gla_sqm"
  | "other";

export type MarketScopeType = "full_market" | "covered_peers_only";

export type MarketShareComputationStatus =
  | "computed_full_market"
  | "computed_covered_peers"
  | "reported_direct"
  | "insufficient_data";

export interface SectorMarketTemplate {
  sectorCode: string;
  sectorName: string;
  examples: Array<{
    productCategory: string;
    productName: string;
    region: string;
    measurementBasis: MarketMeasurementBasis;
    measurementBasisLabel: string;
    unit: string;
    recommendedNumeratorSource: string;
    recommendedDenominatorSource: string;
    marketDefinitionGuide: string;
  }>;
}

/**
 * Extensible GICS-guided Market Definition Configuration Registry.
 * These are domain templates (NOT fabricated data) so all 11 GICS sectors can define
 * comparable product/service markets without forcing a single revenue-based formula.
 */
export const SECTOR_MARKET_TEMPLATES: Record<string, SectorMarketTemplate> = {
  "10": {
    sectorCode: "10",
    sectorName: "Energy",
    examples: [
      {
        productCategory: "Batu Bara Termal",
        productName: "Produksi Batu Bara Termal",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Produksi",
        unit: "Mt",
        recommendedNumeratorSource: "Laporan Tahunan / Public Expose emiten (produksi batu bara termal)",
        recommendedDenominatorSource: "Kementerian ESDM / APBI (total produksi batu bara nasional)",
        marketDefinitionGuide: "Volume produksi batu bara termal (juta ton) pada periode dan wilayah yang sama; tidak menggunakan pendapatan konsolidasi.",
      },
      {
        productCategory: "Minyak & Gas",
        productName: "Produksi Migas (Lifting)",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Lifting",
        unit: "BOEPD",
        recommendedNumeratorSource: "Laporan operasional emiten (produksi minyak & gas)",
        recommendedDenominatorSource: "SKK Migas (total lifting migas nasional)",
        marketDefinitionGuide: "Volume lifting minyak & gas setara barel per hari (BOEPD) yang sebanding.",
      },
    ],
  },
  "15": {
    sectorCode: "15",
    sectorName: "Materials",
    examples: [
      {
        productCategory: "Semen",
        productName: "Penjualan Semen Domestik",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Penjualan",
        unit: "Mt",
        recommendedNumeratorSource: "Rilis bulanan / tahunan emiten semen",
        recommendedDenominatorSource: "Asosiasi Semen Indonesia (ASI)",
        marketDefinitionGuide: "Volume penjualan semen domestik (kantong & curah) dalam juta ton pada periode sama.",
      },
      {
        productCategory: "Nikel Olahan",
        productName: "Produksi Nikel Olahan (NPI/Matte/MHP)",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Produksi",
        unit: "kt Ni",
        recommendedNumeratorSource: "Laporan operasional emiten pertambangan/smelter",
        recommendedDenominatorSource: "INSG / Kementerian ESDM (total output nikel olahan)",
        marketDefinitionGuide: "Kandungan logam nikel (kt Ni) pada kelas produk yang sebanding.",
      },
    ],
  },
  "20": {
    sectorCode: "20",
    sectorName: "Industrials",
    examples: [
      {
        productCategory: "Alat Berat",
        productName: "Penjualan Alat Berat Pertambangan & Konstruksi",
        region: "Indonesia",
        measurementBasis: "units",
        measurementBasisLabel: "Unit Penjualan",
        unit: "unit",
        recommendedNumeratorSource: "Laporan operasional distributor alat berat",
        recommendedDenominatorSource: "HINABI / estimasi asosiasi pasar alat berat nasional",
        marketDefinitionGuide: "Jumlah unit alat berat terjual pada kategori alat dan wilayah yang sebanding.",
      },
      {
        productCategory: "Logistik & Angkutan",
        productName: "Jasa Angkutan / Kontainer Pelabuhan",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Muatan / TEUs",
        unit: "ribu TEUs",
        recommendedNumeratorSource: "Laporan operasional segmen logistik/pelayaran",
        recommendedDenominatorSource: "Statistik pelabuhan / BPS / kelompok operator terdaftar",
        marketDefinitionGuide: "Volume muatan atau pendapatan jasa logistik pada koridor layanan yang setara.",
      },
    ],
  },
  "25": {
    sectorCode: "25",
    sectorName: "Consumer Discretionary",
    examples: [
      {
        productCategory: "Otomotif",
        productName: "Penjualan Mobil Penumpang (Wholesales)",
        region: "Indonesia",
        measurementBasis: "units",
        measurementBasisLabel: "Unit Penjualan",
        unit: "ribu unit",
        recommendedNumeratorSource: "Rilis penjualan bulanan emiten / GAIKINDO",
        recommendedDenominatorSource: "GAIKINDO (total wholesales nasional)",
        marketDefinitionGuide: "Unit wholesales mobil penumpang domestik dalam periode yang sama.",
      },
      {
        productCategory: "Ritel Modern",
        productName: "Penjualan Ritel Kategori Khusus",
        region: "Indonesia",
        measurementBasis: "revenue",
        measurementBasisLabel: "Nilai Penjualan Kategori",
        unit: "Rp T",
        recommendedNumeratorSource: "Pendapatan segmen ritel kategori terkait",
        recommendedDenominatorSource: "Euromonitor / APRINDO / kelompok peritel terdaftar",
        marketDefinitionGuide: "Nilai penjualan kategori ritel sejenis (bukan total pendapatan konglomerasi).",
      },
    ],
  },
  "30": {
    sectorCode: "30",
    sectorName: "Consumer Staples",
    examples: [
      {
        productCategory: "Makanan & Minuman Kemasan",
        productName: "Penjualan Kategori Makanan/Minuman Kemasan",
        region: "Indonesia",
        measurementBasis: "revenue",
        measurementBasisLabel: "Nilai Penjualan Kategori",
        unit: "Rp T",
        recommendedNumeratorSource: "Pendapatan segmen produk terkait di LK/Public Expose",
        recommendedDenominatorSource: "NielsenIQ / Euromonitor / GAPMMI",
        marketDefinitionGuide: "Nilai atau volume penjualan pada kategori produk FMCG spesifik di wilayah yang sama.",
      },
      {
        productCategory: "Minyak Sawit (CPO)",
        productName: "Produksi CPO Nasional",
        region: "Indonesia",
        measurementBasis: "volume",
        measurementBasisLabel: "Volume Produksi",
        unit: "ribu ton",
        recommendedNumeratorSource: "Laporan operasional perkebunan (produksi CPO)",
        recommendedDenominatorSource: "GAPKI (total produksi CPO Indonesia)",
        marketDefinitionGuide: "Volume produksi CPO (ribu ton) pada periode yang sama.",
      },
    ],
  },
  "35": {
    sectorCode: "35",
    sectorName: "Health Care",
    examples: [
      {
        productCategory: "Layanan Rumah Sakit",
        productName: "Kapasitas Tempat Tidur / Kunjungan Rawat Inap",
        region: "Indonesia",
        measurementBasis: "units",
        measurementBasisLabel: "Jumlah Layanan / Bed",
        unit: "tempat tidur",
        recommendedNumeratorSource: "Laporan tahunan jaringan rumah sakit",
        recommendedDenominatorSource: "Kementerian Kesehatan RI / kelompok RS swasta terdaftar",
        marketDefinitionGuide: "Kapasitas tempat tidur operasional atau nilai layanan RS pada segmen setara.",
      },
      {
        productCategory: "Farmasi",
        productName: "Penjualan Obat Resep / OTC",
        region: "Indonesia",
        measurementBasis: "revenue",
        measurementBasisLabel: "Nilai Penjualan Kategori",
        unit: "Rp T",
        recommendedNumeratorSource: "Segmen farmasi emiten (resep atau OTC)",
        recommendedDenominatorSource: "IQVIA / GP Farmasi Indonesia",
        marketDefinitionGuide: "Nilai penjualan kategori obat sejenis pada wilayah dan periode yang sama.",
      },
    ],
  },
  "40": {
    sectorCode: "40",
    sectorName: "Financials",
    examples: [
      {
        productCategory: "Kredit Perbankan",
        productName: "Penyaluran Kredit Perbankan",
        region: "Indonesia",
        measurementBasis: "loans",
        measurementBasisLabel: "Saldo Kredit (Gross Loans)",
        unit: "Rp T",
        recommendedNumeratorSource: "Laporan Keuangan Bank (Total Kredit / Pembiayaan)",
        recommendedDenominatorSource: "OJK Statistik Perbankan Indonesia (SPI)",
        marketDefinitionGuide: "Saldo kredit bank akhir periode dibanding total kredit perbankan nasional (OJK SPI).",
      },
      {
        productCategory: "Dana Pihak Ketiga (DPK)",
        productName: "Penghimpunan DPK Perbankan",
        region: "Indonesia",
        measurementBasis: "deposits",
        measurementBasisLabel: "Saldo DPK",
        unit: "Rp T",
        recommendedNumeratorSource: "Laporan Keuangan Bank (Giro, Tabungan, Deposito)",
        recommendedDenominatorSource: "OJK Statistik Perbankan Indonesia (SPI)",
        marketDefinitionGuide: "Saldo DPK akhir periode dibanding total DPK industri perbankan nasional.",
      },
      {
        productCategory: "Asuransi",
        productName: "Premi Bruto Asuransi Umum / Jiwa",
        region: "Indonesia",
        measurementBasis: "premiums",
        measurementBasisLabel: "Premi Bruto",
        unit: "Rp T",
        recommendedNumeratorSource: "Laporan Keuangan perusahaan asuransi",
        recommendedDenominatorSource: "AAUI / AAJI / OJK Statistik Perasuransian",
        marketDefinitionGuide: "Premi bruto pada kategori asuransi yang sama (umum atau jiwa, tidak digabung).",
      },
    ],
  },
  "45": {
    sectorCode: "45",
    sectorName: "Information Technology",
    examples: [
      {
        productCategory: "Perangkat & Semikonduktor",
        productName: "Pengiriman Perangkat / Chip Kategori",
        region: "Global",
        measurementBasis: "units",
        measurementBasisLabel: "Unit Pengiriman",
        unit: "juta unit",
        recommendedNumeratorSource: "Laporan segmen emiten / riset IDC/Canalys",
        recommendedDenominatorSource: "IDC / Gartner / Canalys total pengiriman pasar",
        marketDefinitionGuide: "Jumlah pengiriman unit atau pendapatan kategori perangkat/software yang sebanding.",
      },
      {
        productCategory: "Layanan Cloud & Software",
        productName: "Pendapatan Layanan SaaS / Cloud",
        region: "Global",
        measurementBasis: "revenue",
        measurementBasisLabel: "Pendapatan Kategori",
        unit: "USD B",
        recommendedNumeratorSource: "Pendapatan segmen cloud/software (10-K/10-Q)",
        recommendedDenominatorSource: "Synergy Research / Gartner / kelompok penyedia terdaftar",
        marketDefinitionGuide: "Pendapatan layanan cloud/software pada definisi pasar yang sama.",
      },
    ],
  },
  "50": {
    sectorCode: "50",
    sectorName: "Communication Services",
    examples: [
      {
        productCategory: "Layanan Seluler",
        productName: "Pelanggan Seluler Aktif",
        region: "Indonesia",
        measurementBasis: "subscribers",
        measurementBasisLabel: "Pelanggan Aktif",
        unit: "juta pelanggan",
        recommendedNumeratorSource: "Info Memo / Laporan Operasional operator seluler",
        recommendedDenominatorSource: "Total pelanggan operator seluler nasional / Kominfo",
        marketDefinitionGuide: "Jumlah pelanggan seluler aktif pada definisi pelaporan (30-hari/90-hari) yang sebanding.",
      },
      {
        productCategory: "Fixed Broadband",
        productName: "Pelanggan Internet Tetap (FTTH)",
        region: "Indonesia",
        measurementBasis: "subscribers",
        measurementBasisLabel: "Pelanggan Aktif",
        unit: "juta pelanggan",
        recommendedNumeratorSource: "Laporan operasional segmen fixed broadband",
        recommendedDenominatorSource: "APJII / total pelanggan operator broadband terdaftar",
        marketDefinitionGuide: "Jumlah pelanggan fixed broadband aktif pada wilayah yang sama.",
      },
    ],
  },
  "55": {
    sectorCode: "55",
    sectorName: "Utilities",
    examples: [
      {
        productCategory: "Distribusi Gas / Listrik",
        productName: "Volume Distribusi Gas Bumi / Listrik",
        region: "Indonesia",
        measurementBasis: "mwh",
        measurementBasisLabel: "Volume Energi (MWh / BBTUD)",
        unit: "BBTUD",
        recommendedNumeratorSource: "Laporan operasional emiten utilitas",
        recommendedDenominatorSource: "BPH Migas / Kementerian ESDM / PLN Statistik",
        marketDefinitionGuide: "Volume penyaluran gas/listrik pada segmen pelanggan dan wilayah yang sama.",
      },
    ],
  },
  "60": {
    sectorCode: "60",
    sectorName: "Real Estate",
    examples: [
      {
        productCategory: "Pusat Belanja / Perkantoran",
        productName: "Luas Ruang Sewa (NLA / GLA)",
        region: "Jabodetabek",
        measurementBasis: "gla_sqm",
        measurementBasisLabel: "Luas Sewa (NLA)",
        unit: "ribu m²",
        recommendedNumeratorSource: "Laporan Tahunan / Public Expose emiten properti",
        recommendedDenominatorSource: "Colliers / JLL / Cushman & Wakefield Market Report",
        marketDefinitionGuide: "Luas bersih area sewa (NLA) pada kelas properti dan wilayah kota yang sebanding.",
      },
    ],
  },
};

export function getSectorMarketTemplates(sectorCode: string | null | undefined): SectorMarketTemplate {
  const clean = (sectorCode ?? "").trim();
  if (clean && SECTOR_MARKET_TEMPLATES[clean]) {
    return SECTOR_MARKET_TEMPLATES[clean];
  }
  return {
    sectorCode: clean || "00",
    sectorName: "Umum (Lintas Sektor)",
    examples: [
      {
        productCategory: "Produk / Jasa Utama",
        productName: "Penjualan Produk/Jasa Utama",
        region: "Nasional",
        measurementBasis: "revenue",
        measurementBasisLabel: "Nilai Penjualan Kategori",
        unit: "Rp T",
        recommendedNumeratorSource: "Laporan Tahunan / Segmen Operasi emiten",
        recommendedDenominatorSource: "Asosiasi industri / BPS / statistik regulator",
        marketDefinitionGuide: "Gunakan pembilang dan penyebut pada produk, wilayah, satuan, dan periode yang persis sama.",
      },
    ],
  };
}

export function measurementBasisLabelId(basis: MarketMeasurementBasis | string): string {
  const map: Record<string, string> = {
    volume: "Volume Produksi / Penjualan",
    revenue: "Nilai Penjualan Kategori",
    units: "Unit Penjualan / Layanan",
    loans: "Saldo Kredit",
    deposits: "Saldo DPK",
    premiums: "Premi Bruto",
    subscribers: "Pelanggan Aktif",
    mwh: "Volume Energi (MWh / BBTUD)",
    gla_sqm: "Luas Sewa (NLA / GLA)",
    other: "Basis Khusus",
  };
  return map[basis] ?? basis;
}

export interface MarketDefinitionRecord {
  id: string;
  sectorCode: string | null;
  productCategory: string;
  productName: string;
  region: string;
  measurementBasis: MarketMeasurementBasis;
  unit: string;
  marketScope: MarketScopeType;
  marketDefinitionText: string;
}

export interface MarketTotalObservationRecord {
  id: string;
  marketDefinitionId: string;
  periodLabel: string;
  periodEnd: string;
  totalValue: number | null;
  unit: string;
  measurementBasis: MarketMeasurementBasis;
  marketScope: MarketScopeType;
  isEstimate: boolean;
  estimateBasis: string | null;
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string | null;
  methodologyNote: string | null;
}

export interface CompanyMarketObservationRecord {
  id: string;
  companyId: string | null; // null allowed for unlisted/non-covered competitor benchmarks
  ticker: string | null;
  entityName: string;
  marketDefinitionId: string;
  periodLabel: string;
  periodEnd: string;
  value: number | null;
  reportedSharePct: number | null;
  unit: string;
  measurementBasis: MarketMeasurementBasis;
  isEstimate: boolean;
  estimateBasis: string | null;
  excludeFromPeerSum: boolean; // prevents double counting subsidiaries / dual listings
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string | null;
  methodologyNote: string | null;
}

export interface CompetitorShareRow {
  observationId: string;
  companyId: string | null;
  ticker: string | null;
  entityName: string;
  isActiveCompany: boolean;
  value: number | null;
  sharePct: number | null;
  shareSource: "computed" | "reported_direct" | "unavailable";
  isEstimate: boolean;
  estimateBasis: string | null;
  excludedForDoubleCount: boolean;
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string | null;
}

export interface MarketShareHistoryPoint {
  periodLabel: string;
  periodEnd: string;
  companyValue: number | null;
  totalMarketValue: number | null;
  sharePct: number | null;
  deltaPp: number | null;
  status: MarketShareComputationStatus;
}

export interface ComputedMarketShareView {
  definition: MarketDefinitionRecord;
  periodLabel: string;
  periodEnd: string;
  status: MarketShareComputationStatus;
  scopeLabel: string;
  sharePct: number | null;
  deltaPp: number | null;
  previousPeriodLabel: string | null;
  companyValue: number | null;
  totalMarketValue: number | null;
  rank: number | null;
  rankedCompetitorCount: number;
  isPartialCompetitorCoverage: boolean;
  coverageNote: string;
  insufficientReasons: string[];
  requiredDataChecklist: string[];
  activeObservation: CompanyMarketObservationRecord | null;
  totalObservation: MarketTotalObservationRecord | null;
  competitors: CompetitorShareRow[];
  history: MarketShareHistoryPoint[];
}

function isPositiveFinite(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

function isNonNegativeFinite(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

function roundPct(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Strictly computes Market Share for a single (definition, periodLabel) slice of an active company.
 * Enforces comparability of product, region, period, unit, and measurement basis.
 * Never fabricates 0% when denominator or numerator is missing/incomparable.
 */
export function computeMarketShareSlice(params: {
  activeCompanyId: string;
  definition: MarketDefinitionRecord;
  periodLabel: string;
  allObservationsForMarket: CompanyMarketObservationRecord[];
  allTotalsForMarket: MarketTotalObservationRecord[];
}): ComputedMarketShareView {
  const { activeCompanyId, definition, periodLabel, allObservationsForMarket, allTotalsForMarket } = params;

  const periodObs = allObservationsForMarket.filter((o) => o.periodLabel === periodLabel);
  const activeObs = periodObs.find((o) => o.companyId === activeCompanyId) ?? null;
  const totalObs = allTotalsForMarket.find((t) => t.periodLabel === periodLabel) ?? null;
  const periodEnd = activeObs?.periodEnd ?? totalObs?.periodEnd ?? "";

  const insufficientReasons: string[] = [];
  const requiredDataChecklist: string[] = [];

  if (!activeObs) {
    insufficientReasons.push("Data nilai produk/jasa emiten untuk periode terpilih belum tersedia.");
    requiredDataChecklist.push(
      `Nilai ${measurementBasisLabelId(definition.measurementBasis)} (${definition.unit}) untuk ${definition.productName} (${definition.region}, ${periodLabel}).`
    );
  }

  // Check unit & measurementBasis comparability strictly
  const activeComparable =
    activeObs !== null &&
    activeObs.unit.trim().toLowerCase() === definition.unit.trim().toLowerCase() &&
    activeObs.measurementBasis === definition.measurementBasis;

  if (activeObs && !activeComparable) {
    insufficientReasons.push(
      `Satuan/basis data emiten (${activeObs.unit}, ${activeObs.measurementBasis}) tidak sebanding dengan definisi pasar (${definition.unit}, ${definition.measurementBasis}).`
    );
  }

  const totalComparable =
    totalObs !== null &&
    totalObs.unit.trim().toLowerCase() === definition.unit.trim().toLowerCase() &&
    totalObs.measurementBasis === definition.measurementBasis;

  if (totalObs && !totalComparable) {
    insufficientReasons.push(
      `Satuan/basis total pasar (${totalObs.unit}, ${totalObs.measurementBasis}) tidak sebanding dengan definisi pasar (${definition.unit}, ${definition.measurementBasis}).`
    );
  }

  // Comparable competitor rows in this exact period
  const comparablePeriodObs = periodObs.filter(
    (o) =>
      o.unit.trim().toLowerCase() === definition.unit.trim().toLowerCase() &&
      o.measurementBasis === definition.measurementBasis
  );

  // Deduplicated peer sum (for covered_peers_only scope)
  const peerSumCandidates = comparablePeriodObs.filter(
    (o) => !o.excludeFromPeerSum && isNonNegativeFinite(o.value)
  );
  const coveredPeersSum =
    peerSumCandidates.length > 0
      ? peerSumCandidates.reduce((acc, o) => acc + (o.value ?? 0), 0)
      : null;

  let status: MarketShareComputationStatus = "insufficient_data";
  let effectiveDenominator: number | null = null;
  let sharePct: number | null = null;
  let scopeLabel =
    definition.marketScope === "covered_peers_only"
      ? "Pangsa kelompok emiten tercakup"
      : "Pangsa seluruh pasar";

  const hasValidFullTotal =
    totalComparable && totalObs !== null && isPositiveFinite(totalObs.totalValue);

  if (activeComparable && activeObs && isNonNegativeFinite(activeObs.value)) {
    if (definition.marketScope === "full_market" && hasValidFullTotal && totalObs?.totalValue) {
      effectiveDenominator = totalObs.totalValue;
      sharePct = roundPct((activeObs.value / effectiveDenominator) * 100);
      status = "computed_full_market";
      scopeLabel = "Pangsa seluruh pasar";
    } else if (
      definition.marketScope === "covered_peers_only" &&
      isPositiveFinite(coveredPeersSum) &&
      peerSumCandidates.length >= 2
    ) {
      effectiveDenominator = coveredPeersSum;
      sharePct = roundPct((activeObs.value / effectiveDenominator) * 100);
      status = "computed_covered_peers";
      scopeLabel = "Pangsa kelompok emiten tercakup";
    } else if (
      isNonNegativeFinite(activeObs.reportedSharePct) &&
      activeObs.reportedSharePct <= 100
    ) {
      sharePct = roundPct(activeObs.reportedSharePct);
      status = "reported_direct";
      scopeLabel =
        definition.marketScope === "covered_peers_only"
          ? "Pangsa kelompok emiten tercakup (dilaporkan)"
          : "Pangsa pasar (dilaporkan sumber)";
    } else {
      insufficientReasons.push(
        definition.marketScope === "covered_peers_only"
          ? "Minimal 2 emiten sebanding dengan nilai valid diperlukan untuk menghitung pangsa kelompok tercakup."
          : "Total ukuran pasar yang sebanding untuk periode ini belum tersedia atau bernilai nol."
      );
      requiredDataChecklist.push(
        `Total pasar ${definition.productName} di ${definition.region} (${definition.unit}, ${periodLabel}) dari sumber asosiasi/regulator.`
      );
    }
  } else if (
    activeObs &&
    isNonNegativeFinite(activeObs.reportedSharePct) &&
    activeObs.reportedSharePct <= 100
  ) {
    sharePct = roundPct(activeObs.reportedSharePct);
    status = "reported_direct";
    scopeLabel = "Pangsa pasar (dilaporkan sumber)";
  } else if (activeObs) {
    insufficientReasons.push("Nilai produk/jasa emiten tidak valid atau kosong.");
  }

  // Build comparable competitor table (only comparable rows!)
  const competitors: CompetitorShareRow[] = comparablePeriodObs
    .map((o) => {
      let rowShare: number | null = null;
      let rowShareSource: CompetitorShareRow["shareSource"] = "unavailable";

      if (effectiveDenominator && isNonNegativeFinite(o.value)) {
        rowShare = roundPct((o.value / effectiveDenominator) * 100);
        rowShareSource = "computed";
      } else if (isNonNegativeFinite(o.reportedSharePct) && o.reportedSharePct <= 100) {
        rowShare = roundPct(o.reportedSharePct);
        rowShareSource = "reported_direct";
      }

      return {
        observationId: o.id,
        companyId: o.companyId,
        ticker: o.ticker,
        entityName: o.entityName,
        isActiveCompany: o.companyId === activeCompanyId,
        value: o.value,
        sharePct: rowShare,
        shareSource: rowShareSource,
        isEstimate: o.isEstimate,
        estimateBasis: o.estimateBasis,
        excludedForDoubleCount: o.excludeFromPeerSum,
        sourceName: o.sourceName,
        sourceUrl: o.sourceUrl,
        publishedDate: o.publishedDate,
      };
    })
    .sort((a, b) => {
      const sa = a.sharePct ?? -1;
      const sb = b.sharePct ?? -1;
      if (sb !== sa) return sb - sa;
      return (b.value ?? -1) - (a.value ?? -1);
    });

  const rankedRows = competitors.filter((c) => c.sharePct !== null && !c.excludedForDoubleCount);
  const activeRankIdx = rankedRows.findIndex((c) => c.isActiveCompany);
  const rank = activeRankIdx >= 0 && rankedRows.length >= 2 ? activeRankIdx + 1 : null;

  const sumCompetitorShares = rankedRows.reduce((s, r) => s + (r.sharePct ?? 0), 0);
  const isPartialCompetitorCoverage =
    definition.marketScope === "covered_peers_only" || sumCompetitorShares < 95 || rankedRows.length < 3;

  const coverageNote =
    status === "insufficient_data"
      ? "Belum dapat menghitung pangsa karena data pembilang atau total pasar belum lengkap."
      : definition.marketScope === "covered_peers_only"
        ? `Penyebut hanya menjumlahkan ${peerSumCandidates.length} emiten tercakup (bukan seluruh pasar nasional/global). Peringkat tidak mewakili seluruh pasar.`
        : isPartialCompetitorCoverage
          ? `Hanya ${rankedRows.length} pemain/pesaing terdata (mewakili ${roundPct(
              Math.min(100, sumCompetitorShares)
            )}% dari total pasar). Posisi hanya berlaku di antara pesaing yang tercatat.`
          : `Mencakup ${rankedRows.length} pemain utama (~${roundPct(
              Math.min(100, sumCompetitorShares)
            )}% dari total pasar).`;

  // Compute comparable multi-period history & delta in percentage points (pp)
  const allPeriodLabels = Array.from(
    new Set(
      allObservationsForMarket
        .filter((o) => o.companyId === activeCompanyId)
        .map((o) => o.periodLabel)
    )
  );

  const historyRaw: MarketShareHistoryPoint[] = allPeriodLabels
    .map((pl) => {
      const pObs = allObservationsForMarket.filter(
        (o) =>
          o.periodLabel === pl &&
          o.unit.trim().toLowerCase() === definition.unit.trim().toLowerCase() &&
          o.measurementBasis === definition.measurementBasis
      );
      const aObs = pObs.find((o) => o.companyId === activeCompanyId) ?? null;
      const tObs = allTotalsForMarket.find(
        (t) =>
          t.periodLabel === pl &&
          t.unit.trim().toLowerCase() === definition.unit.trim().toLowerCase() &&
          t.measurementBasis === definition.measurementBasis
      );
      const pPeerCandidates = pObs.filter((o) => !o.excludeFromPeerSum && isNonNegativeFinite(o.value));
      const pPeerSum =
        pPeerCandidates.length >= 2
          ? pPeerCandidates.reduce((acc, o) => acc + (o.value ?? 0), 0)
          : null;

      let pShare: number | null = null;
      let pTotal: number | null = null;
      let pStatus: MarketShareComputationStatus = "insufficient_data";

      if (aObs && isNonNegativeFinite(aObs.value)) {
        if (definition.marketScope === "full_market" && tObs && isPositiveFinite(tObs.totalValue)) {
          pTotal = tObs.totalValue;
          pShare = roundPct((aObs.value / pTotal) * 100);
          pStatus = "computed_full_market";
        } else if (definition.marketScope === "covered_peers_only" && isPositiveFinite(pPeerSum)) {
          pTotal = pPeerSum;
          pShare = roundPct((aObs.value / pTotal) * 100);
          pStatus = "computed_covered_peers";
        } else if (isNonNegativeFinite(aObs.reportedSharePct) && aObs.reportedSharePct <= 100) {
          pShare = roundPct(aObs.reportedSharePct);
          pStatus = "reported_direct";
        }
      } else if (aObs && isNonNegativeFinite(aObs.reportedSharePct) && aObs.reportedSharePct <= 100) {
        pShare = roundPct(aObs.reportedSharePct);
        pStatus = "reported_direct";
      }

      return {
        periodLabel: pl,
        periodEnd: aObs?.periodEnd ?? tObs?.periodEnd ?? "",
        companyValue: aObs?.value ?? null,
        totalMarketValue: pTotal,
        sharePct: pShare,
        deltaPp: null,
        status: pStatus,
      };
    })
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.periodLabel.localeCompare(b.periodLabel));

  for (let i = 1; i < historyRaw.length; i++) {
    const prev = historyRaw[i - 1];
    const curr = historyRaw[i];
    if (
      prev.sharePct !== null &&
      curr.sharePct !== null &&
      prev.status === curr.status
    ) {
      curr.deltaPp = roundPct(curr.sharePct - prev.sharePct);
    }
  }

  const activeHistoryIdx = historyRaw.findIndex((h) => h.periodLabel === periodLabel);
  const deltaPp = activeHistoryIdx >= 0 ? historyRaw[activeHistoryIdx].deltaPp : null;
  const previousPeriodLabel = activeHistoryIdx > 0 ? historyRaw[activeHistoryIdx - 1].periodLabel : null;

  return {
    definition,
    periodLabel,
    periodEnd,
    status,
    scopeLabel,
    sharePct,
    deltaPp,
    previousPeriodLabel,
    companyValue: activeObs?.value ?? null,
    totalMarketValue: effectiveDenominator,
    rank,
    rankedCompetitorCount: rankedRows.length,
    isPartialCompetitorCoverage,
    coverageNote,
    insufficientReasons,
    requiredDataChecklist,
    activeObservation: activeObs,
    totalObservation: totalObs,
    competitors,
    history: historyRaw,
  };
}

export interface MarketShareCsvRow {
  marketId: string;
  sectorCode: string | null;
  productCategory: string;
  productName: string;
  region: string;
  measurementBasis: MarketMeasurementBasis;
  unit: string;
  marketScope: MarketScopeType;
  marketDefinitionText: string;
  periodLabel: string;
  periodEnd: string;
  ticker: string | null;
  entityName: string;
  companyValue: number | null;
  reportedSharePct: number | null;
  totalMarketValue: number | null;
  isEstimate: boolean;
  estimateBasis: string | null;
  excludeFromPeerSum: boolean;
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string | null;
  methodologyNote: string | null;
}

export function buildMarketShareCsvTemplate(): string {
  return [
    "product_category,product_name,region,measurement_basis,unit,market_scope,market_definition,period_label,period_end,ticker,entity_name,company_value,reported_share_pct,total_market_value,is_estimate,estimate_basis,source_name,source_url,published_date,methodology_note",
    'Kredit Perbankan,Penyaluran Kredit Perbankan,Indonesia,loans,Rp T,full_market,"Total kredit perbankan nasional (OJK SPI)",FY2025,2025-12-31,BBCA,Bank Central Asia Tbk.,922.0,,7827.0,false,,"Laporan Tahunan BBCA & OJK SPI FY2025",https://www.ojk.go.id,2026-02-15,"Saldo kredit gross akhir tahun dibagi total kredit bank umum OJK SPI"',
  ].join("\n");
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[%\s,]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseMarketShareCsv(csvText: string): {
  rows: MarketShareCsvRow[];
  rejected: Array<{ rowNumber: number; reason: string }>;
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { rows: [], rejected: [{ rowNumber: 1, reason: "CSV kosong atau hanya berisi header." }] };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  const col = (name: string) => headers.indexOf(name);

  const iCat = col("product_category");
  const iName = col("product_name");
  const iReg = col("region");
  const iBasis = col("measurement_basis");
  const iUnit = col("unit");
  const iScope = col("market_scope");
  const iDef = col("market_definition");
  const iPeriod = col("period_label");
  const iPeriodEnd = col("period_end");
  const iTicker = col("ticker");
  const iEntity = col("entity_name");
  const iVal = col("company_value");
  const iRepShare = col("reported_share_pct");
  const iTotal = col("total_market_value");
  const iEst = col("is_estimate");
  const iEstBasis = col("estimate_basis");
  const iExcl = col("exclude_from_peer_sum");
  const iSrc = col("source_name");
  const iUrl = col("source_url");
  const iPub = col("published_date");
  const iMeth = col("methodology_note");
  const iSec = col("sector_code");

  if (iName === -1 || iReg === -1 || iUnit === -1 || iPeriod === -1 || iEntity === -1 || iSrc === -1) {
    return {
      rows: [],
      rejected: [
        {
          rowNumber: 1,
          reason:
            "Header wajib: product_name, region, unit, period_label, entity_name, source_name.",
        },
      ],
    };
  }

  const rows: MarketShareCsvRow[] = [];
  const rejected: Array<{ rowNumber: number; reason: string }> = [];

  const validBases = new Set<MarketMeasurementBasis>([
    "volume",
    "revenue",
    "units",
    "loans",
    "deposits",
    "premiums",
    "subscribers",
    "mwh",
    "gla_sqm",
    "other",
  ]);

  for (let i = 1; i < matrix.length; i++) {
    const c = matrix[i];
    if (!c || c.every((cell) => !cell.trim())) continue;

    const productName = (c[iName] ?? "").trim();
    const productCategory = (iCat >= 0 ? (c[iCat] ?? "").trim() : "") || productName;
    const region = (c[iReg] ?? "").trim();
    const unit = (c[iUnit] ?? "").trim();
    const periodLabel = (c[iPeriod] ?? "").trim();
    const periodEnd = (iPeriodEnd >= 0 ? (c[iPeriodEnd] ?? "").trim() : "") || `${periodLabel}`;
    const entityName = (c[iEntity] ?? "").trim();
    const sourceName = (c[iSrc] ?? "").trim();

    if (!productName || !region || !unit || !periodLabel || !entityName || !sourceName) {
      rejected.push({ rowNumber: i + 1, reason: "Kolom wajib kosong." });
      continue;
    }

    const rawBasis = (iBasis >= 0 ? (c[iBasis] ?? "").trim().toLowerCase() : "other") as MarketMeasurementBasis;
    const measurementBasis: MarketMeasurementBasis = validBases.has(rawBasis) ? rawBasis : "other";
    const rawScope = iScope >= 0 ? (c[iScope] ?? "").trim().toLowerCase() : "full_market";
    const marketScope: MarketScopeType =
      rawScope === "covered_peers_only" ? "covered_peers_only" : "full_market";

    const companyValue = iVal >= 0 ? parseOptionalNumber(c[iVal]) : null;
    const reportedSharePct = iRepShare >= 0 ? parseOptionalNumber(c[iRepShare]) : null;
    const totalMarketValue = iTotal >= 0 ? parseOptionalNumber(c[iTotal]) : null;

    if (companyValue === null && reportedSharePct === null) {
      rejected.push({
        rowNumber: i + 1,
        reason: "Minimal company_value atau reported_share_pct wajib diisi.",
      });
      continue;
    }
    if (reportedSharePct !== null && (reportedSharePct < 0 || reportedSharePct > 100)) {
      rejected.push({
        rowNumber: i + 1,
        reason: `reported_share_pct tidak valid (${reportedSharePct}).`,
      });
      continue;
    }

    const slug = `${productName}_${region}_${measurementBasis}_${unit}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 64);

    rows.push({
      marketId: `mkt_${slug}`,
      sectorCode: iSec >= 0 ? (c[iSec] ?? "").trim() || null : null,
      productCategory,
      productName,
      region,
      measurementBasis,
      unit,
      marketScope,
      marketDefinitionText:
        (iDef >= 0 ? (c[iDef] ?? "").trim() : "") ||
        `${productName} (${region}) — ${measurementBasisLabelId(measurementBasis)} dalam ${unit}`,
      periodLabel,
      periodEnd,
      ticker: iTicker >= 0 ? (c[iTicker] ?? "").trim().toUpperCase() || null : null,
      entityName,
      companyValue,
      reportedSharePct,
      totalMarketValue,
      isEstimate: iEst >= 0 ? ["true", "1", "yes", "ya"].includes((c[iEst] ?? "").trim().toLowerCase()) : false,
      estimateBasis: iEstBasis >= 0 ? (c[iEstBasis] ?? "").trim() || null : null,
      excludeFromPeerSum:
        iExcl >= 0 ? ["true", "1", "yes", "ya"].includes((c[iExcl] ?? "").trim().toLowerCase()) : false,
      sourceName,
      sourceUrl: iUrl >= 0 ? (c[iUrl] ?? "").trim() || null : null,
      publishedDate: iPub >= 0 ? (c[iPub] ?? "").trim() || null : null,
      methodologyNote: iMeth >= 0 ? (c[iMeth] ?? "").trim() || null : null,
    });
  }

  return { rows, rejected };
}
