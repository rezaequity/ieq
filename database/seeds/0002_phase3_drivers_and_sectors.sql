-- Indonesia Equity Intelligence — Phase 3 Seed
-- Sector Definitions (11 GICS Sectors), 5-Layer Driver Framework,
-- Sector/Industry Driver Links, Transmission Graph, Structural Risks/Catalysts, and System Peer Groups.
-- Zero fabricated time-series numbers or synthetic financial values.

-- ============================================================================
-- 0. ENSURE ADDITIONAL RATIO METRICS EXIST IN METRIC_DICTIONARY
-- ============================================================================

INSERT INTO metric_dictionary(metric_code, metric_name, category, default_unit, value_format, is_higher_better, description) VALUES
  ('GROSS_MARGIN', 'Gross Margin', 'ratio', '%', 'percent', 1, 'Gross Profit / Revenue'),
  ('BANK_LOAN_GROWTH', 'Bank Loan Growth (YoY)', 'banking_kpi', '%', 'percent', 1, 'YoY gross loan book growth')
ON CONFLICT(metric_code) DO UPDATE SET
  metric_name=excluded.metric_name,
  description=excluded.description;

-- ============================================================================
-- 1. SECTOR DEFINITIONS & INDONESIAN MARKET STRUCTURE (11 GICS SECTORS)
-- ============================================================================

UPDATE gics_sectors SET
  definition = 'Companies engaged in the exploration, production, refining, marketing, storage, transportation, and equipment/services for oil, gas, coal, and consumable fuels.',
  idx_market_notes = 'Dominated on IDX by thermal coal miners (Kalimantan/Sumatra basins), upstream O&G producers, gas transmission infrastructure, and oilfield service contractors. USD revenue exposure with IDR cost components makes FX and DMO/RKAB regulation primary earnings drivers.'
WHERE code = '10';

UPDATE gics_sectors SET
  definition = 'Companies manufacturing chemicals, construction materials, containers and packaging, paper and forest products, and engaged in metals and mineral mining/processing.',
  idx_market_notes = 'Includes Indonesian nickel, gold, copper, tin, and bauxite miners/smelters shaped by domestic downstreaming (hilirisasi) policy, alongside national cement producers, integrated pulp & paper groups, steel, and industrial gases.'
WHERE code = '15';

UPDATE gics_sectors SET
  definition = 'Manufacturers and distributors of capital goods, commercial and professional service providers, and transportation/infrastructure operators.',
  idx_market_notes = 'Spanning IDX mining engineering & contract-mining specialists (distinct from commodity owners), heavy equipment distributors, toll-road concessions, airlines, airport services, and logistics operators tied to domestic capex cycles.'
WHERE code = '20';

UPDATE gics_sectors SET
  definition = 'Businesses sensitive to economic cycles including automotive, consumer durables, apparel, hospitality, restaurants, leisure, and discretionary specialty retail.',
  idx_market_notes = 'Anchored by modern multi-brand lifestyle, home-improvement, electronics, and quick-service restaurant chains catering to Indonesia''s urban middle class, where SSSG, store productivity, and lease-adjusted leverage drive margins.'
WHERE code = '25';

UPDATE gics_sectors SET
  definition = 'Producers and distributors of essential everyday goods including packaged foods, beverages, agricultural commodities, tobacco, household, and personal care products.',
  idx_market_notes = 'Defensive IDX heavyweight spanning branded FMCG/packaged foods, integrated poultry/feed, crude palm oil (CPO) plantations, and excise-sensitive tobacco manufacturers with deep modern and general trade distribution.'
WHERE code = '30';

UPDATE gics_sectors SET
  definition = 'Healthcare providers, hospital facilities, healthcare equipment/supplies, pharmaceuticals, biotechnology, and life sciences companies.',
  idx_market_notes = 'Driven by structural under-penetration of hospital beds per capita, private-pay vs. BPJS Kesehatan reimbursement mix, inpatient ARPOB expansion, and domestic pharmaceutical/OTC formulation reach.'
WHERE code = '35';

UPDATE gics_sectors SET
  definition = 'Commercial and regional banks, consumer finance/multifinance lenders, capital markets, insurance, and multi-sector financial holdings.',
  idx_market_notes = 'Largest weight in the Jakarta Composite Index (IHSG), led by Big-4 diversified commercial banks (KBMI 4) with high-CASA funding franchises and consumer multifinance lenders. Must be evaluated on ROE, P/B, NIM, CASA, CoF, CoC, NPL, LDR, and CAR—never EV/EBITDA.'
WHERE code = '40';

UPDATE gics_sectors SET
  definition = 'Software and IT services providers, technology hardware/equipment manufacturers, IT distributors, and semiconductor companies.',
  idx_market_notes = 'Relatively nascent on IDX compared to regional peers; represented in initial build by enterprise IT hardware/software distributors and digital integration providers sensitive to corporate IT capex and USD import costs.'
WHERE code = '45';

UPDATE gics_sectors SET
  definition = 'Integrated and wireless telecommunication carriers, broadcasting/media companies, entertainment, and interactive digital media platforms.',
  idx_market_notes = 'Consolidated 3-player mobile telecom market competing on mobile data ARPU, fixed-broadband (FTTH) convergence, tower/network capex discipline, alongside FTA/digital media broadcasters exposed to FMCG ad-spend cycles.'
WHERE code = '50';

