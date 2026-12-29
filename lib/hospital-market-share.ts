/**
 * Indonesian Hospital Industry Market Share Dataset & Calculation Engine.
 * Covers all 14 IDX-listed hospital issuers with strict data classification,
 * comparability guards, and anti-double-counting consolidation rules.
 */

export type HospitalPeerGroup = "core" | "extended" | "subsidiary";

export type MarketShareClassification =
  | "reported_market_share"
  | "calculated_market_share"
  | "listed_peer_share"
  | "estimated_unit_share"
  | "internal_revenue_mix"
  | "operational_volume"
  | "specialty_revenue"
  | "segment_revenue"
  | "na";

export type DataValidationStatus =
  | "verified_research"
  | "needs_verification"
  | "rounded_estimate"
  | "restated_check"
  | "excluded_consolidation"
  | "na";

export const CLASSIFICATION_META: Record<
  MarketShareClassification,
  { label: string; shortLabel: string; definition: string; tone: "emerald" | "blue" | "amber" | "violet" | "slate" }
> = {
  reported_market_share: {
    label: "Reported Market Share",
    shortLabel: "Reported Share",
    definition: "Dilaporkan langsung oleh sumber perusahaan/industri.",
    tone: "emerald",
  },
  calculated_market_share: {
    label: "Calculated Market Share",
    shortLabel: "Calculated Share",
    definition: "Dihitung dari pembilang dan total pasar sebanding yang terverifikasi.",
    tone: "emerald",
  },
  listed_peer_share: {
    label: "Listed Peer Share",
    shortLabel: "Listed Peer Share",
    definition: "Pangsa di antara kelompok emiten RS tercatat (bukan pangsa pasar nasional).",
    tone: "blue",
  },
  estimated_unit_share: {
    label: "Estimated Unit Share",
    shortLabel: "Est. Unit Share",
    definition: "Proporsi jumlah fasilitas terhadap estimasi total rumah sakit nasional.",
    tone: "amber",
  },
  internal_revenue_mix: {
    label: "Internal Revenue Mix",
    shortLabel: "Internal Mix",
    definition: "Komposisi pendapatan internal perusahaan, bukan pangsa pasar eksternal.",
    tone: "violet",
  },
  operational_volume: {
    label: "Operational Volume",
    shortLabel: "Op. Volume",
    definition: "Jumlah pasien, kunjungan, tes lab, atau tindakan operasional.",
    tone: "slate",
  },
  specialty_revenue: {
    label: "Specialty Revenue",
    shortLabel: "Specialty Rev",
    definition: "Pendapatan layanan spesialis aktual perusahaan.",
    tone: "blue",
  },
  segment_revenue: {
    label: "Segment Revenue",
    shortLabel: "Segment Rev",
    definition: "Pendapatan segmen atau anak usaha layanan kesehatan spesifik.",
    tone: "blue",
  },
  na: {
    label: "N/A",
    shortLabel: "N/A",
    definition: "Data aktual belum tersedia atau belum terverifikasi.",
    tone: "slate",
  },
};

export const PRIORITY_SPECIALTIES = [
  "Oncology",
  "Cardiology",
  "Neuroscience",
  "Orthopedic",
  "Urology & Nephrology",
  "Gastroenterology",
  "Obstetrics & Gynecology",
  "Pediatrics",
  "Ophthalmology",
  "Diagnostics",
  "Fertility & IVF",
  "Medical Check-Up",
] as const;

export type HospitalSpecialtyCategory = (typeof PRIORITY_SPECIALTIES)[number];

export interface HospitalConsolidationRule {
  ticker: string;
  relatedTicker: string;
  relationship: "subsidiary_consolidated" | "equity_associate_check" | "diagnostics_subsidiary_check";
  excludeFromPeerSum: boolean;
  reason: string;
  accountingNote: string;
}

export interface HospitalHistoricalPoint {
  year: 2023 | 2024 | 2025;
  revenueIdrBn: number | null;
  corePeerSharePct: number | null;
  deltaPpVsPrior: number | null;
  isRestatedFlag: boolean;
  restatedNote: string | null;
}

export interface HospitalSpecialtyMetric {
  id: string;
  ticker: string;
  specialty: HospitalSpecialtyCategory;
  serviceLabel: string;
  metricName: string;
  value: number | null;
  displayValue: string;
  unit: string;
  periodLabel: string;
  classification: MarketShareClassification;
  validationStatus: DataValidationStatus;
  marketDefinition: string;
  numeratorLabel: string | null;
  denominatorLabel: string | null;
  percentage: number | null;
  sourceName: string;
  sourceUrl: string | null;
  sourcePage: string | null;
  note: string;
}

export interface HospitalBusinessAssetsProfile {
  activeFacilitiesCount: number | null;
  activeFacilitiesSummary: string;
  locationsSummary: string;
  operatingBeds: number | null;
  maxCapacityBeds: number | null;
  capacityDisplay: string;
  centersOfExcellence: string[];
  medicalTechnologies: string[];
  specialistDoctorsNote: string;
  patientVolumeSummary: string;
  clinicNetwork: string;
  partnershipsAndReferral: string;
  underConstruction: string[];
  expansionTargets: string[];
  operationalStatusSummary: string;
}

export interface HospitalIssuerRecord {
  ticker: string;
  companyId: string;
  brand: string;
  officialName: string;
  peerGroup: HospitalPeerGroup;
  excludedFromPeerSum: boolean;
  exclusionReason: string | null;
  /** FY 2025 Revenue in Rp miliar */
  revenue2025Bn: number | null;
  /** Historical FY 2023 & FY 2024 Revenue in Rp miliar (for Core Peers) */
  revenue2023Bn: number | null;
  revenue2024Bn: number | null;
  restatedNote: string | null;
  /** National hospital footprint */
  hospitals2025: number | null;
  operatingBeds: number | null;
  maxCapacityBeds: number | null;
  bedsReportedRaw: string;
  /** FY 2025 Outpatient visits (kunjungan rawat jalan) */
  outpatientVisits2025: number | null;
  outpatientVisitsIsRounded: boolean;
  outpatientVisitsNote: string | null;
  /** Competitive specialty profile */
  specialtySummary: string;
  specialtiesPresent: HospitalSpecialtyCategory[];
  oncologyAssets: string[];
  businessAssets: HospitalBusinessAssetsProfile;
  sourceName: string;
  sourceUrl: string | null;
  sourcePage: string | null;
  validationStatus: DataValidationStatus;
}

export interface HospitalMarketShareAuditRow {
  ticker: string;
  period: string;
  metric: string;
  unit: string;
  marketDefinition: string;
  numerator: string;
  denominator: string;
  percentage: string;
  shareType: MarketShareClassification;
  sourceName: string;
  sourceUrl: string | null;
  sourcePage: string | null;
  validationStatus: DataValidationStatus;
}

export interface HospitalBenchmarkRow {
  ticker: string;
  brand: string;
  officialName: string;
  peerGroup: HospitalPeerGroup;
  isActive: boolean;
  excludedFromPeerSum: boolean;
  exclusionReason: string | null;
  value: number | null;
  displayValue: string;
  sharePct: number | null;
  rank: number | null;
  isEstimateOrRounded: boolean;
  note: string | null;
}

export interface HospitalIssuerComputedView {
  activeIssuer: HospitalIssuerRecord;
  asOfPeriod: string;
  /** Summary headline KPIs */
  corePeerRevenueSharePct: number | null;
  corePeerRevenueRank: number | null;
  extendedPeerRevenueSharePct: number | null;
  extendedPeerRevenueRank: number | null;
  nationalUnitSharePct: number | null;
  nationalUnitRank: number | null;
  /** Denominators */
  corePeersTotalRevenue2025Bn: number;
  extendedPeersTotalRevenue2025Bn: number;
  nationalHospitalTotalUnits: number;
  corePeersTotalOutpatient2025: number;
  operatingBedsPeerTotal: number;
  maxCapacityPeerTotal: number;
  /** Historical 2023–2025 */
  historicalCorePeers: Array<{
    ticker: string;
    brand: string;
    isActive: boolean;
    points: HospitalHistoricalPoint[];
    twoYearDeltaPp: number | null;
  }>;
  historicalTotalsByYear: Array<{
    year: 2023 | 2024 | 2025;
    totalRevenueBn: number;
  }>;
  /** Benchmarks */
  revenueCoreBenchmark2025: HospitalBenchmarkRow[];
  revenueExtendedBenchmark2025: HospitalBenchmarkRow[];
  nationalUnitBenchmark2025: HospitalBenchmarkRow[];
  operatingBedsBenchmark2025: HospitalBenchmarkRow[];
  maxCapacityBenchmark2025: HospitalBenchmarkRow[];
  outpatientCoreBenchmark2025: HospitalBenchmarkRow[];
  /** Specialty & Oncology */
  activeSpecialtyMetrics: HospitalSpecialtyMetric[];
  allIndustrySpecialtyMetrics: HospitalSpecialtyMetric[];
  allIssuers: HospitalIssuerRecord[];
  /** Governance & Audit */
  consolidationRules: HospitalConsolidationRule[];
  indicativeUnverifiedClaims: Array<{
    title: string;
    claimText: string;
    reasonExcluded: string;
  }>;
  auditTrail: HospitalMarketShareAuditRow[];
}

export const NATIONAL_HOSPITALS_TOTAL_ESTIMATE = 3288;
export const CORE_PEERS_TOTAL_REVENUE_2025_BN = 32236.6;
export const EXTENDED_PEERS_TOTAL_REVENUE_2025_BN = 36252.1;
export const CORE_PEERS_TOTAL_OUTPATIENT_2025 = 19502829;

