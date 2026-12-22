import { parseCsvMatrix, parseXlsxMatrix } from "@/lib/gics-import-parser";

export type SectorModuleKey =
  | "energy_mining"
  | "materials"
  | "industrials"
  | "consumer_discretionary"
  | "consumer_staples"
  | "health_care"
  | "financials"
  | "information_technology"
  | "communication_services"
  | "utilities"
  | "real_estate";

export type CoordinatePrecision = "verified" | "approximate" | "administrative_only";
export type AssetStatus =
  | "operating"
  | "development"
  | "exploration"
  | "care_and_maintenance"
  | "planned"
  | "divested"
  | "inactive";
export type PermitStatus = "active" | "renewal" | "expired" | "suspended" | "pending";
export type ProductStatus = "active" | "pilot" | "discontinued";
export type OperatingPeriodType = "annual" | "quarterly" | "monthly" | "point_in_time";
export type ResearchDatasetType = "assets" | "permits" | "products" | "operating_kpis";

export interface RecommendedKpiDef {
  code: string;
  label: string;
  unit: string;
  category: "production" | "capacity" | "margin_pricing" | "banking_book" | "network_demand" | "operating_kpi";
  description: string;
}

export interface SectorModuleConfig {
  key: SectorModuleKey;
  sectorCode: string;
  titleId: string;
  shortLabel: string;
  badgeColor: string;
  assetSectionTitle: string;
  permitSectionTitle: string;
  productSectionTitle: string;
  kpiSectionTitle: string;
  assetTypes: string[];
  permitTypes: string[];
  productCategories: string[];
  linkedMacroCodes: string[];
  recommendedKpis: RecommendedKpiDef[];
  emptyHint: string;
}