UPDATE gics_sectors SET
  definition = 'Electric, gas, multi-utility, water utilities, and independent power & renewable electricity producers.',
  idx_market_notes = 'On IDX, led by geothermal and renewable independent power producers (IPPs) operating under long-term Power Purchase Agreements (PPAs) with PLN, where installed MW, capacity factor, and tariff escalation govern cash flows.'
WHERE code = '55';

UPDATE gics_sectors SET
  definition = 'Real estate developers, income-producing real estate operating companies, real estate services, and Equity REITs.',
  idx_market_notes = 'Comprises integrated Greater Jakarta/Surabaya township developers (presales & landbank RNAV-driven), mixed-use mall/hotel operators with recurring rental income, and modern logistics warehouse operators.'
WHERE code = '60';

-- ============================================================================
-- 2. FIVE-LAYER DRIVER DEFINITIONS (35 DRIVERS ACROSS LAYERS 1-4)
-- ============================================================================

INSERT INTO driver_definitions(driver_code, driver_name, layer, category, unit, frequency, description, source_id) VALUES
  -- Layer 1: Macroeconomic & Global Commodity Benchmarks
  ('BI_POLICY_RATE', 'Bank Indonesia Policy Rate (BI-Rate)', 1, 'Monetary Policy', '%', 'monthly', 'Benchmark central bank policy rate governing rupiah liquidity, banking funding costs, and mortgage rates.', 'S001'),
  ('ID_CPI_INFLATION', 'Indonesia Headline CPI Inflation (YoY)', 1, 'Macro', '%', 'monthly', 'Consumer price inflation affecting household purchasing power, real wages, and monetary policy.', 'S001'),
  ('USD_IDR_RATE', 'USD/IDR Spot Exchange Rate', 1, 'FX', 'IDR/USD', 'daily', 'Rupiah exchange rate affecting USD-reporting miners, imported raw materials, and USD debt service.', 'S001'),
  ('ID_GDP_GROWTH', 'Indonesia Real GDP Growth (YoY)', 1, 'Macro', '%', 'quarterly', 'Broad domestic economic expansion supporting credit demand, retail consumption, and electricity demand.', 'S001'),
  ('NEWCASTLE_COAL_USD', 'Newcastle Thermal Coal Benchmark', 1, 'Commodity', 'USD/tonne', 'weekly', 'Primary seaborne thermal coal benchmark (6,000 kcal NAR) guiding Indonesian export coal pricing and ICI spreads.', 'S003'),
  ('BRENT_CRUDE_USD', 'ICE Brent Crude Oil Price', 1, 'Commodity', 'USD/bbl', 'daily', 'Global oil benchmark driving upstream O&G realizations, fuel/diesel mining costs, and petrochemical feedstocks.', 'S003'),
  ('LME_NICKEL_USD', 'LME Nickel Price', 1, 'Commodity', 'USD/tonne', 'daily', 'Global nickel benchmark guiding NPI, matte, and MHP realized pricing for Indonesian nickel miners/smelters.', 'S003'),
  ('LME_COPPER_USD', 'LME Copper Price', 1, 'Commodity', 'USD/tonne', 'daily', 'Global copper benchmark affecting integrated copper/gold miners and electrification demand.', 'S003'),
  ('LBMA_GOLD_USD', 'LBMA Gold Price', 1, 'Commodity', 'USD/oz', 'daily', 'Global gold benchmark driving realized selling prices for Indonesian gold miners and diversified metal producers.', 'S003'),
  ('CPO_BENCHMARK_MYR', 'CPO Benchmark Price (Bursa Malaysia / Dumai)', 1, 'Commodity', 'USD/tonne', 'weekly', 'Crude palm oil reference price driving plantation realizations and downstream FMCG edible oil input costs.', 'S003'),

  -- Layer 2: Sector Dynamics & Regulation
  ('ID_COAL_DMO_RKAB', 'Indonesia Coal DMO & RKAB Production Quotas', 2, 'Regulation', 'Mt / %', 'annual', 'Ministry of Energy (ESDM) domestic market obligation price cap ($70/t PLN) and annual RKAB volume approvals.', 'S001'),
  ('ID_MINERAL_DOWNSTREAM_POLICY', 'Mineral Downstreaming & Royalty Policy', 2, 'Regulation', 'index', 'event', 'Export restrictions, smelter investment incentives, and progressive mineral royalty regimes.', 'S001'),
  ('ID_BANK_CREDIT_GROWTH', 'Indonesia Banking Industry Loan Growth (YoY)', 2, 'Credit Cycle', '%', 'monthly', 'OJK/BI system-wide banking credit expansion across corporate, SME, micro, and consumer segments.', 'S001'),
  ('ID_HOUSEHOLD_CONSUMPTION', 'Indonesia Household Consumption & Consumer Confidence', 2, 'Consumer', 'index', 'monthly', 'BI Consumer Confidence Index and BPS household consumption driving discretionary and staple retail demand.', 'S001'),
  ('ID_INFRASTRUCTURE_SPENDING', 'Government & SOE Infrastructure Capex Budget', 2, 'Fiscal', 'IDR tn', 'annual', 'Public infrastructure, toll-road, and mining capex driving construction, heavy equipment, and cement demand.', 'S001'),
  ('ID_HEALTHCARE_BPJS_SPEND', 'National Health Insurance (BPJS) & Private Healthcare Spend', 2, 'Healthcare', '%', 'annual', 'JKN/BPJS reimbursement tariffs, coverage utilization, and private insurance penetration.', 'S001'),
  ('ID_DIGITAL_TRAFFIC_GROWTH', 'Indonesia Mobile & Fixed Broadband Data Traffic', 2, 'Telecom', 'PB / YoY%', 'quarterly', 'Structural growth in mobile data consumption per user and FTTH household broadband penetration.', 'S001'),
  ('ID_ELECTRICITY_TARIFF_PPA', 'PLN Electricity Demand & Renewable PPA Tariffs', 2, 'Utilities', 'USDc/kWh', 'annual', 'PLN grid demand growth and long-term geothermal/renewable PPA pricing structures.', 'S001'),
  ('ID_MORTGAGE_RATE_AFFORDABILITY', 'Indonesia Mortgage Rates (KPR) & VAT Incentives', 2, 'Property', '%', 'monthly', 'Bank KPR mortgage rates and government PPN DTP property tax incentives driving residential presales.', 'S001'),
  ('ID_ENTERPRISE_IT_SPEND', 'Indonesia Enterprise Digital & IT Spending', 2, 'Technology', '%', 'annual', 'Corporate cloud, cybersecurity, and hardware refresh cycles driving IT distribution and solutions revenue.', 'S001'),

  -- Layer 3: Industry Economics
  ('COAL_STRIPPING_LOGISTICS', 'Coal Stripping Ratio & Hauling/Barge Availability', 3, 'Industry Ops', 'x / BCM', 'quarterly', 'Overburden removal ratio, rainfall disruption, and hauling/port congestion determining cash cost per tonne.', 'S003'),
  ('SMELTER_UTILIZATION_SPREAD', 'Smelter Capacity Utilization & Processing Margin', 3, 'Industry Ops', '%', 'quarterly', 'Smelter ramp-up rates, power cost per tonne, and ore-to-metal conversion spreads.', 'S003'),
  ('CEMENT_CAPACITY_UTILIZATION', 'Domestic Cement Utilization & Oversupply Spread', 3, 'Industry Ops', '%', 'monthly', 'Industry clinker/cement utilization rate and regional price discipline vs. energy/coal input costs.', 'S003'),
  ('BANK_INDUSTRY_COF_LDR', 'Banking System Funding Liquidity (LDR & Deposit Competition)', 3, 'Banking', '%', 'monthly', 'Third-party deposit growth vs. loan demand shaping time-deposit repricing and system Cost of Funds.', 'S001'),
  ('TELECOM_PRICING_RATIONALITY', 'Mobile Data Yield (IDR/GB) & Competitive Rationality', 3, 'Telecom', 'IDR/GB', 'quarterly', 'Post-consolidation pricing discipline across starter packs and renewal packages.', 'S003'),
  ('RETAIL_MODERN_TRADE_FOOTFALL', 'Modern Retail Mall Traffic & Store Rollout Economics', 3, 'Retail', '%', 'quarterly', 'Urban mall footfall, rental cost inflation, and omnichannel conversion across discretionary retail.', 'S003'),
  ('PROPERTY_PRESALES_MOMENTUM', 'Developer Marketing Sales (Presales) & Landbank Velocity', 3, 'Property', 'IDR bn', 'quarterly', 'Quarterly marketing sales trajectory and residential vs. recurring mall/warehouse income balance.', 'S003'),
  ('HOSPITAL_BED_UTILIZATION', 'Hospital Bed Occupancy Rate (BOR) & Case-Mix Intensity', 3, 'Healthcare', '%', 'quarterly', 'Inpatient occupancy, specialist doctor recruitment, and high-acuity procedure share.', 'S003'),

  -- Layer 4: Company Operating Drivers
  ('OP_COAL_REALIZED_ASP', 'Company Coal Realized ASP', 4, 'Company KPI', 'USD/tonne', 'quarterly', 'Company-specific average selling price reflecting calorific value (GAR), export/DMO mix, and contract lags.', 'S008'),
  ('OP_COAL_CASH_COST', 'Company Coal Cash Cost (ex-Royalty)', 4, 'Company KPI', 'USD/tonne', 'quarterly', 'Unit mining cost driven by stripping ratio, hauling distance, and diesel fuel prices.', 'S008'),
  ('OP_METAL_AISC', 'Company All-In Sustaining Cost (AISC)', 4, 'Company KPI', 'USD/unit', 'quarterly', 'All-in sustaining production cost per ounce of gold or tonne of nickel/copper.', 'S008'),
  ('OP_BANK_NIM', 'Bank Net Interest Margin (NIM)', 4, 'Company KPI', '%', 'quarterly', 'Net interest income divided by average earning assets; reflects loan yield minus funding cost.', 'S008'),
  ('OP_BANK_CASA_COF', 'Bank CASA Ratio & Cost of Funds (CoF)', 4, 'Company KPI', '%', 'quarterly', 'Low-cost transactional deposit franchise share governing funding cost resilience across rate cycles.', 'S008'),
  ('OP_TELECOM_ARPU', 'Telecom Blended ARPU', 4, 'Company KPI', 'IDR/month', 'quarterly', 'Average monthly revenue per mobile or fixed-broadband subscriber.', 'S008'),
  ('OP_RETAIL_SSSG', 'Retail Same-Store Sales Growth (SSSG)', 4, 'Company KPI', '%', 'quarterly', 'Organic YoY sales growth from mature stores open >12 months.', 'S008')
