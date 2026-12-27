/**
 * Sector-Tailored Company Research Template Generator (.DOCX + .XLSX)
 * Covers ALL 11 GICS Sectors (10..60), all 74 GICS Industries / 163 Sub-Industries,
 * plus an "ALL" (Semua Sektor / All Industries / Konglomerasi) universal master template.
 *
 * Workflow:
 *  - DOCX (.docx): Rich structured Word template holding narrative text, structured DB tables,
 *    and dedicated boxes for pasting photos/maps/screenshots so the user can upload it to
 *    Antigravity for automated D1 + R2 ingestion.
 *  - XLSX (.xlsx): Multi-sheet Excel workbook with exact column headers compatible with
 *    parseCompanyResearchImport() (assets, permits, products, operating_kpis) + Panduan_&_Profil.
 */

import {
  ALL_SECTOR_MODULES,
  SECTOR_MODULE_CONFIGS,
  resolveSectorModules,
  type SectorModuleConfig,
  type SectorModuleKey,
} from "@/lib/company-research";
import { createZipArchive, escapeXml } from "@/lib/ooxml-zip";

export type TemplateSectorSelection = SectorModuleKey | "all_industries";

export interface IndustrySpecializationGuide {
  industryGroup: string;
  industries: string;
  extraAssetHints: string;
  extraPermitHints: string;
  extraKpiHints: string;
}

export interface SectorTemplateProfile {
  key: SectorModuleKey;
  sectorCode: string;
  sectorNameEn: string;
  sectorNameId: string;
  industryGuides: IndustrySpecializationGuide[];
  exampleAsset: {
    assetCode: string;
    assetName: string;
    assetType: string;
    commodityOrFocus: string;
    province: string;
    regencyCity: string;
    lat: string;
    lng: string;
    precision: "verified" | "approximate" | "administrative_only";
    capacityValue: string;
    capacityUnit: string;
    ownershipPct: string;
    notes: string;
  };
  examplePermit: {
    permitNumber: string;
    permitType: string;
    assetCode: string;
    issuingAuthority: string;
    areaValue: string;
    areaUnit: string;
    issueDate: string;
    expiryDate: string;
    notes: string;
  };
  exampleProduct: {
    productCode: string;
    productName: string;
    brandName: string;
    category: string;
    subCategory: string;
    targetMarket: string;
    revenueSharePct: string;
    description: string;
  };
}

/**
 * Exhaustive industry-level guidance across all 11 GICS Sectors so every single one of
 * the 25 Industry Groups & 74 GICS Industries (163 Sub-Industries) is covered explicitly.
 */