export const SECTOR_MODULE_CONFIGS: Record<SectorModuleKey, SectorModuleConfig> = {
  energy_mining: {
    key: "energy_mining",
    sectorCode: "10",
    titleId: "Pertambangan, Energi & Komoditas",
    shortLabel: "Mining & Energy",
    badgeColor: "#B45309",
    assetSectionTitle: "Peta Aset Tambang, Konsesi & Infrastruktur",
    permitSectionTitle: "Register Izin IUP / IUPK / KK / PSC",
    productSectionTitle: "Portofolio Komoditas & Produk Energi",
    kpiSectionTitle: "KPI Produksi, Cadangan, Strip Ratio & Biaya",
    assetTypes: ["Tambang Terbuka", "Tambang Bawah Tanah", "Blok Migas", "Smelter / Pengolahan", "Pelabuhan / Jetty", "PLTU / Pembangkit Captive"],
    permitTypes: ["IUP Operasi Produksi", "IUPK", "Kontrak Karya (KK)", "PKP2B", "PSC Migas", "IPPKH / PPKH"],
    productCategories: ["Batu Bara Termal", "Batu Bara Metalurgi", "Minyak Mentah & Gas", "Nikel / NPI / Matte", "Emas / Tembaga", "Jasa Pertambangan"],
    linkedMacroCodes: ["NEWCASTLE_COAL", "BRENT_CRUDE", "NICKEL_LME", "GOLD_PRICE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "PRODUCTION_VOLUME", label: "Volume Produksi", unit: "Mt", category: "production", description: "Realisasi produksi per periode" },
      { code: "INSTALLED_CAPACITY", label: "Kapasitas Terpasang", unit: "Mt/yr", category: "capacity", description: "Kapasitas produksi tahunan" },
      { code: "SALES_VOLUME", label: "Volume Penjualan", unit: "Mt", category: "production", description: "Total volume pengiriman / penjualan" },
      { code: "STRIP_RATIO", label: "Strip Ratio", unit: "bcm/t", category: "operating_kpi", description: "Rasio pengupasan tanah penutup" },
      { code: "REALIZED_ASP", label: "Harga Jual Rata-Rata (ASP)", unit: "USD/t", category: "margin_pricing", description: "Average Selling Price terealisasi" },
      { code: "CASH_COST", label: "Biaya Tunai (Cash Cost)", unit: "USD/t", category: "margin_pricing", description: "FOB / all-in cash cost per ton" },
      { code: "RESERVES_TOTAL", label: "Cadangan Terbukti & Terkira", unit: "Mt", category: "capacity", description: "Total reserves tersertifikasi" },
    ],
    emptyHint: "Tambahkan lokasi tambang/konsesi, nomor IUP/IUPK, serta data produksi & strip ratio dari Laporan Tahunan atau Public Expose.",
  },
  financials: {
    key: "financials",
    sectorCode: "40",
    titleId: "Perbankan, Pembiayaan & Jasa Keuangan",
    shortLabel: "Banking & Financials",
    badgeColor: "#172B4D",
    assetSectionTitle: "Sebaran Jaringan Cabang, Wilayah & Kanal Digital",
    permitSectionTitle: "Lisensi OJK, Bank Indonesia & Izin Regulasi",
    productSectionTitle: "Katalog Produk Kredit, DPK, Digital & Jasa Keuangan",
    kpiSectionTitle: "KPI Buku Kredit, DPK/CASA, NIM, Kualitas Aset & Permodalan",
    assetTypes: ["Kantor Pusat", "Kantor Wilayah", "Kantor Cabang Utama", "Sentra Kredit / UMKM", "Pusat Data / Digital Hub"],
    permitTypes: ["Izin Bank Umum OJK", "Izin Bank Digital", "Izin Bank Devisa", "Izin Multifinance OJK", "Izin Asuransi OJK", "Izin BI-FAST / Pembayaran"],
    productCategories: ["Kredit Korporasi", "Kredit Komersial & UMKM", "Kredit Konsumer (KPR/KKB)", "Tabungan & Giro (CASA)", "Deposito Berjangka", "Digital Banking & Pembayaran", "Bancassurance & Wealth"],
    linkedMacroCodes: ["BI_POLICY_RATE", "IDN_CPI_YOY", "IDN_GDP_GROWTH", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "NIM_PCT", label: "Net Interest Margin (NIM)", unit: "%", category: "banking_book", description: "Margin bunga bersih" },
      { code: "CASA_RATIO_PCT", label: "Rasio CASA", unit: "%", category: "banking_book", description: "Porsi dana murah (Giro + Tabungan) terhadap DPK" },
      { code: "LDR_PCT", label: "Loan-to-Deposit Ratio (LDR)", unit: "%", category: "banking_book", description: "Rasio kredit terhadap DPK" },
      { code: "NPL_GROSS_PCT", label: "NPL Gross", unit: "%", category: "banking_book", description: "Rasio kredit bermasalah bruto" },
      { code: "CAR_PCT", label: "Capital Adequacy Ratio (CAR)", unit: "%", category: "banking_book", description: "Rasio kecukupan modal" },
      { code: "COST_OF_CREDIT_PCT", label: "Cost of Credit (CoC)", unit: "%", category: "banking_book", description: "Beban pencadangan kredit" },
      { code: "LOAN_GROWTH_YOY", label: "Pertumbuhan Kredit (YoY)", unit: "%", category: "banking_book", description: "Pertumbuhan total penyaluran kredit" },
      { code: "BRANCH_COUNT", label: "Jumlah Jaringan Cabang", unit: "unit", category: "network_demand", description: "Total kantor cabang & unit layanan" },
    ],
    emptyHint: "Tambahkan katalog produk kredit/DPK, jaringan kantor wilayah, dan KPI NIM/CASA/LDR/NPL/CAR dari materi Paparan Publik.",
  },
  consumer_staples: {
    key: "consumer_staples",
    sectorCode: "30",
    titleId: "Barang Konsumen Primer (FMCG, Pangan & Agribisnis)",
    shortLabel: "Consumer Staples",
    badgeColor: "#23856D",
    assetSectionTitle: "Peta Pabrik, Perkebunan & Pusat Distribusi",
    permitSectionTitle: "Izin BPOM, Sertifikasi Halal, HGU & Izin Industri",
    productSectionTitle: "Galeri Brand & Portofolio Produk Konsumen",
    kpiSectionTitle: "KPI Kapasitas Pabrik, Utilisasi, Volume & Harga Bahan Baku",
    assetTypes: ["Pabrik Manufaktur", "Pusat Distribusi / Gudang", "Perkebunan / Mill CPO", "Fasilitas R&D"],
    permitTypes: ["Izin Industri (IUI)", "Registrasi BPOM", "Sertifikasi Halal BPJPH", "HGU Perkebunan", "ISPO / RSPO"],
    productCategories: ["Makanan Kemasan / Mi Instan", "Minuman & Dairy", "Bumbu & Bahan Pokok", "Perawatan Rumah & Pribadi", "Minyak Goreng / CPO", "Rokok & Tembakau"],
    linkedMacroCodes: ["CPO_PRICE", "WHEAT_PRICE", "SUGAR_PRICE", "USD_IDR_RATE", "IDN_CPI_YOY"],
    recommendedKpis: [
      { code: "PLANT_UTILIZATION_PCT", label: "Utilisasi Pabrik", unit: "%", category: "capacity", description: "Tingkat utilisasi kapasitas terpasang" },
      { code: "PRODUCTION_VOLUME", label: "Volume Produksi", unit: "kt", category: "production", description: "Total volume produksi periode" },
      { code: "INSTALLED_CAPACITY", label: "Kapasitas Terpasang", unit: "kt/yr", category: "capacity", description: "Kapasitas produksi tahunan" },
      { code: "SALES_VOLUME_GROWTH", label: "Pertumbuhan Volume Penjualan", unit: "%", category: "network_demand", description: "Pertumbuhan volume YoY" },
      { code: "ASP_CHANGE_YOY", label: "Perubahan ASP (YoY)", unit: "%", category: "margin_pricing", description: "Penyesuaian harga jual rata-rata" },
    ],
    emptyHint: "Tambahkan galeri brand unggulan (bisa upload foto ke R2), peta pabrik & gudang, serta data kapasitas dan utilisasi.",
  },
  consumer_discretionary: {
    key: "consumer_discretionary",
    sectorCode: "25",
    titleId: "Barang Konsumen Siklikal (Ritel, Otomotif & Gaya Hidup)",
    shortLabel: "Consumer Discretionary",
    badgeColor: "#7C3AED",
    assetSectionTitle: "Peta Gerai, Pabrik Perakitan & Jaringan Dealer",
    permitSectionTitle: "Izin Usaha Ritel, Lisensi Prinsipal & Sertifikasi",
    productSectionTitle: "Portofolio Brand, Model & Lini Produk",
    kpiSectionTitle: "KPI SSSG, Jumlah Gerai, Penjualan Unit & Pangsa Pasar",
    assetTypes: ["Gerai / Flagship Store", "Pabrik Perakitan", "Jaringan Dealer", "Gudang E-Commerce", "Hotel / Resor"],
    permitTypes: ["Izin Usaha Ritel / NIB", "Lisensi Prinsipal / Merek", "Izin Industri Otomotif", "Izin Pariwisata"],
    productCategories: ["Ritel Fesyen & Gaya Hidup", "Otomotif & Komponen", "Restoran & F&B", "Elektronik & Rumah Tangga", "Perhotelan & Hiburan"],
    linkedMacroCodes: ["IDN_GDP_GROWTH", "IDN_CPI_YOY", "BI_POLICY_RATE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "SSSG_PCT", label: "Same-Store Sales Growth (SSSG)", unit: "%", category: "network_demand", description: "Pertumbuhan penjualan gerai sebanding" },
      { code: "STORE_COUNT", label: "Jumlah Gerai Aktif", unit: "gerai", category: "network_demand", description: "Total gerai/outlet beroperasi" },
      { code: "UNIT_SALES", label: "Volume Penjualan Unit", unit: "ribu unit", category: "production", description: "Total unit terjual (otomotif/ritel)" },
      { code: "MARKET_SHARE_PCT", label: "Pangsa Pasar", unit: "%", category: "network_demand", description: "Pangsa pasar domestik" },
    ],
    emptyHint: "Tambahkan jaringan gerai/pabrik, brand/model utama, serta KPI SSSG dan penjualan unit.",
  },
  materials: {
    key: "materials",
    sectorCode: "15",
    titleId: "Barang Baku (Semen, Kimia, Kertas, Logam & Mineral)",
    shortLabel: "Materials",
    badgeColor: "#0F766E",
    assetSectionTitle: "Peta Pabrik, Smelter, Quarry & Terminal",
    permitSectionTitle: "Izin Industri, IUP Mineral, AMDAL & Konsesi",
    productSectionTitle: "Portofolio Produk Industri & Material",
    kpiSectionTitle: "KPI Kapasitas, Utilisasi, Volume Penjualan & ASP",
    assetTypes: ["Pabrik Semen / Kimia", "Smelter / Refinery", "Quarry / Tambang Bahan Baku", "Pabrik Pulp & Kertas", "Terminal Curah"],
    permitTypes: ["IUP Operasi Produksi", "Izin Industri (IUI)", "AMDAL / Persetujuan Lingkungan", "HTI / Konsesi Hutan"],
    productCategories: ["Semen & Beton Siap Pakai", "Petrokimia & Polimer", "Pulp & Kertas", "Logam Dasar & Baja", "Pupuk & Bahan Kimia"],
    linkedMacroCodes: ["NICKEL_LME", "COPPER_LME", "NEWCASTLE_COAL", "BRENT_CRUDE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "INSTALLED_CAPACITY", label: "Kapasitas Terpasang", unit: "Mt/yr", category: "capacity", description: "Kapasitas produksi tahunan" },
      { code: "PLANT_UTILIZATION_PCT", label: "Tingkat Utilisasi", unit: "%", category: "capacity", description: "Utilisasi pabrik/smelter" },
      { code: "SALES_VOLUME", label: "Volume Penjualan", unit: "Mt", category: "production", description: "Total volume terjual" },
      { code: "REALIZED_ASP", label: "ASP Terealisasi", unit: "USD/t", category: "margin_pricing", description: "Harga jual rata-rata" },
    ],
    emptyHint: "Tambahkan lokasi pabrik/smelter/quarry, izin lingkungan/IUP, dan KPI utilisasi serta volume penjualan.",
  },
  industrials: {
    key: "industrials",
    sectorCode: "20",
    titleId: "Perindustrian (Alat Berat, Konstruksi, Tol & Logistik)",
    shortLabel: "Industrials",
    badgeColor: "#334155",
    assetSectionTitle: "Peta Proyek, Ruas Tol, Pelabuhan & Fasilitas Operasi",
    permitSectionTitle: "Konsesi PPJT, Izin Konstruksi, Pelabuhan & Kontrak",
    productSectionTitle: "Lini Jasa, Armada, Alat Berat & Produk Industri",
    kpiSectionTitle: "KPI Orderbook, Kontrak Baru, Trafik & Utilisasi Armada",
    assetTypes: ["Ruas Jalan Tol", "Pelabuhan / Terminal", "Workshop / Cabang Alat Berat", "Proyek Konstruksi", "Armada Kapal / Logistik"],
    permitTypes: ["Konsesi PPJT", "IUJK / SBU Konstruksi", "Izin BUP Pelabuhan", "SIUPAL Pelayaran"],
    productCategories: ["Distribusi Alat Berat", "Kontraktor Pertambangan", "Konstruksi & EPC", "Operator Jalan Tol", "Logistik & Pelayaran"],
    linkedMacroCodes: ["IDN_GDP_GROWTH", "NEWCASTLE_COAL", "BI_POLICY_RATE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "ORDERBOOK_VALUE", label: "Orderbook / Backlog", unit: "Rp T", category: "network_demand", description: "Nilai kontrak berjalan" },
      { code: "NEW_CONTRACTS", label: "Kontrak Baru", unit: "Rp T", category: "network_demand", description: "Perolehan kontrak baru periode" },
      { code: "FLEET_UTILIZATION_PCT", label: "Utilisasi Armada / Alat", unit: "%", category: "capacity", description: "Tingkat pemakaian armada/alat" },
      { code: "UNIT_SALES", label: "Penjualan Alat Berat", unit: "unit", category: "production", description: "Total unit terjual" },
    ],
    emptyHint: "Tambahkan proyek/ruas utama, izin konsesi, lini jasa, serta KPI orderbook dan utilisasi.",
  },
  health_care: {
    key: "health_care",
    sectorCode: "35",
    titleId: "Kesehatan (Rumah Sakit, Farmasi & Alat Kesehatan)",
    shortLabel: "Health Care",
    badgeColor: "#DC2626",
    assetSectionTitle: "Peta Rumah Sakit, Klinik & Pabrik Farmasi",
    permitSectionTitle: "Izin Operasional RS, CPOB BPOM & Akreditasi",
    productSectionTitle: "Portofolio Layanan Klinis, Obat & Produk Kesehatan",
    kpiSectionTitle: "KPI Kapasitas Bed, BOR, Kunjungan Pasien & Bauran BPJS",
    assetTypes: ["Rumah Sakit", "Klinik / Lab Diagnostik", "Pabrik Farmasi", "Gudang Distribusi Obat"],
    permitTypes: ["Izin Operasional Rumah Sakit", "Sertifikat CPOB BPOM", "Akreditasi KARS / JCI", "Izin PBF Distribusi"],
    productCategories: ["Layanan Rawat Inap & Jalan", "Obat Resep (Ethical)", "Obat Bebas (OTC) & Suplemen", "Alat Kesehatan & Diagnostik"],
    linkedMacroCodes: ["IDN_GDP_GROWTH", "IDN_CPI_YOY", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "OPERATIONAL_BEDS", label: "Tempat Tidur Operasional", unit: "beds", category: "capacity", description: "Jumlah bed beroperasi" },
      { code: "BOR_PCT", label: "Bed Occupancy Rate (BOR)", unit: "%", category: "capacity", description: "Tingkat keterisian tempat tidur" },
      { code: "OUTPATIENT_VISITS", label: "Kunjungan Rawat Jalan", unit: "ribu", category: "network_demand", description: "Total kunjungan rawat jalan" },
      { code: "REVENUE_PER_BED", label: "Pendapatan per Bed / Hari", unit: "Rp Jt", category: "margin_pricing", description: "Intensitas pendapatan rawat inap" },
    ],
    emptyHint: "Tambahkan lokasi rumah sakit/pabrik farmasi, izin operasional/CPOB, dan KPI bed/BOR.",
  },
  communication_services: {
    key: "communication_services",
    sectorCode: "50",
    titleId: "Telekomunikasi, Menara & Media",
    shortLabel: "Comm. Services",
    badgeColor: "#2563EB",
    assetSectionTitle: "Peta Jaringan BTS, Menara, Fiber & Data Center",
    permitSectionTitle: "Izin Spektrum Frekuensi, Jartaplok & Penyiaran",
    productSectionTitle: "Katalog Layanan Seluler, Fixed Broadband & Digital",
    kpiSectionTitle: "KPI Pelanggan, ARPU, Trafik Data & Tenancy Ratio",
    assetTypes: ["Menara Telekomunikasi", "Data Center", "Jaringan Fiber Optik", "Stasiun / Studio Media"],
    permitTypes: ["Izin Spektrum Komdigi", "Izin Penyelenggaraan Jaringan", "Izin Penyiaran", "Izin ISP / NAP"],
    productCategories: ["Seluler Prabayar & Pascabayar", "Fixed Broadband (FTTH)", "Sewa Menara & Fiber", "Enterprise & Cloud", "Media & Konten Digital"],
    linkedMacroCodes: ["IDN_GDP_GROWTH", "BI_POLICY_RATE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "SUBSCRIBERS_TOTAL", label: "Total Pelanggan", unit: "juta", category: "network_demand", description: "Jumlah pelanggan aktif" },
      { code: "ARPU_MONTHLY", label: "ARPU Bulanan", unit: "Rp ribu", category: "margin_pricing", description: "Average Revenue Per User" },
      { code: "DATA_TRAFFIC_PB", label: "Trafik Data", unit: "PB", category: "network_demand", description: "Total payload trafik data" },
      { code: "TENANCY_RATIO", label: "Tenancy Ratio Menara", unit: "x", category: "capacity", description: "Rata-rata penyewa per menara" },
    ],
    emptyHint: "Tambahkan fasilitas jaringan/menara/data center, izin spektrum, katalog paket, serta KPI pelanggan & ARPU.",
  },
  information_technology: {
    key: "information_technology",
    sectorCode: "45",
    titleId: "Teknologi Informasi, Cloud & Platform Digital",
    shortLabel: "Info. Technology",
    badgeColor: "#4F46E5",
    assetSectionTitle: "Peta Data Center, Fasilitas Cloud & Kantor Operasi",
    permitSectionTitle: "Registrasi PSE, Sertifikasi ISO 27001 & Lisensi Sistem",
    productSectionTitle: "Katalog Platform, Software, SaaS & Layanan TI",
    kpiSectionTitle: "KPI GMV/GTV, Take Rate, ARR, Kapasitas MW & Retensi",
    assetTypes: ["Data Center", "Cloud Region / PoP", "Kantor R&D / Engineering", "Pusat Layanan TI"],
    permitTypes: ["Tanda Daftar PSE", "ISO 27001 / Tier III-IV", "Izin Penyelenggara Pembayaran", "Lisensi Distribusi Prinsipal"],
    productCategories: ["Data Center & Colocation", "SaaS & Enterprise Software", "E-Commerce & Platform Digital", "IT Consulting & System Integration", "Distribusi Hardware"],
    linkedMacroCodes: ["IDN_GDP_GROWTH", "BI_POLICY_RATE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "DC_CAPACITY_MW", label: "Kapasitas Data Center", unit: "MW", category: "capacity", description: "Total kapasitas daya IT" },
      { code: "TAKE_RATE_PCT", label: "Take Rate", unit: "%", category: "margin_pricing", description: "Persentase monetisasi terhadap GTV/GMV" },
      { code: "GTV_GMV", label: "GTV / GMV", unit: "Rp T", category: "network_demand", description: "Nilai transaksi bruto platform" },
      { code: "ACTIVE_USERS", label: "Pengguna Aktif Bulanan", unit: "juta", category: "network_demand", description: "Monthly Transacting/Active Users" },
    ],
    emptyHint: "Tambahkan data center/fasilitas operasi, registrasi PSE/sertifikasi, katalog produk digital, dan KPI GMV/take rate.",
  },
  utilities: {
    key: "utilities",
    sectorCode: "55",
    titleId: "Utilitas (Ketenagalistrikan, Energi Terbarukan, Gas & Air)",
    shortLabel: "Utilities",
    badgeColor: "#0284C7",
    assetSectionTitle: "Peta Pembangkit, Jaringan Pipa Gas & Instalasi Air",
    permitSectionTitle: "IUPTL, Kontrak PPA PLN, Izin Panas Bumi & Niaga Gas",
    productSectionTitle: "Portofolio Listrik, Energi Bersih, Gas & Layanan Utilitas",
    kpiSectionTitle: "KPI Kapasitas MW, Faktor Kapasitas, Volume Penjualan & Tarif",
    assetTypes: ["Pembangkit Panas Bumi (PLTP)", "Pembangkit Air/Surya/Angin", "Pembangkit Gas/Uap", "Jaringan Pipa Gas", "Instalasi Pengolahan Air"],
    permitTypes: ["IUPTL / IUPTLS", "Kontrak PPA PLN", "IPB Panas Bumi", "Izin Niaga / Pengangkutan Gas"],
    productCategories: ["Penjualan Listrik (PPA)", "Energi Panas Bumi & EBT", "Distribusi & Transmisi Gas", "Pengolahan & Distribusi Air"],
    linkedMacroCodes: ["BRENT_CRUDE", "NEWCASTLE_COAL", "BI_POLICY_RATE", "USD_IDR_RATE"],
    recommendedKpis: [
      { code: "INSTALLED_MW", label: "Kapasitas Terpasang", unit: "MW", category: "capacity", description: "Total kapasitas pembangkit" },
      { code: "CAPACITY_FACTOR_PCT", label: "Capacity Factor / Availability", unit: "%", category: "capacity", description: "Tingkat ketersediaan pembangkit" },
      { code: "ELECTRICITY_SOLD_GWH", label: "Penjualan Listrik", unit: "GWh", category: "production", description: "Total listrik terjual" },
      { code: "GAS_VOLUME_BBTUD", label: "Volume Distribusi Gas", unit: "BBTUD", category: "production", description: "Volume penyaluran gas bumi" },
    ],
    emptyHint: "Tambahkan lokasi pembangkit/pipa, kontrak PPA/IUPTL, dan KPI kapasitas MW serta volume energi terjual.",
  },
  real_estate: {
    key: "real_estate",
    sectorCode: "60",
    titleId: "Properti, Kawasan Industri & Real Estat",
    shortLabel: "Real Estate",
    badgeColor: "#9333EA",
    assetSectionTitle: "Peta Proyek Township, Kawasan Industri, Mal & Hotel",
    permitSectionTitle: "Izin Lokasi, HGB Induk, IUKI & IMB/PBG",
    productSectionTitle: "Portofolio Proyek Residensial, Komersial & Recurring",
    kpiSectionTitle: "KPI Marketing Sales, Landbank, Occupancy & Recurring Share",
    assetTypes: ["Township / Residensial", "Kawasan Industri", "Pusat Perbelanjaan / Mal", "Gedung Perkantoran", "Hotel & Resor"],
    permitTypes: ["Izin Lokasi / KKPR", "HGB Induk", "Izin Usaha Kawasan Industri (IUKI)", "PBG / IMB"],
    productCategories: ["Rumah Tapak & Township", "Apartemen & Mixed-Use", "Lahan Kawasan Industri", "Sewa Mal & Perkantoran", "Perhotelan & Recurring"],
    linkedMacroCodes: ["BI_POLICY_RATE", "IDN_GDP_GROWTH", "IDN_CPI_YOY"],
    recommendedKpis: [
      { code: "MARKETING_SALES", label: "Marketing Sales (Prapenjualan)", unit: "Rp T", category: "network_demand", description: "Realisasi marketing sales periode" },
      { code: "LANDBANK_HA", label: "Total Landbank", unit: "ha", category: "capacity", description: "Cadangan lahan siap kembang" },
      { code: "OCCUPANCY_RATE_PCT", label: "Tingkat Okupansi", unit: "%", category: "capacity", description: "Okupansi mal/kantor/hotel" },
      { code: "RECURRING_REVENUE_PCT", label: "Porsi Pendapatan Berulang", unit: "%", category: "margin_pricing", description: "Persentase recurring income" },
    ],
    emptyHint: "Tambahkan proyek properti/kawasan industri, izin HGB/IUKI, serta KPI marketing sales, landbank, dan okupansi.",
  },
};