ON CONFLICT(driver_code) DO UPDATE SET
  driver_name=excluded.driver_name,
  layer=excluded.layer,
  category=excluded.category,
  unit=excluded.unit,
  frequency=excluded.frequency,
  description=excluded.description;

-- ============================================================================
-- 3. SECTOR-DRIVER LINKS (ALL 11 GICS SECTORS — STRICTLY RELEVANT MAPPINGS)
-- ============================================================================

INSERT INTO sector_drivers(id, sector_code, driver_code, importance, impact_direction, analytical_note) VALUES
  ('sd_10_coal', '10', 'NEWCASTLE_COAL_USD', 'primary', 'positive', 'Direct revenue and margin driver for Indonesian thermal coal exporters.'),
  ('sd_10_brent', '10', 'BRENT_CRUDE_USD', 'primary', 'mixed', 'Positive for upstream O&G producers (MEDC, ENRG); raises diesel hauling costs for coal miners.'),
  ('sd_10_dmo', '10', 'ID_COAL_DMO_RKAB', 'primary', 'mixed', 'RKAB caps supply while DMO caps domestic PLN sales price at $70/t.'),
  ('sd_10_fx', '10', 'USD_IDR_RATE', 'secondary', 'positive', 'Stronger USD increases IDR-translated earnings for USD-denominated energy exporters.'),

  ('sd_15_nickel', '15', 'LME_NICKEL_USD', 'primary', 'positive', 'Drives realized selling prices for nickel miners and integrated processors (INCO, ANTM, MDKA).'),
  ('sd_15_gold', '15', 'LBMA_GOLD_USD', 'primary', 'positive', 'Core revenue driver for Indonesian gold producers (BRMS, ANTM, MDKA).'),
  ('sd_15_copper', '15', 'LME_COPPER_USD', 'primary', 'positive', 'Drives copper project economics and diversified metals margins.'),
  ('sd_15_down', '15', 'ID_MINERAL_DOWNSTREAM_POLICY', 'primary', 'mixed', 'Mandates domestic smelting capex while reshaping export economics and royalty burdens.'),
  ('sd_15_cement', '15', 'CEMENT_CAPACITY_UTILIZATION', 'secondary', 'positive', 'Determines pricing power and operating leverage for SMGR and INTP.'),

  ('sd_20_infra', '20', 'ID_INFRASTRUCTURE_SPENDING', 'primary', 'positive', 'Drives toll-road concessions, engineering orderbooks, and heavy equipment demand.'),
  ('sd_20_coal', '20', 'NEWCASTLE_COAL_USD', 'secondary', 'positive', 'Sustained coal prices support mine-owner stripping volumes for contract miners (PTRO, DEWA, DOID) and HEXA.'),
  ('sd_20_brent', '20', 'BRENT_CRUDE_USD', 'secondary', 'negative', 'Higher jet fuel and diesel costs compress airline (GIAA) and logistics margins unless passed through.'),

  ('sd_25_cons', '25', 'ID_HOUSEHOLD_CONSUMPTION', 'primary', 'positive', 'Core demand engine for specialty retail (ACES, MAPI, MAPA, ERAA), restaurants (FAST), and hotels (JIHD).'),
  ('sd_25_cpi', '25', 'ID_CPI_INFLATION', 'primary', 'negative', 'Elevated food/energy inflation squeezes middle-income discretionary wallets.'),
  ('sd_25_fx', '25', 'USD_IDR_RATE', 'secondary', 'negative', 'IDR depreciation raises landed cost of imported branded apparel, electronics, and lifestyle goods.'),

  ('sd_30_cons', '30', 'ID_HOUSEHOLD_CONSUMPTION', 'primary', 'positive', 'Sustains baseline volume growth for packaged foods (ICBP, INDF, MYOR, ROTI) and poultry (CPIN).'),
  ('sd_30_cpo', '30', 'CPO_BENCHMARK_MYR', 'primary', 'mixed', 'Positive for upstream plantations (AALI); increases raw-material input costs for packaged food producers.'),
  ('sd_30_cpi', '30', 'ID_CPI_INFLATION', 'secondary', 'mixed', 'Pricing power allows tier-1 FMCG brands to pass through input inflation, though volume elasticity rises.'),

  ('sd_35_bpjs', '35', 'ID_HEALTHCARE_BPJS_SPEND', 'primary', 'mixed', 'Drives patient volume growth across hospitals (MIKA, SILO) and generics (KAEF), while pricing depends on INA-CBG tariffs.'),
  ('sd_35_bor', '35', 'HOSPITAL_BED_UTILIZATION', 'primary', 'positive', 'Higher occupancy and high-acuity case mix expand hospital EBITDA margins.'),
  ('sd_35_fx', '35', 'USD_IDR_RATE', 'secondary', 'negative', 'Pharmaceutical active ingredients (API) are heavily imported in USD/CNY.'),

  ('sd_40_bi', '40', 'BI_POLICY_RATE', 'primary', 'mixed', 'Higher policy rates lift funding costs (CoF) first for low-CASA banks while benefitting high-CASA deposit franchises over time.'),
  ('sd_40_cred', '40', 'ID_BANK_CREDIT_GROWTH', 'primary', 'positive', 'Drives earning-asset expansion for diversified banks (BBCA, BBRI, BMRI, BBNI, BBTN) and multifinance (BFIN, ADMF).'),
  ('sd_40_ldr', '40', 'BANK_INDUSTRY_COF_LDR', 'primary', 'negative', 'Tighter system liquidity intensifies deposit competition and compresses NIM.'),
  ('sd_40_gdp', '40', 'ID_GDP_GROWTH', 'secondary', 'positive', 'Supports borrower repayment capacity, lowering NPL formation and Cost of Credit.'),

  ('sd_45_it', '45', 'ID_ENTERPRISE_IT_SPEND', 'primary', 'positive', 'Primary revenue catalyst for enterprise IT hardware/software distributors (MTDL).'),
  ('sd_45_fx', '45', 'USD_IDR_RATE', 'secondary', 'negative', 'Imported IT hardware pricing and working-capital cycles are sensitive to USD/IDR volatility.'),

  ('sd_50_data', '50', 'ID_DIGITAL_TRAFFIC_GROWTH', 'primary', 'positive', 'Structural growth in mobile data and home broadband underpins TLKM, EXCL, and ISAT revenues.'),
  ('sd_50_price', '50', 'TELECOM_PRICING_RATIONALITY', 'primary', 'positive', 'Industry pricing discipline translates data volume growth into ARPU and ROIC expansion.'),
  ('sd_50_cons', '50', 'ID_HOUSEHOLD_CONSUMPTION', 'secondary', 'positive', 'FMCG ad-spend cycles drive FTA/digital broadcasting revenues (SCMA).'),

  ('sd_55_ppa', '55', 'ID_ELECTRICITY_TARIFF_PPA', 'primary', 'positive', 'Long-term PLN geothermal PPAs with CPI/USD escalation provide predictable cash flows (PGEO, BREN).'),
  ('sd_55_gdp', '55', 'ID_GDP_GROWTH', 'secondary', 'positive', 'Industrial and commercial electricity demand supports new renewable capacity tenders.'),

  ('sd_60_kpr', '60', 'ID_MORTGAGE_RATE_AFFORDABILITY', 'primary', 'negative', 'Lower KPR mortgage rates and VAT incentives accelerate residential presales for BSDE, CTRA, PWON, SMRA.'),
  ('sd_60_bi', '60', 'BI_POLICY_RATE', 'primary', 'negative', 'Rate cuts directly lower buyer mortgage burden and developer financing costs.'),
  ('sd_60_pre', '60', 'PROPERTY_PRESALES_MOMENTUM', 'primary', 'positive', 'Leading indicator for revenue recognition 18–24 months ahead and RNAV discount compression.')