export const HOSPITAL_CONSOLIDATION_RULES: HospitalConsolidationRule[] = [
  {
    ticker: "RSGK",
    relatedTicker: "SAME",
    relationship: "subsidiary_consolidated",
    excludeFromPeerSum: true,
    reason:
      "RSGK (Grha Hospitals / Kedoya Adyaraya Tbk.) merupakan entitas anak yang pendapatannya (Rp470,00 miliar), jaringan 2 RS, dan 320 tempat tidur sudah terkonsolidasi penuh dalam laporan keuangan SAME (EMC Healthcare). RSGK tetap memiliki halaman detail sendiri namun dikeluarkan dari agregasi Core/Extended Peer dan National Unit agar tidak terjadi double counting.",
    accountingNote: "Konsolidasi penuh (PSAK 65 / IFRS 10) ke dalam SAME.",
  },
  {
    ticker: "JECX",
    relatedTicker: "SAME",
    relationship: "equity_associate_check",
    excludeFromPeerSum: false,
    reason:
      "Periksa kepemilikan dan metode akuntansi antara SAME dan JECX pada setiap periode laporan. Pada FY 2025 JECX disajikan terpisah di Extended Peers (Rp926,76 miliar) dengan asumsi tidak dikonsolidasi penuh ke dalam pendapatan SAME; verifikasi catatan investasi entitas asosiasi pada LK audit.",
    accountingNote: "Verifikasi metode ekuitas vs konsolidasi penuh berdasarkan periode laporan.",
  },
  {
    ticker: "BMHS",
    relatedTicker: "DGNS",
    relationship: "diagnostics_subsidiary_check",
    excludeFromPeerSum: false,
    reason:
      "DGNS (Diagnos Laboratorium Utama Tbk.) adalah entitas anak diagnostik yang terkonsolidasi dalam BMHS (Bundamedik). Volume tes laboratorium (957.447 tes) dan pendapatan diagnostik tidak boleh dijumlahkan ganda jika BMHS dan DGNS dibandingkan bersamaan.",
    accountingNote: "Konsolidasi anak usaha diagnostik DGNS dalam laporan konsolidasi BMHS.",
  },
];

export const INDICATIVE_UNVERIFIED_CLAIMS = [
  {
    title: "Klaim Indikatif Pangsa Oncology ~40%",
    claimText:
      "Beberapa publikasi/presentasi industri menyebut estimasi pangsa layanan oncology tertentu sekitar ~40% pada segmen swasta premium.",
    reasonExcluded:
      "Belum tersedia pembilang pasien/pendapatan oncology teraudit dan penyebut total pasar oncology nasional yang sebanding. Dipisahkan dari data aktual; status Oncology Market Share aktual tetap 'Data belum tersedia'.",
  },
  {
    title: "Estimasi Pasar Rumah Sakit / Oncology USD 2,1 Miliar",
    claimText:
      "Estimasi ukuran pasar layanan kesehatan/oncology sebesar USD 2,1 miliar dari riset pasar sekunder.",
    reasonExcluded:
      "Definisi cakupan pasar, kurs konversi, tahun basis, dan metodologi riset sekunder belum diverifikasi terhadap data primer Kemenkes / BPJS Kesehatan. Tidak digunakan sebagai penyebut market share aktual.",
  },
];

