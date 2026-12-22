-- Indonesia Equity Intelligence
-- Seed 0005: Curated 11-Sector Macro Driver Candidates (Draft Status, Zero Fabricated Observations)
-- Idempotent (INSERT OR IGNORE + targeted metadata updates for existing drivers).
-- Combined indicators (Brent/WTI, Coal/Gas, Corn/Soybean Meal, Cocoa/Coffee, Cement/Steel, Solar/Wind)
-- are intentionally separated into atomic single-unit time series.

-- ============================================================================
-- A. Enrich existing 35 driver_definitions with geography, default_chart_type & source_name
-- ============================================================================
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'step', source_name = 'Bank Indonesia (BI)' WHERE driver_code = 'BI_POLICY_RATE';
UPDATE driver_definitions SET geography = 'Global', default_chart_type = 'line', source_name = 'ICE Brent Benchmark' WHERE driver_code = 'BRENT_CRUDE_USD';
UPDATE driver_definitions SET geography = 'Regional (MY/ID)', default_chart_type = 'line', source_name = 'Bursa Malaysia / Dumai CPO' WHERE driver_code = 'CPO_BENCHMARK_MYR';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'line', source_name = 'Badan Pusat Statistik (BPS)' WHERE driver_code = 'ID_CPI_INFLATION';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'bar', source_name = 'Badan Pusat Statistik (BPS)' WHERE driver_code = 'ID_GDP_GROWTH';
UPDATE driver_definitions SET geography = 'Global', default_chart_type = 'line', source_name = 'LBMA Gold Benchmark' WHERE driver_code = 'LBMA_GOLD_USD';
UPDATE driver_definitions SET geography = 'Global', default_chart_type = 'line', source_name = 'London Metal Exchange (LME)' WHERE driver_code = 'LME_COPPER_USD';
UPDATE driver_definitions SET geography = 'Global', default_chart_type = 'line', source_name = 'London Metal Exchange (LME)' WHERE driver_code = 'LME_NICKEL_USD';
UPDATE driver_definitions SET geography = 'Global', default_chart_type = 'line', source_name = 'ICE Newcastle Coal' WHERE driver_code = 'NEWCASTLE_COAL_USD';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'line', source_name = 'Bank Indonesia (JISDOR / Spot)' WHERE driver_code = 'USD_IDR_RATE';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'bar', source_name = 'OJK / Bank Indonesia' WHERE driver_code = 'ID_BANK_CREDIT_GROWTH';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'step', source_name = 'Kementerian ESDM' WHERE driver_code = 'ID_COAL_DMO_RKAB';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'line', source_name = 'Kominfo / Operator Filings' WHERE driver_code = 'ID_DIGITAL_TRAFFIC_GROWTH';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'step', source_name = 'PLN / Kementerian ESDM' WHERE driver_code = 'ID_ELECTRICITY_TARIFF_PPA';
UPDATE driver_definitions SET geography = 'Global / Indonesia', default_chart_type = 'bar', source_name = 'IDC / Gartner / Industry' WHERE driver_code = 'ID_ENTERPRISE_IT_SPEND';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'bar', source_name = 'Kemenkes / BPJS Kesehatan' WHERE driver_code = 'ID_HEALTHCARE_BPJS_SPEND';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'bar', source_name = 'BPS / Bank Indonesia' WHERE driver_code = 'ID_HOUSEHOLD_CONSUMPTION';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'bar', source_name = 'Kementerian Keuangan (APBN)' WHERE driver_code = 'ID_INFRASTRUCTURE_SPENDING';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'step', source_name = 'Kementerian ESDM / Kemenkeu' WHERE driver_code = 'ID_MINERAL_DOWNSTREAM_POLICY';
UPDATE driver_definitions SET geography = 'Indonesia', default_chart_type = 'line', source_name = 'Bank Indonesia / OJK' WHERE driver_code = 'ID_MORTGAGE_RATE_AFFORDABILITY';

-- ============================================================================
-- B. Insert Atomic Single-Unit Curated Macro/Sector Driver Candidates
-- ============================================================================
INSERT OR IGNORE INTO driver_definitions (driver_code, driver_name, layer, category, unit, frequency, description, geography, default_chart_type, source_name) VALUES
-- Energy (10)
('WTI_CRUDE_USD', 'WTI Crude Oil Benchmark', 1, 'Commodity', 'USD/bbl', 'daily', 'Harga acuan minyak mentah West Texas Intermediate (seri terpisah dari Brent).', 'Global (US)', 'line', 'NYMEX / EIA'),
('REGIONAL_GAS_JKM_USD', 'Regional Gas / LNG Benchmark (JKM)', 1, 'Commodity', 'USD/MMBtu', 'monthly', 'Harga acuan gas alam cair (LNG) regional Asia sebagai benchmark ASP gas atau biaya input.', 'Asia Regional', 'line', 'S&P Global / Industry'),
('GLOBAL_OIL_GAS_SUPPLY', 'Global Oil & Gas Production', 1, 'Commodity Supply', 'mb/d', 'monthly', 'Volume produksi minyak dan gas global sebagai penentu sisi pasokan energi.', 'Global', 'line', 'IEA / EIA'),
('GLOBAL_OIL_DEMAND', 'Global Oil Demand', 1, 'Commodity Demand', 'mb/d', 'quarterly', 'Konsumsi minyak global yang mendorong volume dan keseimbangan pasar energi.', 'Global', 'line', 'IEA / OPEC'),
('OPEC_PLUS_QUOTA', 'OPEC+ Production Quota & Policy', 1, 'Policy', 'mb/d', 'event', 'Keputusan kuota produksi OPEC+ yang memengaruhi ekspektasi pasokan minyak global.', 'Global', 'step', 'OPEC Secretariat'),
('ID_MINING_ROYALTY_POLICY', 'Mining Royalty Tariff & Fiscal Policy', 2, 'Policy', '%', 'event', 'Perubahan tarif royalti batu bara/mineral dan kebijakan PNBP sektor tambang.', 'Indonesia', 'step', 'Kementerian ESDM / Kemenkeu'),
('ID_DIESEL_SOLAR_PRICE', 'Industrial Diesel / Solar Fuel Price', 2, 'Energy Input', 'IDR/liter', 'monthly', 'Harga solar industri yang memengaruhi biaya alat berat, penambangan, dan logistik.', 'Indonesia', 'line', 'Pertamina / ESDM'),
('UPSTREAM_OIL_GAS_CAPEX', 'Upstream Oil & Gas Capex', 2, 'Sector Cycle', 'USD bn', 'annual', 'Belanja modal eksplorasi & produksi hulu migas yang mendorong utilisasi dan backlog jasa migas.', 'Indonesia / Global', 'bar', 'SKK Migas / Industry'),