export const ALL_SECTOR_MODULES: SectorModuleConfig[] = Object.values(SECTOR_MODULE_CONFIGS);

/**
 * Resolve primary sector module + optional additional modules (for conglomerates/cross-sector companies).
 */
export function resolveSectorModules(
  sectorCode: string | null | undefined,
  subIndustryCode?: string | null,
  extraModulesPresent: string[] = []
): { primary: SectorModuleConfig; activeModules: SectorModuleConfig[] } {
  const code = (sectorCode ?? "").trim();
  const sub = (subIndustryCode ?? "").trim();

  let primaryKey: SectorModuleKey = "industrials";
  if (code === "10") {
    primaryKey = "energy_mining";
  } else if (code === "15") {
    // Metals & Mining sub-industries (151040xx) naturally benefit from Mining & Energy module
    primaryKey = sub.startsWith("151040") ? "energy_mining" : "materials";
  } else if (code === "20") {
    primaryKey = "industrials";
  } else if (code === "25") {
    primaryKey = "consumer_discretionary";
  } else if (code === "30") {
    primaryKey = "consumer_staples";
  } else if (code === "35") {
    primaryKey = "health_care";
  } else if (code === "40") {
    primaryKey = "financials";
  } else if (code === "45") {
    primaryKey = "information_technology";
  } else if (code === "50") {
    primaryKey = "communication_services";
  } else if (code === "55") {
    primaryKey = "utilities";
  } else if (code === "60") {
    primaryKey = "real_estate";
  }

  const seen = new Set<SectorModuleKey>([primaryKey]);
  const active: SectorModuleConfig[] = [SECTOR_MODULE_CONFIGS[primaryKey]];

  for (const mod of extraModulesPresent) {
    if (mod in SECTOR_MODULE_CONFIGS) {
      const k = mod as SectorModuleKey;
      if (!seen.has(k)) {
        seen.add(k);
        active.push(SECTOR_MODULE_CONFIGS[k]);
      }
    }
  }

  return { primary: SECTOR_MODULE_CONFIGS[primaryKey], activeModules: active };
}