ON CONFLICT(sector_code, driver_code) DO UPDATE SET
  importance=excluded.importance,
  impact_direction=excluded.impact_direction,
  analytical_note=excluded.analytical_note;

-- ============================================================================
-- 4. SUB-INDUSTRY DRIVER LINKS (KEY REPRESENTED IDX SUB-INDUSTRIES)
-- ============================================================================

INSERT INTO industry_drivers(id, sub_industry_code, driver_code, importance, impact_direction, kpi_link_metric_code, analytical_note) VALUES
  ('id_coal_1', '10102050', 'NEWCASTLE_COAL_USD', 'primary', 'positive', 'REVENUE', 'Export coal realizations track Newcastle/ICI benchmarks with ~1 quarter lag.'),
  ('id_coal_2', '10102050', 'COAL_STRIPPING_LOGISTICS', 'primary', 'negative', 'EBITDA_MARGIN', 'Higher stripping ratios and wet weather inflate cash cost per tonne.'),
  ('id_coal_3', '10102050', 'OP_COAL_REALIZED_ASP', 'primary', 'positive', 'EBITDA', 'Directly determines gross profit per tonne above cash cost + royalty.'),
  ('id_coal_4', '10102050', 'OP_COAL_CASH_COST', 'primary', 'negative', 'EBITDA_MARGIN', 'First-quartile cost position protects FCF through cyclical troughs.'),

  ('id_metals_1', '15104020', 'LME_NICKEL_USD', 'primary', 'positive', 'REVENUE', 'Primary earnings lever for nickel miners and integrated smelter groups.'),
  ('id_metals_2', '15104020', 'SMELTER_UTILIZATION_SPREAD', 'primary', 'positive', 'EBITDA_MARGIN', 'Downstream ramp-up and power efficiency determine processing margins.'),
  ('id_gold_1', '15104030', 'LBMA_GOLD_USD', 'primary', 'positive', 'REVENUE', 'Spot gold price flows directly to revenue and operating leverage.'),
  ('id_gold_2', '15104030', 'OP_METAL_AISC', 'primary', 'negative', 'EBITDA_MARGIN', 'Lower AISC expands unit margin and mine-life NAV.'),
  ('id_cem_1', '15102010', 'CEMENT_CAPACITY_UTILIZATION', 'primary', 'positive', 'EBITDA_MARGIN', 'Utilization recovery improves fixed-cost absorption and bag/bulk pricing.'),

  ('id_bank_1', '40101010', 'BI_POLICY_RATE', 'primary', 'mixed', 'BANK_COF', 'Policy rate shifts reprice time deposits faster than fixed-rate loans.'),
  ('id_bank_2', '40101010', 'OP_BANK_CASA_COF', 'primary', 'positive', 'BANK_CASA', 'High CASA ratio anchors structurally low Cost of Funds and superior ROE.'),
  ('id_bank_3', '40101010', 'OP_BANK_NIM', 'primary', 'positive', 'BANK_NIM', 'Primary top-line profitability spread for Indonesian diversified banks.'),
  ('id_bank_4', '40101010', 'ID_BANK_CREDIT_GROWTH', 'primary', 'positive', 'ROE', 'Healthy loan growth compounds book value when asset quality (NPL/CoC) holds.'),
  ('id_mfin_1', '40202010', 'BI_POLICY_RATE', 'primary', 'negative', 'BANK_COF', 'Wholesale-funded multifinance companies face direct CoF pressure when rates rise.'),

  ('id_telco_1', '50101020', 'OP_TELECOM_ARPU', 'primary', 'positive', 'REVENUE', 'Blended mobile + FTTH ARPU expansion drives operating leverage.'),
  ('id_telco_2', '50102010', 'TELECOM_PRICING_RATIONALITY', 'primary', 'positive', 'EBITDA_MARGIN', 'Stable data yields expand EBITDA margin and free cash flow conversion.'),
  ('id_telco_3', '50102010', 'OP_TELECOM_ARPU', 'primary', 'positive', 'ROIC', 'ARPU growth over disciplined network capex lifts ROIC above WACC.'),

  ('id_ret_1', '25504030', 'OP_RETAIL_SSSG', 'primary', 'positive', 'REV_GROWTH', 'Mature-store organic growth drives fixed-rent operating leverage.'),
  ('id_ret_2', '25504040', 'RETAIL_MODERN_TRADE_FOOTFALL', 'primary', 'positive', 'GROSS_MARGIN', 'Full-price sell-through and inventory turns sustain specialty retail margins.'),

  ('id_prop_1', '60201030', 'PROPERTY_PRESALES_MOMENTUM', 'primary', 'positive', 'REV_GROWTH', 'Quarterly presales lead revenue recognition by 6–8 quarters.'),
  ('id_prop_2', '60201030', 'ID_MORTGAGE_RATE_AFFORDABILITY', 'primary', 'negative', 'PB', 'Lower KPR rates expand buyer affordability and narrow RNAV discounts.'),

  ('id_hosp_1', '35102020', 'HOSPITAL_BED_UTILIZATION', 'primary', 'positive', 'EBITDA_MARGIN', 'Higher BOR and specialist case-mix intensity lift ARPOB and margins.')