export const SECTOR_TEMPLATE_PROFILES: Record<SectorModuleKey, SectorTemplateProfile> = {
  energy_mining: {
    key: "energy_mining",
    sectorCode: "10",
    sectorNameEn: "Energy",
    sectorNameId: "Energi, Batu Bara, Migas & Pertambangan Mineral",
    industryGuides: [
      {
        industryGroup: "1010 · Energy (Oil, Gas & Consumable Fuels; Energy Equipment & Services)",
        industries: "Batu Bara Termal/Metalurgi, Eksplorasi & Produksi Migas, Kilang & Pemasaran BBM, Jasa & Rig Energi, Penyimpanan & Transportasi Migas",
        extraAssetHints: "Pit tambang, blok PSC/Gross Split, rig pengeboran, jetty/pelabuhan muat, hauling road, PLTU mulut tambang",
        extraPermitHints: "IUP Operasi Produksi, IUPK, PKP2B, Kontrak PSC Migas, IPPKH/PPKH, RKAB Tahunan ESDM",
        extraKpiHints: "PRODUCTION_VOLUME (Mt / kboepd), STRIP_RATIO (bcm/t), REALIZED_ASP (USD/t atau USD/bbl), CASH_COST, RESERVES_TOTAL, RIG_UTILIZATION_PCT",
      },
      {
        industryGroup: "151040 · Metals & Mining (Cross-mapped dari Sektor 15 Materials)",
        industries: "Nikel & Smelter RKEF/HPAL, Emas & Perak, Tembaga, Bauksit/Alumina, Timah, Baja Terintegrasi",
        extraAssetHints: "Tambang bijih, smelter RKEF/HPAL, tailing facility, pelabuhan khusus, pembangkit captive",
        extraPermitHints: "IUP Operasi Produksi Mineral, IUPK, IUI Smelter, Persetujuan Lingkungan/AMDAL",
        extraKpiHints: "ORE_MINED_WMT, NICKEL_MATTE_TONNES, GOLD_SOLD_KOZ, AISC_USD_OZ, SMELTER_UTILIZATION_PCT",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_SITE_01",
      assetName: "[Contoh] Tambang / Blok Operasi Utama",
      assetType: "Tambang Terbuka",
      commodityOrFocus: "Batu Bara Termal 4.200 kcal / Migas",
      province: "Kalimantan Selatan",
      regencyCity: "Tabalong",
      lat: "-2.1650",
      lng: "115.3820",
      precision: "approximate",
      capacityValue: "45",
      capacityUnit: "Mt/yr",
      ownershipPct: "100",
      notes: "Ganti baris ini dengan data aktual dari Laporan Tahunan / Public Expose",
    },
    examplePermit: {
      permitNumber: "[Contoh] SK-IUPK-001/ESDM",
      permitType: "IUPK",
      assetCode: "CONTOH_SITE_01",
      issuingAuthority: "Kementerian ESDM / BKPM",
      areaValue: "24500",
      areaUnit: "ha",
      issueDate: "2022-01-01",
      expiryDate: "2032-01-01",
      notes: "Catat luas konsesi, masa berlaku, dan nomor SK resmi",
    },
    exampleProduct: {
      productCode: "CONTOH_PROD_01",
      productName: "[Contoh] Batu Bara Termal Kalori Menengah",
      brandName: "Brand / Grade Produk",
      category: "Batu Bara Termal",
      subCategory: "4.200–4.700 GAR",
      targetMarket: "Ekspor Asia & DMO PLN",
      revenueSharePct: "75",
      description: "Spesifikasi kalori/kadar sulfur, kontrak jangka panjang vs spot",
    },
  },
  materials: {
    key: "materials",
    sectorCode: "15",
    sectorNameEn: "Materials",
    sectorNameId: "Barang Baku (Kimia, Semen, Kemasan, Logam, Kertas & Hutan)",
    industryGuides: [
      {
        industryGroup: "1510 · Materials (5 Industri GICS)",
        industries: "Chemicals (Petrokimia, Pupuk, Gas Industri), Construction Materials (Semen, Beton), Containers & Packaging, Metals & Mining, Paper & Forest Products (Pulp, Kertas, HTI)",
        extraAssetHints: "Pabrik semen/clinker, cracker petrokimia, pabrik pulp & tissue, fasilitas kemasan, quarry batu kapur, terminal curah",
        extraPermitHints: "IUI (Izin Usaha Industri), IUP Batuan/Mineral, HTI/PBPH, AMDAL/UKL-UPL, Sertifikasi SVLK/FSC",
        extraKpiHints: "INSTALLED_CAPACITY (Mt/yr), PLANT_UTILIZATION_PCT (%), SALES_VOLUME (Mt), REALIZED_ASP (USD/t atau Rp/t), DOMESTIC_SHARE_PCT, EXPORT_SHARE_PCT",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_PLANT_01",
      assetName: "[Contoh] Pabrik Utama / Integrasi",
      assetType: "Pabrik Semen / Kimia",
      commodityOrFocus: "Semen / Olefin / Pulp & Kertas",
      province: "Banten",
      regencyCity: "Cilegon",
      lat: "-6.0025",
      lng: "106.0112",
      precision: "approximate",
      capacityValue: "4.2",
      capacityUnit: "Mt/yr",
      ownershipPct: "100",
      notes: "Catat kapasitas terpasang & lokasi pabrik aktual",
    },
    examplePermit: {
      permitNumber: "[Contoh] IUI-BKPM-2024",
      permitType: "Izin Industri (IUI)",
      assetCode: "CONTOH_PLANT_01",
      issuingAuthority: "Kementerian Perindustrian / OSS BKPM",
      areaValue: "120",
      areaUnit: "ha",
      issueDate: "2020-05-01",
      expiryDate: "",
      notes: "Tambahkan nomor AMDAL / HTI / IUP Quarry bila relevan",
    },
    exampleProduct: {
      productCode: "CONTOH_MAT_01",
      productName: "[Contoh] Semen Kantong & Curah / Polietilena",
      brandName: "Merek Dagang",
      category: "Semen & Beton Siap Pakai",
      subCategory: "OPC / PCC / Ready-Mix",
      targetMarket: "Konstruksi Domestik & Infrastruktur",
      revenueSharePct: "65",
      description: "Segmen penjualan domestik vs ekspor serta diferensiasi produk",
    },
  },
  industrials: {
    key: "industrials",
    sectorCode: "20",
    sectorNameEn: "Industrials",
    sectorNameId: "Perindustrian (Alat Berat, Konstruksi, Tol, Logistik, Penerbangan & Jasa Bisnis)",
    industryGuides: [
      {
        industryGroup: "2010 · Capital Goods (7 Industri)",
        industries: "Aerospace & Defense, Building Products, Construction & Engineering, Electrical Equipment, Industrial Conglomerates, Machinery, Trading Companies & Distributors (Alat Berat)",
        extraAssetHints: "Proyek EPC, pabrik kabel/panel, cabang & workshop alat berat, fasilitas fabrikasi",
        extraPermitHints: "IUJK / SBU Konstruksi, lisensi distributor prinsipal, sertifikasi ISO/K3",
        extraKpiHints: "ORDERBOOK_VALUE (Rp T), NEW_CONTRACTS (Rp T), BOOK_TO_BILL_X, UNIT_SALES (unit), OB_REMOVAL_MBCM (untuk kontraktor tambang)",
      },
      {
        industryGroup: "2020 & 2030 · Commercial Services & Transportation (7 Industri)",
        industries: "Commercial Services & Supplies, Professional Services, Air Freight & Logistics, Passenger Airlines, Marine Transportation (Perkapalan), Ground Transportation, Transportation Infrastructure (Jalan Tol, Pelabuhan, Bandara)",
        extraAssetHints: "Ruas jalan tol, terminal pelabuhan, armada kapal/truk/pesawat, gudang logistik",
        extraPermitHints: "Konsesi PPJT Jalan Tol, SIUPAL, Izin BUP Pelabuhan, AOC Penerbangan",
        extraKpiHints: "FLEET_UTILIZATION_PCT, TOLL_TRAFFIC_VOLUME, CONTAINER_TEUS, LOAD_FACTOR_PCT, TIME_CHARTER_RATE",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_IND_01",
      assetName: "[Contoh] Ruas Tol / Hub Logistik / Cabang Alat Berat",
      assetType: "Ruas Jalan Tol",
      commodityOrFocus: "Infrastruktur Tol / Distribusi Alat Berat",
      province: "Jawa Barat",
      regencyCity: "Bekasi",
      lat: "-6.2383",
      lng: "106.9756",
      precision: "approximate",
      capacityValue: "72",
      capacityUnit: "km",
      ownershipPct: "80",
      notes: "Cantumkan panjang ruas/kapasitas armada dan porsi kepemilikan",
    },
    examplePermit: {
      permitNumber: "[Contoh] PPJT-BPJT-01",
      permitType: "Konsesi PPJT",
      assetCode: "CONTOH_IND_01",
      issuingAuthority: "Kementerian PUPR / BPJT / Kemenhub",
      areaValue: "72",
      areaUnit: "km",
      issueDate: "2018-01-01",
      expiryDate: "2058-01-01",
      notes: "Catat sisa masa konsesi & mekanisme penyesuaian tarif",
    },
    exampleProduct: {
      productCode: "CONTOH_SVC_01",
      productName: "[Contoh] Jasa Kontraktor & Pemeliharaan / Operasi Tol",
      brandName: "Nama Lini Jasa / Merek",
      category: "Konstruksi & EPC",
      subCategory: "Infrastruktur / Kontrak Jangka Panjang",
      targetMarket: "B2B Korporasi & Pemerintah",
      revenueSharePct: "55",
      description: "Skema kontrak (lump-sum, cost-plus, fee-based, atau tarif konsesi)",
    },
  },
  consumer_discretionary: {
    key: "consumer_discretionary",
    sectorCode: "25",
    sectorNameEn: "Consumer Discretionary",
    sectorNameId: "Barang Konsumen Siklikal (Otomotif, Ritel, Restoran, Hotel, Tekstil & E-Commerce)",
    industryGuides: [
      {
        industryGroup: "2510–2550 · Consumer Discretionary (10 Industri)",
        industries: "Automobile Components, Automobiles, Household Durables, Leisure Products, Textiles Apparel & Luxury Goods, Hotels Restaurants & Leisure, Diversified Consumer Services, Distributors, Broadline Retail (Marketplace/Dept Store), Specialty Retail",
        extraAssetHints: "Jaringan gerai/outlet, pabrik perakitan otomotif, dealer/bengkel, hotel/resor, pabrik garmen, distribution center",
        extraPermitHints: "NIB & Izin Usaha Ritel, Lisensi Prinsipal/Franchise, IUI Otomotif, Izin Pariwisata/Hotel",
        extraKpiHints: "SSSG_PCT (%), STORE_COUNT (gerai), NEW_STORES_OPENED, UNIT_SALES (ribu unit), MARKET_SHARE_PCT (%), REVPAR_IDR (untuk hotel), INVENTORY_DAYS",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_RET_01",
      assetName: "[Contoh] Pusat Distribusi Nasional / Pabrik Perakitan",
      assetType: "Gudang E-Commerce",
      commodityOrFocus: "Ritel Fesyen / Otomotif / F&B",
      province: "DKI Jakarta",
      regencyCity: "Jakarta Utara",
      lat: "-6.1384",
      lng: "106.8640",
      precision: "approximate",
      capacityValue: "250",
      capacityUnit: "gerai dilayani",
      ownershipPct: "100",
      notes: "Ringkas sebaran gerai per wilayah jika jumlah outlet sangat banyak",
    },
    examplePermit: {
      permitNumber: "[Contoh] LISENSI-PRINSIPAL-01",
      permitType: "Lisensi Prinsipal / Merek",
      assetCode: "CONTOH_RET_01",
      issuingAuthority: "Prinsipal Merek / OSS BKPM",
      areaValue: "",
      areaUnit: "unit",
      issueDate: "2021-01-01",
      expiryDate: "2031-01-01",
      notes: "Catat hak eksklusivitas merek / franchise di Indonesia",
    },
    exampleProduct: {
      productCode: "CONTOH_BRAND_01",
      productName: "[Contoh] Lini Brand / Model Kendaraan Utama",
      brandName: "Nama Brand",
      category: "Ritel Fesyen & Gaya Hidup",
      subCategory: "Segmen Menengah–Atas",
      targetMarket: "Konsumen Urban Indonesia",
      revenueSharePct: "45",
      description: "Posisi harga, bauran kanal offline vs online, dan margin kontribusi",
    },
  },
  consumer_staples: {
    key: "consumer_staples",
    sectorCode: "30",
    sectorNameEn: "Consumer Staples",
    sectorNameId: "Barang Konsumen Primer (FMCG, Pangan, Minuman, Perkebunan CPO, Ritel Pangan & Rokok)",
    industryGuides: [
      {
        industryGroup: "3010–3030 · Consumer Staples (6 Industri)",
        industries: "Consumer Staples Distribution & Retail (Minimarket/Supermarket), Beverages, Food Products (FMCG & Agribisnis/CPO/Unggas), Tobacco (Rokok), Household Products, Personal Care Products",
        extraAssetHints: "Pabrik pengolahan pangan/minuman, kebun inti/plasma & PKS (mill CPO), feedmill/breeding farm, jaringan minimarket & DC, fasilitas R&D",
        extraPermitHints: "Registrasi BPOM, Sertifikasi Halal BPJPH, HGU Perkebunan, ISPO/RSPO, IUI, Izin Cukai (untuk rokok)",
        extraKpiHints: "PLANT_UTILIZATION_PCT (%), PRODUCTION_VOLUME (kt), SALES_VOLUME_GROWTH (%), ASP_CHANGE_YOY (%), FFB_YIELD_T_HA (perkebunan), OER_PCT (CPO), STORE_COUNT & SSSG_PCT (minimarket)",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_FMCG_01",
      assetName: "[Contoh] Pabrik Makanan Kemasan / Perkebunan & Mill",
      assetType: "Pabrik Manufaktur",
      commodityOrFocus: "Mi Instan / Dairy / CPO",
      province: "Jawa Barat",
      regencyCity: "Bekasi",
      lat: "-6.2845",
      lng: "107.1489",
      precision: "approximate",
      capacityValue: "450",
      capacityUnit: "kt/yr",
      ownershipPct: "100",
      notes: "Sebutkan jumlah lini produksi atau luas lahan tertanam (ha) untuk agribisnis",
    },
    examplePermit: {
      permitNumber: "[Contoh] BPOM-HALAL-HGU-01",
      permitType: "Sertifikasi Halal BPJPH",
      assetCode: "CONTOH_FMCG_01",
      issuingAuthority: "BPOM / BPJPH / BPN",
      areaValue: "",
      areaUnit: "ha",
      issueDate: "2023-01-01",
      expiryDate: "2028-01-01",
      notes: "Catat status HGU / ISPO / RSPO atau sertifikasi produk pangan utama",
    },
    exampleProduct: {
      productCode: "CONTOH_FMCG_PROD",
      productName: "[Contoh] Produk Konsumen Unggulan",
      brandName: "Nama Brand Terkenal",
      category: "Makanan Kemasan / Mi Instan",
      subCategory: "SKU Mass-Market",
      targetMarket: "Rumah Tangga Indonesia & Ekspor",
      revenueSharePct: "60",
      description: "Pangsa pasar kategori, jangkauan distribusi GT/MT, dan strategi harga",
    },
  },
  health_care: {
    key: "health_care",
    sectorCode: "35",
    sectorNameEn: "Health Care",
    sectorNameId: "Kesehatan (Rumah Sakit, Klinik/Lab, Farmasi, Bioteknologi & Alat Kesehatan)",
    industryGuides: [
      {
        industryGroup: "3510 & 3520 · Health Care (6 Industri)",
        industries: "Health Care Equipment & Supplies, Health Care Providers & Services (Rumah Sakit, Lab Diagnostik, Distribusi Farmasi), Health Care Technology, Biotechnology, Pharmaceuticals (Obat Ethical, OTC, Nutrisi), Life Sciences Tools & Services",
        extraAssetHints: "Jaringan rumah sakit (kelas A/B/C), klinik & lab diagnostik, pabrik farmasi (CPOB), gudang PBF cold-chain",
        extraPermitHints: "Izin Operasional Rumah Sakit, Sertifikat CPOB BPOM, Akreditasi KARS/JCI, Izin PBF, Izin Edar Alkes Kemenkes",
        extraKpiHints: "OPERATIONAL_BEDS (beds), BOR_PCT (%), OUTPATIENT_VISITS (ribu), INPATIENT_DAYS, REVENUE_PER_BED (Rp Jt), BPJS_REVENUE_MIX_PCT (%), ALOS_DAYS",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_HC_01",
      assetName: "[Contoh] Rumah Sakit Flagship / Pabrik Farmasi",
      assetType: "Rumah Sakit",
      commodityOrFocus: "Layanan Tersier / Produksi Obat Ethical & OTC",
      province: "DKI Jakarta",
      regencyCity: "Jakarta Selatan",
      lat: "-6.2615",
      lng: "106.8106",
      precision: "approximate",
      capacityValue: "350",
      capacityUnit: "beds",
      ownershipPct: "100",
      notes: "Catat jumlah bed operasional, center of excellence, atau lini produksi CPOB",
    },
    examplePermit: {
      permitNumber: "[Contoh] CPOB-KARS-01",
      permitType: "Akreditasi KARS / JCI",
      assetCode: "CONTOH_HC_01",
      issuingAuthority: "Kementerian Kesehatan / BPOM / KARS",
      areaValue: "",
      areaUnit: "unit",
      issueDate: "2023-06-01",
      expiryDate: "2027-06-01",
      notes: "Status akreditasi paripurna / sertifikat CPOB & izin edar utama",
    },
    exampleProduct: {
      productCode: "CONTOH_HC_PROD",
      productName: "[Contoh] Layanan Rawat Inap & Spesialis / Obat OTC",
      brandName: "Nama Layanan / Merek Obat",
      category: "Layanan Rawat Inap & Jalan",
      subCategory: "Onkologi / Kardiologi / OTC",
      targetMarket: "Pasien Swasta, Asuransi & JKN/BPJS",
      revenueSharePct: "55",
      description: "Bauran pasien swasta vs BPJS atau porsi ethical vs OTC & ekspor",
    },
  },
  financials: {
    key: "financials",
    sectorCode: "40",
    sectorNameEn: "Financials",
    sectorNameId: "Keuangan (Perbankan, Multifinance, Asuransi, Pasar Modal & Fintech)",
    industryGuides: [
      {
        industryGroup: "4010 · Banks (Perbankan Umum, Syariah & Bank Digital)",
        industries: "Banks (KBMI 1–4, Bank Syariah, Bank Digital)",
        extraAssetHints: "Kantor pusat, kantor wilayah, jaringan cabang/unit UMKM, jaringan ATM/CRM, super-app digital",
        extraPermitHints: "Izin Bank Umum OJK, Izin Bank Devisa, Izin BI-FAST/QRIS/SNAP",
        extraKpiHints: "NIM_PCT, CASA_RATIO_PCT, LDR_PCT, NPL_GROSS_PCT, NPL_COVERAGE_PCT, CAR_PCT, COST_OF_CREDIT_PCT, CIR_PCT, LOAN_GROWTH_YOY, DIGITAL_TX_VOLUME",
      },
      {
        industryGroup: "4020 & 4030 · Financial Services & Insurance",
        industries: "Financial Services (Holding/Fintech/Payment), Consumer Finance (Multifinance/Leasing), Capital Markets (Sekuritas, Manajer Investasi), Mortgage REITs, Insurance (Asuransi Jiwa, Umum, Reasuransi)",
        extraAssetHints: "Jaringan cabang multifinance, kanal keagenan/bancassurance, platform broker/wealth",
        extraPermitHints: "Izin Multifinance OJK, Izin Asuransi OJK (RBC), Izin PJP Bank Indonesia, Izin MI/PPE OJK",
        extraKpiHints: "NPF_PCT (multifinance), NEW_BOOKING_IDR_T, RBC_PCT (asuransi), COMBINED_RATIO_PCT, GROSS_WRITTEN_PREMIUM, AUM_IDR_T (manajer investasi)",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_FIN_01",
      assetName: "[Contoh] Kantor Pusat & Jaringan Wilayah Nasional",
      assetType: "Kantor Pusat",
      commodityOrFocus: "Perbankan Komersial, Konsumer & Digital",
      province: "DKI Jakarta",
      regencyCity: "Jakarta Pusat",
      lat: "-6.1944",
      lng: "106.8229",
      precision: "approximate",
      capacityValue: "1250",
      capacityUnit: "kantor cabang",
      ownershipPct: "100",
      notes: "Catat jumlah kantor wilayah, cabang, dan kanal digital (user mobile banking)",
    },
    examplePermit: {
      permitNumber: "[Contoh] OJK-KBMI4-BANK",
      permitType: "Izin Bank Umum OJK",
      assetCode: "CONTOH_FIN_01",
      issuingAuthority: "Otoritas Jasa Keuangan (OJK) & Bank Indonesia",
      areaValue: "",
      areaUnit: "unit",
      issueDate: "2000-01-01",
      expiryDate: "",
      notes: "Kategori KBMI / izin devisa / izin syariah / lisensi OJK terkait",
    },
    exampleProduct: {
      productCode: "CONTOH_FIN_PROD",
      productName: "[Contoh] Kredit Korporasi, UMKM & Tabungan Transaksi (CASA)",
      brandName: "Nama Produk / Aplikasi Digital",
      category: "Kredit Korporasi",
      subCategory: "CASA & Transactional Banking",
      targetMarket: "Korporasi, UMKM & Nasabah Ritel",
      revenueSharePct: "50",
      description: "Karakteristik yield kredit, dana murah CASA, dan fee-based income",
    },
  },
  information_technology: {
    key: "information_technology",
    sectorCode: "45",
    sectorNameEn: "Information Technology",
    sectorNameId: "Teknologi Informasi (Data Center, Software/SaaS, IT Services & Hardware)",
    industryGuides: [
      {
        industryGroup: "4510–4530 · Information Technology (6 Industri)",
        industries: "IT Services (Data Center, Cloud, System Integrator), Software (SaaS, Enterprise ERP), Communications Equipment, Technology Hardware Storage & Peripherals, Electronic Equipment Instruments & Components, Semiconductors",
        extraAssetHints: "Fasilitas data center (Tier III/IV), PoP/cloud node, pusat R&D/engineering, gudang distribusi hardware",
        extraPermitHints: "Tanda Daftar PSE Komdigi, Sertifikasi Uptime Tier III/IV, ISO 27001, Lisensi Prinsipal Global",
        extraKpiHints: "DC_CAPACITY_MW (MW), DC_UTILIZATION_PCT (%), ARR_RECURRING_REV, TAKE_RATE_PCT (%), GTV_GMV (Rp T), ACTIVE_USERS (juta), NET_REVENUE_RETENTION_PCT",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_IT_01",
      assetName: "[Contoh] Fasilitas Data Center / Cloud Campus",
      assetType: "Data Center",
      commodityOrFocus: "Colocation Tier IV & Cloud Infrastructure",
      province: "Jawa Barat",
      regencyCity: "Bekasi",
      lat: "-6.3105",
      lng: "107.1450",
      precision: "approximate",
      capacityValue: "50",
      capacityUnit: "MW",
      ownershipPct: "100",
      notes: "Catat IT load capacity (MW), tingkat utilisasi, dan sertifikasi Tier/SLA",
    },
    examplePermit: {
      permitNumber: "[Contoh] PSE-ISO27001-01",
      permitType: "ISO 27001 / Tier III-IV",
      assetCode: "CONTOH_IT_01",
      issuingAuthority: "Komdigi / Uptime Institute / BSI",
      areaValue: "",
      areaUnit: "unit",
      issueDate: "2024-01-01",
      expiryDate: "2027-01-01",
      notes: "Registrasi PSE domestik & sertifikasi keamanan data/uptime",
    },
    exampleProduct: {
      productCode: "CONTOH_IT_PROD",
      productName: "[Contoh] Layanan Colocation / Enterprise SaaS",
      brandName: "Nama Platform / Produk",
      category: "Data Center & Colocation",
      subCategory: "Enterprise / Hyperscaler",
      targetMarket: "Bank, Telco, Hyperscaler & Korporasi",
      revenueSharePct: "70",
      description: "Skema kontrak recurring, durasi sewa, dan tingkat retensi klien",
    },
  },
  communication_services: {
    key: "communication_services",
    sectorCode: "50",
    sectorNameEn: "Communication Services",
    sectorNameId: "Layanan Komunikasi (Telekomunikasi Seluler, Menara, Fiber/FTTH & Media)",
    industryGuides: [
      {
        industryGroup: "5010 & 5020 · Telecommunication & Media/Entertainment (5 Industri)",
        industries: "Diversified Telecommunication Services (Fixed Broadband/FTTH, Tower, Fiber), Wireless Telecommunication Services (Operator Seluler), Media (TV/FTA/Periklanan), Entertainment (Streaming/Bioskop/Konten), Interactive Media & Services",
        extraAssetHints: "Jaringan BTS 4G/5G, menara telekomunikasi, backbone fiber optik & homepass FTTH, data center, studio/stasiun TV",
        extraPermitHints: "Izin Spektrum Frekuensi Komdigi, Izin Jartaplok/Jartup, Izin Penyiaran, Izin ISP/NAP",
        extraKpiHints: "SUBSCRIBERS_TOTAL (juta), ARPU_MONTHLY (Rp ribu), DATA_TRAFFIC_PB (PB), TOWER_COUNT (menara), TENANCY_RATIO (x), FIBER_KM (km), HOMEPASS_COUNT, TV_AUDIENCE_SHARE_PCT",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_TEL_01",
      assetName: "[Contoh] Jaringan Menara & Fiber Backbone Nasional",
      assetType: "Menara Telekomunikasi",
      commodityOrFocus: "Seluler 4G/5G, FTTH & Infrastruktur Menara",
      province: "DKI Jakarta",
      regencyCity: "Jakarta Selatan",
      lat: "-6.2297",
      lng: "106.8295",
      precision: "approximate",
      capacityValue: "35000",
      capacityUnit: "menara / BTS",
      ownershipPct: "100",
      notes: "Cantumkan jumlah menara, km fiber, atau homepass FTTH per pulau/region",
    },
    examplePermit: {
      permitNumber: "[Contoh] SPEKTRUM-KOMDIGI-01",
      permitType: "Izin Spektrum Komdigi",
      assetCode: "CONTOH_TEL_01",
      issuingAuthority: "Kementerian Komunikasi dan Digital (Komdigi)",
      areaValue: "165",
      areaUnit: "MHz",
      issueDate: "2021-01-01",
      expiryDate: "2031-01-01",
      notes: "Catat total alokasi pita spektrum (900/1800/2100/2300 MHz)",
    },
    exampleProduct: {
      productCode: "CONTOH_TEL_PROD",
      productName: "[Contoh] Paket Data Seluler & Fixed Broadband (FMC)",
      brandName: "Nama Layanan / Brand",
      category: "Seluler Prabayar & Pascabayar",
      subCategory: "Mobile Data + FTTH Convergence",
      targetMarket: "Konsumen Ritel & Enterprise Indonesia",
      revenueSharePct: "68",
      description: "Strategi ARPU, konvergensi fixed-mobile, dan churn rate",
    },
  },
  utilities: {
    key: "utilities",
    sectorCode: "55",
    sectorNameEn: "Utilities",
    sectorNameId: "Utilitas (Ketenagalistrikan, Panas Bumi/EBT, Transmisi Gas & Air)",
    industryGuides: [
      {
        industryGroup: "5510 · Utilities (5 Industri)",
        industries: "Electric Utilities, Gas Utilities (Distribusi & Transmisi Pipa Gas), Multi-Utilities, Water Utilities, Independent Power and Renewable Electricity Producers (IPP, PLTP Panas Bumi, PLTA, PLTS, PLTB)",
        extraAssetHints: "PLTP panas bumi, PLTA/PLTS/PLTB, PLTU/PLTGU IPP, jaringan pipa transmisi/distribusi gas, instalasi pengolahan air",
        extraPermitHints: "IUPTL / IUPTLS, Kontrak PPA PLN (take-or-pay), IPB Panas Bumi, Izin Niaga & Pengangkutan Gas BPH Migas",
        extraKpiHints: "INSTALLED_MW (MW), CAPACITY_FACTOR_PCT (%), ELECTRICITY_SOLD_GWH (GWh), REALIZED_TARIFF_CENTS_KWH, GAS_VOLUME_BBTUD (BBTUD), DISTRIBUTION_SPREAD_USD_MMBTU",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_UTL_01",
      assetName: "[Contoh] Pembangkit Panas Bumi (PLTP) / Jaringan Pipa Gas",
      assetType: "Pembangkit Panas Bumi (PLTP)",
      commodityOrFocus: "Energi Panas Bumi / Distribusi Gas",
      province: "Jawa Barat",
      regencyCity: "Bandung",
      lat: "-7.1680",
      lng: "107.6380",
      precision: "approximate",
      capacityValue: "227",
      capacityUnit: "MW",
      ownershipPct: "100",
      notes: "Catat kapasitas bruto/netto MW, skema PPA, dan masa kontrak PLN",
    },
    examplePermit: {
      permitNumber: "[Contoh] PPA-PLN-IUPTL-01",
      permitType: "Kontrak PPA PLN",
      assetCode: "CONTOH_UTL_01",
      issuingAuthority: "Kementerian ESDM / PT PLN (Persero)",
      areaValue: "",
      areaUnit: "MW",
      issueDate: "2019-01-01",
      expiryDate: "2049-01-01",
      notes: "Masa berlaku PPA, klausul take-or-pay, dan eskalasi tarif",
    },
    exampleProduct: {
      productCode: "CONTOH_UTL_PROD",
      productName: "[Contoh] Penjualan Listrik EBT (PPA) / Niaga Gas Industri",
      brandName: "Lini Penjualan Energi",
      category: "Energi Panas Bumi & EBT",
      subCategory: "Baseload Renewable PPA",
      targetMarket: "PT PLN (Persero) & Kawasan Industri",
      revenueSharePct: "85",
      description: "Skema tarif USD/kWh atau USD/MMBTU serta potensi kredit karbon",
    },
  },
  real_estate: {
    key: "real_estate",
    sectorCode: "60",
    sectorNameEn: "Real Estate",
    sectorNameId: "Properti, Township, Kawasan Industri, Mal, Perkantoran & REIT",
    industryGuides: [
      {
        industryGroup: "6010 & 6020 · Equity REITs & Real Estate Management/Development (12 Industri)",
        industries: "Real Estate Development (Township Residensial, Apartemen, Kawasan Industri), Diversified Real Estate Activities, Real Estate Operating Companies (Mal, Perkantoran, Hotel), Real Estate Services, Retail/Office/Industrial/Residential/Hotel/Data-Center REITs",
        extraAssetHints: "Township residensial, kawasan industri, pusat perbelanjaan/mal, gedung perkantoran, hotel/resor, landbank",
        extraPermitHints: "KKPR / Izin Lokasi, Sertifikat HGB Induk, IUKI (Kawasan Industri), PBG/IMB, Persetujuan Lingkungan",
        extraKpiHints: "MARKETING_SALES (Rp T), LANDBANK_HA (ha), INDUSTRIAL_LAND_SOLD_HA (ha), ASP_PER_SQM_IDR, OCCUPANCY_RATE_PCT (%), NLA_SQM (m2), RECURRING_REVENUE_PCT (%)",
      },
    ],
    exampleAsset: {
      assetCode: "CONTOH_PROP_01",
      assetName: "[Contoh] Township Utama / Kawasan Industri / Mal Flagship",
      assetType: "Township / Residensial",
      commodityOrFocus: "Perumahan Tapak, Komersial & Recurring",
      province: "Banten",
      regencyCity: "Tangerang",
      lat: "-6.3019",
      lng: "106.6527",
      precision: "approximate",
      capacityValue: "1850",
      capacityUnit: "ha landbank",
      ownershipPct: "100",
      notes: "Catat sisa landbank (ha) atau NLA (m2) untuk aset recurring",
    },
    examplePermit: {
      permitNumber: "[Contoh] HGB-IUKI-01",
      permitType: "HGB Induk",
      assetCode: "CONTOH_PROP_01",
      issuingAuthority: "Kementerian ATR/BPN / Pemda",
      areaValue: "1850",
      areaUnit: "ha",
      issueDate: "2015-01-01",
      expiryDate: "2045-01-01",
      notes: "Status pembebasan lahan, HGB induk, dan izin kawasan industri (IUKI)",
    },
    exampleProduct: {
      productCode: "CONTOH_PROP_PROD",
      productName: "[Contoh] Klaster Rumah Tapak / Lahan Industri / Sewa Mal",
      brandName: "Nama Township / Mal",
      category: "Rumah Tapak & Township",
      subCategory: "End-User KPR & Komersial",
      targetMarket: "Pembeli Rumah Menengah–Atas / Tenant Multinasional",
      revenueSharePct: "60",
      description: "Bauran development sales vs recurring income dan sensitivitas suku bunga KPR",
    },
  },
};

export interface ResearchTemplateContext {
  /** Sector code ("10".."60"), module key ("financials"), or "ALL" / "all_industries" */
  sectorSelection: string;
  /** Optional specific GICS Industry / Sub-Industry label */
  industryLabel?: string | null;
  /** Optional pre-filled company details when downloaded from /companies/[ticker] */
  company?: {
    ticker: string;
    officialName: string;
    exchangeCode?: string | null;
    sectorCode?: string | null;
    sectorName?: string | null;
    industryGroupCode?: string | null;
    industryCode?: string | null;
    subIndustryCode?: string | null;
    subIndustryName?: string | null;
    accountingArchetype?: string | null;
    reportingCurrency?: string | null;
  } | null;
  /** Optional live GICS industries from D1 for the appendix reference */
  dbIndustries?: Array<{
    sectorCode: string;
    sectorName: string;
    industryGroupCode?: string;
    industryCode: string;
    industryName: string;
    subIndustryCount?: number;
  }>;
  generatedAt?: Date;
}

export interface ResolvedTemplateSpec {
  isAllIndustries: boolean;
  selectionCode: string;
  selectionLabel: string;
  modules: SectorModuleConfig[];
  profiles: SectorTemplateProfile[];
  primaryProfile: SectorTemplateProfile;
  primaryModule: SectorModuleConfig;
  industryLabel: string;
}

/**
 * Resolve any sector code ("10".."60"), module key ("energy_mining"), or "ALL" / "all_industries"
 * into a deterministic template specification covering 1 sector or all 11 sectors / all industries.
 */
export function resolveTemplateSpec(ctx: ResearchTemplateContext): ResolvedTemplateSpec {
  const raw = (ctx.sectorSelection || "all_industries").trim();
  const lower = raw.toLowerCase();

  if (lower === "all" || lower === "all_industries" || lower === "semua") {
    const allModules = ALL_SECTOR_MODULES;
    const allProfiles = allModules.map((m) => SECTOR_TEMPLATE_PROFILES[m.key]);
    return {
      isAllIndustries: true,
      selectionCode: "ALL_INDUSTRIES",
      selectionLabel: "Semua 11 Sektor GICS & Seluruh Industri (Universal / Konglomerasi)",
      modules: allModules,
      profiles: allProfiles,
      primaryProfile: SECTOR_TEMPLATE_PROFILES.industrials,
      primaryModule: SECTOR_MODULE_CONFIGS.industrials,
      industryLabel: ctx.industryLabel?.trim() || "Seluruh 11 Sektor · 25 Industry Groups · 74 Industri · 163 Sub-Industri GICS",
    };
  }

  let moduleKey: SectorModuleKey | null = null;
  if (lower in SECTOR_MODULE_CONFIGS) {
    moduleKey = lower as SectorModuleKey;
  } else {
    const subCode = ctx.company?.subIndustryCode ?? undefined;
    const resolved = resolveSectorModules(raw, subCode);
    // Only match when raw corresponds to a known 2-digit GICS sector code
    const byCode = ALL_SECTOR_MODULES.find((m) => m.sectorCode === raw);
    moduleKey = byCode ? resolved.primary.key : "industrials";
  }

  const mod = SECTOR_MODULE_CONFIGS[moduleKey];
  const prof = SECTOR_TEMPLATE_PROFILES[moduleKey];

  return {
    isAllIndustries: false,
    selectionCode: `${mod.sectorCode}_${mod.key}`,
    selectionLabel: `${mod.sectorCode} · ${prof.sectorNameEn} (${prof.sectorNameId})`,
    modules: [mod],
    profiles: [prof],
    primaryProfile: prof,
    primaryModule: mod,
    industryLabel:
      ctx.industryLabel?.trim() ||
      ctx.company?.subIndustryName ||
      prof.industryGuides.map((g) => g.industries).join(" | "),
  };
}

export function buildTemplateFilename(
  ctx: ResearchTemplateContext,
  format: "docx" | "xlsx"
): string {
  const spec = resolveTemplateSpec(ctx);
  const safeTicker = ctx.company?.ticker
    ? ctx.company.ticker.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, "")
    : "";
  const slug = spec.isAllIndustries
    ? "ALL_11_Sectors_All_Industries"
    : `${spec.primaryModule.sectorCode}_${spec.primaryProfile.sectorNameEn.replace(/[^A-Za-z0-9]+/g, "_")}`;
  const prefix = safeTicker ? `IEQ_Template_Riset_${safeTicker}_${slug}` : `IEQ_Template_Riset_${slug}`;
  return `${prefix}.${format}`;
}

// =============================================================================
// PART A: MICROSOFT WORD (.DOCX) OOXML GENERATOR (Teks + Tabel + Slot Foto/File)
// =============================================================================

function wPara(
  text: string,
  opts?: {
    style?: string;
    bold?: boolean;
    italic?: boolean;
    color?: string;
    sizeHalfPt?: number;
    spaceBefore?: number;
    spaceAfter?: number;
    shadingFill?: string;
    borderLeftColor?: string;
    align?: "left" | "center" | "right";
  }
): string {
  const pPrParts: string[] = [];
  if (opts?.style) pPrParts.push(`<w:pStyle w:val="${escapeXml(opts.style)}"/>`);
  if (opts?.shadingFill) {
    pPrParts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.shadingFill}"/>`);
  }
  if (opts?.borderLeftColor) {
    pPrParts.push(
      `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${opts.borderLeftColor}"/></w:pBdr>`
    );
  }
  if (opts?.spaceBefore !== undefined || opts?.spaceAfter !== undefined) {
    pPrParts.push(
      `<w:spacing w:before="${opts.spaceBefore ?? 60}" w:after="${opts.spaceAfter ?? 80}"/>`
    );
  }
  if (opts?.align) {
    pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
  }

  const rPrParts: string[] = [];
  if (opts?.bold) rPrParts.push("<w:b/>");
  if (opts?.italic) rPrParts.push("<w:i/>");
  if (opts?.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);
  if (opts?.sizeHalfPt) {
    rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  }

  const pPr = pPrParts.length > 0 ? `<w:pPr>${pPrParts.join("")}</w:pPr>` : "";
  const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";

  const lines = text.split("\n");
  const runs = lines
    .map(
      (line, idx) =>
        `${idx > 0 ? "<w:r><w:br/></w:r>" : ""}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`
    )
    .join("");

  return `<w:p>${pPr}${runs}</w:p>`;
}

function wSectionHeading(num: string, title: string, subtitle?: string): string {
  const parts = [
    wPara(`${num}. ${title}`, {
      style: "Heading2",
      bold: true,
      color: "0B1221",
      sizeHalfPt: 26,
      spaceBefore: 240,
      spaceAfter: 60,
      shadingFill: "EFF6FF",
      borderLeftColor: "2563EB",
    }),
  ];
  if (subtitle) {
    parts.push(
      wPara(subtitle, {
        italic: true,
        color: "475569",
        sizeHalfPt: 18,
        spaceBefore: 0,
        spaceAfter: 100,
      })
    );
  }
  return parts.join("");
}

function wTable(
  headers: string[],
  rows: string[][],
  colWidthsTwips?: number[]
): string {
  // A4 Landscape printable width: 16838 - 1219*2 = 14400 twips (10.0 inches)
  const effectiveTotal = 14400;
  let widths: number[];
  if (colWidthsTwips && colWidthsTwips.length === headers.length) {
    const rawSum = colWidthsTwips.reduce((a, b) => a + b, 0) || 1;
    widths = colWidthsTwips.map((w) => Math.round((w / rawSum) * effectiveTotal));
    const diff = effectiveTotal - widths.reduce((a, b) => a + b, 0);
    if (widths.length > 0) widths[widths.length - 1] += diff;
  } else {
    widths = headers.map(() => Math.floor(effectiveTotal / headers.length));
  }

  const tblGrid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");

  const makeCell = (text: string, width: number, isHeader: boolean, isAltRow: boolean) => {
    const fill = isHeader ? "0B1221" : isAltRow ? "F8FAFD" : "FFFFFF";
    const textColor = isHeader ? "FFFFFF" : "0B1221";
    const cellP = wPara(text, {
      bold: isHeader,
      color: textColor,
      sizeHalfPt: isHeader ? 18 : 18,
      spaceBefore: 40,
      spaceAfter: 40,
    });
    return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:tcMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${cellP}</w:tc>`;
  };

  const headerRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headers
    .map((h, i) => makeCell(h, widths[i], true, false))
    .join("")}</w:tr>`;

  const bodyRows = rows
    .map(
      (r, rIdx) =>
        `<w:tr><w:trPr><w:cantSplit/></w:trPr>${headers
          .map((_, cIdx) => makeCell(r[cIdx] ?? "", widths[cIdx], false, rIdx % 2 === 1))
          .join("")}</w:tr>`
    )
    .join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="${effectiveTotal}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${tblGrid}</w:tblGrid>${headerRow}${bodyRows}</w:tbl>`;
}

function wDropBox(title: string, instructions: string): string {
  const body =
    wPara(title, { bold: true, color: "1D4ED8", sizeHalfPt: 20, spaceBefore: 40, spaceAfter: 40 }) +
    wPara(instructions, { italic: true, color: "64748B", sizeHalfPt: 18, spaceBefore: 0, spaceAfter: 160 }) +
    wPara("[ Tempel / Insert Gambar, Foto, Screenshot Tabel, atau Diagram langsung di dalam kotak ini ]", {
      color: "94A3B8",
      sizeHalfPt: 18,
      align: "center",
      spaceBefore: 140,
      spaceAfter: 140,
    });

  return `<w:tbl><w:tblPr><w:tblW w:w="14400" w:type="dxa"/><w:tblBorders><w:top w:val="dashed" w:sz="8" w:space="0" w:color="2563EB"/><w:left w:val="dashed" w:sz="8" w:space="0" w:color="2563EB"/><w:bottom w:val="dashed" w:sz="8" w:space="0" w:color="2563EB"/><w:right w:val="dashed" w:sz="8" w:space="0" w:color="2563EB"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="14400"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="14400" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFD"/><w:tcMar><w:top w:w="160" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:bottom w:w="160" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tcMar></w:tcPr>${body}</w:tc></w:tr></w:tbl>`;
}

/**
 * Generate a complete, valid Microsoft Word (.docx) template for "Kelola Data Riset Perusahaan"
 * tailored to the requested GICS sector (or all 11 sectors / all industries), ready to hold
 * narrative text, structured DB tables, and pasted images/attachments for upload to Antigravity.
 */
export function buildCompanyResearchDocx(ctx: ResearchTemplateContext): Uint8Array {
  const spec = resolveTemplateSpec(ctx);
  const now = ctx.generatedAt ?? new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const comp = ctx.company;
  const primaryMod = spec.primaryModule;
  const primaryProf = spec.primaryProfile;

  // Deduplicated recommended KPIs (sector-specific, or top 2 per sector across all 11 sectors)
  const kpiTemplateRows: string[][] = spec.isAllIndustries
    ? spec.modules.flatMap((m) =>
        m.recommendedKpis.slice(0, 3).map((k) => [
          k.code,
          k.label,
          m.key,
          `${now.getUTCFullYear() - 1}-12-31`,
          `FY${now.getUTCFullYear() - 1}`,
          "annual",
          "",
          k.unit,
          "Laporan Tahunan",
        ])
      )
    : primaryMod.recommendedKpis.map((k) => [
        k.code,
        k.label,
        primaryMod.key,
        `${now.getUTCFullYear() - 1}-12-31`,
        `FY${now.getUTCFullYear() - 1}`,
        "annual",
        "",
        k.unit,
        "Laporan Tahunan",
      ]);

  // Add 3 blank custom KPI rows
  for (let i = 0; i < 3; i++) {
    kpiTemplateRows.push(["", "", spec.isAllIndustries ? "" : primaryMod.key, "", "", "annual", "", "", ""]);
  }

  const assetRows: string[][] = [
    [
      primaryProf.exampleAsset.assetCode,
      primaryProf.exampleAsset.assetName,
      primaryProf.exampleAsset.assetType,
      primaryProf.key,
      primaryProf.exampleAsset.commodityOrFocus,
      "operating",
      `${primaryProf.exampleAsset.province} / ${primaryProf.exampleAsset.regencyCity}`,
      `${primaryProf.exampleAsset.lat}, ${primaryProf.exampleAsset.lng} (${primaryProf.exampleAsset.precision})`,
      `${primaryProf.exampleAsset.capacityValue} ${primaryProf.exampleAsset.capacityUnit} (${primaryProf.exampleAsset.ownershipPct}%)`,
      `AR ${now.getUTCFullYear() - 1} · ${dateStr}`,
    ],
    ["", "", "", spec.isAllIndustries ? "" : primaryMod.key, "", "operating", "", "", "", ""],
    ["", "", "", spec.isAllIndustries ? "" : primaryMod.key, "", "operating", "", "", "", ""],
    ["", "", "", spec.isAllIndustries ? "" : primaryMod.key, "", "operating", "", "", "", ""],
    ["", "", "", spec.isAllIndustries ? "" : primaryMod.key, "", "operating", "", "", "", ""],
  ];

  const permitRows: string[][] = [
    [
      primaryProf.examplePermit.permitNumber,
      primaryProf.examplePermit.permitType,
      primaryProf.examplePermit.assetCode,
      primaryProf.examplePermit.issuingAuthority,
      comp?.officialName ?? "Entitas Pemegang Izin",
      primaryProf.examplePermit.areaValue
        ? `${primaryProf.examplePermit.areaValue} ${primaryProf.examplePermit.areaUnit}`
        : "",
      `${primaryProf.examplePermit.issueDate} s/d ${primaryProf.examplePermit.expiryDate || "Berlaku"}`,
      "active",
      primaryProf.examplePermit.notes,
    ],
    ["", "", "", "", "", "", "", "active", ""],
    ["", "", "", "", "", "", "", "active", ""],
    ["", "", "", "", "", "", "", "active", ""],
  ];

  const productRows: string[][] = [
    [
      primaryProf.exampleProduct.productCode,
      primaryProf.exampleProduct.productName,
      primaryProf.exampleProduct.brandName,
      primaryProf.exampleProduct.category,
      primaryProf.exampleProduct.targetMarket,
      primaryProf.exampleProduct.revenueSharePct,
      "active",
      primaryProf.exampleProduct.description,
    ],
    ["", "", "", "", "", "", "active", ""],
    ["", "", "", "", "", "", "active", ""],
    ["", "", "", "", "", "", "active", ""],
  ];

  const industryRefRows: string[][] =
    ctx.dbIndustries && ctx.dbIndustries.length > 0
      ? ctx.dbIndustries.map((ind) => [
          `${ind.sectorCode} · ${ind.sectorName}`,
          `${ind.industryCode} · ${ind.industryName}`,
          ind.subIndustryCount ? `${ind.subIndustryCount} sub-industri` : "Tercakup",
          SECTOR_TEMPLATE_PROFILES[resolveSectorModules(ind.sectorCode).primary.key].industryGuides[0]
            ?.extraKpiHints ?? "KPI operasional spesifik industri",
        ])
      : spec.profiles.flatMap((p) =>
          p.industryGuides.map((g) => [
            `${p.sectorCode} · ${p.sectorNameEn}`,
            g.industryGroup,
            g.industries,
            g.extraKpiHints,
          ])
        );

  const bodyXml = [
    // Title Banner
    wPara("IEQ INTELLIGENCE — TEMPLATE KELOLA DATA RISET PERUSAHAAN", {
      bold: true,
      color: "FFFFFF",
      sizeHalfPt: 28,
      spaceBefore: 0,
      spaceAfter: 40,
      shadingFill: "0B1221",
    }),
    wPara(
      `[IEQ_RESEARCH_TEMPLATE_V1]  |  Sektor: ${spec.selectionLabel}  |  Dibuat: ${dateStr}${
        comp ? `  |  Emiten: ${comp.exchangeCode ?? "IDX"}:${comp.ticker}` : ""
      }`,
      {
        bold: true,
        color: "1D4ED8",
        sizeHalfPt: 18,
        spaceBefore: 40,
        spaceAfter: 120,
        shadingFill: "EFF6FF",
      }
    ),
    wPara(
      "CARA PAKAI & UNGGAH KE ANTIGRAVITY:\n" +
        "1. Isi data teks, tabel, dan angka aktual pada dokumen ini (Word / Google Docs). Baris berawalan [Contoh] silakan diganti atau dihapus.\n" +
        "2. Tempel langsung foto produk, foto aset/pabrik/tambang, peta konsesi, atau screenshot slide Paparan Publik pada Kotak Lampiran (Bagian 8).\n" +
        "3. Aturan Integritas Data (Zero Fabrication): JANGAN mengarang angka atau koordinat GPS. Jika tidak tersedia, biarkan kosong atau isi 'administrative_only'.\n" +
        "4. Simpan file .docx ini lalu unggah ke chat Antigravity dengan instruksi: \"Input template riset DOCX ini ke database emiten [TICKER]\".",
      {
        color: "1E293B",
        sizeHalfPt: 18,
        spaceBefore: 20,
        spaceAfter: 140,
        shadingFill: "F8FAFD",
        borderLeftColor: "059669",
      }
    ),

    // Section 1: Identity
    wSectionHeading(
      "1",
      "Identitas Emiten & Klasifikasi GICS",
      "Kunci relasi utama untuk menyambungkan seluruh data riset ke database Cloudflare D1."
    ),
    wTable(
      ["Field Key (DB)", "Keterangan", "Isian Aktual Anda"],
      [
        ["ticker", "Kode Saham / Ticker Utama (wajib)", comp?.ticker ?? ""],
        ["official_name", "Nama Resmi Perusahaan", comp?.officialName ?? ""],
        ["exchange_code", "Bursa (IDX / NSE / BSE / NASDAQ / NYSE / SET / MYX)", comp?.exchangeCode ?? "IDX"],
        ["sector_code", "Kode Sektor GICS (10–60)", comp?.sectorCode ?? (spec.isAllIndustries ? "" : primaryMod.sectorCode)],
        ["sector_name", "Nama Sektor GICS", comp?.sectorName ?? (spec.isAllIndustries ? "" : primaryProf.sectorNameEn)],
        ["sub_industry_code", "Kode Sub-Industri GICS (8 digit, opsional)", comp?.subIndustryCode ?? ""],
        ["sub_industry_name", "Nama Industri / Sub-Industri Spesifik", comp?.subIndustryName ?? (spec.isAllIndustries ? "" : spec.industryLabel.slice(0, 120))],
        ["sector_module", "Modul Sektor Utama (sistem)", spec.isAllIndustries ? "Pilih dari Bagian 9 (mis. financials / energy_mining)" : primaryMod.key],
        ["additional_modules", "Modul Tambahan (khusus konglomerasi, pisah koma)", ""],
        ["reporting_currency", "Mata Uang Laporan (IDR / USD / lainnya)", comp?.reportingCurrency ?? "IDR"],
        ["primary_source_docs", "Dokumen Sumber Utama (AR, Public Expose, Keterbukaan IDX)", ""],
        ["as_of_date", "Tanggal Cut-off Data (YYYY-MM-DD)", dateStr],
      ],
      [2100, 3260, 4000]
    ),

    // Section 2: Narrative Profile (Free Text)
    wSectionHeading(
      "2",
      "Profil Bisnis, Model Usaha & Narasi Riset (Teks Bebas)",
      "Memetakan langsung ke tabel company_profiles & company_research. Dapat diisi paragraf atau poin-poin."
    ),
    wTable(
      ["Field Key", "Topik Analisis", "Narasi / Isian Teks Anda"],
      [
        ["principal_business_activity", "Aktivitas Bisnis Utama & Cakupan Operasi", ""],
        ["business_model_summary", "Ringkasan Model Bisnis & Sumber Pendapatan", ""],
        ["main_products_services", "Produk, Brand & Layanan Utama", ""],
        ["operating_segments_summary", "Ringkasan Segmen Usaha & Kontribusi", ""],
        ["pricing_mechanism", "Mekanisme Harga (Kontrak / Spot / Regulasi / Pass-through)", ""],
        ["cost_structure_summary", "Struktur Biaya Utama & Sensitivitas Bahan Baku/Bunga", ""],
        ["competitive_advantages", "Keunggulan Kompetitif / Moat Perusahaan", ""],
        ["material_risks", "Risiko Material Utama (Operasional, Regulasi, Pasar)", ""],
        ["executive_summary", "Ringkasan Eksekutif & Tesis Awal Analis", ""],
        ["management_governance_note", "Catatan Manajemen, Pemegang Saham Pengendali & GCG", ""],
      ],
      [2200, 2660, 4500]
    ),

    // Section 3: Assets & Locations
    wSectionHeading(
      "3",
      spec.isAllIndustries ? "Peta Aset, Fasilitas Operasi & Lokasi (company_assets)" : `${primaryMod.assetSectionTitle} (company_assets)`,
      `Tipe aset rekomendasi: ${primaryMod.assetTypes.join(" · ")}. Aturan koordinat: gunakan 'verified' / 'approximate' (Lat -11.5..6.5, Lng 94.5..141.5), atau 'administrative_only' tanpa koordinat GPS.`
    ),
    wTable(
      [
        "asset_code",
        "asset_name",
        "asset_type",
        "sector_module",
        "commodity_or_focus",
        "status",
        "Provinsi / Kab-Kota",
        "Lat, Lng (Presisi)",
        "Kapasitas & Kepemilikan",
        "Sumber & Tanggal",
      ],
      assetRows,
      [840, 1260, 960, 820, 960, 680, 1020, 1020, 920, 880]
    ),

    // Section 4: Permits & Licenses
    wSectionHeading(
      "4",
      spec.isAllIndustries ? "Register Izin, Lisensi, Sertifikasi & Konsesi (company_permits)" : `${primaryMod.permitSectionTitle} (company_permits)`,
      `Jenis izin rekomendasi: ${primaryMod.permitTypes.join(" · ")}. Status: active / renewal / expired / suspended / pending.`
    ),
    wTable(
      [
        "permit_number",
        "permit_type",
        "asset_code",
        "issuing_authority",
        "holder_entity",
        "Luas / Kapasitas",
        "Terbit s/d Berakhir",
        "status",
        "Catatan & Sumber",
      ],
      permitRows,
      [1120, 1060, 840, 1140, 1140, 840, 1160, 680, 1380]
    ),

    // Section 5: Products & Brands
    wSectionHeading(
      "5",
      spec.isAllIndustries ? "Portofolio Produk, Brand & Lini Usaha (company_products)" : `${primaryMod.productSectionTitle} (company_products)`,
      `Kategori rekomendasi: ${primaryMod.productCategories.join(" · ")}. Foto produk dapat ditempel langsung di Bagian 8 dengan mencantumkan product_code.`
    ),
    wTable(
      [
        "product_code",
        "product_name",
        "brand_name",
        "category",
        "target_market",
        "rev_share_%",
        "status",
        "Deskripsi & Sumber",
      ],
      productRows,
      [960, 1320, 1020, 1160, 1180, 740, 680, 2300]
    ),

    // Section 6: Operating KPIs
    wSectionHeading(
      "6",
      spec.isAllIndustries ? "KPI Operasional & Produksi Multi-Periode (company_operating_observations)" : `${primaryMod.kpiSectionTitle} (company_operating_observations)`,
      "Aturan Single-Unit: wajib mencantumkan satuan (unit), tanggal periode (YYYY-MM-DD), tipe periode (annual/quarterly/monthly/point_in_time), dan sumber data. Anda dapat menduplikasi baris untuk menambahkan periode FY2022–FY2026 / Q1–Q4."
    ),
    wTable(
      [
        "metric_code",
        "metric_label",
        "sector_module",
        "period_date",
        "period_label",
        "period_type",
        "value (angka)",
        "unit",
        "source_name",
      ],
      kpiTemplateRows,
      [1300, 1600, 960, 960, 780, 780, 920, 760, 1300]
    ),

    // Section 7: Segments, Subsidiaries, Geo, Catalysts & Risks
    wSectionHeading(
      "7",
      "Anak Usaha, Eksposur Geografis, Katalis & Risiko",
      "Data pelengkap untuk tab Drivers & Transmission serta Thesis & Notes."
    ),
    wTable(
      ["Jenis Data", "Nama Entitas / Wilayah / Judul", "Kepemilikan / Porsi (%)", "Detail Aktivitas / Dampak / Severity", "Sumber"],
      [
        ["Anak Usaha", "", "", "Aktivitas utama & negara (konsolidasi: Ya/Tidak)", ""],
        ["Anak Usaha", "", "", "", ""],
        ["Geografi", "Domestik Indonesia / Ekspor ...", "", "Porsi pendapatan (%) & porsi aset (%) tahun fiskal", ""],
        ["Katalis", "", "—", "Pemicu pertumbuhan 12–24 bulan ke depan", ""],
        ["Risiko", "", "High/Med/Low", "Risiko operasional / regulasi / komoditas utama", ""],
      ],
      [1200, 2100, 1360, 3400, 1300]
    ),

    // Section 8: Media, Images, Screenshots & Attachments Drop Area
    wSectionHeading(
      "8",
      "Lampiran Media, Foto Produk/Aset, Peta & Screenshot Dokumen (R2 Media)",
      "Keunggulan template DOCX: Anda dapat menempel langsung (Copy-Paste / Insert Picture) foto produk, foto pabrik/tambang/cabang, peta konsesi, atau screenshot tabel Paparan Publik di bawah ini. Saat diunggah ke Antigravity, gambar akan otomatis dibaca dan dapat diunggah ke Cloudflare R2."
    ),
    wTable(
      ["media_ref_id", "entity_type", "entity_code", "caption / keterangan gambar", "usage_rights", "source_url / sumber"],
      [
        ["MEDIA_01", "product", primaryProf.exampleProduct.productCode, "[Contoh] Foto Produk / Brand Utama", "official_press_kit", "Website Resmi / AR"],
        ["MEDIA_02", "asset", primaryProf.exampleAsset.assetCode, "[Contoh] Foto Fasilitas / Peta Konsesi", "company_presentation", "Public Expose"],
        ["MEDIA_03", "company", comp?.ticker ?? "TICKER", "[Contoh] Screenshot Tabel Operasional / Ringkasan", "public_filing", "Laporan Tahunan"],
        ["MEDIA_04", "", "", "", "official_press_kit", ""],
      ],
      [1000, 1000, 1260, 2600, 1500, 2000]
    ),
    wPara("", { spaceBefore: 60, spaceAfter: 40 }),
    wDropBox(
      "KOTAK LAMPIRAN A — Foto Produk / Brand & Foto Aset Operasional (MEDIA_01, MEDIA_02)",
      "Cantumkan label seperti [MEDIA_01] di atas setiap gambar yang Anda tempel agar Antigravity menautkannya ke produk/aset yang persis benar."
    ),
    wPara("", { spaceBefore: 60, spaceAfter: 40 }),
    wDropBox(
      "KOTAK LAMPIRAN B — Peta Lokasi, Diagram Struktur Grup & Screenshot Tabel / Slide Public Expose (MEDIA_03+)",
      "Jika ada tabel PDF/gambar dari Laporan Tahunan atau Public Expose yang malas diketik ulang, cukup tempel screenshot tajam di sini — Antigravity akan membaca angkanya saat file DOCX diunggah."
    ),

    // Section 9: Sector & All Industries Reference Appendix
    wSectionHeading(
      "9",
      "Referensi Cakupan Sektor & Seluruh Industri GICS",
      `Macro Driver terkait sektor ini: ${Array.from(new Set(spec.modules.flatMap((m) => m.linkedMacroCodes))).join(", ")}. Gunakan panduan berikut untuk menyesuaikan KPI spesifik sub-industri.`
    ),
    wTable(
      ["Sektor GICS", "Industry Group / Industri", "Cakupan Sub-Industri", "KPI Tambahan Spesifik Industri"],
      industryRefRows,
      [1600, 2100, 2660, 3000]
    ),
  ].join("");

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<w:body>${bodyXml}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="900" w:right="1219" w:bottom="900" w:left="1219" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body>` +
    `</w:document>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="0B1221"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:color w:val="0B1221"/><w:sz w:val="26"/></w:rPr></w:style>` +
    `</w:styles>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  const docRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  return createZipArchive(
    [
      { path: "[Content_Types].xml", content: contentTypesXml },
      { path: "_rels/.rels", content: rootRelsXml },
      { path: "word/_rels/document.xml.rels", content: docRelsXml },
      { path: "word/styles.xml", content: stylesXml },
      { path: "word/document.xml", content: documentXml },
    ],
    now
  );
}

// =============================================================================
// PART B: MICROSOFT EXCEL (.XLSX) MULTI-SHEET GENERATOR (5 Sheets, Exact DB Cols)
// =============================================================================

function indexToExcelCol(index0: number): string {
  let n = index0 + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function buildWorksheetXml(
  rows: Array<Array<string | number | null | undefined>>,
  colWidths?: number[],
  headerRowIndices: number[] = [1]
): string {
  const headerSet = new Set(headerRowIndices);
  const colsXml =
    colWidths && colWidths.length > 0
      ? `<cols>${colWidths
          .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
          .join("")}</cols>`
      : "";

  const rowsXml = rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const isHeader = headerSet.has(rNum);
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${indexToExcelCol(cIdx)}${rNum}`;
          const styleAttr = isHeader ? ` s="1"` : ` s="2"`;
          if (cell === null || cell === undefined || cell === "") {
            return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t></t></is></c>`;
          }
          if (typeof cell === "number" && Number.isFinite(cell) && !isHeader) {
            return `<c r="${ref}"${styleAttr} t="n"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `${colsXml}<sheetData>${rowsXml}</sheetData>` +
    `</worksheet>`
  );
}

/**
 * Generate a 5-sheet Excel (.xlsx) workbook covering:
 *  Sheet 1: operating_kpis  (placed FIRST so direct upload to Bulk Import works immediately!)
 *  Sheet 2: assets
 *  Sheet 3: permits
 *  Sheet 4: products
 *  Sheet 5: Panduan_&_Profil (company identity, narrative fields, media list & all-industries guide)
 */
export function buildCompanyResearchXlsx(ctx: ResearchTemplateContext): Uint8Array {
  const spec = resolveTemplateSpec(ctx);
  const now = ctx.generatedAt ?? new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const prevYear = now.getUTCFullYear() - 1;
  const comp = ctx.company;
  const primaryMod = spec.primaryModule;
  const primaryProf = spec.primaryProfile;

  // Sheet 1: operating_kpis (headers exact-match parseCompanyResearchImport("operating_kpis"))
  const kpiHeaders = [
    "metric_code",
    "metric_label",
    "category",
    "sector_module",
    "asset_code",
    "product_code",
    "period_date",
    "period_label",
    "period_type",
    "value",
    "unit",
    "data_type",
    "source_name",
    "source_url",
    "as_of_date",
  ];
  const kpiSeedList = spec.isAllIndustries
    ? spec.modules.flatMap((m) => m.recommendedKpis.map((k) => ({ mod: m.key, kpi: k })))
    : primaryMod.recommendedKpis.map((k) => ({ mod: primaryMod.key, kpi: k }));

  const kpiRows: Array<Array<string | number>> = [
    kpiHeaders,
    ...kpiSeedList.map(({ mod, kpi }) => [
      kpi.code,
      kpi.label,
      kpi.category,
      mod,
      "",
      "",
      `${prevYear}-12-31`,
      `FY${prevYear}`,
      "annual",
      "",
      kpi.unit,
      "reported",
      `Laporan Tahunan ${prevYear}`,
      "",
      dateStr,
    ]),
  ];

  // Sheet 2: assets (headers exact-match parseCompanyResearchImport("assets"))
  const assetHeaders = [
    "asset_code",
    "asset_name",
    "asset_type",
    "sector_module",
    "commodity_or_focus",
    "status",
    "province",
    "regency_city",
    "latitude",
    "longitude",
    "coordinate_precision",
    "capacity_value",
    "capacity_unit",
    "ownership_pct",
    "source_name",
    "source_url",
    "as_of_date",
    "notes",
  ];
  const exA = primaryProf.exampleAsset;
  const assetRows: Array<Array<string | number>> = [
    assetHeaders,
    [
      exA.assetCode,
      exA.assetName,
      exA.assetType,
      exA.assetCode ? primaryMod.key : "general",
      exA.commodityOrFocus,
      "operating",
      exA.province,
      exA.regencyCity,
      exA.lat,
      exA.lng,
      exA.precision,
      exA.capacityValue,
      exA.capacityUnit,
      exA.ownershipPct,
      `Laporan Tahunan ${prevYear}`,
      "",
      dateStr,
      exA.notes,
    ],
  ];

  // Sheet 3: permits (headers exact-match parseCompanyResearchImport("permits"))
  const permitHeaders = [
    "permit_number",
    "permit_type",
    "asset_code",
    "issuing_authority",
    "holder_entity",
    "area_value",
    "area_unit",
    "issue_date",
    "expiry_date",
    "status",
    "source_name",
    "source_url",
    "as_of_date",
    "notes",
  ];
  const exP = primaryProf.examplePermit;
  const permitRows: Array<Array<string | number>> = [
    permitHeaders,
    [
      exP.permitNumber,
      exP.permitType,
      exP.assetCode,
      exP.issuingAuthority,
      comp?.officialName ?? "Nama Entitas Pemegang Izin",
      exP.areaValue,
      exP.areaUnit,
      exP.issueDate,
      exP.expiryDate,
      "active",
      `Laporan Tahunan ${prevYear}`,
      "",
      dateStr,
      exP.notes,
    ],
  ];

  // Sheet 4: products (headers exact-match parseCompanyResearchImport("products"))
  const productHeaders = [
    "product_code",
    "product_name",
    "brand_name",
    "category",
    "sub_category",
    "target_market",
    "revenue_share_pct",
    "status",
    "source_name",
    "source_url",
    "as_of_date",
    "description",
    "media_filename",
  ];
  const exPr = primaryProf.exampleProduct;
  const productRows: Array<Array<string | number>> = [
    productHeaders,
    [
      exPr.productCode,
      exPr.productName,
      exPr.brandName,
      exPr.category,
      exPr.subCategory,
      exPr.targetMarket,
      exPr.revenueSharePct,
      "active",
      `Website Resmi / AR ${prevYear}`,
      "",
      dateStr,
      exPr.description,
      "contoh_foto_produk.webp",
    ],
  ];

  // Sheet 5: Panduan_&_Profil (Identitas, Narasi Profil, Lampiran File, dan Referensi All Industries)
  const guideRows: Array<Array<string | number>> = [
    ["Field / Bagian", "Keterangan", "Isian / Nilai", "Catatan & Referensi Sektor"],
    ["TEMPLATE_VERSION", "Versi Template IEQ Intelligence", "IEQ_RESEARCH_TEMPLATE_V1", `Dibuat ${dateStr}`],
    ["SECTOR_SCOPE", "Cakupan Sektor Template", spec.selectionLabel, spec.industryLabel],
    ["ticker", "Kode Saham (wajib)", comp?.ticker ?? "", "Mis. BBCA, AADI, ICBP, TLKM"],
    ["official_name", "Nama Resmi Emiten", comp?.officialName ?? "", "Sesuai IDX / Bursa"],
    ["exchange_code", "Kode Bursa", comp?.exchangeCode ?? "IDX", "IDX / NSE / BSE / NASDAQ / NYSE / SET / MYX"],
    ["sector_module", "Modul Sektor Utama", spec.isAllIndustries ? "ALL (multi-sektor)" : primaryMod.key, "Lihat daftar 11 modul di bawah"],
    ["principal_business_activity", "Aktivitas Bisnis Utama (Narasi)", "", "Untuk company_profiles"],
    ["business_model_summary", "Model Bisnis & Sumber Pendapatan", "", "Untuk company_profiles"],
    ["competitive_advantages", "Keunggulan Kompetitif / Moat", "", "Untuk company_profiles & company_research"],
    ["material_risks", "Risiko Material Utama", "", "Untuk company_profiles"],
    ["LINKED_MACRO_DRIVERS", "Macro Driver Terkait Sektor", Array.from(new Set(spec.modules.flatMap((m) => m.linkedMacroCodes))).join(", "), "Tersambung ke halaman /drivers"],
    ["ASSET_TYPES_PRESET", "Tipe Aset Rekomendasi", primaryMod.assetTypes.join(" | "), "Gunakan di sheet assets"],
    ["PERMIT_TYPES_PRESET", "Jenis Izin Rekomendasi", primaryMod.permitTypes.join(" | "), "Gunakan di sheet permits"],
    ["PRODUCT_CATEGORIES_PRESET", "Kategori Produk Rekomendasi", primaryMod.productCategories.join(" | "), "Gunakan di sheet products"],
    ["", "", "", ""],
    ["CAKUPAN ALL INDUSTRIES (GICS)", "Industry Group", "Cakupan Industri", "KPI Tambahan Spesifik Industri"],
    ...spec.profiles.flatMap((p) =>
      p.industryGuides.map((g) => [
        `${p.sectorCode} · ${p.sectorNameEn} (${p.key})`,
        g.industryGroup,
        g.industries,
        g.extraKpiHints,
      ])
    ),
  ];

  const sheets: Array<{ name: string; xml: string }> = [
    {
      name: "operating_kpis",
      xml: buildWorksheetXml(kpiRows, [24, 30, 16, 20, 16, 16, 14, 12, 14, 14, 12, 12, 24, 24, 14], [1]),
    },
    {
      name: "assets",
      xml: buildWorksheetXml(assetRows, [18, 28, 22, 18, 24, 14, 18, 18, 12, 12, 20, 14, 14, 14, 24, 24, 14, 32], [1]),
    },
    {
      name: "permits",
      xml: buildWorksheetXml(permitRows, [22, 22, 16, 26, 24, 12, 10, 14, 14, 12, 24, 24, 14, 32], [1]),
    },
    {
      name: "products",
      xml: buildWorksheetXml(productRows, [18, 28, 20, 22, 18, 24, 16, 12, 24, 24, 14, 34, 24], [1]),
    },
    {
      name: "Panduan_Profil",
      xml: buildWorksheetXml(guideRows, [28, 32, 38, 46], [1, 17]),
    },
  ];

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="10"/><color rgb="FF0B1221"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF0B1221"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="2">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="3">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>` +
    `</cellXfs>` +
    `</styleSheet>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${sheets
      .map(
        (s, idx) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
      )
      .join("")}</sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    sheets
      .map(
        (_, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
      )
      .join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheets
      .map(
        (_, idx) =>
          `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join("") +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  return createZipArchive(
    [
      { path: "[Content_Types].xml", content: contentTypesXml },
      { path: "_rels/.rels", content: rootRelsXml },
      { path: "xl/workbook.xml", content: workbookXml },
      { path: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
      { path: "xl/styles.xml", content: stylesXml },
      ...sheets.map((s, idx) => ({
        path: `xl/worksheets/sheet${idx + 1}.xml`,
        content: s.xml,
      })),
    ],
    now
  );
}