/**
 * Indonesia bounding-box & coordinate precision validator.
 * Rejects impossible coordinates and enforces Zero-Fabrication rules:
 * - verified / approximate MUST provide valid lat & lng inside Indonesia ([-11.5..6.5], [94.5..141.5])
 * - administrative_only MUST NOT fabricate GPS coordinates (lat/lng null or omitted)
 */
export function validateIndonesiaCoordinates(params: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  precision: CoordinatePrecision;
}): { valid: boolean; error?: string; latitude: number | null; longitude: number | null } {
  const { precision } = params;
  const lat = params.latitude === undefined || params.latitude === null || Number.isNaN(params.latitude) ? null : Number(params.latitude);
  const lng = params.longitude === undefined || params.longitude === null || Number.isNaN(params.longitude) ? null : Number(params.longitude);

  if (precision === "administrative_only") {
    if (lat !== null || lng !== null) {
      return {
        valid: false,
        error: "Presisi 'administrative_only' tidak boleh menyertakan koordinat GPS; pilih 'approximate' atau 'verified' jika koordinat tersedia.",
        latitude: null,
        longitude: null,
      };
    }
    return { valid: true, latitude: null, longitude: null };
  }

  if (lat === null || lng === null) {
    return {
      valid: false,
      error: `Presisi '${precision}' wajib menyertakan Latitude dan Longitude yang valid.`,
      latitude: null,
      longitude: null,
    };
  }

  if (lat < -11.5 || lat > 6.5 || lng < 94.5 || lng > 141.5) {
    return {
      valid: false,
      error: `Koordinat (${lat}, ${lng}) berada di luar wilayah geografis Indonesia (Lat -11.5..6.5, Lng 94.5..141.5).`,
      latitude: null,
      longitude: null,
    };
  }

  return { valid: true, latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
}

/**
 * Approximate provincial reference centroids for the interactive map picker helper (never auto-saved as verified).
 */
export const INDONESIA_PROVINCE_CENTROIDS: Array<{ province: string; lat: number; lng: number }> = [
  { province: "Aceh", lat: 4.6951, lng: 96.7494 },
  { province: "Sumatera Utara", lat: 2.1154, lng: 99.5451 },
  { province: "Sumatera Barat", lat: -0.7399, lng: 100.8000 },
  { province: "Riau", lat: 0.2933, lng: 101.7068 },
  { province: "Kepulauan Riau", lat: 0.9186, lng: 104.4465 },
  { province: "Jambi", lat: -1.6101, lng: 103.6131 },
  { province: "Sumatera Selatan", lat: -3.3194, lng: 103.9144 },
  { province: "Bengkulu", lat: -3.5778, lng: 102.3464 },
  { province: "Lampung", lat: -4.5586, lng: 105.4068 },
  { province: "Bangka Belitung", lat: -2.7411, lng: 106.4406 },
  { province: "DKI Jakarta", lat: -6.2088, lng: 106.8456 },
  { province: "Banten", lat: -6.4058, lng: 106.0640 },
  { province: "Jawa Barat", lat: -6.9175, lng: 107.6191 },
  { province: "Jawa Tengah", lat: -7.1510, lng: 110.1403 },
  { province: "DI Yogyakarta", lat: -7.7956, lng: 110.3695 },
  { province: "Jawa Timur", lat: -7.5361, lng: 112.2384 },
  { province: "Bali", lat: -8.3405, lng: 115.0920 },
  { province: "Nusa Tenggara Barat", lat: -8.6529, lng: 117.3616 },
  { province: "Nusa Tenggara Timur", lat: -8.6574, lng: 121.0794 },
  { province: "Kalimantan Barat", lat: -0.2788, lng: 111.4753 },
  { province: "Kalimantan Tengah", lat: -1.6815, lng: 113.3824 },
  { province: "Kalimantan Selatan", lat: -3.0926, lng: 115.2838 },
  { province: "Kalimantan Timur", lat: 0.5387, lng: 116.4194 },
  { province: "Kalimantan Utara", lat: 3.0731, lng: 116.0414 },
  { province: "Sulawesi Utara", lat: 0.6247, lng: 123.9750 },
  { province: "Gorontalo", lat: 0.6999, lng: 122.4467 },
  { province: "Sulawesi Tengah", lat: -1.4300, lng: 121.4456 },
  { province: "Sulawesi Barat", lat: -2.8441, lng: 119.2321 },
  { province: "Sulawesi Selatan", lat: -3.6688, lng: 119.9741 },
  { province: "Sulawesi Tenggara", lat: -4.1449, lng: 122.1746 },
  { province: "Maluku", lat: -3.2385, lng: 130.1453 },
  { province: "Maluku Utara", lat: 1.5709, lng: 127.8088 },
  { province: "Papua", lat: -2.5916, lng: 140.6690 },
  { province: "Papua Barat", lat: -1.3361, lng: 133.1747 },
  { province: "Papua Tengah", lat: -3.6710, lng: 136.5000 },
];

/**
 * Project (lat, lng) into SVG coordinate space for the Indonesia vector map (viewBox 0 0 800 320).
 * Longitude: 94.5..141.5 -> x: 18..782
 * Latitude:   6.5..-11.5 -> y: 18..302
 */
export function projectIndonesiaCoord(lat: number, lng: number): { x: number; y: number } {
  const minLng = 94.5;
  const maxLng = 141.5;
  const maxLat = 6.5;
  const minLat = -11.5;
  const x = 18 + ((lng - minLng) / (maxLng - minLng)) * 764;
  const y = 18 + ((maxLat - lat) / (maxLat - minLat)) * 284;
  return {
    x: Number(Math.max(10, Math.min(790, x)).toFixed(1)),
    y: Number(Math.max(10, Math.min(310, y)).toFixed(1)),
  };
}

/**
 * Inverse projection from SVG (x, y) click back to Indonesia (lat, lng) for the interactive Coordinate Picker.
 */
export function unprojectIndonesiaSvg(x: number, y: number): { lat: number; lng: number } {
  const minLng = 94.5;
  const maxLng = 141.5;
  const maxLat = 6.5;
  const minLat = -11.5;
  const lng = minLng + ((x - 18) / 764) * (maxLng - minLng);
  const lat = maxLat - ((y - 18) / 284) * (maxLat - minLat);
  return {
    lat: Number(Math.max(minLat, Math.min(maxLat, lat)).toFixed(4)),
    lng: Number(Math.max(minLng, Math.min(maxLng, lng)).toFixed(4)),
  };
}

export function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

export interface ParsedImportResult {
  datasetType: ResearchDatasetType;
  totalRows: number;
  validRows: Array<Record<string, unknown>>;
  errors: Array<{ rowNumber: number; message: string }>;
}

function normHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || cleaned === "-" || cleaned === "—" || cleaned.toLowerCase() === "null") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Pure CSV / XLSX tabular parser for company research bulk import (assets, permits, products, operating_kpis).
 */
