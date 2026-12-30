import path from "path";
import { getPlatformProxy } from "wrangler";

const COMPANY_ID = "idx_ammn";
const TICKER = "AMMN";
const NOW = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const SOURCE_DOC = "Annual Report 2025 — PT Amman Mineral Internasional Tbk. (Audited)";
const SOURCE_URL = "https://www.amman.co.id/investor-relations";

async function main() {
  const { env, dispose } = await getPlatformProxy({
    persist: { path: path.join(process.cwd(), ".cloudflare", "state", "v3") },
  });

  // 1. Update company master & profile
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE companies
       SET official_name = 'PT Amman Mineral Internasional Tbk.',
           reporting_currency = 'USD',
           official_website = 'https://www.amman.co.id',
           main_business_location = 'Batu Hijau & Elang, Kabupaten Sumbawa Barat, NTB',
           updated_at = ?
       WHERE id = ?`
    ).bind(NOW, COMPANY_ID),
    env.DB.prepare(
      `INSERT INTO company_profiles (
         company_id, principal_business_activity, main_products_services,
         operating_segments_summary, business_model_summary, pricing_mechanism,
         cost_structure_summary, competitive_advantages, material_risks,
         latest_financial_period_text, fiscal_year_used, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'FY2025 Audited', '2025', ?)
       ON CONFLICT(company_id) DO UPDATE SET
         principal_business_activity = excluded.principal_business_activity,
         main_products_services = excluded.main_products_services,
         operating_segments_summary = excluded.operating_segments_summary,
         business_model_summary = excluded.business_model_summary,
         pricing_mechanism = excluded.pricing_mechanism,
         cost_structure_summary = excluded.cost_structure_summary,
         competitive_advantages = excluded.competitive_advantages,
         material_risks = excluded.material_risks,
         latest_financial_period_text = excluded.latest_financial_period_text,
         fiscal_year_used = excluded.fiscal_year_used,
         updated_at = excluded.updated_at`
    ).bind(
      COMPANY_ID,
      "Pertambangan, pengolahan, peleburan (smelting), dan pemurnian (refining) tembaga dan emas terintegrasi melalui entitas anak PT Amman Mineral Nusa Tenggara (AMNT) dan PT Amman Mineral Industri (AMIN) di Pulau Sumbawa, NTB.",
      "Katoda Tembaga 99,99% (43,6% penjualan FY25), Emas Murni / Refined Gold (24,6%), Konsentrat Tembaga (19,2%), Emas dalam Konsentrat (12,6%), serta produk sampingan Perak Murni dan Asam Sulfat.",
      "Satu segmen operasi terintegrasi penuh (penambangan Batu Hijau, konsentrator, smelter tembaga 220 ktpa, PMR 579 koz/thn emas, serta infrastruktur PLTGU 450 MW & LNG). (AR 2025 hal. 90, 94–96)",
      "Model hulu-ke-hilir terintegrasi penuh (end-to-end copper & gold producer) sejak operasional perdana smelter tembaga (Maret 2025), PMR emas (Juli 2025), dan perak murni (Oktober 2025), didukung cadangan jangka panjang Fase 8 Batu Hijau dan proyek Elang (2,5 miliar ton cadangan bijih hingga minimal 2050).",
      "Mengacu pada harga acuan global LME (tembaga) dan LBMA (emas & perak). Realisasi ASP FY2025: Katoda Tembaga US$10.609/ton (US$4,81/lb), Emas Murni US$3.974/oz, Tembaga dalam Konsentrat US$5,10/lb, Emas dalam Konsentrat US$4.204/oz. (AR 2025 hal. 96)",
      "Adjusted C1 Cash Cost FY2025 sebesar US$(0,54)/lb (negatif berkat kredit produk sampingan emas, perak US$17,80 juta & asam sulfat US$20,24 juta). Kenaikan tarif royalti April 2025 (katoda tembaga 2%→6–7%, emas 10%→16%) mendorong royalti naik ke US$219,28 juta. (AR 2025 hal. 90, 98–99)",
      "Salah satu produsen tembaga-emas berbiaya terendah di dunia (C1 negatif); operasi hulu-hilir terintegrasi penuh di Indonesia; cadangan raksasa Elang (17,8 miliar lb Cu & 26,4 juta oz Au) yang memanfaatkan infrastruktur Batu Hijau.",
      "Transisi kadar bijih lebih rendah pada tahap awal pit Fase 8; risiko ramp-up & downtime smelter/PMR (sempat shutdown Jul–Agu 2025); kebijakan izin ekspor & kenaikan royalti; kenaikan leverage (DER 1,2x; utang jangka panjang bertambah untuk CAPEX US$1,37 miliar).",
      NOW
    ),
  ]);

  // 2. Seed 6 Business Assets (Active vs Development vs Planned)
  const assets = [
    {
      id: "asset_ammn_batu_hijau",
      code: "AMMN_BATU_HIJAU",
      name: "Tambang Terbuka Batu Hijau (Fase 8)",
      type: "open_pit_mine",
      focus: "Tembaga & Emas (Porphyry Cu-Au)",
      status: "operating",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa Barat",
      capVal: 32,
      capUnit: "Mtpa ore milled (FY25)",
      own: 99.99,
      notes: "Produksi Fase 8 dimulai awal 2025 (49 Mt bijih segar Fase 8, +58% YoY). Total material ditambang 293 Mt (-9% YoY), mill throughput 32 Mt (-18% YoY). Produksi konsentrat FY25: 208,9 Mlbs Cu & 102,8 koz Au. (AR 2025 hal. 88–90, 99)",
    },
    {
      id: "asset_ammn_smelter",
      code: "AMMN_SMELTER",
      name: "Smelter Tembaga AMIN (Benete)",
      type: "copper_smelter",
      focus: "Katoda Tembaga 99,99% & Asam Sulfat",
      status: "operating",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa Barat",
      capVal: 220,
      capUnit: "ktpa copper cathode",
      own: 99.99,
      notes: "Katoda tembaga perdana Maret 2025. Produksi FY25: 79,8 kt (176,0 Mlbs, 43% dari kapasitas 10 bulan 183,3 kt). Kapasitas desain 220 ktpa katoda & 830 ktpa asam sulfat (kredit asam sulfat FY25 US$20,24 juta). Sempat shutdown perbaikan FCF & pabrik asam sulfat Jul–Agu 2025. (AR 2025 hal. 90, 99)",
    },
    {
      id: "asset_ammn_pmr",
      code: "AMMN_PMR",
      name: "Precious Metals Refinery (PMR) AMIN",
      type: "precious_metals_refinery",
      focus: "Emas Murni & Perak Murni",
      status: "operating",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa Barat",
      capVal: 579,
      capUnit: "koz/yr refined gold",
      own: 99.99,
      notes: "Emas murni perdana Juli 2025 (produksi FY25: 3,9 ton / 124,7 koz, 39% kapasitas 6 bulan 289,5 koz) dan perak murni perdana Oktober 2025 (penjualan mulai Nov 2025, kredit perak US$17,80 juta). (AR 2025 hal. 90, 99, 104)",
    },
    {
      id: "asset_ammn_conc_exp",
      code: "AMMN_CONCENTRATOR_EXP",
      name: "Ekspansi Pabrik Konsentrator (35–40 → 85–90 Mtpa)",
      type: "processing_plant",
      focus: "Peningkatan Kapasitas Pengolahan Bijih",
      status: "development",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa Barat",
      capVal: 90,
      capUnit: "Mtpa target capacity",
      own: 99.99,
      notes: "Dalam pembangunan (realisasi CAPEX FY25: US$577 juta). Komisioning 2026 dengan target first ore to mills pada Juli 2026 untuk mengakomodasi peningkatan bijih Fase 8 dan Elang. (AR 2025 hal. 102, 104)",
    },
    {
      id: "asset_ammn_ccpp_lng",
      code: "AMMN_CCPP_LNG",
      name: "PLTGU 450 MW & Fasilitas Penyimpanan/Regasifikasi LNG",
      type: "power_and_lng_infrastructure",
      focus: "Pembangkit Listrik & Energi Transisi",
      status: "development",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa Barat",
      capVal: 450,
      capUnit: "MW",
      own: 99.99,
      notes: "Dalam pembangunan untuk menopang kebutuhan listrik smelter, PMR, dan ekspansi konsentrator. Realisasi CAPEX FY25: US$144 juta. (AR 2025 hal. 102)",
    },
    {
      id: "asset_ammn_elang",
      code: "AMMN_ELANG",
      name: "Proyek Tambang Porfiri Elang (60 km Timur Batu Hijau)",
      type: "porphyry_project",
      focus: "Cadangan Tembaga & Emas Jangka Panjang",
      status: "planned",
      prov: "Nusa Tenggara Barat",
      city: "Kabupaten Sumbawa",
      capVal: 2500,
      capUnit: "Mt JORC Ore Reserves",
      own: 99.99,
      notes: "Cadangan bijih JORC 2024: 2,5 miliar ton (17,8 miliar lb Cu & 26,4 juta oz Au) dari 3,8 miliar ton Sumber Daya Mineral. Definitive Feasibility Study (DFS) selesai 2025; akan memanfaatkan infrastruktur Batu Hijau dengan umur tambang minimal hingga 2050. (AR 2025 hal. 91, 103)",
    },
  ];

  const assetStmts = assets.map((a) =>
    env.DB.prepare(
      `INSERT INTO company_assets
        (id, company_id, asset_code, asset_name, asset_type, sector_module, commodity_or_focus, status, province, regency_city, capacity_value, capacity_unit, ownership_pct, source_name, source_url, as_of_date, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, 'mining', ?, ?, ?, ?, ?, ?, ?, ?, ?, '2025-12-31', ?, ?)
       ON CONFLICT(company_id, asset_code) DO UPDATE SET
         asset_name = excluded.asset_name,
         commodity_or_focus = excluded.commodity_or_focus,
         status = excluded.status,
         capacity_value = excluded.capacity_value,
         capacity_unit = excluded.capacity_unit,
         notes = excluded.notes,
         updated_at = excluded.updated_at`
    ).bind(
      a.id, COMPANY_ID, a.code, a.name, a.type, a.focus, a.status,
      a.prov, a.city, a.capVal, a.capUnit, a.own, SOURCE_DOC, SOURCE_URL, a.notes, NOW
    )
  );

  // 3. Seed Permits
  const permitStmts = [
    env.DB.prepare(
      `INSERT INTO company_permits
        (id, company_id, asset_id, permit_type, permit_number, issuing_authority, holder_entity, area_value, area_unit, issue_date, expiry_date, status, source_name, source_url, as_of_date, notes, updated_at)
       VALUES ('perm_ammn_iupk', ?, 'asset_ammn_batu_hijau', 'IUPK Operasi Produksi', 'IUPK-AMNT-2030', 'Kementerian ESDM RI', 'PT Amman Mineral Nusa Tenggara (AMNT)', 25000, 'ha', NULL, '2030-12-31', 'active', ?, ?, '2025-12-31', 'Berlaku hingga 2030 dan dapat diperpanjang 2 kali masing-masing 10 tahun hingga 2050, mencakup konsesi Batu Hijau dan Elang. (AR 2025 hal. 103)', ?)
       ON CONFLICT(company_id, permit_number) DO UPDATE SET notes = excluded.notes, updated_at = excluded.updated_at`
    ).bind(COMPANY_ID, SOURCE_DOC, SOURCE_URL, NOW),
    env.DB.prepare(
      `INSERT INTO company_permits
        (id, company_id, asset_id, permit_type, permit_number, issuing_authority, holder_entity, area_value, area_unit, issue_date, expiry_date, status, source_name, source_url, as_of_date, notes, updated_at)
       VALUES ('perm_ammn_export_2025', ?, 'asset_ammn_smelter', 'Izin Ekspor Konsentrat Sementara', 'MEMR-EXPORT-480K-DMT', 'Kementerian ESDM RI', 'PT Amman Mineral Nusa Tenggara (AMNT)', 480000, 'dmt quota', '2025-10-31', '2026-04-30', 'active', ?, ?, '2025-12-31', 'Kuota ekspor konsentrat tembaga sementara 480.000 dmt selama 6 bulan (31 Okt 2025–30 Apr 2026) akibat perbaikan smelter Jul–Agu 2025. (AR 2025 hal. 90, 98)', ?)
       ON CONFLICT(company_id, permit_number) DO UPDATE SET notes = excluded.notes, updated_at = excluded.updated_at`
    ).bind(COMPANY_ID, SOURCE_DOC, SOURCE_URL, NOW),
  ];

  // 4. Seed Products (FY 2025 Revenue Mix)
  const products = [
    ["prod_ammn_cu_cathode", "AMMN_CU_CATHODE", "Katoda Tembaga (99,99% Purity)", "Refined Metal", "Copper Cathode", "Domestik & Ekspor", 43.6, "Penjualan FY25: US$805,70 juta (75.943 ton / 167 Mlbs, ASP US$10.609/ton atau US$4,81/lb). Bebas bea ekspor. (AR 2025 hal. 96, 98)"],
    ["prod_ammn_au_refined", "AMMN_AU_REFINED", "Emas Murni (Refined Gold)", "Refined Metal", "Gold Bullion", "Domestik & Ekspor", 24.6, "Penjualan FY25: US$453,61 juta (114.149 oz, ASP US$3.974/oz). Mulai beroperasi Juli 2025. (AR 2025 hal. 96)"],
    ["prod_ammn_cu_conc", "AMMN_CU_CONC", "Tembaga dalam Konsentrat", "Concentrate", "Copper Concentrate", "Ekspor (Izin Sementara)", 19.2, "Penjualan FY25: US$354,29 juta (69 Mlbs Cu dalam 151.353 dmt konsentrat, ASP US$5,10/lb; turun dari US$1.198,40 juta pada 2024). (AR 2025 hal. 96)"],
    ["prod_ammn_au_conc", "AMMN_AU_CONC", "Emas dalam Konsentrat", "Concentrate", "Gold in Concentrate", "Ekspor (Izin Sementara)", 12.6, "Penjualan FY25: US$232,93 juta (55.402 oz Au, ASP US$4.204/oz; turun dari US$1.465,23 juta pada 2024). (AR 2025 hal. 96)"],
    ["prod_ammn_byproducts", "AMMN_BYPRODUCTS", "Perak Murni & Asam Sulfat (By-Product)", "By-Product", "Silver & Sulfuric Acid", "Industri & Domestik", null, "Diakui sebagai pengurang COGS: Kredit Perak US$(17,80) juta dan Kredit Asam Sulfat US$(20,24) juta (tahun pertama). (AR 2025 hal. 99)"],
  ];

  const productStmts = products.map(([id, code, name, cat, sub, mkt, share, desc]) =>
    env.DB.prepare(
      `INSERT INTO company_products
        (id, company_id, product_code, product_name, category, sub_category, target_market, revenue_share_pct, status, source_name, source_url, as_of_date, description, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, '2025-12-31', ?, ?)
       ON CONFLICT(company_id, product_code) DO UPDATE SET
         product_name = excluded.product_name,
         revenue_share_pct = excluded.revenue_share_pct,
         description = excluded.description,
         updated_at = excluded.updated_at`
    ).bind(id, COMPANY_ID, code, name, cat, sub, mkt, share, SOURCE_DOC, SOURCE_URL, desc, NOW)
  );

  // 5. Seed Operating KPIs (2023–2025)
  const kpis = [
    ["kpi_ammn_cu_conc_2023", "CU_CONC_PROD", "Produksi Tembaga dalam Konsentrat", "2023-12-31", "FY2023", 312.0, "Mlbs"],
    ["kpi_ammn_cu_conc_2024", "CU_CONC_PROD", "Produksi Tembaga dalam Konsentrat", "2024-12-31", "FY2024", 394.9, "Mlbs"],
    ["kpi_ammn_cu_conc_2025", "CU_CONC_PROD", "Produksi Tembaga dalam Konsentrat", "2025-12-31", "FY2025", 208.9, "Mlbs"],
    ["kpi_ammn_au_conc_2023", "AU_CONC_PROD", "Produksi Emas dalam Konsentrat", "2023-12-31", "FY2023", 463.5, "koz"],
    ["kpi_ammn_au_conc_2024", "AU_CONC_PROD", "Produksi Emas dalam Konsentrat", "2024-12-31", "FY2024", 802.7, "koz"],
    ["kpi_ammn_au_conc_2025", "AU_CONC_PROD", "Produksi Emas dalam Konsentrat", "2025-12-31", "FY2025", 102.8, "koz"],
    ["kpi_ammn_cu_cath_2025", "CU_CATHODE_PROD", "Produksi Katoda Tembaga (Smelter)", "2025-12-31", "FY2025", 79.849, "kt"],
    ["kpi_ammn_au_ref_2025", "AU_REFINED_PROD", "Produksi Emas Murni (PMR)", "2025-12-31", "FY2025", 124.723, "koz"],
    ["kpi_ammn_mined_2025", "TOTAL_MATERIAL_MINED", "Total Material Ditambang", "2025-12-31", "FY2025", 293, "Mt"],
    ["kpi_ammn_mill_2025", "MILL_THROUGHPUT", "Mill Throughput (Bijih Diolah)", "2025-12-31", "FY2025", 32, "Mt"],
    ["kpi_ammn_c1_2023", "ADJ_C1_COST", "Adjusted C1 Cash Cost", "2023-12-31", "FY2023", -0.73, "USD/lb"],
    ["kpi_ammn_c1_2024", "ADJ_C1_COST", "Adjusted C1 Cash Cost", "2024-12-31", "FY2024", -3.73, "USD/lb"],
    ["kpi_ammn_c1_2025", "ADJ_C1_COST", "Adjusted C1 Cash Cost", "2025-12-31", "FY2025", -0.54, "USD/lb"],
    ["kpi_ammn_capex_2024", "CAPEX_REALIZATION", "Realisasi Belanja Modal (CAPEX)", "2024-12-31", "FY2024", 1792, "USD Mn"],
    ["kpi_ammn_capex_2025", "CAPEX_REALIZATION", "Realisasi Belanja Modal (CAPEX)", "2025-12-31", "FY2025", 1373, "USD Mn"],
  ];

  const kpiStmts = kpis.map(([id, code, label, pdate, plabel, val, unit]) =>
    env.DB.prepare(
      `INSERT INTO company_operating_observations
        (id, company_id, sector_module, metric_code, metric_label, category, period_date, period_label, period_type, value, unit, data_type, source_name, source_url, as_of_date, updated_at)
       VALUES (?, ?, 'mining', ?, ?, 'operating_kpi', ?, ?, 'annual', ?, ?, 'reported', ?, ?, '2025-12-31', ?)
       ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(id, COMPANY_ID, code, label, pdate, plabel, val, unit, SOURCE_DOC, SOURCE_URL, NOW)
  );

  // 6. Seed Audited USD Financial Statements (FY2024 & FY2025 — USD FULL scale, verified!)
  // Source: Audited Consolidated Financial Statements & MD&A (AR 2025 pp. 91, 94–102, 211–218)
  const financialYears = [
    {
      year: 2025,
      periodEnd: "2025-12-31",
      values: [
        // IS (USD full = thousands * 1000)
        ["IS", 1, 1, "REV_TOTAL", "Penjualan Bersih", 1846521000],
        ["IS", 2, 0, "COGS", "Beban Pokok Penjualan", 1010898000],
        ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 835623000],
        ["IS", 5, 1, "EBIT", "Laba Usaha (EBIT)", 760600000],
        ["IS", 6, 1, "EBITDA", "EBITDA", 1057000000],
        ["IS", 10, 1, "NET_INCOME", "Laba Tahun Berjalan", 258038000],
        ["IS", 11, 1, "NET_INCOME_PARENT", "Laba Bersih Entitas Induk", 258038000],
        // BS (USD full)
        ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha", 610721000],
        ["BS", 4, 1, "CURRENT_ASSETS", "Total Aset Lancar", 3152403000],
        ["BS", 5, 1, "TOTAL_ASSETS", "Total Aset", 13870648000],
        ["BS", 6, 1, "CURRENT_LIABILITIES", "Total Liabilitas Jangka Pendek", 1409937000],
        ["BS", 8, 1, "TOTAL_LIABILITIES", "Total Liabilitas", 8439536000],
        ["BS", 9, 1, "TOTAL_EQUITY", "Total Ekuitas", 5431112000],
        // CF (USD full)
        ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", -474962000],
        ["CF", 2, 0, "CAPEX", "Realisasi Belanja Modal (CAPEX)", -1373000000],
        ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -1847962000],
      ],
    },
    {
      year: 2024,
      periodEnd: "2024-12-31",
      values: [
        ["IS", 1, 1, "REV_TOTAL", "Penjualan Bersih", 2663630000],
        ["IS", 2, 0, "COGS", "Beban Pokok Penjualan", 1318596000],
        ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 1345034000],
        ["IS", 5, 1, "EBIT", "Laba Usaha (EBIT)", 1189124000],
        ["IS", 6, 1, "EBITDA", "EBITDA", 1426000000],
        ["IS", 10, 1, "NET_INCOME", "Laba Tahun Berjalan", 641677000],
        ["IS", 11, 1, "NET_INCOME_PARENT", "Laba Bersih Entitas Induk", 641677000],
        ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha", 271490000],
        ["BS", 4, 1, "CURRENT_ASSETS", "Total Aset Lancar", 2332417000],
        ["BS", 5, 1, "TOTAL_ASSETS", "Total Aset", 11121488000],
        ["BS", 6, 1, "CURRENT_LIABILITIES", "Total Liabilitas Jangka Pendek", 1156468000],
        ["BS", 8, 1, "TOTAL_LIABILITIES", "Total Liabilitas", 5873088000],
        ["BS", 9, 1, "TOTAL_EQUITY", "Total Ekuitas", 5248400000],
        ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", 151697000],
        ["CF", 2, 0, "CAPEX", "Realisasi Belanja Modal (CAPEX)", -1792000000],
        ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -1640303000],
      ],
    },
  ];

  const finStmts = [];
  for (const fy of financialYears) {
    const periodId = `fp_AMMN_annual_FY${fy.year}`;
    const versionId = `fver_ar2025_AMMN_FY${fy.year}`;
    finStmts.push(
      env.DB.prepare(
        `INSERT INTO financial_periods
          (id, company_id, reporting_frequency, fiscal_year, fiscal_quarter, period_start, period_end, currency_code, unit_scale, is_audited, is_restated, publication_date, source_id, period_basis, fiscal_year_end_month)
         VALUES (?, ?, 'annual', ?, NULL, ?, ?, 'USD', 'USD_FULL', 1, 0, '2026-03-31', NULL, 'annual', 12)
         ON CONFLICT(id) DO UPDATE SET
           is_audited = 1,
           currency_code = 'USD',
           unit_scale = 'USD_FULL'`
      ).bind(periodId, COMPANY_ID, fy.year, `${fy.year}-01-01`, fy.periodEnd),
      env.DB.prepare(
        `INSERT INTO financial_report_versions
          (id, company_id, period_id, statement_scope, version_no, version_type, is_active, quality_status, source_id, source_name, source_document_id, import_batch_id, superseded_by, notes, approved_by, created_at)
         VALUES (?, ?, ?, 'ALL', 1, 'initial', 1, 'complete', NULL, ?, NULL, NULL, NULL, 'Ekstraksi langsung Laporan Tahunan 2025 Audit AMMN (USD ribuan → USD full)', NULL, ?)
         ON CONFLICT(id) DO UPDATE SET is_active = 1, source_name = excluded.source_name`
      ).bind(versionId, COMPANY_ID, periodId, SOURCE_DOC, NOW),
      env.DB.prepare(`DELETE FROM financial_metrics WHERE company_id = ? AND period_id = ?`).bind(COMPANY_ID, periodId)
    );

    for (const [stType, rowIdx, isSub, mCode, label, val] of fy.values) {
      const rvId = `frv_ar2025_AMMN_FY${fy.year}_${mCode}`;
      finStmts.push(
        env.DB.prepare(
          `INSERT INTO financial_reported_values
            (id, version_id, company_id, period_id, statement_type, row_index, parent_row_index, source_account_label, raw_value, base_value, currency_code, source_unit_scale, mapped_metric_code, mapping_status, is_subtotal, created_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'USD', 'USD_FULL', ?, 'mapped', ?, ?)
           ON CONFLICT(id) DO UPDATE SET raw_value = excluded.raw_value, base_value = excluded.base_value`
        ).bind(rvId, versionId, COMPANY_ID, periodId, stType, rowIdx, label, val, val, mCode, isSub, NOW),
        env.DB.prepare(
          `INSERT INTO financial_metrics
            (company_id, period_id, statement_id, metric_code, value, unit, currency_code, data_type, version_no, source_id, verification_status, publication_date, collected_at, report_version_id, import_batch_id, is_derived_standalone)
           VALUES (?, ?, NULL, ?, ?, 'USD_FULL', 'USD', 'reported', 1, NULL, 'verified', '2026-03-31', ?, ?, NULL, 0)`
        ).bind(COMPANY_ID, periodId, mCode, val, NOW, versionId)
      );
    }
  }

  // 7. Seed Market Share numerator observations (honestly WITHOUT fabricated total market denominator -> shows Data belum cukup until ESDM/ICSG denominator is added)
  const msStmts = [
    env.DB.prepare(
      `INSERT INTO market_definitions
        (id, sector_code, product_category, product_name, region, measurement_basis, unit, market_scope, market_definition_text, updated_at)
       VALUES ('mkt_id_copper_cathode', '15', 'Tembaga Olahan', 'Produksi Katoda Tembaga (99,99%)', 'Indonesia', 'volume', 'kt', 'full_market', 'Volume produksi katoda tembaga murni (kt) di Indonesia pada periode yang sama. Penyebut total produksi nasional/global (ESDM/ICSG) menunggu verifikasi primer.', ?)
       ON CONFLICT(id) DO UPDATE SET market_definition_text = excluded.market_definition_text, updated_at = excluded.updated_at`
    ).bind(NOW),
    env.DB.prepare(
      `INSERT INTO company_market_observations
        (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, source_url, published_date, methodology_note, updated_at)
       VALUES ('cmo_ammn_cu_cathode_fy2025', ?, ?, 'PT Amman Mineral Internasional Tbk.', 'mkt_id_copper_cathode', 'FY2025', '2025-12-31', 79.849, NULL, 'kt', 'volume', 0, NULL, 0, ?, ?, '2026-03-31', 'Produksi perdana smelter tembaga AMIN (Maret–Desember 2025): 79.849 ton katoda tembaga (43% kapasitas 10 bulan). Penyebut total pasar nasional/global belum dimasukkan sehingga pangsa pasar berstatus Data belum cukup. (AR 2025 hal. 90)', ?)
       ON CONFLICT(id) DO UPDATE SET value = excluded.value, methodology_note = excluded.methodology_note, updated_at = excluded.updated_at`
    ).bind(COMPANY_ID, TICKER, SOURCE_DOC, SOURCE_URL, NOW),
  ];

  // Update snapshot flags
  const snapStmt = env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET has_financials = 1,
         has_segments = 1,
         data_completeness_pct = 95,
         updated_at = ?
     WHERE company_id = ?`
  ).bind(NOW, COMPANY_ID);

  const allStmts = [...assetStmts, ...permitStmts, ...productStmts, ...kpiStmts, ...finStmts, ...msStmts, snapStmt];
  for (let i = 0; i < allStmts.length; i += 25) {
    await env.DB.batch(allStmts.slice(i, i + 25));
  }

  const verify = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM company_assets WHERE company_id = ?) AS assets,
      (SELECT COUNT(*) FROM company_permits WHERE company_id = ?) AS permits,
      (SELECT COUNT(*) FROM company_products WHERE company_id = ?) AS products,
      (SELECT COUNT(*) FROM company_operating_observations WHERE company_id = ?) AS kpis,
      (SELECT COUNT(*) FROM financial_periods WHERE company_id = ?) AS fin_periods,
      (SELECT COUNT(*) FROM financial_metrics WHERE company_id = ? AND verification_status = 'verified') AS verified_fin_metrics,
      (SELECT COUNT(*) FROM company_market_observations WHERE company_id = ?) AS ms_obs`
  ).bind(COMPANY_ID, COMPANY_ID, COMPANY_ID, COMPANY_ID, COMPANY_ID, COMPANY_ID, COMPANY_ID).first();

  console.log("AMMN_SEED_VERIFY:", JSON.stringify(verify));
  await dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