ON CONFLICT(sub_industry_code, driver_code) DO UPDATE SET
  importance=excluded.importance,
  impact_direction=excluded.impact_direction,
  kpi_link_metric_code=excluded.kpi_link_metric_code,
  analytical_note=excluded.analytical_note;

-- ============================================================================
-- 5. DRIVER TRANSMISSION GRAPH (STRUCTURED ANALYTICAL MECHANISMS)
-- ============================================================================

INSERT INTO driver_transmission_relationships(
  id, source_driver_code, target_driver_code, target_metric_code,
  sector_code, sub_industry_code, direction, typical_lag_quarters,
  mechanism_description, confidence_level, source_id
) VALUES
  -- Coal Chain
  ('tr_coal_1', 'NEWCASTLE_COAL_USD', 'OP_COAL_REALIZED_ASP', NULL, '10', '10102050', 'positive', 1, 'Seaborne benchmark shifts flow into index-linked export contracts with ~1 quarter lag, moderated by fixed-price DMO quota.', 'high', 'S003'),
  ('tr_coal_2', 'OP_COAL_REALIZED_ASP', NULL, 'REVENUE', '10', '10102050', 'positive', 0, 'Higher realized ASP per tonne translates directly into consolidated USD revenue at constant sales volume.', 'high', 'S008'),
  ('tr_coal_3', 'COAL_STRIPPING_LOGISTICS', 'OP_COAL_CASH_COST', NULL, '10', '10102050', 'positive', 0, 'Rising stripping ratios and longer hauling distances increase overburden contractor and fuel cost per tonne.', 'high', 'S003'),
  ('tr_coal_4', 'BRENT_CRUDE_USD', 'OP_COAL_CASH_COST', NULL, '10', '10102050', 'positive', 1, 'Higher global crude prices raise industrial diesel prices, increasing mining fuel costs (typically 20–30% of cash cost).', 'high', 'S003'),
  ('tr_coal_5', 'OP_COAL_CASH_COST', NULL, 'EBITDA_MARGIN', '10', '10102050', 'negative', 0, 'Unit cost inflation compresses EBITDA per tonne and narrows operating margin unless offset by higher ASP.', 'high', 'S008'),

  -- Banking Chain
  ('tr_bank_1', 'BI_POLICY_RATE', 'BANK_INDUSTRY_COF_LDR', NULL, '40', '40101010', 'positive', 1, 'Policy rate hikes tighten system rupiah liquidity and push up marginal time-deposit pricing across banks.', 'high', 'S001'),
  ('tr_bank_2', 'BANK_INDUSTRY_COF_LDR', 'OP_BANK_CASA_COF', NULL, '40', '40101010', 'negative', 1, 'Deposit competition raises Cost of Funds most sharply at low-CASA banks; high-CASA franchises defend funding spreads.', 'high', 'S008'),
  ('tr_bank_3', 'OP_BANK_CASA_COF', 'OP_BANK_NIM', NULL, '40', '40101010', 'positive', 0, 'Stronger CASA mix lowers blended Cost of Funds, expanding Net Interest Margin (NIM).', 'high', 'S008'),
  ('tr_bank_4', 'OP_BANK_NIM', NULL, 'ROE', '40', '40101010', 'positive', 0, 'Wider NIM flows directly into net interest income and sustainable ROE, anchoring P/B valuation multiples.', 'high', 'S008'),
  ('tr_bank_5', 'ID_GDP_GROWTH', 'ID_BANK_CREDIT_GROWTH', NULL, '40', '40101010', 'positive', 1, 'Stronger real GDP growth accelerates working-capital, investment, and consumer loan origination while containing NPLs.', 'medium', 'S001'),

  -- Metals & Mining Chain
  ('tr_met_1', 'LME_NICKEL_USD', NULL, 'EBITDA', '15', '15104020', 'positive', 0, 'Higher nickel benchmark prices expand realized matte/NPI spreads over ore and power costs.', 'high', 'S003'),
  ('tr_met_2', 'LBMA_GOLD_USD', NULL, 'EBITDA', '15', '15104030', 'positive', 0, 'Gold price appreciation provides high operating leverage above relatively fixed AISC.', 'high', 'S003'),
  ('tr_met_3', 'OP_METAL_AISC', NULL, 'FCF', '15', '15104030', 'negative', 0, 'Lower All-In Sustaining Cost directly lifts free cash flow conversion and project NAV.', 'high', 'S008'),

  -- Telecom Chain
  ('tr_tel_1', 'TELECOM_PRICING_RATIONALITY', 'OP_TELECOM_ARPU', NULL, '50', '50102010', 'positive', 1, 'Disciplined industry data yields convert rising GB/user consumption into sustainable ARPU uplift.', 'high', 'S003'),
  ('tr_tel_2', 'OP_TELECOM_ARPU', NULL, 'EBITDA_MARGIN', '50', '50102010', 'positive', 0, 'High incremental margin on mobile data revenue expands EBITDA margin and ROIC once network base is built.', 'high', 'S008'),

  -- Retail & Consumer Chain
  ('tr_ret_1', 'ID_HOUSEHOLD_CONSUMPTION', 'OP_RETAIL_SSSG', NULL, '25', '25504030', 'positive', 1, 'Improved urban consumer confidence lifts store traffic and average basket size, driving positive SSSG.', 'medium', 'S001'),
  ('tr_ret_2', 'OP_RETAIL_SSSG', NULL, 'EBITDA_MARGIN', '25', '25504030', 'positive', 0, 'Positive SSSG leverages fixed store rental and staff costs to expand retail operating margins.', 'high', 'S008'),
  ('tr_stap_1', 'CPO_BENCHMARK_MYR', NULL, 'GROSS_MARGIN', '30', '30202030', 'negative', 1, 'Higher CPO/soft-commodity input costs pressure packaged-food gross margins until ASP adjustments take effect.', 'medium', 'S003'),

  -- Property Chain
  ('tr_prop_1', 'BI_POLICY_RATE', 'ID_MORTGAGE_RATE_AFFORDABILITY', NULL, '60', '60201030', 'positive', 1, 'Policy rate cuts transmit into lower KPR mortgage rates with ~1–2 quarter lag, improving buyer affordability.', 'high', 'S001'),
  ('tr_prop_2', 'ID_MORTGAGE_RATE_AFFORDABILITY', 'PROPERTY_PRESALES_MOMENTUM', NULL, '60', '60201030', 'negative', 1, 'Lower mortgage rates accelerate residential launch take-up rates and quarterly presales.', 'high', 'S003')