-- Materials (15)
('LME_TIN_USD', 'LME Tin Price', 1, 'Commodity', 'USD/tonne', 'daily', 'Harga acuan timah global di LME/ICDX yang memengaruhi ASP produsen timah.', 'Global', 'line', 'LME / ICDX'),
('GLOBAL_STEEL_HRC_USD', 'Hot-Rolled Coil (HRC) Steel Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga acuan baja HRC sebagai harga jual produsen baja atau biaya material proyek.', 'Global / Asia', 'line', 'World Steel / Industry'),
('CHINA_MFG_PMI', 'China Manufacturing PMI', 1, 'Macro', 'index', 'monthly', 'Indeks aktivitas manufaktur China sebagai penggerak utama permintaan komoditas logam & material.', 'China', 'line', 'NBS China / Caixin'),
('CHINA_PROPERTY_ACTIVITY', 'China Property Investment & Starts (YoY)', 1, 'Macro', '%', 'monthly', 'Aktivitas konstruksi & investasi properti China yang memengaruhi permintaan baja dan semen.', 'China', 'bar', 'NBS China'),
('PULP_BENCHMARK_USD', 'Bleached Hardwood Kraft Pulp (BHKP) Price', 1, 'Commodity', 'USD/tonne', 'monthly', 'Harga acuan pulp global yang memengaruhi margin produsen kertas dan kemasan.', 'Global / Asia', 'line', 'RISI / Industry'),
('RESIN_POLYMER_USD', 'Petrochemical Resin / Polymer Price', 1, 'Commodity', 'USD/tonne', 'monthly', 'Harga resin plastik (PE/PP/PET) sebagai bahan baku industri kimia dan kemasan konsumen.', 'Asia Regional', 'line', 'ICIS / Industry'),

-- Industrials (20)
('ID_MFG_PMI', 'Indonesia Manufacturing PMI', 1, 'Macro', 'index', 'monthly', 'Indeks manajer pembelian manufaktur Indonesia yang mengukur ekspansi pabrik dan order intake.', 'Indonesia', 'line', 'S&P Global PMI'),
('ID_VEHICLE_SALES', 'Indonesia Wholesale Vehicle Sales (GAIKINDO)', 2, 'Industry Indicator', 'units', 'monthly', 'Volume penjualan mobil & kendaraan komersial domestik sebagai indikator distribusi dan komponen.', 'Indonesia', 'bar', 'GAIKINDO'),
('JET_FUEL_AVTUR_USD', 'Jet Fuel / Avtur Price', 1, 'Energy Input', 'USD/bbl', 'weekly', 'Harga bahan bakar penerbangan (avtur) yang memengaruhi margin operasional maskapai.', 'Asia / Singapore', 'line', 'Platts / Pertamina'),
('GLOBAL_FREIGHT_RATE', 'Container & Bulk Freight Rate Index', 1, 'Logistics', 'USD/FEU', 'weekly', 'Tarif angkutan laut global/regional yang memengaruhi pendapatan pelayaran dan biaya logistik.', 'Global / Asia', 'line', 'Drewry / Baltic Exchange'),
('ID_EXPORT_IMPORT_VOLUME', 'Indonesia Export-Import Trade Volume', 2, 'Trade & Logistics', 'Mt', 'monthly', 'Volume perdagangan ekspor-impor Indonesia yang mendorong trafik pelabuhan dan logistik.', 'Indonesia', 'bar', 'BPS'),
('ID_AIR_PASSENGER_TRAFFIC', 'Domestic & International Passenger Traffic', 2, 'Transport', 'mn pax', 'monthly', 'Jumlah penumpang transportasi udara/darat yang menentukan load factor maskapai dan operator bandara.', 'Indonesia', 'bar', 'BPS / Angkasa Pura'),

-- Consumer Discretionary (25)
('ID_CONSUMER_CONFIDENCE', 'Indonesia Consumer Confidence Index (IKK)', 1, 'Macro', 'index', 'monthly', 'Indeks keyakinan konsumen Bank Indonesia sebagai indikator sentimen belanja diskresioner.', 'Indonesia', 'line', 'Bank Indonesia'),
('ID_REAL_WAGE_GROWTH', 'Indonesia Real Wage Growth', 1, 'Labor & Income', '%', 'annual', 'Pertumbuhan upah riil pekerja sebagai ukuran daya beli tersedia rumah tangga.', 'Indonesia', 'line', 'BPS'),
('ID_CORE_INFLATION', 'Indonesia Core Inflation (YoY)', 1, 'Macro', '%', 'monthly', 'Inflasi inti (di luar pangan bergejolak & energi) yang mencerminkan permintaan riil dan pricing power.', 'Indonesia', 'line', 'BPS'),
('ID_AUTO_FINANCING_RATE', 'Vehicle / Multifinance Lending Rate', 2, 'Credit Cycle', '%', 'monthly', 'Suku bunga pembiayaan kendaraan bermotor yang memengaruhi keterjangkauan cicilan dan volume unit.', 'Indonesia', 'line', 'OJK / APPI'),
('ID_TOURIST_ARRIVALS', 'Foreign & Domestic Tourist Arrivals', 2, 'Tourism', 'mn visits', 'monthly', 'Jumlah kedatangan wisatawan yang menggerakkan okupansi hotel, pariwisata, dan rekreasi.', 'Indonesia', 'bar', 'BPS / Kemenparekraf'),
('ID_MINIMUM_WAGE_UMP', 'Provincial Minimum Wage (UMP) Adjustment', 2, 'Policy', '%', 'event', 'Penetapan kenaikan UMP tahunan yang berdampak pada biaya tenaga kerja sekaligus daya beli konsumen.', 'Indonesia', 'step', 'Kementerian Ketenagakerjaan'),