export async function parseCompanyResearchImport(params: {
  datasetType: ResearchDatasetType;
  filename: string;
  content: string | Uint8Array;
  defaultSourceName?: string;
}): Promise<ParsedImportResult> {
  const lower = params.filename.toLowerCase();
  let matrix: string[][] = [];

  if (lower.endsWith(".xlsx") && params.content instanceof Uint8Array) {
    matrix = await parseXlsxMatrix(params.content, 0);
  } else {
    const text =
      typeof params.content === "string"
        ? params.content
        : new TextDecoder("utf-8").decode(params.content);
    matrix = parseCsvMatrix(text);
  }

  if (matrix.length < 2) {
    return {
      datasetType: params.datasetType,
      totalRows: 0,
      validRows: [],
      errors: [{ rowNumber: 1, message: "File kosong atau tidak memiliki baris data di bawah header." }],
    };
  }

  const headers = matrix[0].map(normHeader);
  const idx = (aliases: string[]): number => {
    for (const a of aliases) {
      const i = headers.indexOf(a);
      if (i !== -1) return i;
    }
    return -1;
  };

  const get = (row: string[], aliases: string[]): string => {
    const i = idx(aliases);
    return i === -1 ? "" : (row[i] ?? "").trim();
  };

  const validRows: Array<Record<string, unknown>> = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];
  const dataRows = matrix.slice(1).filter((r) => r.some((cell) => cell.trim() !== ""));

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowNumber = i + 2;

    if (params.datasetType === "assets") {
      const assetName = get(row, ["asset_name", "nama_aset", "name", "nama"]);
      const assetCode = normalizeCode(get(row, ["asset_code", "kode_aset", "code"]) || assetName);
      const assetType = get(row, ["asset_type", "tipe_aset", "type"]) || "Fasilitas Operasi";
      const precisionRaw = (get(row, ["coordinate_precision", "presisi", "precision"]) || "").toLowerCase();
      const lat = parseOptionalNumber(get(row, ["latitude", "lat"]));
      const lng = parseOptionalNumber(get(row, ["longitude", "lng", "lon"]));
      const precision: CoordinatePrecision =
        precisionRaw === "verified" || precisionRaw === "approximate" || precisionRaw === "administrative_only"
          ? precisionRaw
          : lat !== null && lng !== null
            ? "approximate"
            : "administrative_only";

      if (!assetName) {
        errors.push({ rowNumber, message: "asset_name / nama_aset wajib diisi." });
        continue;
      }

      const coordCheck = validateIndonesiaCoordinates({ latitude: lat, longitude: lng, precision });
      if (!coordCheck.valid) {
        errors.push({ rowNumber, message: coordCheck.error ?? "Koordinat tidak valid." });
        continue;
      }

      validRows.push({
        assetCode,
        assetName,
        assetType,
        sectorModule: get(row, ["sector_module", "modul_sektor"]) || "general",
        commodityOrFocus: get(row, ["commodity_or_focus", "komoditas", "focus"]) || null,
        status: (get(row, ["status"]) || "operating").toLowerCase(),
        province: get(row, ["province", "provinsi"]) || null,
        regencyCity: get(row, ["regency_city", "kabupaten_kota", "kota"]) || null,
        latitude: coordCheck.latitude,
        longitude: coordCheck.longitude,
        coordinatePrecision: precision,
        capacityValue: parseOptionalNumber(get(row, ["capacity_value", "kapasitas"])),
        capacityUnit: get(row, ["capacity_unit", "satuan_kapasitas"]) || null,
        ownershipPct: parseOptionalNumber(get(row, ["ownership_pct", "kepemilikan_pct"])),
        sourceName: get(row, ["source_name", "sumber"]) || params.defaultSourceName || "Manual Import",
        sourceUrl: get(row, ["source_url", "url_sumber"]) || null,
        asOfDate: get(row, ["as_of_date", "tanggal_data"]) || null,
        notes: get(row, ["notes", "catatan"]) || null,
      });
    } else if (params.datasetType === "permits") {
      const permitNumber = get(row, ["permit_number", "nomor_izin", "no_sk", "number"]);
      const permitType = get(row, ["permit_type", "jenis_izin", "type"]) || "Izin Usaha";
      if (!permitNumber) {
        errors.push({ rowNumber, message: "permit_number / nomor_izin wajib diisi." });
        continue;
      }
      validRows.push({
        permitNumber,
        permitType,
        assetCode: get(row, ["asset_code", "kode_aset"]) ? normalizeCode(get(row, ["asset_code", "kode_aset"])) : null,
        issuingAuthority: get(row, ["issuing_authority", "penerbit", "regulator"]) || null,
        holderEntity: get(row, ["holder_entity", "pemegang_izin", "entitas"]) || null,
        areaValue: parseOptionalNumber(get(row, ["area_value", "luas"])),
        areaUnit: get(row, ["area_unit", "satuan_luas"]) || "ha",
        issueDate: get(row, ["issue_date", "tanggal_terbit"]) || null,
        expiryDate: get(row, ["expiry_date", "tanggal_berakhir", "berlaku_hingga"]) || null,
        status: (get(row, ["status"]) || "active").toLowerCase(),
        sourceName: get(row, ["source_name", "sumber"]) || params.defaultSourceName || "Manual Import",
        sourceUrl: get(row, ["source_url", "url_sumber"]) || null,
        asOfDate: get(row, ["as_of_date", "tanggal_data"]) || null,
        notes: get(row, ["notes", "catatan"]) || null,
      });
    } else if (params.datasetType === "products") {
      const productName = get(row, ["product_name", "nama_produk", "brand_name", "nama"]);
      const productCode = normalizeCode(get(row, ["product_code", "kode_produk", "code"]) || productName);
      const category = get(row, ["category", "kategori"]) || "Produk Utama";
      if (!productName) {
        errors.push({ rowNumber, message: "product_name / nama_produk wajib diisi." });
        continue;
      }
      validRows.push({
        productCode,
        productName,
        brandName: get(row, ["brand_name", "brand", "merek"]) || null,
        category,
        subCategory: get(row, ["sub_category", "sub_kategori"]) || null,
        targetMarket: get(row, ["target_market", "target_pasar", "segmen"]) || null,
        revenueSharePct: parseOptionalNumber(get(row, ["revenue_share_pct", "porsi_pendapatan_pct"])),
        status: (get(row, ["status"]) || "active").toLowerCase(),
        sourceName: get(row, ["source_name", "sumber"]) || params.defaultSourceName || "Manual Import",
        sourceUrl: get(row, ["source_url", "url_sumber"]) || null,
        asOfDate: get(row, ["as_of_date", "tanggal_data"]) || null,
        description: get(row, ["description", "deskripsi"]) || null,
      });
    } else {
      // operating_kpis
      const metricCode = normalizeCode(get(row, ["metric_code", "kode_kpi", "metric", "kpi"]));
      const metricLabel = get(row, ["metric_label", "nama_kpi", "label"]) || metricCode;
      const periodDate = get(row, ["period_date", "tanggal_periode", "date"]);
      const periodLabel = get(row, ["period_label", "periode", "label_periode"]) || periodDate;
      const unit = get(row, ["unit", "satuan"]);
      const value = parseOptionalNumber(get(row, ["value", "nilai"]));
      const sourceName = get(row, ["source_name", "sumber"]) || params.defaultSourceName || "";

      if (!metricCode) {
        errors.push({ rowNumber, message: "metric_code / kode_kpi wajib diisi." });
        continue;
      }
      if (!periodDate || !/^\d{4}-\d{2}-\d{2}$/.test(periodDate)) {
        errors.push({ rowNumber, message: `period_date '${periodDate}' harus berformat YYYY-MM-DD.` });
        continue;
      }
      if (!unit) {
        errors.push({ rowNumber, message: "unit / satuan wajib diisi (aturan single-unit)." });
        continue;
      }
      if (value === null) {
        errors.push({ rowNumber, message: "value / nilai harus berupa angka valid." });
        continue;
      }
      if (!sourceName) {
        errors.push({ rowNumber, message: "source_name / sumber wajib diisi." });
        continue;
      }

      validRows.push({
        metricCode,
        metricLabel,
        category: get(row, ["category", "kategori"]) || "operating_kpi",
        sectorModule: get(row, ["sector_module", "modul_sektor"]) || "general",
        assetCode: get(row, ["asset_code", "kode_aset"]) ? normalizeCode(get(row, ["asset_code", "kode_aset"])) : null,
        productCode: get(row, ["product_code", "kode_produk"]) ? normalizeCode(get(row, ["product_code", "kode_produk"])) : null,
        periodDate,
        periodLabel,
        periodType: (get(row, ["period_type", "tipe_periode"]) || "annual").toLowerCase(),
        value,
        unit,
        dataType: (get(row, ["data_type", "tipe_data"]) || "reported").toLowerCase(),
        sourceName,
        sourceUrl: get(row, ["source_url", "url_sumber"]) || null,
        asOfDate: get(row, ["as_of_date", "tanggal_data"]) || periodDate,
        revisionReason: get(row, ["revision_reason", "alasan_revisi"]) || null,
      });
    }
  }

  return {
    datasetType: params.datasetType,
    totalRows: dataRows.length,
    validRows,
    errors,
  };
}