ON CONFLICT(id) DO UPDATE SET
  direction=excluded.direction,
  typical_lag_quarters=excluded.typical_lag_quarters,
  mechanism_description=excluded.mechanism_description,
  confidence_level=excluded.confidence_level;

-- ============================================================================
-- 6. STRUCTURAL SECTOR CATALYSTS & RISKS (QUALITATIVE RESEARCH FRAMEWORK)
-- ============================================================================

INSERT INTO catalysts(id, entity_type, entity_id, title, description, expected_timeframe, impact_direction, probability_level, status, source_id) VALUES
  ('cat_10_1', 'sector', '10', 'Seaborne Thermal Coal Supply Discipline & Seasonal Asian Restocking', 'Tighter Indonesian RKAB export approvals or winter/summer power restocking in India/China can tighten ICI/Newcastle spreads.', '6–12 months', 'positive', 'medium', 'active', 'S003'),
  ('cat_15_1', 'sector', '15', 'Downstream Smelter Ramp-Up & EV Battery Value-Chain Integration', 'Commissioning of HPAL/RKEF downstream facilities expands value-added processing margins for integrated mineral groups.', '12–24 months', 'positive', 'medium', 'active', 'S003'),
  ('cat_40_1', 'sector', '40', 'Monetary Easing Cycle & System Liquidity Normalization', 'Lower BI-Rate reduces marginal deposit repricing pressure and supports credit demand recovery while stabilizing CoC.', '6–18 months', 'positive', 'medium', 'active', 'S001'),
  ('cat_50_1', 'sector', '50', 'Post-Consolidation Telecom Pricing Discipline & FTTH Convergence', 'Industry consolidation supports rational data yields (IDR/GB) and cross-selling of fixed-mobile broadband.', '12–24 months', 'positive', 'high', 'active', 'S003'),
  ('cat_60_1', 'sector', '60', 'Lower KPR Mortgage Rates & Property VAT (PPN DTP) Support', 'Improving mortgage affordability and sustained residential incentives support township presales and RNAV re-rating.', '6–12 months', 'positive', 'medium', 'active', 'S001')