-- Consumer Staples (30)
('GLOBAL_WHEAT_USD', 'Global Wheat Benchmark Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga acuan gandum impor sebagai komponen utama COGS produsen tepung, mi instan, dan bakery.', 'Global', 'line', 'CBOT / FAO'),
('GLOBAL_SUGAR_USD', 'Global Raw Sugar Price (ICE No.11)', 1, 'Commodity', 'USc/lb', 'weekly', 'Harga acuan gula global yang memengaruhi biaya bahan baku makanan dan minuman.', 'Global', 'line', 'ICE Futures'),
('GLOBAL_CORN_USD', 'Corn Benchmark Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga jagung sebagai komponen utama biaya pakan ternak (seri terpisah dari soybean meal).', 'Global / Indonesia', 'line', 'CBOT / Bapanas'),
('SOYBEAN_MEAL_USD', 'Soybean Meal Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga bungkil kedelai (soybean meal) sebagai komponen protein utama pakan unggas.', 'Global', 'line', 'CBOT'),
('MILK_POWDER_GDT_USD', 'Skim & Whole Milk Powder Price (GDT)', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga susu bubuk global (Global Dairy Trade) yang memengaruhi gross margin produk dairy.', 'Global', 'line', 'Global Dairy Trade'),
('COCOA_PRICE_USD', 'Global Cocoa Benchmark Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga kakao global (seri terpisah dari kopi) yang memengaruhi biaya produsen cokelat & confectionery.', 'Global', 'line', 'ICE Futures'),
('COFFEE_PRICE_USD', 'Robusta / Arabica Coffee Benchmark Price', 1, 'Commodity', 'USD/tonne', 'weekly', 'Harga kopi global (seri terpisah dari kakao) yang memengaruhi margin produsen minuman kopi.', 'Global', 'line', 'ICE Futures'),
('ID_FOOD_INFLATION', 'Indonesia Volatile Food Inflation (YoY)', 1, 'Macro', '%', 'monthly', 'Inflasi kelompok bahan pangan yang memengaruhi biaya hidup dan volume belanja kebutuhan pokok.', 'Indonesia', 'line', 'BPS'),
('ID_TOBACCO_EXCISE_TARIFF', 'Indonesia Tobacco Excise (CHT) Tariff', 2, 'Policy', '%', 'event', 'Kenaikan tarif cukai hasil tembakau tahunan yang langsung memengaruhi harga jual dan volume rokok.', 'Indonesia', 'step', 'Kementerian Keuangan (DJBC)'),

-- Health Care (35)
('ID_BPJS_TARIFF_INACBG', 'BPJS INA-CBG Reimbursement Tariff', 2, 'Policy', 'index', 'event', 'Kebijakan tarif klaim INA-CBG BPJS Kesehatan yang menentukan pendapatan per pasien rumah sakit.', 'Indonesia', 'step', 'Kementerian Kesehatan / BPJS'),
('ID_JKN_MEMBERSHIP', 'JKN / BPJS Active Membership', 2, 'Healthcare', 'mn people', 'monthly', 'Jumlah kepesertaan aktif JKN yang memperluas akses layanan dan volume pasien rumah sakit.', 'Indonesia', 'line', 'BPJS Kesehatan'),
('ID_MEDICAL_INFLATION', 'Indonesia Medical Cost Inflation', 2, 'Healthcare', '%', 'annual', 'Tingkat inflasi biaya medis, alat kesehatan, dan jasa layanan rumah sakit.', 'Indonesia', 'line', 'BPS / Actuarial Survey'),
('ID_DEMOGRAPHIC_AGE_60PLUS', 'Population Share Aged 60+ (Demographic Shift)', 1, 'Demographics', '%', 'annual', 'Struktur populasi usia lanjut Indonesia sebagai pendorong struktural kebutuhan layanan kesehatan.', 'Indonesia', 'bar', 'BPS'),
('PHARMA_API_PRICE_IDX', 'Pharmaceutical Active Ingredient (API) Cost Index', 2, 'Healthcare Input', 'index', 'quarterly', 'Indeks harga bahan baku aktif obat (API) impor yang memengaruhi gross margin perusahaan farmasi.', 'Global / Asia', 'line', 'Industry / Kemenperin'),

-- Financials (40)
('ID_INDONIA_RATE', 'Indonesia Overnight Index Average (IndONIA)', 1, 'Monetary Policy', '%', 'daily', 'Suku bunga acuan pasar uang antarbank rupiah (overnight) sebagai cerminan biaya dana jangka pendek.', 'Indonesia', 'line', 'Bank Indonesia'),
('ID_DEPOSIT_DPK_GROWTH', 'Indonesia Banking Deposit (DPK) Growth (YoY)', 2, 'Credit Cycle', '%', 'monthly', 'Pertumbuhan Dana Pihak Ketiga perbankan sebagai indikator ketersediaan likuiditas dan funding mix.', 'Indonesia', 'bar', 'OJK / Bank Indonesia'),
('ID_MONEY_SUPPLY_M2', 'Indonesia Broad Money Supply (M2 YoY)', 1, 'Monetary Policy', '%', 'monthly', 'Pertumbuhan uang beredar dalam arti luas (M2) yang mencerminkan kondisi likuiditas perekonomian.', 'Indonesia', 'line', 'Bank Indonesia'),
('ID_SBN_10Y_YIELD', 'Indonesia 10-Year Government Bond (SBN) Yield', 1, 'Fixed Income', '%', 'daily', 'Imbal hasil obligasi negara 10 tahun sebagai benchmark valuasi obligasi bank, asuransi, dan discount rate.', 'Indonesia', 'line', 'PHEI / DJPPR Kemenkeu'),
('IDX_EQUITY_TURNOVER', 'IDX Equity Index & Daily Trading Value', 2, 'Capital Market', 'IDR tn', 'daily', 'Nilai transaksi harian Bursa Efek Indonesia yang memengaruhi fee income sekuritas dan manajer investasi.', 'Indonesia', 'bar', 'Bursa Efek Indonesia (IDX)'),
('ID_INSURANCE_CLAIM_INFLATION', 'Insurance Claim & Loss Ratio Inflation', 2, 'Insurance', '%', 'quarterly', 'Tren beban klaim asuransi jiwa/umum yang memengaruhi loss ratio dan underwriting margin.', 'Indonesia', 'line', 'OJK / AAJI / AAUI'),

-- Information Technology (45)
('GLOBAL_SEMICONDUCTOR_SALES', 'Global Semiconductor Sales (YoY)', 1, 'Technology Cycle', '%', 'monthly', 'Siklus penjualan semikonduktor global sebagai indikator permintaan perangkat keras dan backlog TI.', 'Global', 'line', 'SIA / WSTS'),
('GLOBAL_CLOUD_SPENDING', 'Global & Regional Cloud Infrastructure Spend', 1, 'Technology Cycle', 'USD bn', 'quarterly', 'Belanja infrastruktur cloud yang mendorong recurring revenue penyedia layanan TI dan data center.', 'Global / APAC', 'bar', 'Synergy / Gartner'),
('ID_CORPORATE_CAPEX_IDX', 'Corporate IT & Digital Capex Index', 2, 'Technology', '%', 'annual', 'Belanja modal teknologi korporasi domestik yang mendorong order intake integrator sistem.', 'Indonesia', 'bar', 'Industry Survey'),
('TECH_COMPONENT_PRICE_IDX', 'IT Hardware & Component Price Index', 2, 'Technology Input', 'index', 'quarterly', 'Indeks harga komponen perangkat keras dan server yang memengaruhi COGS distributor & integrator TI.', 'Global', 'line', 'Industry'),

-- Communication Services (50)
('ID_INTERNET_PENETRATION', 'Indonesia Internet & Fixed Broadband Penetration', 2, 'Telecom', '%', 'annual', 'Tingkat penetrasi internet seluler dan fixed broadband sebagai indikator ekspansi basis pelanggan.', 'Indonesia', 'line', 'APJII / BPS'),
('ID_AD_SPENDING_GROWTH', 'Indonesia Advertising Spend Growth (TV & Digital)', 2, 'Media', '%', 'quarterly', 'Pertumbuhan belanja iklan nasional yang langsung memengaruhi pendapatan perusahaan media & digital.', 'Indonesia', 'bar', 'Nielsen / Industry'),
('ID_SPECTRUM_FREQUENCY_FEE', 'Telecom Spectrum & BHP Frekuensi Tariff', 2, 'Policy', 'IDR tn', 'event', 'Kebijakan tarif Biaya Hak Penggunaan (BHP) spektrum frekuensi yang memengaruhi beban regulasi telko.', 'Indonesia', 'step', 'Kominfo'),

-- Utilities (55)
('ID_ELECTRICITY_DEMAND_GWH', 'Indonesia Electricity Demand / Sales Volume', 2, 'Utilities', 'TWh', 'monthly', 'Volume konsumsi listrik nasional (industri, bisnis, rumah tangga) sebagai pendorong MWh terjual.', 'Indonesia', 'line', 'PLN / ESDM'),
('ID_RAINFALL_HYDRO_INDEX', 'Rainfall & Hydrological Inflow Anomaly', 2, 'Weather & Climate', 'mm', 'monthly', 'Curah hujan di wilayah tangkapan air yang memengaruhi kapasitas output pembangkit tenaga air (PLTA).', 'Indonesia', 'line', 'BMKG'),
('ID_SOLAR_IRRADIANCE_IDX', 'Solar Irradiance Index', 2, 'Weather & Climate', 'kWh/m2', 'monthly', 'Intensitas radiasi surya (seri terpisah dari angin) yang menentukan output pembangkit PLTS.', 'Indonesia', 'line', 'BMKG / Solargis'),
('ID_WIND_SPEED_IDX', 'Regional Wind Speed Index', 2, 'Weather & Climate', 'm/s', 'monthly', 'Kecepatan angin rata-rata (seri terpisah dari radiasi surya) untuk output pembangkit PLTB.', 'Indonesia', 'line', 'BMKG'),
('ID_RENEWABLE_ENERGY_POLICY', 'Renewable Energy Incentives & RUPTL Policy', 2, 'Policy', 'event', 'event', 'Pembaruan RUPTL, Perpres EBT, dan insentif energi bersih yang mendorong project pipeline utilitas.', 'Indonesia', 'event', 'Kementerian ESDM / PLN'),
('ID_CARBON_PRICE_IDR', 'Indonesia Carbon Credit / Tax Price (IDXCarbon)', 2, 'Policy & ESG', 'IDR/tCO2e', 'weekly', 'Harga unit karbon atau pajak karbon domestik yang memengaruhi biaya emisi pembangkit fosil.', 'Indonesia', 'line', 'IDXCarbon / OJK'),

-- Real Estate (60)
('ID_KPR_MORTGAGE_GROWTH', 'Indonesia Mortgage Loan (KPR) Growth (YoY)', 2, 'Property', '%', 'monthly', 'Pertumbuhan penyaluran kredit pemilikan rumah (KPR/KPA) yang mendorong marketing sales pengembang.', 'Indonesia', 'bar', 'Bank Indonesia / OJK'),
('ID_RESIDENTIAL_PROPERTY_PRICE_IDX', 'Bank Indonesia Residential Property Price Index (IHPR)', 2, 'Property', 'index', 'quarterly', 'Indeks harga properti residensial BI yang mencerminkan tren ASP dan daya serap pasar properti.', 'Indonesia', 'line', 'Bank Indonesia'),
('ID_CONSTRUCTION_COST_IDX', 'Indonesia Construction Cost Index (IKK BPS)', 2, 'Property Input', 'index', 'annual', 'Indeks kemahalan konstruksi yang memengaruhi biaya pembangunan dan gross margin pengembang.', 'Indonesia', 'line', 'BPS'),
('ID_CEMENT_PRICE_IDX', 'Domestic Cement Retail/Bulk Price Index', 2, 'Material Input', 'IDR/zak', 'monthly', 'Harga semen domestik (seri terpisah dari baja) yang memengaruhi biaya material proyek properti.', 'Indonesia', 'line', 'ASI / BPS'),
('ID_PROPERTY_TAX_INCENTIVE', 'Housing VAT (PPN DTP) & LTV Policy', 2, 'Policy', 'event', 'event', 'Kebijakan insentif PPN DTP dan pelonggaran LTV KPR yang memicu akselerasi presales properti.', 'Indonesia', 'event', 'Kementerian Keuangan / BI'),
('JKT_OFFICE_VACANCY_RATE', 'Jakarta CBD Office Vacancy Rate', 3, 'Commercial Property', '%', 'quarterly', 'Tingkat kekosongan ruang kantor CBD Jakarta sebagai indikator permintaan sewa dan recurring income.', 'Indonesia (Jakarta)', 'line', 'Colliers / JLL / Cushman'),
('ID_PROPERTY_CAP_RATE', 'Commercial Property Capitalization Rate', 3, 'Property Valuation', '%', 'annual', 'Tingkat kapitalisasi (cap rate) properti komersial & REIT yang menentukan valuasi aset investasi.', 'Indonesia', 'line', 'Colliers / JLL');

-- ============================================================================
-- C. Enrich Existing Phase 3 sector_drivers with structured scenario/target/chart
-- ============================================================================
UPDATE sector_drivers SET scenario_text = 'Kenaikan BI-Rate', target_metric_text = 'NIM & Cost of Funds', lag_text = '1Q', recommended_chart_type = 'step' WHERE sector_code = '40' AND driver_code = 'BI_POLICY_RATE';
UPDATE sector_drivers SET scenario_text = 'Kenaikan BI-Rate', target_metric_text = 'Presales & Keterjangkauan KPR', lag_text = '1-2Q', recommended_chart_type = 'step' WHERE sector_code = '60' AND driver_code = 'BI_POLICY_RATE';
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga Batu Bara', target_metric_text = 'Realized ASP & EBITDA', lag_text = '0-1Q', recommended_chart_type = 'line' WHERE sector_code = '10' AND driver_code = 'NEWCASTLE_COAL_USD';
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga Minyak Brent', target_metric_text = 'Realized Oil ASP & EBITDA', lag_text = '0-1Q', recommended_chart_type = 'line' WHERE sector_code = '10' AND driver_code = 'BRENT_CRUDE_USD';
UPDATE sector_drivers SET scenario_text = 'Pelemahan Rupiah (USD/IDR naik)', target_metric_text = 'Konversi Pendapatan Ekspor & Biaya USD', lag_text = '0Q', recommended_chart_type = 'line' WHERE driver_code = 'USD_IDR_RATE' AND scenario_text IS NULL;
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga LME Nickel', target_metric_text = 'ASP Produk Nikel & Margin', lag_text = '0-1Q', recommended_chart_type = 'line' WHERE sector_code = '15' AND driver_code = 'LME_NICKEL_USD';
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga LME Copper', target_metric_text = 'Pendapatan & Margin Tembaga', lag_text = '0-1Q', recommended_chart_type = 'line' WHERE sector_code = '15' AND driver_code = 'LME_COPPER_USD';
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga Emas LBMA', target_metric_text = 'ASP & Gross Margin Emas', lag_text = '0Q', recommended_chart_type = 'line' WHERE sector_code = '15' AND driver_code = 'LBMA_GOLD_USD';
UPDATE sector_drivers SET scenario_text = 'Kenaikan Harga CPO', target_metric_text = 'Biaya Bahan Baku Minyak Nabati / ASP Perkebunan', lag_text = '0-1Q', recommended_chart_type = 'line' WHERE sector_code = '30' AND driver_code = 'CPO_BENCHMARK_MYR';

-- ============================================================================
-- D. Insert Curated 11-Sector Draft Candidate Links (INSERT OR IGNORE keeps existing 35 reviewed links untouched!)
-- importance mapping: primary = Utama, secondary = Pendukung, contextual = Kondisional
-- lag_text intentionally NULL unless documented; review_status = 'draft' until reviewed.
-- ============================================================================
INSERT OR IGNORE INTO sector_drivers (id, sector_code, driver_code, importance, impact_direction, analytical_note, scenario_text, target_metric_text, lag_text, review_status, recommended_chart_type) VALUES
-- 10 · Energy
('sd_draft_10_wti', '10', 'WTI_CRUDE_USD', 'primary', 'positive', 'Harga acuan minyak mentah AS (seri terpisah dari Brent) yang memengaruhi ASP dan EBITDA produsen migas.', 'Kenaikan harga WTI', 'ASP & EBITDA', NULL, 'draft', 'line'),
('sd_draft_10_gas', '10', 'REGIONAL_GAS_JKM_USD', 'primary', 'mixed', 'Harga gas/LNG regional memengaruhi harga jual produsen gas atau biaya input midstream/downstream.', 'Kenaikan harga gas regional', 'Margin migas', NULL, 'draft', 'line'),
('sd_draft_10_sup', '10', 'GLOBAL_OIL_GAS_SUPPLY', 'secondary', 'negative', 'Peningkatan pasokan migas global menekan keseimbangan harga komoditas energi.', 'Kenaikan produksi migas global', 'Harga komoditas', NULL, 'draft', 'line'),
('sd_draft_10_dem', '10', 'GLOBAL_OIL_DEMAND', 'secondary', 'positive', 'Pertumbuhan permintaan minyak global menopang volume penjualan dan harga energi.', 'Kenaikan permintaan minyak global', 'Volume & harga', NULL, 'draft', 'line'),
('sd_draft_10_opec', '10', 'OPEC_PLUS_QUOTA', 'contextual', 'mixed', 'Kebijakan pemangkasan/penambahan kuota OPEC+ menggeser ekspektasi harga minyak.', 'Perubahan kuota OPEC+', 'Harga minyak', NULL, 'draft', 'step'),
('sd_draft_10_roy', '10', 'ID_MINING_ROYALTY_POLICY', 'primary', 'negative', 'Kenaikan tarif royalti dan PNBP tambang langsung menaikkan beban produksi dan menekan EBITDA.', 'Kenaikan tarif royalti tambang', 'Beban produksi & EBITDA', NULL, 'draft', 'step'),
('sd_draft_10_dsl', '10', 'ID_DIESEL_SOLAR_PRICE', 'secondary', 'negative', 'Kenaikan harga solar industri meningkatkan biaya alat berat tambang dan logistik hauling.', 'Kenaikan harga solar', 'Cash cost', NULL, 'draft', 'line'),
('sd_draft_10_cpx', '10', 'UPSTREAM_OIL_GAS_CAPEX', 'contextual', 'positive', 'Belanja modal hulu migas mendorong permintaan jasa pengeboran, utilisasi rig, dan backlog kontrak.', 'Kenaikan belanja modal hulu migas', 'Utilization & backlog', NULL, 'draft', 'bar'),

-- 15 · Materials
('sd_draft_15_tin', '15', 'LME_TIN_USD', 'secondary', 'positive', 'Harga acuan timah LME menentukan harga jual rata-rata (ASP) emiten tambang timah.', 'Kenaikan harga timah', 'ASP timah', NULL, 'draft', 'line'),
('sd_draft_15_stl', '15', 'GLOBAL_STEEL_HRC_USD', 'primary', 'mixed', 'Harga baja menjadi pendapatan bagi produsen baja dan biaya input bagi fabrikasi hilir.', 'Kenaikan harga baja', 'Spread & margin', NULL, 'draft', 'line'),
('sd_draft_15_coal', '15', 'NEWCASTLE_COAL_USD', 'primary', 'negative', 'Harga batu bara menjadi komponen biaya energi utama bagi pabrik semen dan smelter (seri terpisah dari gas).', 'Kenaikan harga batu bara', 'Biaya energi & produksi', NULL, 'draft', 'line'),
('sd_draft_15_gas', '15', 'REGIONAL_GAS_JKM_USD', 'primary', 'negative', 'Harga gas industri memengaruhi biaya energi pabrik petrokimia, kaca, dan material dasar.', 'Kenaikan harga gas', 'Biaya energi & produksi', NULL, 'draft', 'line'),
('sd_draft_15_cpmi', '15', 'CHINA_MFG_PMI', 'secondary', 'positive', 'Ekspansi aktivitas manufaktur China mendorong permintaan ekspor nikel, tembaga, dan material dasar.', 'Kenaikan China Manufacturing PMI', 'Permintaan material', NULL, 'draft', 'line'),
('sd_draft_15_cprop', '15', 'CHINA_PROPERTY_ACTIVITY', 'contextual', 'positive', 'Pemulihan properti China meningkatkan permintaan baja dan material konstruksi regional.', 'Peningkatan aktivitas properti China', 'Volume baja & semen', NULL, 'draft', 'bar'),
('sd_draft_15_infra', '15', 'ID_INFRASTRUCTURE_SPENDING', 'primary', 'positive', 'Belanja infrastruktur domestik mendorong volume konsumsi semen, beton, dan baja konstruksi.', 'Kenaikan belanja infrastruktur', 'Volume semen & material', NULL, 'draft', 'bar'),
('sd_draft_15_pulp', '15', 'PULP_BENCHMARK_USD', 'contextual', 'mixed', 'Harga pulp global menentukan ASP produsen pulp terintegrasi atau biaya input pabrik kertas.', 'Kenaikan harga pulp', 'Margin kertas & pulp', NULL, 'draft', 'line'),
('sd_draft_15_res', '15', 'RESIN_POLYMER_USD', 'contextual', 'mixed', 'Harga resin memengaruhi spread produsen petrokimia dan biaya kemasan material.', 'Kenaikan harga resin', 'Gross margin', NULL, 'draft', 'line'),
('sd_draft_15_fx', '15', 'USD_IDR_RATE', 'secondary', 'mixed', 'Konversi pendapatan ekspor berbasis USD dibanding beban bahan baku impor.', 'Pelemahan Rupiah (USD/IDR naik)', 'Margin konversi FX', NULL, 'draft', 'line'),

-- 20 · Industrials
('sd_draft_20_pmi', '20', 'ID_MFG_PMI', 'primary', 'positive', 'Ekspansi manufaktur domestik mendorong order intake mesin, alat berat, dan jasa industri.', 'Kenaikan PMI manufaktur Indonesia', 'Order intake', NULL, 'draft', 'line'),
('sd_draft_20_veh', '20', 'ID_VEHICLE_SALES', 'primary', 'positive', 'Penjualan kendaraan mendorong volume distribusi, suku cadang, dan perakitan industri.', 'Kenaikan penjualan kendaraan', 'Volume distribusi & komponen', NULL, 'draft', 'bar'),
('sd_draft_20_avt', '20', 'JET_FUEL_AVTUR_USD', 'primary', 'negative', 'Kenaikan harga avtur langsung meningkatkan beban bahan bakar maskapai dan menekan operating margin.', 'Kenaikan harga avtur', 'Operating margin maskapai', NULL, 'draft', 'line'),
('sd_draft_20_dsl', '20', 'ID_DIESEL_SOLAR_PRICE', 'secondary', 'negative', 'Kenaikan harga solar meningkatkan biaya operasional angkutan darat dan logistik.', 'Kenaikan harga solar', 'Operating cost transportasi', NULL, 'draft', 'line'),
('sd_draft_20_frt', '20', 'GLOBAL_FREIGHT_RATE', 'primary', 'mixed', 'Tarif angkutan laut menaikkan yield perusahaan pelayaran namun menambah biaya logistik manufaktur.', 'Kenaikan freight rates', 'Yield angkutan / biaya logistik', NULL, 'draft', 'line'),
('sd_draft_20_trd', '20', 'ID_EXPORT_IMPORT_VOLUME', 'secondary', 'positive', 'Pertumbuhan volume ekspor-impor menaikkan shipment dan utilisasi pelabuhan serta logistik.', 'Kenaikan volume ekspor impor', 'Shipment & throughput', NULL, 'draft', 'bar'),
('sd_draft_20_pax', '20', 'ID_AIR_PASSENGER_TRAFFIC', 'secondary', 'positive', 'Peningkatan penumpang transportasi mendongkrak load factor dan pendapatan operator transportasi.', 'Kenaikan penumpang transportasi', 'Load factor', NULL, 'draft', 'bar'),
('sd_draft_20_stl', '20', 'GLOBAL_STEEL_HRC_USD', 'secondary', 'negative', 'Kenaikan harga baja menaikkan biaya material konstruksi dan menekan project margin kontraktor.', 'Kenaikan harga baja', 'Project margin', NULL, 'draft', 'line'),
('sd_draft_20_bi', '20', 'BI_POLICY_RATE', 'secondary', 'negative', 'Suku bunga acuan lebih tinggi meningkatkan biaya pendanaan proyek EPC dan kontrak modal kerja.', 'Kenaikan BI Policy Rate', 'Finance cost', NULL, 'draft', 'step'),
('sd_draft_20_fx', '20', 'USD_IDR_RATE', 'secondary', 'negative', 'Pelemahan rupiah menaikkan biaya peralatan dan komponen impor dalam COGS.', 'Pelemahan Rupiah (USD/IDR naik)', 'COGS peralatan impor', NULL, 'draft', 'line'),

-- 25 · Consumer Discretionary
('sd_draft_25_gdp', '25', 'ID_GDP_GROWTH', 'secondary', 'positive', 'Siklus ekspansi PDB mendukung permintaan barang dan jasa diskresioner.', 'Kenaikan pertumbuhan PDB', 'Permintaan diskresioner', NULL, 'draft', 'bar'),
('sd_draft_25_cci', '25', 'ID_CONSUMER_CONFIDENCE', 'primary', 'positive', 'Sentimen konsumen yang tinggi mendorong belanja ritel non-esensial dan otomotif.', 'Kenaikan Consumer Confidence Index', 'Penjualan diskresioner', NULL, 'draft', 'line'),
('sd_draft_25_wge', '25', 'ID_REAL_WAGE_GROWTH', 'primary', 'positive', 'Kenaikan upah riil memperbesar pendapatan tersedia (disposable income) dan volume penjualan.', 'Kenaikan upah riil', 'Volume penjualan', NULL, 'draft', 'line'),
('sd_draft_25_cpi', '25', 'ID_CORE_INFLATION', 'secondary', 'mixed', 'Inflasi inti memengaruhi keseimbangan daya beli konsumen dan kemampuan menaikkan harga jual.', 'Kenaikan inflasi inti', 'Sales mix & daya beli', NULL, 'draft', 'line'),
('sd_draft_25_fin', '25', 'ID_AUTO_FINANCING_RATE', 'primary', 'negative', 'Bunga pembiayaan kendaraan yang tinggi mengurangi keterjangkauan cicilan dan menekan unit sales.', 'Kenaikan bunga pembiayaan kendaraan', 'Unit sales otomotif', NULL, 'draft', 'line'),
('sd_draft_25_trm', '25', 'ID_TOURIST_ARRIVALS', 'contextual', 'positive', 'Kedatangan wisatawan mendorong tingkat hunian hotel, restoran, dan rekreasi.', 'Kenaikan kedatangan wisatawan', 'Occupancy hotel & rekreasi', NULL, 'draft', 'bar'),
('sd_draft_25_ump', '25', 'ID_MINIMUM_WAGE_UMP', 'contextual', 'mixed', 'Kenaikan UMP menambah daya beli segmen mass-market tetapi menaikkan beban gaji gerai ritel.', 'Kenaikan upah minimum (UMP)', 'Biaya tenaga kerja vs daya beli', NULL, 'draft', 'step'),

-- 30 · Consumer Staples
('sd_draft_30_wht', '30', 'GLOBAL_WHEAT_USD', 'primary', 'negative', 'Kenaikan harga gandum impor meningkatkan biaya tepung dan menekan gross margin produsen makanan.', 'Kenaikan harga gandum', 'Gross margin', NULL, 'draft', 'line'),
('sd_draft_30_sgr', '30', 'GLOBAL_SUGAR_USD', 'primary', 'negative', 'Kenaikan harga gula global menaikkan COGS produsen makanan dan minuman kemasan.', 'Kenaikan harga gula', 'COGS makanan & minuman', NULL, 'draft', 'line'),
('sd_draft_30_crn', '30', 'GLOBAL_CORN_USD', 'primary', 'negative', 'Harga jagung (seri terpisah dari soybean meal) menentukan biaya utama pakan ternak unggas.', 'Kenaikan harga jagung', 'Feed margin', NULL, 'draft', 'line'),
('sd_draft_30_sbm', '30', 'SOYBEAN_MEAL_USD', 'primary', 'negative', 'Harga soybean meal impor menentukan komponen biaya protein pakan dan margin poultry.', 'Kenaikan harga soybean meal', 'Feed margin', NULL, 'draft', 'line'),
('sd_draft_30_mlk', '30', 'MILK_POWDER_GDT_USD', 'contextual', 'negative', 'Kenaikan harga susu bubuk global meningkatkan biaya input produsen produk susu.', 'Kenaikan harga susu bubuk', 'Gross margin dairy', NULL, 'draft', 'line'),
('sd_draft_30_cca', '30', 'COCOA_PRICE_USD', 'contextual', 'negative', 'Harga kakao global (seri terpisah dari kopi) memengaruhi biaya bahan baku produk cokelat.', 'Kenaikan harga kakao', 'Product margin', NULL, 'draft', 'line'),
('sd_draft_30_cfe', '30', 'COFFEE_PRICE_USD', 'contextual', 'negative', 'Harga kopi global (seri terpisah dari kakao) memengaruhi margin produsen minuman kopi.', 'Kenaikan harga kopi', 'Product margin', NULL, 'draft', 'line'),
('sd_draft_30_finf', '30', 'ID_FOOD_INFLATION', 'primary', 'mixed', 'Inflasi pangan tinggi dapat menekan volume pembelian rumah tangga berpendapatan rendah.', 'Kenaikan inflasi pangan', 'Volume penjualan', NULL, 'draft', 'line'),
('sd_draft_30_hhc', '30', 'ID_HOUSEHOLD_CONSUMPTION', 'secondary', 'positive', 'Konsumsi rumah tangga menopang pertumbuhan volume produk kebutuhan pokok.', 'Kenaikan konsumsi rumah tangga', 'Sales volume', NULL, 'draft', 'bar'),
('sd_draft_30_exc', '30', 'ID_TOBACCO_EXCISE_TARIFF', 'primary', 'negative', 'Kenaikan tarif cukai tembakau menekan keterjangkauan harga dan volume penjualan rokok.', 'Kenaikan tarif cukai tembakau', 'Harga & volume rokok', NULL, 'draft', 'step'),
('sd_draft_30_res', '30', 'RESIN_POLYMER_USD', 'secondary', 'negative', 'Kenaikan harga resin plastik meningkatkan biaya kemasan FMCG dan menekan margin.', 'Kenaikan harga resin kemasan', 'Margin kemasan', NULL, 'draft', 'line'),

-- 35 · Health Care
('sd_draft_35_bpjs', '35', 'ID_BPJS_TARIFF_INACBG', 'primary', 'positive', 'Penyesuaian naik tarif INA-CBG BPJS langsung meningkatkan revenue per patient rumah sakit.', 'Penyesuaian tarif layanan BPJS', 'Revenue per patient', NULL, 'draft', 'step'),
('sd_draft_35_jkn', '35', 'ID_JKN_MEMBERSHIP', 'secondary', 'positive', 'Perluasan kepesertaan JKN memperbesar akses layanan dan volume pasien.', 'Kenaikan kepesertaan JKN', 'Patient volume', NULL, 'draft', 'line'),
('sd_draft_35_minf', '35', 'ID_MEDICAL_INFLATION', 'primary', 'mixed', 'Inflasi medis memengaruhi keseimbangan kenaikan biaya operasional vs tarif layanan.', 'Kenaikan inflasi medis', 'Margin layanan', NULL, 'draft', 'line'),
('sd_draft_35_age', '35', 'ID_DEMOGRAPHIC_AGE_60PLUS', 'secondary', 'positive', 'Peningkatan proporsi penduduk usia lanjut menaikkan kebutuhan rawat inap dan layanan kronis.', 'Peningkatan penduduk usia lanjut', 'Admissions & volume', NULL, 'draft', 'bar'),
('sd_draft_35_api', '35', 'PHARMA_API_PRICE_IDX', 'contextual', 'negative', 'Kenaikan harga bahan baku farmasi impor (API) langsung menekan gross margin produsen obat.', 'Kenaikan harga bahan baku farmasi', 'Gross margin obat', NULL, 'draft', 'line'),
('sd_draft_35_bi', '35', 'BI_POLICY_RATE', 'contextual', 'negative', 'Suku bunga lebih tinggi menaikkan beban bunga ekspansi rumah sakit baru.', 'Kenaikan suku bunga', 'Finance cost ekspansi', NULL, 'draft', 'step'),

-- 40 · Financials
('sd_draft_40_indonia', '40', 'ID_INDONIA_RATE', 'primary', 'negative', 'Kenaikan IndONIA mencerminkan ketatnya pasar uang antarbank dan mendorong naik biaya dana jangka pendek.', 'Kenaikan IndONIA', 'Funding cost', NULL, 'draft', 'line'),
('sd_draft_40_dpk', '40', 'ID_DEPOSIT_DPK_GROWTH', 'primary', 'positive', 'Pertumbuhan DPK yang sehat menjaga ketersediaan likuiditas dan struktur pendanaan murah (CASA).', 'Kenaikan pertumbuhan DPK', 'Funding mix & LDR', NULL, 'draft', 'bar'),
('sd_draft_40_m2', '40', 'ID_MONEY_SUPPLY_M2', 'secondary', 'positive', 'Ekspansi likuiditas M2 mendukung kondisi pendanaan perbankan yang longgar.', 'Kenaikan pertumbuhan M2', 'Kondisi pendanaan', NULL, 'draft', 'line'),
('sd_draft_40_sbn', '40', 'ID_SBN_10Y_YIELD', 'primary', 'mixed', 'Kenaikan yield SBN menurunkan valuasi mark-to-market obligasi tetapi menaikkan yield reinvestasi.', 'Kenaikan Yield SBN 10 tahun', 'Valuasi obligasi & investment income', NULL, 'draft', 'line'),
('sd_draft_40_cpi', '40', 'ID_CPI_INFLATION', 'secondary', 'negative', 'Inflasi tinggi berpotensi menggerus daya bayar debitur ritel/UMKM dan menaikkan credit cost.', 'Kenaikan inflasi', 'Credit cost & kualitas aset', NULL, 'draft', 'line'),
('sd_draft_40_fx', '40', 'USD_IDR_RATE', 'secondary', 'mixed', 'Volatilitas kurs memengaruhi eksposur valas bank dan kapasitas bayar debitur berutang USD.', 'Pelemahan Rupiah (USD/IDR naik)', 'Eksposur valas & laba', NULL, 'draft', 'line'),
('sd_draft_40_idx', '40', 'IDX_EQUITY_TURNOVER', 'contextual', 'positive', 'Kenaikan volume transaksi saham mendorong fee income broker, bank kustodian, dan manajer investasi.', 'Kenaikan volume transaksi IDX', 'Fee income', NULL, 'draft', 'bar'),
('sd_draft_40_clm', '40', 'ID_INSURANCE_CLAIM_INFLATION', 'contextual', 'negative', 'Kenaikan inflasi klaim kesehatan/umum langsung meningkatkan loss ratio perusahaan asuransi.', 'Kenaikan inflasi klaim', 'Loss ratio', NULL, 'draft', 'line'),

-- 45 · Information Technology
('sd_draft_45_semi', '45', 'GLOBAL_SEMICONDUCTOR_SALES', 'primary', 'positive', 'Siklus ekspansi semikonduktor global menopang volume permintaan perangkat dan backlog rantai pasok TI.', 'Kenaikan penjualan semikonduktor', 'Volume & backlog', NULL, 'draft', 'line'),
('sd_draft_45_cld', '45', 'GLOBAL_CLOUD_SPENDING', 'primary', 'positive', 'Pertumbuhan belanja cloud mendorong recurring revenue penyedia layanan digital dan data center.', 'Kenaikan belanja cloud', 'Recurring revenue', NULL, 'draft', 'bar'),
('sd_draft_45_cpx', '45', 'ID_CORPORATE_CAPEX_IDX', 'secondary', 'positive', 'Belanja modal perusahaan menaikkan pengadaan sistem ERP, jaringan, dan order intake TI.', 'Kenaikan CAPEX perusahaan', 'Order intake', NULL, 'draft', 'bar'),
('sd_draft_45_cmp', '45', 'TECH_COMPONENT_PRICE_IDX', 'secondary', 'negative', 'Kenaikan harga komponen perangkat keras menaikkan COGS distributor dan integrator sistem.', 'Kenaikan harga komponen', 'COGS perangkat', NULL, 'draft', 'line'),
('sd_draft_45_pwr', '45', 'ID_ELECTRICITY_TARIFF_PPA', 'contextual', 'negative', 'Kenaikan tarif listrik menaikkan biaya operasional pusat data (data center).', 'Kenaikan tarif listrik', 'Operating margin data center', NULL, 'draft', 'step'),
('sd_draft_45_bi', '45', 'BI_POLICY_RATE', 'secondary', 'negative', 'Kenaikan suku bunga menaikkan biaya modal (WACC) dan menekan valuasi saham pertumbuhan teknologi.', 'Kenaikan suku bunga', 'Discount rate & valuasi', NULL, 'draft', 'step'),

-- 50 · Communication Services
('sd_draft_50_net', '50', 'ID_INTERNET_PENETRATION', 'primary', 'positive', 'Perluasan penetrasi internet dan fixed broadband memperbesar basis pelanggan jangka panjang.', 'Kenaikan penetrasi internet', 'Jumlah pelanggan', NULL, 'draft', 'line'),
('sd_draft_50_ads', '50', 'ID_AD_SPENDING_GROWTH', 'primary', 'positive', 'Pertumbuhan belanja iklan nasional mendorong pendapatan media penyiaran dan platform digital.', 'Kenaikan belanja iklan', 'Media revenue', NULL, 'draft', 'bar'),
('sd_draft_50_hhc', '50', 'ID_HOUSEHOLD_CONSUMPTION', 'secondary', 'positive', 'Daya beli rumah tangga menopang anggaran komunikasi dan stabilitas ARPU seluler.', 'Kenaikan konsumsi rumah tangga', 'ARPU', NULL, 'draft', 'bar'),
('sd_draft_50_frq', '50', 'ID_SPECTRUM_FREQUENCY_FEE', 'primary', 'negative', 'Kenaikan tarif BHP frekuensi spektrum langsung menambah beban operasional operator telko.', 'Kenaikan tarif frekuensi', 'Operating expense', NULL, 'draft', 'step'),
('sd_draft_50_fx', '50', 'USD_IDR_RATE', 'secondary', 'negative', 'Pelemahan rupiah menaikkan biaya perangkat jaringan BTS/fiber impor dalam CAPEX.', 'Pelemahan Rupiah (USD/IDR naik)', 'CAPEX perangkat jaringan', NULL, 'draft', 'line'),
('sd_draft_50_pwr', '50', 'ID_ELECTRICITY_TARIFF_PPA', 'contextual', 'negative', 'Kenaikan tarif listrik menaikkan biaya operasional menara dan jaringan BTS.', 'Kenaikan tarif listrik', 'EBITDA margin', NULL, 'draft', 'step'),

-- 55 · Utilities
('sd_draft_55_dem', '55', 'ID_ELECTRICITY_DEMAND_GWH', 'primary', 'positive', 'Pertumbuhan permintaan listrik nasional meningkatkan volume energi terjual (MWh sold).', 'Kenaikan permintaan listrik', 'MWh sold & revenue', NULL, 'draft', 'line'),
('sd_draft_55_coal', '55', 'NEWCASTLE_COAL_USD', 'primary', 'negative', 'Harga batu bara menjadi komponen biaya bahan bakar pembangkit termal (di luar skema pass-through).', 'Kenaikan harga batu bara', 'Generation cost', NULL, 'draft', 'line'),
('sd_draft_55_gas', '55', 'REGIONAL_GAS_JKM_USD', 'primary', 'negative', 'Harga gas/LNG menentukan biaya bahan bakar pembangkit gas dan margin distribusi gas.', 'Kenaikan harga gas / LNG', 'Biaya bahan bakar & margin', NULL, 'draft', 'line'),
('sd_draft_55_rain', '55', 'ID_RAINFALL_HYDRO_INDEX', 'contextual', 'positive', 'Ketersediaan curah hujan memadai meningkatkan debit air dan output pembangkit hidro (PLTA).', 'Peningkatan curah hujan', 'Output hidro', NULL, 'draft', 'line'),
('sd_draft_55_sol', '55', 'ID_SOLAR_IRRADIANCE_IDX', 'contextual', 'positive', 'Radiasi surya optimal menaikkan kapasitas faktor dan output pembangkit PLTS (terpisah dari angin).', 'Peningkatan radiasi surya', 'Generation output PLTS', NULL, 'draft', 'line'),
('sd_draft_55_wnd', '55', 'ID_WIND_SPEED_IDX', 'contextual', 'positive', 'Kecepatan angin memadai menaikkan generation output pembangkit bayu (PLTB).', 'Peningkatan kecepatan angin', 'Generation output PLTB', NULL, 'draft', 'line'),
('sd_draft_55_fx', '55', 'USD_IDR_RATE', 'secondary', 'negative', 'Pelemahan rupiah meningkatkan beban peralatan impor dan utang valas proyek pembangkit.', 'Pelemahan Rupiah (USD/IDR naik)', 'Biaya peralatan & utang valas', NULL, 'draft', 'line'),
('sd_draft_55_bi', '55', 'BI_POLICY_RATE', 'secondary', 'negative', 'Kenaikan suku bunga menaikkan biaya pendanaan proyek pembangkit padat modal.', 'Kenaikan suku bunga', 'Finance cost proyek', NULL, 'draft', 'step'),
('sd_draft_55_ren', '55', 'ID_RENEWABLE_ENERGY_POLICY', 'contextual', 'positive', 'Insentif dan kuota RUPTL energi terbarukan mempercepat project pipeline pembangkit hijau.', 'Insentif energi terbarukan', 'Project pipeline', NULL, 'draft', 'event'),
('sd_draft_55_crb', '55', 'ID_CARBON_PRICE_IDR', 'contextual', 'negative', 'Penerapan harga/pajak karbon menambah biaya operasional pembangkit berbasis fosil.', 'Kenaikan harga karbon', 'Operating cost emisi', NULL, 'draft', 'line'),

-- 60 · Real Estate
('sd_draft_60_kpr', '60', 'ID_KPR_MORTGAGE_GROWTH', 'primary', 'positive', 'Ekspansi pembiayaan KPR perbankan mendorong realisasi presales properti residensial.', 'Kenaikan pertumbuhan KPR', 'Presales', NULL, 'draft', 'bar'),
('sd_draft_60_hhc', '60', 'ID_HOUSEHOLD_CONSUMPTION', 'secondary', 'positive', 'Peningkatan daya beli dan pendapatan rumah tangga mendukung penjualan properti residensial.', 'Kenaikan pendapatan rumah tangga', 'Residential sales', NULL, 'draft', 'bar'),
('sd_draft_60_ihpr', '60', 'ID_RESIDENTIAL_PROPERTY_PRICE_IDX', 'primary', 'positive', 'Kenaikan indeks harga properti mencerminkan perbaikan ASP dan permintaan pasar.', 'Kenaikan indeks harga properti', 'ASP properti', NULL, 'draft', 'line'),
('sd_draft_60_ikk', '60', 'ID_CONSTRUCTION_COST_IDX', 'primary', 'negative', 'Kenaikan indeks biaya konstruksi menggerus gross margin proyek pengembangan properti.', 'Kenaikan indeks biaya konstruksi', 'Gross margin', NULL, 'draft', 'line'),
('sd_draft_60_cem', '60', 'ID_CEMENT_PRICE_IDX', 'secondary', 'negative', 'Kenaikan harga semen (seri terpisah dari baja) menaikkan biaya material konstruksi proyek.', 'Kenaikan harga semen', 'Project cost', NULL, 'draft', 'line'),
('sd_draft_60_stl', '60', 'GLOBAL_STEEL_HRC_USD', 'secondary', 'negative', 'Kenaikan harga baja (seri terpisah dari semen) meningkatkan biaya struktur pembangunan proyek.', 'Kenaikan harga baja', 'Project cost', NULL, 'draft', 'line'),
('sd_draft_60_inc', '60', 'ID_PROPERTY_TAX_INCENTIVE', 'contextual', 'positive', 'Insentif PPN DTP dan relaksasi LTV mempercepat konversi pembelian rumah baru.', 'Pemberian insentif perumahan', 'Penjualan / presales', NULL, 'draft', 'event'),
('sd_draft_60_vac', '60', 'JKT_OFFICE_VACANCY_RATE', 'contextual', 'negative', 'Tingkat kekosongan kantor yang tinggi menekan okupansi dan tarif sewa properti komersial.', 'Kenaikan kekosongan kantor', 'Occupancy & rental yield', NULL, 'draft', 'line'),
('sd_draft_60_cap', '60', 'ID_PROPERTY_CAP_RATE', 'contextual', 'negative', 'Kenaikan capitalization rate menurunkan valuasi aset properti investasi dan REIT.', 'Kenaikan capitalization rate', 'Valuasi properti', NULL, 'draft', 'line'),
('sd_draft_60_trm', '60', 'ID_TOURIST_ARRIVALS', 'contextual', 'positive', 'Kedatangan wisatawan meningkatkan tingkat hunian dan RevPAR aset perhotelan pengembang.', 'Kenaikan kedatangan wisatawan', 'RevPAR hotel', NULL, 'draft', 'bar');