export const HOSPITAL_ISSUERS: HospitalIssuerRecord[] = [
  {
    ticker: "SILO",
    companyId: "idx_silo",
    brand: "Siloam Hospitals",
    officialName: "Siloam International Hospitals Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 11191.0,
    revenue2024Bn: 12208.0,
    revenue2025Bn: 12847.0,
    restatedNote: "Periksa konsistensi penyajian pendapatan neto vs bruto (jasa dokter) pada LK audit FY2023–FY2025.",
    hospitals2025: 41,
    operatingBeds: 4310,
    maxCapacityBeds: 7906,
    bedsReportedRaw: "4.310 operasional / 7.906 kapasitas",
    outpatientVisits2025: 4350035,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Kunjungan rawat jalan FY 2025 (outpatient visits).",
    specialtySummary:
      "MRCCC Oncology, 4 RS dengan Oncology CoE, 6 LINAC, 2 PET-CT, cardiovascular, neuroscience, orthopedic",
    specialtiesPresent: [
      "Oncology",
      "Cardiology",
      "Neuroscience",
      "Orthopedic",
      "Urology & Nephrology",
      "Gastroenterology",
      "Obstetrics & Gynecology",
      "Pediatrics",
      "Diagnostics",
      "Medical Check-Up",
    ],
    oncologyAssets: [
      "MRCCC Siloam Hospitals Semanggi (flagship Oncology Center)",
      "4 Rumah Sakit dengan Oncology Center of Excellence (CoE)",
      "6 unit LINAC radioterapi aktif",
      "2 unit PET-CT scan",
    ],
    businessAssets: {
      activeFacilitiesCount: 41,
      activeFacilitiesSummary: "41 rumah sakit aktif tersebar di seluruh Indonesia (Jabodetabek & luar Jawa).",
      locationsSummary: "Nasional — Jabodetabek, Jawa, Sumatera, Kalimantan, Sulawesi, Bali, Nusa Tenggara, Maluku.",
      operatingBeds: 4310,
      maxCapacityBeds: 7906,
      capacityDisplay: "4.310 tempat tidur operasional / 7.906 kapasitas maksimum",
      centersOfExcellence: [
        "MRCCC Oncology (4 RS Oncology CoE)",
        "Cardiovascular & Heart Center",
        "Neuroscience (Gamma Knife Center)",
        "Orthopedic & Spine",
        "Urology & Kidney Transplant Center",
      ],
      medicalTechnologies: [
        "6 unit LINAC radioterapi",
        "2 unit PET-CT",
        "Gamma Knife (>2.000 prosedur kumulatif)",
        "Transplantasi ginjal (496 tindakan kumulatif 2017–2025)",
      ],
      specialistDoctorsNote: "Jaringan dokter spesialis & subspesialis terbesar di segmen RS swasta premium (verifikasi jumlah aktual di AR FY2025).",
      patientVolumeSummary: "4.350.035 kunjungan rawat jalan FY 2025; 496 transplantasi ginjal (2017–2025); >2.000 Gamma Knife (kumulatif).",
      clinicNetwork: "Jaringan klinik satelit & layanan diagnostik terintegrasi Siloam.",
      partnershipsAndReferral: "Rujukan nasional lintas 41 RS, korporasi/asuransi swasta, dan sebagian fasilitas BPJS.",
      underConstruction: ["Pengembangan kapasitas bed dan ekspansi fasilitas Oncology & CoE eksisting."],
      expansionTargets: ["Penambahan kapasitas bed bertahap dari 4.310 operasional menuju potensi 7.906 kapasitas terpasang."],
      operationalStatusSummary: "41 RS operasional aktif; fokus optimalisasi kompleksitas kasus (high-acuity CoE).",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 SILO)",
    sourceUrl: "https://www.siloamhospitals.com/investor-relations",
    sourcePage: "Annual Report / Public Expose FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "HEAL",
    companyId: "idx_heal",
    brand: "Hermina Hospitals",
    officialName: "Medikaloka Hermina Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 5784.0,
    revenue2024Bn: 6717.0,
    revenue2025Bn: 7133.5,
    restatedNote: "Periksa konsistensi reklasifikasi pendapatan BPJS & non-BPJS FY2023–FY2025.",
    hospitals2025: 52,
    operatingBeds: 8666,
    maxCapacityBeds: null,
    bedsReportedRaw: "8.666 operasional",
    outpatientVisits2025: 8987107,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Kunjungan rawat jalan FY 2025 (volume tertinggi di antara Core Peers).",
    specialtySummary: "Ibu & Anak, Oncology, Fertility, Stroke Center, Robotic Rehabilitation",
    specialtiesPresent: [
      "Obstetrics & Gynecology",
      "Pediatrics",
      "Oncology",
      "Fertility & IVF",
      "Neuroscience",
      "Cardiology",
      "Orthopedic",
      "Medical Check-Up",
    ],
    oncologyAssets: [
      "Layanan Oncology & kemoterapi terintegrasi pada RS jaringan utama Hermina",
      "Pengembangan CoE Oncology sebagai diversifikasi dari basis Ibu & Anak",
    ],
    businessAssets: {
      activeFacilitiesCount: 52,
      activeFacilitiesSummary: "52 rumah sakit aktif — jaringan RS swasta dengan jumlah unit & bed operasional terbesar di IDX.",
      locationsSummary: "Nasional — Jabodetabek, Jawa Barat, Jawa Tengah, Jawa Timur, Sumatera, Kalimantan, Sulawesi, IKN.",
      operatingBeds: 8666,
      maxCapacityBeds: null,
      capacityDisplay: "8.666 tempat tidur operasional (kapasitas maksimum N/A)",
      centersOfExcellence: [
        "Ibu & Anak (Obstetrics, Gynecology & Pediatrics)",
        "Oncology",
        "Fertility Center",
        "Stroke Center",
        "Robotic Rehabilitation",
      ],
      medicalTechnologies: ["Robotic Rehabilitation", "Fasilitas Stroke Center", "Layanan Kemoterapi & Oncology"],
      specialistDoctorsNote: "Model kemitraan dokter spesialis (doctor-partner ownership) di mayoritas cabang RS.",
      patientVolumeSummary: "8.987.107 kunjungan rawat jalan FY 2025 (46,08% Core Peer Outpatient Share).",
      clinicNetwork: "Klinik rujukan primer & layanan poliklinik eksekutif/BPJS terintegrasi.",
      partnershipsAndReferral: "Mitra utama BPJS Kesehatan dengan penetrasi pasien JKN & eksekutif swasta yang luas.",
      underConstruction: ["Pembangunan & perluasan kapasitas RS baru di kota tier-2 dan tier-3."],
      expansionTargets: ["Ekspansi jaringan menuju >55 RS dengan penambahan layanan spesialistik high-acuity."],
      operationalStatusSummary: "52 RS operasional aktif; pemimpin skala fasilitas dan volume kunjungan pasien.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 HEAL)",
    sourceUrl: "https://herminahospitals.com/en/investor-relations",
    sourcePage: "Annual Report / Corporate Presentation FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "MIKA",
    companyId: "idx_mika",
    brand: "Mitra Keluarga",
    officialName: "Mitra Keluarga Karyasehat Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 4264.28,
    revenue2024Bn: 4874.37,
    revenue2025Bn: 5368.32,
    restatedNote: "Periksa konsistensi periode dan konsolidasi jaringan Kasih Group FY2023–FY2025.",
    hospitals2025: 32,
    operatingBeds: 4248,
    maxCapacityBeds: 5161,
    bedsReportedRaw: "4.248 operasional / 5.161 kapasitas",
    outpatientVisits2025: 2900000,
    outpatientVisitsIsRounded: true,
    outpatientVisitsNote: "Angka pembulatan dari riset (~2,90 juta). Verifikasi jumlah kunjungan aktual pada AR/LK FY 2025 sebelum menghitung ulang.",
    specialtySummary:
      "MIRACLE Oncology, HAVE Cardiology, BINAR Brain & Spine, Orthopedic, Urology, Digestive, MBrio IVF",
    specialtiesPresent: [
      "Oncology",
      "Cardiology",
      "Neuroscience",
      "Orthopedic",
      "Urology & Nephrology",
      "Gastroenterology",
      "Fertility & IVF",
      "Obstetrics & Gynecology",
      "Pediatrics",
      "Medical Check-Up",
    ],
    oncologyAssets: [
      "MIRACLE (Mitra Keluarga Radiotherapy & Oncology Center)",
      "Layanan radioterapi, bedah onkologi, dan kemoterapi terpadu",
    ],
    businessAssets: {
      activeFacilitiesCount: 32,
      activeFacilitiesSummary: "32 rumah sakit aktif (Mitra Keluarga & Kasih Group).",
      locationsSummary: "Terkonsentrasi di Jabodetabek, Jawa Barat (Bekasi/Cikarang/Depok), Jawa Tengah, dan Surabaya/Jawa Timur.",
      operatingBeds: 4248,
      maxCapacityBeds: 5161,
      capacityDisplay: "4.248 tempat tidur operasional / 5.161 kapasitas maksimum",
      centersOfExcellence: [
        "MIRACLE Oncology",
        "HAVE Cardiology (100 prosedur MICS Mei–Des 2025)",
        "BINAR Brain & Spine",
        "Orthopedic & Urology",
        "Digestive Center",
        "MBrio IVF",
      ],
      medicalTechnologies: ["Minimally Invasive Cardiac Surgery (MICS)", "Radioterapi MIRACLE", "Teknologi IVF MBrio"],
      specialistDoctorsNote: "Basis dokter spesialis tetap yang kuat dengan produktivitas margin tinggi.",
      patientVolumeSummary: "~2.900.000* kunjungan rawat jalan FY 2025 (pembulatan); 100 prosedur MICS (Mei–Des 2025).",
      clinicNetwork: "Jaringan poliklinik spesialis & rujukan Kasih Group.",
      partnershipsAndReferral: "Bauran kuat pasien swasta/asuransi korporasi (Mitra Keluarga) dan BPJS selektif (Kasih).",
      underConstruction: ["Konstruksi rumah sakit baru di koridor pertumbuhan Jabodetabek & Jawa."],
      expansionTargets: ["Penambahan 2–3 RS baru per tahun serta ekspansi kapasitas menuju 5.161 bed terpasang."],
      operationalStatusSummary: "32 RS operasional aktif; tren pangsa pendapatan Core Peers meningkat konsisten 2023–2025 (+0,92 pp).",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 MIKA)",
    sourceUrl: "https://www.mitrakeluarga.com/investor-relation",
    sourcePage: "Annual Report / Public Expose FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "SRAJ",
    companyId: "idx_sraj",
    brand: "Mayapada Healthcare",
    officialName: "Sejahteraraya Anugrahjaya Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 2503.17,
    revenue2024Bn: 2340.43,
    revenue2025Bn: 2589.44,
    restatedNote: "Perhatikan penurunan pendapatan FY2024 (Rp2.340,43 M) dan rebound FY2025 (Rp2.589,44 M); verifikasi pos restated/discontinued jika ada.",
    hospitals2025: 7,
    operatingBeds: 864,
    maxCapacityBeds: null,
    bedsReportedRaw: "864 operasional",
    outpatientVisits2025: 651871,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Kunjungan rawat jalan FY 2025; terpisah dari 37.904 pasien Medical Check-Up.",
    specialtySummary:
      "Oncology, Tahir Neuroscience, Tahir Uro-Nephrology, Cardiovascular, Gastrohepatology, Autoimmune",
    specialtiesPresent: [
      "Oncology",
      "Neuroscience",
      "Urology & Nephrology",
      "Cardiology",
      "Gastroenterology",
      "Orthopedic",
      "Medical Check-Up",
    ],
    oncologyAssets: [
      "Oncology Center Mayapada Hospital (kemoterapi, bedah onkologi, dan diagnostik terintegrasi)",
      "Kolaborasi klinis internasional untuk kasus kompleks (high-acuity)",
    ],
    businessAssets: {
      activeFacilitiesCount: 7,
      activeFacilitiesSummary: "7 rumah sakit aktif berfokus pada segmen menengah-atas & kasus kompleks (high-acuity).",
      locationsSummary: "Jakarta Selatan, Tangerang, Kuningan, Bogor, Surabaya, Bandung, Nusantara/IKN.",
      operatingBeds: 864,
      maxCapacityBeds: null,
      capacityDisplay: "864 tempat tidur operasional (kapasitas maksimum N/A)",
      centersOfExcellence: [
        "Oncology Center",
        "Tahir Neuroscience Center",
        "Tahir Uro-Nephrology Center",
        "Cardiovascular Center",
        "Gastrohepatology Center",
        "Autoimmune Center",
      ],
      medicalTechnologies: ["Fasilitas bedah kompleks Neuro & Uro-Nephrology", "Cath Lab & Cardiovascular", "Layanan MCU terpadu"],
      specialistDoctorsNote: "Tim dokter multidisiplin untuk kasus tersier (Neuro, Cardio, Oncology, Autoimmune).",
      patientVolumeSummary: "651.871 kunjungan rawat jalan FY 2025; 37.904 pasien Medical Check-Up (volume operasional).",
      clinicNetwork: "Layanan klinik korporasi & Medical Check-Up Mayapada.",
      partnershipsAndReferral: "Kemitraan strategis dengan Apollo Hospitals / institusi medis internasional & jaringan asuransi premium.",
      underConstruction: ["Pengembangan fasilitas ekspansi (termasuk proyek RS internasional / Batam & perluasan unit aktif)."],
      expansionTargets: ["Peningkatan utilisasi 7 RS aktif dan ekspansi RS flagship baru di kawasan ekonomi khusus."],
      operationalStatusSummary: "7 RS operasional aktif dengan revenue per RS tinggi (Rp369,9 M/RS pada FY2025).",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 SRAJ)",
    sourceUrl: "https://mayapadahospital.com/investor-relation",
    sourcePage: "Annual Report / Public Expose FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "PRAY",
    companyId: "idx_pray",
    brand: "Primaya Hospital",
    officialName: "Famon Awal Bros Sedaya Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 1839.2,
    revenue2024Bn: 2103.06,
    revenue2025Bn: 2436.37,
    restatedNote: "Periksa konsistensi konsolidasi segmen Westerindo & EyeQu pada FY2023–FY2025.",
    hospitals2025: 20,
    operatingBeds: null,
    maxCapacityBeds: 3000,
    bedsReportedRaw: ">3.000 kapasitas",
    outpatientVisits2025: 1884238,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Kunjungan rawat jalan FY 2025 (9,66% Core Peer Outpatient Share).",
    specialtySummary:
      "Cancer Center, Heart & Vascular, Brain & Spine, Urology, Orthopedic, EyeQu, Smart Fertility",
    specialtiesPresent: [
      "Oncology",
      "Cardiology",
      "Neuroscience",
      "Urology & Nephrology",
      "Orthopedic",
      "Ophthalmology",
      "Fertility & IVF",
      "Diagnostics",
      "Medical Check-Up",
    ],
    oncologyAssets: [
      "Primaya Cancer Center pada jaringan rumah sakit utama",
      "Layanan deteksi dini, bedah onkologi, dan terapi sistemik",
    ],
    businessAssets: {
      activeFacilitiesCount: 20,
      activeFacilitiesSummary: "20 rumah sakit aktif Primaya Hospital Group.",
      locationsSummary: "Jabodetabek, Jawa Barat, Jawa Tengah, Sumatera, Kalimantan, Sulawesi (Makassar/Sorowako).",
      operatingBeds: null,
      maxCapacityBeds: 3000,
      capacityDisplay: ">3.000 tempat tidur kapasitas (operating beds belum dipisah; tidak dicampur)",
      centersOfExcellence: [
        "Cancer Center",
        "Heart & Vascular Center",
        "Brain & Spine Center",
        "Urology & Orthopedic",
        "EyeQu (Ophthalmology — pendapatan segmen Rp4,15 M)",
        "Smart Fertility",
        "Klinik Westerindo (Diagnostics/MCU — pendapatan segmen Rp206,10 M)",
      ],
      medicalTechnologies: ["Fasilitas Heart & Vascular", "EyeQu LASIK/Ophthalmology", "Laboratorium & MCU Westerindo"],
      specialistDoctorsNote: "Jaringan dokter spesialis terintegrasi lintas 20 RS dan klinik penunjang.",
      patientVolumeSummary: "1.884.238 kunjungan rawat jalan FY 2025; pertumbuhan pangsa pendapatan Core Peers +0,78 pp (2023–2025).",
      clinicNetwork: "Jaringan Klinik Westerindo (Rp206,10 M) & klinik mata EyeQu (Rp4,15 M).",
      partnershipsAndReferral: "Kemitraan korporasi, asuransi swasta, BPJS Kesehatan, dan rujukan diagnostik Westerindo.",
      underConstruction: ["Pengembangan cabang RS baru dan perluasan kapasitas CoE eksisting."],
      expansionTargets: ["Ekspansi jaringan RS & klinik spesialis EyeQu/Smart Fertility secara selektif."],
      operationalStatusSummary: "20 RS operasional aktif dengan momentum pertumbuhan pendapatan tercepat di Core Peers.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 PRAY)",
    sourceUrl: "https://primayahospital.com/investor-relations",
    sourcePage: "Annual Report / LK FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "SAME",
    companyId: "idx_same",
    brand: "EMC Healthcare",
    officialName: "Sarana Meditama Metropolitan Tbk.",
    peerGroup: "core",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: 1531.66,
    revenue2024Bn: 1706.38,
    revenue2025Bn: 1861.97,
    restatedNote: "Mengkonsolidasikan RSGK (Grha Kedoya & Cibitung). Verifikasi metode akuntansi terhadap JECX pada LK audit FY2025.",
    hospitals2025: 8,
    operatingBeds: null,
    maxCapacityBeds: 1428,
    bedsReportedRaw: "1.428 kapasitas maksimum",
    outpatientVisits2025: 729578,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Kunjungan rawat jalan FY 2025 (konsolidasi EMC Healthcare termasuk RSGK).",
    specialtySummary: "Oncology, PET/CT, Cardiovascular, Neuroscience, Orthopedic, Digestive, Urology",
    specialtiesPresent: [
      "Oncology",
      "Cardiology",
      "Neuroscience",
      "Orthopedic",
      "Gastroenterology",
      "Urology & Nephrology",
      "Diagnostics",
    ],
    oncologyAssets: [
      "EMC Oncology Center (termasuk fasilitas PET/CT scan)",
      "Layanan bedah onkologi & kedokteran nuklir terpadu",
    ],
    businessAssets: {
      activeFacilitiesCount: 8,
      activeFacilitiesSummary: "8 rumah sakit aktif EMC Healthcare (sudah mencakup 2 RS milik entitas anak RSGK).",
      locationsSummary: "Jabodetabek & Jawa Barat (Alam Sutera, Sentul, Pulomas, Tangerang, Pekayon, Cikarang, Grha Kedoya, Cibitung).",
      operatingBeds: null,
      maxCapacityBeds: 1428,
      capacityDisplay: "1.428 kapasitas maksimum (operating beds belum dipisah; tidak dicampur)",
      centersOfExcellence: [
        "Oncology & PET/CT",
        "Cardiovascular Center",
        "Neuroscience & Spine",
        "Orthopedic & Sports Medicine",
        "Digestive & Bariatric Surgery (>1.200 operasi kumulatif 10 tahun)",
        "Urology Center",
      ],
      medicalTechnologies: ["PET/CT Scan", "Bariatric Surgery (>1.200 tindakan kumulatif 10 tahun)", "Cath Lab & Bedah Minimal Invasif"],
      specialistDoctorsNote: "Dokter spesialis & konsultan lintas 8 RS EMC di klaster Jabodetabek.",
      patientVolumeSummary: "729.578 kunjungan rawat jalan FY 2025; >1.200 tindakan bedah bariatrik (kumulatif 10 tahun).",
      clinicNetwork: "Terintegrasi dalam ekosistem kesehatan Emtek Group (termasuk afiliasi/investasi JECX — verifikasi metode akuntansi).",
      partnershipsAndReferral: "Sinergi ekosistem Emtek, asuransi swasta, korporasi, dan rujukan spesialis Jabodetabek.",
      underConstruction: ["Pengembangan fasilitas diagnostik lanjutan dan optimalisasi kapasitas bed eksisting."],
      expansionTargets: ["Peningkatan okupansi & kompleksitas kasus pada 8 RS aktif di Jabodetabek."],
      operationalStatusSummary: "8 RS operasional aktif; mengkonsolidasikan RSGK (2 RS, Rp470 M) secara penuh.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2023–2025 SAME)",
    sourceUrl: "https://www.emc.id/en/investor-relations",
    sourcePage: "Annual Report / LK FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "BMHS",
    companyId: "idx_bmhs",
    brand: "Bundamedik",
    officialName: "Bundamedik Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: 1614.34,
    restatedNote: "Mengkonsolidasikan entitas anak diagnostik DGNS (Diagnos Laboratorium Utama). Hindari double counting jika dibandingkan dengan DGNS.",
    hospitals2025: null,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "601 (klasifikasi operasional/kapasitas perlu verifikasi)",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "Bunda, Morula IVF, Robotic Surgery, Genomic Testing, Diagnostics",
    specialtiesPresent: [
      "Fertility & IVF",
      "Obstetrics & Gynecology",
      "Pediatrics",
      "Diagnostics",
      "Urology & Nephrology",
    ],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: null,
      activeFacilitiesSummary: "Jaringan RSIA/RSU Bunda, klinik fertilitas Morula IVF, dan laboratorium Diagnos (DGNS); jumlah unit RS FY2025 N/A pada dataset awal.",
      locationsSummary: "Jakarta (Menteng, Margonda, BIC), Padang, Palembang, Bali, dan jejaring klinik Morula IVF nasional.",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "601 tempat tidur (status operasional vs kapasitas maksimum perlu verifikasi)",
      centersOfExcellence: [
        "Morula IVF Indonesia (Reported Share 41,0% Q4 2025 — perlu verifikasi)",
        "Layanan Ibu & Anak Bunda (51% Internal Revenue Mix)",
        "Robotic Surgery",
        "Genomic Testing & Diagnostics (DGNS — 957.447 tes lab)",
        "Kidney Transplant (8 tindakan)",
      ],
      medicalTechnologies: ["Robotic Surgery", "Teknologi IVF Morula", "Genomic Testing & Laboratorium DGNS"],
      specialistDoctorsNote: "Spesialis Obgyn, Fertilitas (KFER), Pediatri, dan bedah robotik.",
      patientVolumeSummary: "957.447 tes laboratorium (Diagnostics); 8 tindakan transplantasi ginjal; 51% bauran pendapatan Ibu & Anak.",
      clinicNetwork: "Jaringan klinik fertilitas Morula IVF dan cabang laboratorium Diagnos (DGNS).",
      partnershipsAndReferral: "Ekosistem kesehatan keluarga terintegrasi (RS Bunda + Morula IVF + Diagnos).",
      underConstruction: ["Pengembangan layanan fertilitas, genomik, dan ekspansi kapasitas RS Bunda."],
      expansionTargets: ["Optimalisasi ekosistem IVF, bedah robotik, dan layanan diagnostik berbasis genomik."],
      operationalStatusSummary: "Aktif sebagai jaringan ekosistem kesehatan ibu-anak, IVF, dan diagnostik (konsolidasi DGNS).",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2025 BMHS)",
    sourceUrl: "https://bmhs.co.id/investor-relations",
    sourcePage: "Annual Report / Public Expose Q4 2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "MTMH",
    companyId: "idx_mtmh",
    brand: "Murni Teguh Hospitals",
    officialName: "Murni Sadar Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: 1360.0,
    restatedNote: null,
    hospitals2025: 11,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "1.326 (klasifikasi operasional/kapasitas perlu verifikasi)",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "Oncology, Cardiovascular, Stem Cell",
    specialtiesPresent: ["Oncology", "Cardiology", "Neuroscience", "Diagnostics"],
    oncologyAssets: [
      "Murni Teguh Memorial Hospital — pusat rujukan Oncology & radioterapi utama di Sumatera Utara",
      "Pengembangan layanan Cardiovascular & Stem Cell",
    ],
    businessAssets: {
      activeFacilitiesCount: 11,
      activeFacilitiesSummary: "11 rumah sakit aktif Murni Teguh Hospitals.",
      locationsSummary: "Berbasis kuat di Medan / Sumatera Utara serta ekspansi ke Jakarta, Tangerang, Bandung, dan Bali.",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "1.326 tempat tidur (status operasional vs kapasitas maksimum perlu verifikasi)",
      centersOfExcellence: ["Oncology Center", "Cardiovascular Center", "Stem Cell Therapy"],
      medicalTechnologies: ["Radioterapi Oncology", "Cath Lab Cardiovascular", "Fasilitas Stem Cell"],
      specialistDoctorsNote: "Dokter spesialis onkologi dan kardiologi dengan basis rujukan kuat di Sumatera.",
      patientVolumeSummary: "Pendapatan FY 2025 Rp1.360,00 miliar (3,75% Extended Peer Share); data volume kunjungan N/A.",
      clinicNetwork: "Klinik rujukan & layanan penunjang di wilayah Sumatera dan Jawa.",
      partnershipsAndReferral: "Rujukan oncology & jantung untuk pasien BPJS dan swasta di Sumatera Utara & sekitarnya.",
      underConstruction: ["Pengembangan fasilitas RS baru dan peningkatan kapasitas oncology/cardio."],
      expansionTargets: ["Ekspansi selektif jaringan RS di luar Sumatera."],
      operationalStatusSummary: "11 RS operasional aktif; pemain kunci Oncology & Cardiovascular di Sumatera.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2025 MTMH)",
    sourceUrl: "https://www.rsmurniteguh.com/investor-relation",
    sourcePage: "Annual Report FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "RSGK",
    companyId: "idx_rsgk",
    brand: "Grha Hospitals",
    officialName: "Kedoya Adyaraya Tbk.",
    peerGroup: "subsidiary",
    excludedFromPeerSum: true,
    exclusionReason:
      "Dikeluarkan dari agregasi Core Peer, Extended Peer, dan National Unit Share karena pendapatan (Rp470,00 miliar), 2 RS, dan 320 bed RSGK sudah terkonsolidasi penuh dalam SAME (EMC Healthcare).",
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: 470.0,
    restatedNote: "Entitas anak terkonsolidasi penuh di SAME. Angka Rp470,00 miliar adalah standalone RSGK dan tidak dijumlahkan ulang ke total industri.",
    hospitals2025: 2,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "320 (terkonsolidasi dalam kapasitas SAME)",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Volume kunjungan sudah tergabung dalam konsolidasi SAME.",
    specialtySummary: "Grha Kedoya, Cibitung, layanan spesialis EMC",
    specialtiesPresent: ["Oncology", "Cardiology", "Orthopedic", "Gastroenterology", "Urology & Nephrology"],
    oncologyAssets: ["Integrasi layanan spesialis & rujukan oncology bersama jaringan EMC Healthcare (SAME)"],
    businessAssets: {
      activeFacilitiesCount: 2,
      activeFacilitiesSummary: "2 rumah sakit aktif: RS Grha Kedoya (Jakarta Barat) & RS Grha MM2100 (Cibitung) — terkonsolidasi di SAME.",
      locationsSummary: "Jakarta Barat (Kedoya) dan Bekasi/Cibitung (Kawasan Industri MM2100).",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "320 tempat tidur (terkonsolidasi dalam SAME; tidak dijumlahkan ganda)",
      centersOfExcellence: ["Layanan Spesialis EMC Healthcare", "Trauma & Kawasan Industri (Cibitung)", "Layanan Bedah & Penyakit Dalam"],
      medicalTechnologies: ["Terintegrasi dengan platform diagnostik & layanan spesialis EMC Healthcare"],
      specialistDoctorsNote: "Dokter spesialis terintegrasi dalam ekosistem klinis EMC Healthcare.",
      patientVolumeSummary: "Pendapatan standalone Rp470,00 miliar FY 2025 (excluded dari agregasi peer untuk mencegah double counting dengan SAME).",
      clinicNetwork: "Terintegrasi dengan jaringan EMC Healthcare.",
      partnershipsAndReferral: "Rujukan korporasi kawasan industri MM2100 & asuransi swasta Jakarta Barat.",
      underConstruction: ["Optimalisasi fasilitas dan sinergi operasional dengan induk SAME."],
      expansionTargets: ["Peningkatan okupansi & efisiensi dalam grup EMC Healthcare."],
      operationalStatusSummary: "2 RS operasional aktif; entitas anak terkonsolidasi penuh di SAME.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2025 RSGK & SAME)",
    sourceUrl: null,
    sourcePage: "Laporan Keuangan RSGK & Catatan Konsolidasi SAME FY2025",
    validationStatus: "excluded_consolidation",
  },
  {
    ticker: "JECX",
    companyId: "idx_jecx",
    brand: "JEC Eye Hospitals & Clinics",
    officialName: "Nitrasanata Dharma Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: 926.76,
    restatedNote: "Periksa hubungan kepemilikan & metode akuntansi antara SAME dan JECX pada LK audit periode berjalan.",
    hospitals2025: 5,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "N/A (RS & Klinik Khusus Mata — fokus tindakan rawat jalan/one-day care)",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: "Memiliki 564.526 kunjungan layanan Ophthalmology (disajikan di kategori Specialty / Operational Volume, tidak dicampur ke Core Peer RS umum).",
    specialtySummary: "Ophthalmology, Cataract, Retina, LASIK/SMILE",
    specialtiesPresent: ["Ophthalmology"],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: 5,
      activeFacilitiesSummary: "5 rumah sakit khusus mata JEC ditambah jejaring klinik mata spesialis.",
      locationsSummary: "Jakarta (Kedoya, Menteng), Bekasi, Surabaya, Semarang, Makassar, dan kota besar lainnya.",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "N/A (model layanan mata one-day care / bedah refraktif)",
      centersOfExcellence: ["Ophthalmology Center", "Cataract & Refractive Surgery (LASIK/SMILE)", "Retina & Glaucoma Service"],
      medicalTechnologies: ["LASIK / ReLEx SMILE", "Fakoemulsifikasi Katarak", "Diagnostik Retina Lanjutan"],
      specialistDoctorsNote: "Tim dokter spesialis mata (Sp.M) & subspesialis retina, katarak, glaukoma, dan kornea.",
      patientVolumeSummary: "564.526 kunjungan Ophthalmology; pendapatan layanan Ophthalmology Rp926,76 miliar FY 2025.",
      clinicNetwork: "Jejaring klinik mata JEC (JEC Eye Clinics) di berbagai kota.",
      partnershipsAndReferral: "Rujukan nasional subspesialis mata; verifikasi relasi investasi dengan SAME.",
      underConstruction: ["Pengembangan klinik mata & pusat bedah refraktif baru."],
      expansionTargets: ["Ekspansi jaringan klinik & RS mata di kota-kota tier-1 dan tier-2."],
      operationalStatusSummary: "5 RS mata aktif (0,15% estimasi unit nasional); pemimpin khusus Ophthalmology di IDX.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / Prospektus / LK FY 2025 JECX)",
    sourceUrl: "https://jec.co.id",
    sourcePage: "Laporan Keuangan / Prospektus JECX FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "DKHH",
    companyId: "idx_dkhh",
    brand: "DKH Hospitals",
    officialName: "Cipta Sarana Medika Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: null,
    restatedNote: "Data pendapatan FY 2025 belum tersedia (N/A) pada dataset awal.",
    hospitals2025: 3,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "387 (klasifikasi operasional/kapasitas perlu verifikasi)",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "General Hospital, ICU, NICU, PICU",
    specialtiesPresent: ["Obstetrics & Gynecology", "Pediatrics", "Medical Check-Up"],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: 3,
      activeFacilitiesSummary: "3 rumah sakit umum aktif DKH Hospitals.",
      locationsSummary: "Jawa Barat & sekitarnya (verifikasi rincian lokasi cabang di prospektus/AR).",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "387 tempat tidur (status operasional vs kapasitas maksimum perlu verifikasi)",
      centersOfExcellence: ["General Hospital Services", "ICU / NICU / PICU"],
      medicalTechnologies: ["Fasilitas perawatan intensif ICU, NICU, dan PICU"],
      specialistDoctorsNote: "Dokter spesialis dasar dan penunjang layanan rumah sakit umum.",
      patientVolumeSummary: "Data pendapatan & volume kunjungan FY 2025 belum tersedia (N/A).",
      clinicNetwork: "Layanan rawat jalan & IGD pada 3 unit rumah sakit.",
      partnershipsAndReferral: "Layanan BPJS Kesehatan & pasien umum/swasta regional.",
      underConstruction: ["Verifikasi rencana penambahan unit/bed dari prospektus IPO & AR terbaru."],
      expansionTargets: ["Pengembangan kapasitas layanan intensif dan cabang regional."],
      operationalStatusSummary: "3 RS aktif (0,09% estimasi unit nasional); data pendapatan FY 2025 N/A.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (DKHH)",
    sourceUrl: null,
    sourcePage: "Prospektus / Laporan Emiten DKHH (perlu verifikasi LK FY2025)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "RSCH",
    companyId: "idx_rsch",
    brand: "Charlie Hospital",
    officialName: "Charlie Hospital Semarang Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: 114.4,
    restatedNote: null,
    hospitals2025: null,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "N/A",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "General Hospital",
    specialtiesPresent: ["Medical Check-Up"],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: null,
      activeFacilitiesSummary: "Jaringan rumah sakit umum Charlie Hospital (jumlah unit & bed FY 2025 N/A pada dataset awal).",
      locationsSummary: "Semarang / Kendal & Demak, Jawa Tengah.",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "N/A",
      centersOfExcellence: ["General Hospital Services"],
      medicalTechnologies: ["Fasilitas diagnostik & layanan rumah sakit umum regional"],
      specialistDoctorsNote: "Dokter spesialis layanan dasar & rujukan regional Jawa Tengah.",
      patientVolumeSummary: "Pendapatan FY 2025 Rp114,40 miliar (0,32% Extended Peer Share); volume kunjungan N/A.",
      clinicNetwork: "Layanan poliklinik terpadu di fasilitas rumah sakit.",
      partnershipsAndReferral: "BPJS Kesehatan & pasien umum/korporasi Jawa Tengah.",
      underConstruction: ["Verifikasi progres ekspansi RS cabang Jawa Tengah pada LK terbaru."],
      expansionTargets: ["Peningkatan okupansi & layanan spesialistik dasar di Jawa Tengah."],
      operationalStatusSummary: "Aktif sebagai operator rumah sakit umum regional Jawa Tengah; data kapasitas N/A.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (AR / LK FY 2025 RSCH)",
    sourceUrl: null,
    sourcePage: "Laporan Keuangan RSCH FY2025 (perlu verifikasi halaman audit)",
    validationStatus: "needs_verification",
  },
  {
    ticker: "CARE",
    companyId: "idx_care",
    brand: "Metro Healthcare",
    officialName: "Metro Healthcare Indonesia Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: null,
    restatedNote: "Data pendapatan, jumlah RS, dan kapasitas FY 2025 belum tersedia (N/A) pada dataset awal.",
    hospitals2025: null,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "N/A",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "General Hospital Network",
    specialtiesPresent: [],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: null,
      activeFacilitiesSummary: "Jaringan rumah sakit umum Metro Healthcare (data unit RS & kapasitas FY 2025 N/A).",
      locationsSummary: "Jabodetabek & kota regional (verifikasi daftar RS aktif pada AR terbaru).",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "N/A",
      centersOfExcellence: ["General Hospital Network"],
      medicalTechnologies: ["Data teknologi medis terverifikasi belum tersedia (N/A)"],
      specialistDoctorsNote: "Data jumlah dokter spesialis belum tersedia (N/A).",
      patientVolumeSummary: "Data pendapatan & volume kunjungan FY 2025 belum tersedia (N/A).",
      clinicNetwork: "Verifikasi daftar klinik aktif pada AR terbaru.",
      partnershipsAndReferral: "BPJS Kesehatan & pasien swasta (perlu verifikasi).",
      underConstruction: ["Data proyek pembangunan belum tersedia (N/A)."],
      expansionTargets: ["Data target ekspansi belum tersedia (N/A)."],
      operationalStatusSummary: "Data operasional & finansial FY 2025 belum tersedia (N/A); menunggu verifikasi LK audit.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (CARE)",
    sourceUrl: null,
    sourcePage: "Menunggu verifikasi Annual Report / LK audit FY2025",
    validationStatus: "na",
  },
  {
    ticker: "PRIM",
    companyId: "idx_prim",
    brand: "Royal Prima",
    officialName: "Royal Prima Tbk.",
    peerGroup: "extended",
    excludedFromPeerSum: false,
    exclusionReason: null,
    revenue2023Bn: null,
    revenue2024Bn: null,
    revenue2025Bn: null,
    restatedNote: "Data pendapatan, jumlah RS, dan kapasitas FY 2025 belum tersedia (N/A) pada dataset awal.",
    hospitals2025: null,
    operatingBeds: null,
    maxCapacityBeds: null,
    bedsReportedRaw: "N/A",
    outpatientVisits2025: null,
    outpatientVisitsIsRounded: false,
    outpatientVisitsNote: null,
    specialtySummary: "General Hospital Network",
    specialtiesPresent: [],
    oncologyAssets: [],
    businessAssets: {
      activeFacilitiesCount: null,
      activeFacilitiesSummary: "Jaringan rumah sakit umum Royal Prima (data unit RS & kapasitas FY 2025 N/A).",
      locationsSummary: "Medan, Jambi, dan jaringan RS Royal Prima (verifikasi daftar RS aktif pada AR terbaru).",
      operatingBeds: null,
      maxCapacityBeds: null,
      capacityDisplay: "N/A",
      centersOfExcellence: ["General Hospital Network"],
      medicalTechnologies: ["Data teknologi medis terverifikasi belum tersedia (N/A)"],
      specialistDoctorsNote: "Data jumlah dokter spesialis belum tersedia (N/A).",
      patientVolumeSummary: "Data pendapatan & volume kunjungan FY 2025 belum tersedia (N/A).",
      clinicNetwork: "Verifikasi daftar klinik aktif pada AR terbaru.",
      partnershipsAndReferral: "BPJS Kesehatan, pasien swasta, dan afiliasi pendidikan kedokteran (perlu verifikasi).",
      underConstruction: ["Data proyek pembangunan belum tersedia (N/A)."],
      expansionTargets: ["Data target ekspansi belum tersedia (N/A)."],
      operationalStatusSummary: "Data operasional & finansial FY 2025 belum tersedia (N/A); menunggu verifikasi LK audit.",
    },
    sourceName: "Dataset Riset Industri RS Indonesia (PRIM)",
    sourceUrl: null,
    sourcePage: "Menunggu verifikasi Annual Report / LK audit FY2025",
    validationStatus: "na",
  },
];

export const HOSPITAL_SPECIALTY_METRICS: HospitalSpecialtyMetric[] = [
  {
    id: "spec_bmhs_ivf",
    ticker: "BMHS",
    specialty: "Fertility & IVF",
    serviceLabel: "IVF / Morula",
    metricName: "Reported Share Q4 2025",
    value: 41.0,
    displayValue: "41,0%",
    unit: "%",
    periodLabel: "Q4 2025",
    classification: "reported_market_share",
    validationStatus: "needs_verification",
    marketDefinition: "Pangsa siklus/layanan IVF di Indonesia sebagaimana dilaporkan Morula IVF / BMHS.",
    numeratorLabel: "Siklus / layanan Morula IVF (dilaporkan)",
    denominatorLabel: "Total pasar IVF Indonesia (dilaporkan sumber)",
    percentage: 41.0,
    sourceName: "Publikasi / Presentasi BMHS Q4 2025",
    sourceUrl: "https://bmhs.co.id/investor-relations",
    sourcePage: "Perlu verifikasi halaman & definisi penyebut PERFITRI",
    note: "Reported Share — perlu verifikasi definisi pasar dan data primer PERFITRI.",
  },
  {
    id: "spec_bmhs_mom_child",
    ticker: "BMHS",
    specialty: "Obstetrics & Gynecology",
    serviceLabel: "Ibu & Anak",
    metricName: "Porsi Pendapatan Internal",
    value: 51.0,
    displayValue: "51%",
    unit: "%",
    periodLabel: "FY 2025",
    classification: "internal_revenue_mix",
    validationStatus: "verified_research",
    marketDefinition: "Komposisi pendapatan internal BMHS dari layanan Ibu & Anak (bukan pangsa pasar eksternal).",
    numeratorLabel: "Pendapatan layanan Ibu & Anak BMHS",
    denominatorLabel: "Total pendapatan internal BMHS",
    percentage: 51.0,
    sourceName: "Dataset Riset Industri RS Indonesia (BMHS)",
    sourceUrl: "https://bmhs.co.id/investor-relations",
    sourcePage: "Laporan Tahunan / Public Expose BMHS",
    note: "Internal Revenue Mix — bukan pangsa pasar nasional.",
  },
  {
    id: "spec_bmhs_diag",
    ticker: "BMHS",
    specialty: "Diagnostics",
    serviceLabel: "Diagnostics (DGNS)",
    metricName: "Lab Tests",
    value: 957447,
    displayValue: "957.447 tes",
    unit: "tes lab",
    periodLabel: "FY 2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Volume pengujian laboratorium (terkonsolidasi melalui entitas anak DGNS).",
    numeratorLabel: "957.447 pengujian laboratorium",
    denominatorLabel: "N/A (total tes lab nasional belum tersedia)",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (BMHS / DGNS)",
    sourceUrl: "https://bmhs.co.id/investor-relations",
    sourcePage: "Laporan Tahunan BMHS / DGNS",
    note: "Operational Volume — hindari double counting jika membandingkan BMHS dan DGNS.",
  },
  {
    id: "spec_bmhs_kidney",
    ticker: "BMHS",
    specialty: "Urology & Nephrology",
    serviceLabel: "Kidney Transplant",
    metricName: "Procedures",
    value: 8,
    displayValue: "8 tindakan",
    unit: "tindakan",
    periodLabel: "FY 2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah tindakan transplantasi ginjal pada jaringan Bundamedik.",
    numeratorLabel: "8 tindakan transplantasi ginjal",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (BMHS)",
    sourceUrl: "https://bmhs.co.id/investor-relations",
    sourcePage: "Publikasi operasional BMHS",
    note: "Operational Volume (tindakan, bukan kunjungan).",
  },
  {
    id: "spec_jecx_rev",
    ticker: "JECX",
    specialty: "Ophthalmology",
    serviceLabel: "Ophthalmology",
    metricName: "Specialty Revenue",
    value: 926.76,
    displayValue: "Rp926,76 miliar",
    unit: "Rp miliar",
    periodLabel: "FY 2025",
    classification: "specialty_revenue",
    validationStatus: "verified_research",
    marketDefinition: "Pendapatan layanan kesehatan mata JEC Eye Hospitals & Clinics.",
    numeratorLabel: "Rp926,76 miliar",
    denominatorLabel: "N/A (total pasar Ophthalmology nasional belum tersedia)",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (JECX)",
    sourceUrl: "https://jec.co.id",
    sourcePage: "Laporan Keuangan JECX FY2025",
    note: "Specialty Revenue — menyumbang 2,56% pada Extended Listed Peer Share.",
  },
  {
    id: "spec_jecx_visits",
    ticker: "JECX",
    specialty: "Ophthalmology",
    serviceLabel: "Ophthalmology",
    metricName: "Patient Visits",
    value: 564526,
    displayValue: "564.526 kunjungan",
    unit: "kunjungan",
    periodLabel: "FY 2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Total kunjungan pasien layanan kesehatan mata JEC.",
    numeratorLabel: "564.526 kunjungan",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (JECX)",
    sourceUrl: "https://jec.co.id",
    sourcePage: "Laporan Operasional JECX FY2025",
    note: "Operational Volume (kunjungan khusus mata; tidak dicampur ke Core Peer RS umum).",
  },
  {
    id: "spec_pray_eyequ",
    ticker: "PRAY",
    specialty: "Ophthalmology",
    serviceLabel: "EyeQu",
    metricName: "Segment Revenue",
    value: 4.15,
    displayValue: "Rp4,15 miliar",
    unit: "Rp miliar",
    periodLabel: "FY 2025",
    classification: "segment_revenue",
    validationStatus: "verified_research",
    marketDefinition: "Pendapatan segmen/unit layanan mata EyeQu milik Primaya Hospital.",
    numeratorLabel: "Rp4,15 miliar",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (PRAY)",
    sourceUrl: "https://primayahospital.com/investor-relations",
    sourcePage: "Catatan Segmen LK PRAY FY2025",
    note: "Segment Revenue (bagian dari konsolidasi PRAY).",
  },
  {
    id: "spec_pray_westerindo",
    ticker: "PRAY",
    specialty: "Diagnostics",
    serviceLabel: "Westerindo",
    metricName: "Segment Revenue",
    value: 206.1,
    displayValue: "Rp206,10 miliar",
    unit: "Rp miliar",
    periodLabel: "FY 2025",
    classification: "segment_revenue",
    validationStatus: "verified_research",
    marketDefinition: "Pendapatan segmen klinik & laboratorium Westerindo milik Primaya Hospital.",
    numeratorLabel: "Rp206,10 miliar",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (PRAY)",
    sourceUrl: "https://primayahospital.com/investor-relations",
    sourcePage: "Catatan Segmen LK PRAY FY2025",
    note: "Segment Revenue (bagian dari konsolidasi PRAY).",
  },
  {
    id: "spec_sraj_mcu",
    ticker: "SRAJ",
    specialty: "Medical Check-Up",
    serviceLabel: "Medical Check-Up",
    metricName: "MCU Patients",
    value: 37904,
    displayValue: "37.904 pasien",
    unit: "pasien",
    periodLabel: "FY 2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah pasien Medical Check-Up Mayapada Healthcare.",
    numeratorLabel: "37.904 pasien MCU",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (SRAJ)",
    sourceUrl: "https://mayapadahospital.com/investor-relation",
    sourcePage: "Laporan Operasional SRAJ FY2025",
    note: "Operational Volume (pasien MCU — dibedakan dari kunjungan rawat jalan).",
  },
  {
    id: "spec_mika_mics",
    ticker: "MIKA",
    specialty: "Cardiology",
    serviceLabel: "HAVE Cardiology",
    metricName: "MICS Procedures",
    value: 100,
    displayValue: "100 tindakan",
    unit: "tindakan",
    periodLabel: "Mei–Des 2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah prosedur Minimally Invasive Cardiac Surgery (MICS) periode Mei–Desember 2025.",
    numeratorLabel: "100 tindakan MICS",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (MIKA)",
    sourceUrl: "https://www.mitrakeluarga.com/investor-relation",
    sourcePage: "Public Expose / Rilis Klinis MIKA 2025",
    note: "Operational Volume (periode parsial Mei–Des 2025, bukan setahun penuh).",
  },
  {
    id: "spec_silo_kidney",
    ticker: "SILO",
    specialty: "Urology & Nephrology",
    serviceLabel: "Urology & Kidney Transplant",
    metricName: "Kidney Transplants",
    value: 496,
    displayValue: "496 tindakan",
    unit: "tindakan",
    periodLabel: "Kumulatif 2017–2025",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah kumulatif tindakan transplantasi ginjal Siloam Hospitals periode 2017–2025.",
    numeratorLabel: "496 tindakan kumulatif",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (SILO)",
    sourceUrl: "https://www.siloamhospitals.com/investor-relations",
    sourcePage: "Laporan Tahunan / Rilis Klinis SILO",
    note: "Operational Volume (angka kumulatif 2017–2025, tidak dibandingkan dengan angka tahunan).",
  },
  {
    id: "spec_silo_gammaknife",
    ticker: "SILO",
    specialty: "Neuroscience",
    serviceLabel: "Neuroscience (Gamma Knife)",
    metricName: "Gamma Knife Procedures",
    value: 2000,
    displayValue: ">2.000 tindakan",
    unit: "tindakan",
    periodLabel: "Kumulatif",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah kumulatif prosedur bedah radio Gamma Knife Siloam Hospitals.",
    numeratorLabel: ">2.000 tindakan kumulatif",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (SILO)",
    sourceUrl: "https://www.siloamhospitals.com/investor-relations",
    sourcePage: "Laporan Tahunan / Rilis Klinis SILO",
    note: "Operational Volume (angka kumulatif; batas bawah >2.000 prosedur).",
  },
  {
    id: "spec_same_bariatric",
    ticker: "SAME",
    specialty: "Gastroenterology",
    serviceLabel: "Bariatric & Digestive",
    metricName: "Bariatric Surgeries",
    value: 1200,
    displayValue: ">1.200 tindakan",
    unit: "tindakan",
    periodLabel: "Kumulatif 10 tahun",
    classification: "operational_volume",
    validationStatus: "verified_research",
    marketDefinition: "Jumlah kumulatif tindakan bedah bariatrik EMC Healthcare selama 10 tahun.",
    numeratorLabel: ">1.200 tindakan kumulatif (10 thn)",
    denominatorLabel: "N/A",
    percentage: null,
    sourceName: "Dataset Riset Industri RS Indonesia (SAME)",
    sourceUrl: "https://www.emc.id/en/investor-relations",
    sourcePage: "Publikasi Klinis EMC Healthcare",
    note: "Operational Volume (kumulatif 10 tahun).",
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isHospitalIndustryTicker(ticker: string): boolean {
  const clean = ticker.trim().toUpperCase().replace(/^IDX:/, "");
  return HOSPITAL_ISSUERS.some((h) => h.ticker === clean);
}

export function getHospitalIssuerByTicker(ticker: string): HospitalIssuerRecord | null {
  const clean = ticker.trim().toUpperCase().replace(/^IDX:/, "");
  return HOSPITAL_ISSUERS.find((h) => h.ticker === clean) ?? null;
}

function buildRankedBenchmark(
  rows: Array<{
    issuer: HospitalIssuerRecord;
    value: number | null;
    displayValue: string;
    eligibleForSum: boolean;
    denominator: number | null;
    isEstimateOrRounded?: boolean;
    note?: string | null;
  }>,
  activeTicker: string
): HospitalBenchmarkRow[] {
  const computed = rows.map((r) => {
    const sharePct =
      r.eligibleForSum &&
      !r.issuer.excludedFromPeerSum &&
      r.value !== null &&
      r.denominator !== null &&
      r.denominator > 0
        ? round2((r.value / r.denominator) * 100)
        : null;
    return {
      ticker: r.issuer.ticker,
      brand: r.issuer.brand,
      officialName: r.issuer.officialName,
      peerGroup: r.issuer.peerGroup,
      isActive: r.issuer.ticker === activeTicker,
      excludedFromPeerSum: r.issuer.excludedFromPeerSum,
      exclusionReason: r.issuer.exclusionReason,
      value: r.value,
      displayValue: r.displayValue,
      sharePct,
      rank: null as number | null,
      isEstimateOrRounded: Boolean(r.isEstimateOrRounded),
      note: r.note ?? null,
    };
  });

  // Sort: ranked shares desc -> excluded -> N/A
  computed.sort((a, b) => {
    if (a.sharePct !== null && b.sharePct !== null) return b.sharePct - a.sharePct;
    if (a.sharePct !== null) return -1;
    if (b.sharePct !== null) return 1;
    if (a.excludedFromPeerSum !== b.excludedFromPeerSum) return a.excludedFromPeerSum ? -1 : 1;
    return a.ticker.localeCompare(b.ticker);
  });

  let rankCounter = 1;
  for (const row of computed) {
    if (row.sharePct !== null) {
      row.rank = rankCounter++;
    }
  }
  return computed;
}

export function buildHospitalMarketShareView(ticker: string): HospitalIssuerComputedView | null {
  const activeIssuer = getHospitalIssuerByTicker(ticker);
  if (!activeIssuer) return null;

  const coreIssuers = HOSPITAL_ISSUERS.filter((h) => h.peerGroup === "core" && !h.excludedFromPeerSum);
  const extendedEligible = HOSPITAL_ISSUERS.filter((h) => !h.excludedFromPeerSum && h.revenue2025Bn !== null);

  const coreTotal2023 = round2(coreIssuers.reduce((acc, h) => acc + (h.revenue2023Bn ?? 0), 0));
  const coreTotal2024 = round2(coreIssuers.reduce((acc, h) => acc + (h.revenue2024Bn ?? 0), 0));
  const coreTotal2025 = round2(coreIssuers.reduce((acc, h) => acc + (h.revenue2025Bn ?? 0), 0));
  const extendedTotal2025 = round2(extendedEligible.reduce((acc, h) => acc + (h.revenue2025Bn ?? 0), 0));
  const outpatientCoreTotal2025 = coreIssuers.reduce((acc, h) => acc + (h.outpatientVisits2025 ?? 0), 0);

  // Operating beds sum ONLY includes issuers with explicit operating beds (never mixed with max capacity)
  const operatingBedsIssuers = HOSPITAL_ISSUERS.filter(
    (h) => !h.excludedFromPeerSum && h.operatingBeds !== null
  );
  const operatingBedsPeerTotal = operatingBedsIssuers.reduce((acc, h) => acc + (h.operatingBeds ?? 0), 0);

  // Max capacity beds sum ONLY includes issuers with explicit max capacity (never mixed with operating beds)
  const maxCapacityIssuers = HOSPITAL_ISSUERS.filter(
    (h) => !h.excludedFromPeerSum && h.maxCapacityBeds !== null
  );
  const maxCapacityPeerTotal = maxCapacityIssuers.reduce((acc, h) => acc + (h.maxCapacityBeds ?? 0), 0);

  const historicalCorePeers = coreIssuers.map((h) => {
    const s23 = h.revenue2023Bn !== null ? round2((h.revenue2023Bn / coreTotal2023) * 100) : null;
    const s24 = h.revenue2024Bn !== null ? round2((h.revenue2024Bn / coreTotal2024) * 100) : null;
    const s25 = h.revenue2025Bn !== null ? round2((h.revenue2025Bn / coreTotal2025) * 100) : null;
    const points: HospitalHistoricalPoint[] = [
      {
        year: 2023,
        revenueIdrBn: h.revenue2023Bn,
        corePeerSharePct: s23,
        deltaPpVsPrior: null,
        isRestatedFlag: Boolean(h.restatedNote),
        restatedNote: h.restatedNote,
      },
      {
        year: 2024,
        revenueIdrBn: h.revenue2024Bn,
        corePeerSharePct: s24,
        deltaPpVsPrior: s24 !== null && s23 !== null ? round2(s24 - s23) : null,
        isRestatedFlag: Boolean(h.restatedNote),
        restatedNote: h.restatedNote,
      },
      {
        year: 2025,
        revenueIdrBn: h.revenue2025Bn,
        corePeerSharePct: s25,
        deltaPpVsPrior: s25 !== null && s24 !== null ? round2(s25 - s24) : null,
        isRestatedFlag: Boolean(h.restatedNote),
        restatedNote: h.restatedNote,
      },
    ];
    return {
      ticker: h.ticker,
      brand: h.brand,
      isActive: h.ticker === activeIssuer.ticker,
      points,
      twoYearDeltaPp: s25 !== null && s23 !== null ? round2(s25 - s23) : null,
    };
  });

  const revenueCoreBenchmark2025 = buildRankedBenchmark(
    coreIssuers.map((h) => ({
      issuer: h,
      value: h.revenue2025Bn,
      displayValue: h.revenue2025Bn !== null ? `Rp${h.revenue2025Bn.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M` : "N/A",
      eligibleForSum: true,
      denominator: coreTotal2025,
      note: h.restatedNote,
    })),
    activeIssuer.ticker
  );

  const revenueExtendedBenchmark2025 = buildRankedBenchmark(
    HOSPITAL_ISSUERS.map((h) => ({
      issuer: h,
      value: h.revenue2025Bn,
      displayValue: h.revenue2025Bn !== null ? `Rp${h.revenue2025Bn.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M` : "N/A",
      eligibleForSum: !h.excludedFromPeerSum && h.revenue2025Bn !== null,
      denominator: extendedTotal2025,
      note: h.excludedFromPeerSum ? h.exclusionReason : h.restatedNote,
    })),
    activeIssuer.ticker
  );

  const nationalUnitBenchmark2025 = buildRankedBenchmark(
    HOSPITAL_ISSUERS.map((h) => ({
      issuer: h,
      value: h.hospitals2025,
      displayValue: h.hospitals2025 !== null ? `${h.hospitals2025} RS` : "N/A",
      eligibleForSum: !h.excludedFromPeerSum && h.hospitals2025 !== null,
      denominator: NATIONAL_HOSPITALS_TOTAL_ESTIMATE,
      isEstimateOrRounded: true,
      note: h.excludedFromPeerSum
        ? h.exclusionReason
        : `Basis estimasi awal ${NATIONAL_HOSPITALS_TOTAL_ESTIMATE.toLocaleString("id-ID")} RS nasional.`,
    })),
    activeIssuer.ticker
  );

  const operatingBedsBenchmark2025 = buildRankedBenchmark(
    HOSPITAL_ISSUERS.map((h) => ({
      issuer: h,
      value: h.operatingBeds,
      displayValue: h.operatingBeds !== null ? `${h.operatingBeds.toLocaleString("id-ID")} bed ops.` : "N/A",
      eligibleForSum: !h.excludedFromPeerSum && h.operatingBeds !== null,
      denominator: operatingBedsPeerTotal,
      note:
        h.operatingBeds === null && h.maxCapacityBeds !== null
          ? `Dilaporkan sebagai kapasitas (${h.bedsReportedRaw}); tidak dicampur dengan operating beds.`
          : h.bedsReportedRaw,
    })),
    activeIssuer.ticker
  );

  const maxCapacityBenchmark2025 = buildRankedBenchmark(
    HOSPITAL_ISSUERS.map((h) => ({
      issuer: h,
      value: h.maxCapacityBeds,
      displayValue:
        h.maxCapacityBeds !== null
          ? h.ticker === "PRAY"
            ? ">3.000 bed kap."
            : `${h.maxCapacityBeds.toLocaleString("id-ID")} bed kap.`
          : "N/A",
      eligibleForSum: !h.excludedFromPeerSum && h.maxCapacityBeds !== null,
      denominator: maxCapacityPeerTotal,
      isEstimateOrRounded: h.ticker === "PRAY",
      note:
        h.maxCapacityBeds === null && h.operatingBeds !== null
          ? `Dilaporkan sebagai operating beds (${h.bedsReportedRaw}); tidak dicampur dengan kapasitas maksimum.`
          : h.bedsReportedRaw,
    })),
    activeIssuer.ticker
  );

  const outpatientCoreBenchmark2025 = buildRankedBenchmark(
    coreIssuers.map((h) => ({
      issuer: h,
      value: h.outpatientVisits2025,
      displayValue:
        h.outpatientVisits2025 !== null
          ? `${h.outpatientVisits2025.toLocaleString("id-ID")}${h.outpatientVisitsIsRounded ? "*" : ""}`
          : "N/A",
      eligibleForSum: h.outpatientVisits2025 !== null,
      denominator: outpatientCoreTotal2025,
      isEstimateOrRounded: h.outpatientVisitsIsRounded,
      note: h.outpatientVisitsNote,
    })),
    activeIssuer.ticker
  );

  const activeCoreRevRow = revenueCoreBenchmark2025.find((r) => r.ticker === activeIssuer.ticker) ?? null;
  const activeExtRevRow = revenueExtendedBenchmark2025.find((r) => r.ticker === activeIssuer.ticker) ?? null;
  const activeUnitRow = nationalUnitBenchmark2025.find((r) => r.ticker === activeIssuer.ticker) ?? null;

  const activeSpecialtyMetrics = HOSPITAL_SPECIALTY_METRICS.filter(
    (m) => m.ticker === activeIssuer.ticker
  );

  // Build explicit audit trail for this active company (Section 11)
  const auditTrail: HospitalMarketShareAuditRow[] = [
    {
      ticker: activeIssuer.ticker,
      period: "FY 2025",
      metric: "Core Peer Revenue Share",
      unit: "Rp miliar / %",
      marketDefinition: "Total pendapatan 6 Core Listed Hospital Peers IDX (SILO, HEAL, MIKA, SRAJ, PRAY, SAME).",
      numerator: activeIssuer.revenue2025Bn !== null ? `Rp${activeIssuer.revenue2025Bn.toLocaleString("id-ID", { minimumFractionDigits: 2 })} M` : "N/A",
      denominator: `Rp${coreTotal2025.toLocaleString("id-ID", { minimumFractionDigits: 2 })} M`,
      percentage: activeIssuer.excludedFromPeerSum
        ? "Excluded"
        : activeCoreRevRow?.sharePct !== null && activeCoreRevRow?.sharePct !== undefined
        ? `${activeCoreRevRow.sharePct.toFixed(2).replace(".", ",")}%`
        : "—",
      shareType: activeCoreRevRow?.sharePct !== null && activeCoreRevRow?.sharePct !== undefined ? "listed_peer_share" : "na",
      sourceName: activeIssuer.sourceName,
      sourceUrl: activeIssuer.sourceUrl,
      sourcePage: activeIssuer.sourcePage,
      validationStatus: activeIssuer.excludedFromPeerSum ? "excluded_consolidation" : activeIssuer.validationStatus,
    },
    {
      ticker: activeIssuer.ticker,
      period: "FY 2025",
      metric: "Extended Peer Revenue Share",
      unit: "Rp miliar / %",
      marketDefinition: "Total pendapatan 10 Extended Listed Hospital Peers IDX yang memiliki data FY2025 (RSGK dikecualikan karena konsolidasi SAME).",
      numerator: activeIssuer.revenue2025Bn !== null ? `Rp${activeIssuer.revenue2025Bn.toLocaleString("id-ID", { minimumFractionDigits: 2 })} M` : "N/A",
      denominator: `Rp${extendedTotal2025.toLocaleString("id-ID", { minimumFractionDigits: 2 })} M`,
      percentage: activeIssuer.excludedFromPeerSum
        ? "Excluded"
        : activeExtRevRow?.sharePct !== null && activeExtRevRow?.sharePct !== undefined
        ? `${activeExtRevRow.sharePct.toFixed(2).replace(".", ",")}%`
        : "N/A",
      shareType: activeExtRevRow?.sharePct !== null && activeExtRevRow?.sharePct !== undefined ? "listed_peer_share" : "na",
      sourceName: activeIssuer.sourceName,
      sourceUrl: activeIssuer.sourceUrl,
      sourcePage: activeIssuer.sourcePage,
      validationStatus: activeIssuer.excludedFromPeerSum ? "excluded_consolidation" : activeIssuer.validationStatus,
    },
    {
      ticker: activeIssuer.ticker,
      period: "FY 2025",
      metric: "National Hospital Unit Share",
      unit: "unit RS / %",
      marketDefinition: "Proporsi jumlah rumah sakit aktif terhadap estimasi awal 3.288 rumah sakit nasional (wajib verifikasi Kemenkes).",
      numerator: activeIssuer.hospitals2025 !== null ? `${activeIssuer.hospitals2025} RS` : "N/A",
      denominator: `${NATIONAL_HOSPITALS_TOTAL_ESTIMATE.toLocaleString("id-ID")} RS (estimasi awal)`,
      percentage: activeIssuer.excludedFromPeerSum
        ? "Excluded"
        : activeUnitRow?.sharePct !== null && activeUnitRow?.sharePct !== undefined
        ? `${activeUnitRow.sharePct.toFixed(2).replace(".", ",")}%`
        : "N/A",
      shareType: activeUnitRow?.sharePct !== null && activeUnitRow?.sharePct !== undefined ? "estimated_unit_share" : "na",
      sourceName: `${activeIssuer.sourceName} & Estimasi Awal Kemenkes`,
      sourceUrl: activeIssuer.sourceUrl,
      sourcePage: activeIssuer.sourcePage,
      validationStatus: activeIssuer.excludedFromPeerSum
        ? "excluded_consolidation"
        : activeIssuer.hospitals2025 !== null
        ? "needs_verification"
        : "na",
    },
    {
      ticker: activeIssuer.ticker,
      period: "FY 2025",
      metric: "Core Peer Outpatient Visits Share",
      unit: "kunjungan / %",
      marketDefinition: "Pangsa kunjungan rawat jalan (outpatient visits) di antara 6 Core Peers (total 19.502.829 kunjungan; MIKA angka pembulatan*).",
      numerator: activeIssuer.outpatientVisits2025 !== null ? `${activeIssuer.outpatientVisits2025.toLocaleString("id-ID")}${activeIssuer.outpatientVisitsIsRounded ? "*" : ""}` : "N/A",
      denominator: `${outpatientCoreTotal2025.toLocaleString("id-ID")} kunjungan`,
      percentage:
        activeIssuer.outpatientVisits2025 !== null && activeIssuer.peerGroup === "core"
          ? `${round2((activeIssuer.outpatientVisits2025 / outpatientCoreTotal2025) * 100).toFixed(2).replace(".", ",")}%`
          : "N/A",
      shareType: activeIssuer.outpatientVisits2025 !== null && activeIssuer.peerGroup === "core" ? "listed_peer_share" : "na",
      sourceName: activeIssuer.sourceName,
      sourceUrl: activeIssuer.sourceUrl,
      sourcePage: activeIssuer.sourcePage,
      validationStatus: activeIssuer.outpatientVisitsIsRounded ? "rounded_estimate" : activeIssuer.outpatientVisits2025 !== null ? "needs_verification" : "na",
    },
    {
      ticker: activeIssuer.ticker,
      period: "FY 2025",
      metric: "Oncology Market Share (Aktual)",
      unit: "%",
      marketDefinition: "Pangsa pasar layanan Oncology nasional berdasarkan pasien/tindakan/pendapatan oncology teraudit.",
      numerator: "N/A",
      denominator: "N/A (total pasar oncology nasional belum terverifikasi)",
      percentage: "N/A",
      shareType: "na",
      sourceName: "Menunggu data primer Kemenkes / AR Oncology",
      sourceUrl: null,
      sourcePage: null,
      validationStatus: "na",
    },
  ];

  for (const sm of activeSpecialtyMetrics) {
    auditTrail.push({
      ticker: sm.ticker,
      period: sm.periodLabel,
      metric: `${sm.serviceLabel} — ${sm.metricName}`,
      unit: sm.unit,
      marketDefinition: sm.marketDefinition,
      numerator: sm.numeratorLabel ?? sm.displayValue,
      denominator: sm.denominatorLabel ?? "N/A",
      percentage: sm.percentage !== null ? `${sm.percentage.toFixed(1).replace(".", ",")}%` : "N/A",
      shareType: sm.classification,
      sourceName: sm.sourceName,
      sourceUrl: sm.sourceUrl,
      sourcePage: sm.sourcePage,
      validationStatus: sm.validationStatus,
    });
  }

  return {
    activeIssuer,
    asOfPeriod: "FY 2025",
    corePeerRevenueSharePct: activeIssuer.excludedFromPeerSum ? null : (activeCoreRevRow?.sharePct ?? null),
    corePeerRevenueRank: activeIssuer.excludedFromPeerSum ? null : (activeCoreRevRow?.rank ?? null),
    extendedPeerRevenueSharePct: activeIssuer.excludedFromPeerSum ? null : (activeExtRevRow?.sharePct ?? null),
    extendedPeerRevenueRank: activeIssuer.excludedFromPeerSum ? null : (activeExtRevRow?.rank ?? null),
    nationalUnitSharePct: activeIssuer.excludedFromPeerSum ? null : (activeUnitRow?.sharePct ?? null),
    nationalUnitRank: activeIssuer.excludedFromPeerSum ? null : (activeUnitRow?.rank ?? null),
    corePeersTotalRevenue2025Bn: coreTotal2025,
    extendedPeersTotalRevenue2025Bn: extendedTotal2025,
    nationalHospitalTotalUnits: NATIONAL_HOSPITALS_TOTAL_ESTIMATE,
    corePeersTotalOutpatient2025: outpatientCoreTotal2025,
    operatingBedsPeerTotal,
    maxCapacityPeerTotal,
    historicalCorePeers,
    historicalTotalsByYear: [
      { year: 2023, totalRevenueBn: coreTotal2023 },
      { year: 2024, totalRevenueBn: coreTotal2024 },
      { year: 2025, totalRevenueBn: coreTotal2025 },
    ],
    revenueCoreBenchmark2025,
    revenueExtendedBenchmark2025,
    nationalUnitBenchmark2025,
    operatingBedsBenchmark2025,
    maxCapacityBenchmark2025,
    outpatientCoreBenchmark2025,
    activeSpecialtyMetrics,
    allIndustrySpecialtyMetrics: HOSPITAL_SPECIALTY_METRICS,
    allIssuers: HOSPITAL_ISSUERS,
    consolidationRules: HOSPITAL_CONSOLIDATION_RULES,
    indicativeUnverifiedClaims: INDICATIVE_UNVERIFIED_CLAIMS,
    auditTrail,
  };
}