ON CONFLICT(id) DO UPDATE SET
  title=excluded.title,
  description=excluded.description,
  status=excluded.status;

INSERT INTO risks(id, entity_type, entity_id, risk_category, title, description, severity, mitigant_note, source_id) VALUES
  ('rsk_10_1', 'sector', '10', 'Regulatory / Commodity', 'Coal Price Cyclicality, DMO Obligation & Royalty Revisions', 'Sharp coal price drawdowns or higher government royalty/DMO requirements directly compress free cash flow.', 'high', 'Prioritize first-quartile cash cost miners with net cash balance sheets.', 'S003'),
  ('rsk_15_1', 'sector', '15', 'Execution / Commodity', 'Global Nickel Oversupply & Smelter Capex Overruns', 'Rapid Indonesian NPI/MHP capacity additions can depress global nickel spreads while energy/capex inflation pressures ROIC.', 'high', 'Track unit cash cost/AISC and multi-metal diversification.', 'S003'),
  ('rsk_40_1', 'sector', '40', 'Credit / Liquidity', 'Micro/SME Asset Quality Deterioration & Deposit Competition', 'Prolonged high funding costs or weaker grassroots purchasing power can elevate NPL formation and Cost of Credit.', 'high', 'Monitor CASA share, loan-loss coverage ratio (LAR/LLR), and monthly CoC trends.', 'S001'),
  ('rsk_25_1', 'sector', '25', 'Macro / FX', 'Purchasing Power Softness & Rupiah Depreciation', 'Middle-income wallet squeeze and weaker IDR raise imported COGS and weigh on discretionary SSSG.', 'medium', 'Focus on retailers with strong inventory turns and pricing power.', 'S003'),
  ('rsk_60_1', 'sector', '60', 'Rates / Liquidity', 'Higher-for-Longer Mortgage Rates & Presales Slowdown', 'Sticky KPR rates slow residential handovers and widen NAV discounts for leveraged developers.', 'medium', 'Favor developers with low net gearing and growing recurring mall/logistics income.', 'S001')
ON CONFLICT(id) DO UPDATE SET
  title=excluded.title,
  description=excluded.description,
  severity=excluded.severity;

-- ============================================================================
-- 7. SYSTEM PEER GROUPS (KEY IDX RESEARCH COHORTS)
-- ============================================================================

INSERT INTO peer_groups(id, user_id, name, description, sub_industry_code, is_system) VALUES
  ('pg_idx_banks', NULL, 'IDX Core Diversified Banks', 'Five mapped Indonesian commercial banks evaluated on Banking archetype KPIs (NIM, CASA, CoF, CoC, NPL, CAR, ROE, P/B).', '40101010', 1),
  ('pg_idx_coal', NULL, 'IDX Thermal Coal Producers', 'Twelve mapped Indonesian coal miners under GICS 10102050 Coal & Consumable Fuels.', '10102050', 1),
  ('pg_idx_metals', NULL, 'IDX Diversified Metals & Mining', 'Five mapped Indonesian nickel, bauxite, tin, and multi-metal miners under GICS 15104020.', '15104020', 1),
  ('pg_idx_property', NULL, 'IDX Major Township Developers', 'Four mapped residential/mixed-use Indonesian property developers under GICS 60201030.', '60201030', 1),
  ('pg_idx_telco', NULL, 'IDX Mobile & Integrated Telecom', 'Three mapped Indonesian telecommunication network operators (TLKM, EXCL, ISAT).', '50102010', 1)
ON CONFLICT(id) DO UPDATE SET
  name=excluded.name,
  description=excluded.description;

INSERT OR IGNORE INTO peer_group_members(peer_group_id, company_id, sort_order) VALUES
  ('pg_idx_banks', 'idx_bbca', 1), ('pg_idx_banks', 'idx_bbri', 2), ('pg_idx_banks', 'idx_bmri', 3), ('pg_idx_banks', 'idx_bbni', 4), ('pg_idx_banks', 'idx_bbtn', 5),
  ('pg_idx_coal', 'idx_aadi', 1), ('pg_idx_coal', 'idx_adro', 2), ('pg_idx_coal', 'idx_arii', 3), ('pg_idx_coal', 'idx_bumi', 4),
  ('pg_idx_coal', 'idx_byan', 5), ('pg_idx_coal', 'idx_gems', 6), ('pg_idx_coal', 'idx_hrum', 7), ('pg_idx_coal', 'idx_itmg', 8),
  ('pg_idx_coal', 'idx_ptba', 9), ('pg_idx_coal', 'idx_mbap', 10), ('pg_idx_coal', 'idx_bssr', 11), ('pg_idx_coal', 'idx_kkgi', 12),
  ('pg_idx_metals', 'idx_antm', 1), ('pg_idx_metals', 'idx_inco', 2), ('pg_idx_metals', 'idx_mdka', 3), ('pg_idx_metals', 'idx_tins', 4), ('pg_idx_metals', 'idx_cita', 5),
  ('pg_idx_property', 'idx_bsde', 1), ('pg_idx_property', 'idx_ctra', 2), ('pg_idx_property', 'idx_pwon', 3), ('pg_idx_property', 'idx_smra', 4),
  ('pg_idx_telco', 'idx_tlkm', 1), ('pg_idx_telco', 'idx_excl', 2), ('pg_idx_telco', 'idx_isat', 3);
