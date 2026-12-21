-- ============================================================================
-- Phase 6 Seed: 5 Industry-Specific Non-Overlapping 9-Pillar Screening Templates
-- Indonesia Equity Intelligence — Authoritative Methodology v1.0.0
-- Strict Invariant: Each metric maps to EXACTLY ONE pillar per template.
-- ============================================================================

-- 1. Ensure all scoring metrics exist in metric_dictionary with authoritative direction
INSERT INTO metric_dictionary (
    metric_code, metric_name, category, default_unit, value_format, is_higher_better, applicable_archetypes_json, formula_definition, description
) VALUES
    ('FCF_CONVERSION', 'FCF Conversion (FCF / Net Income)', 'ratio', '%', 'percent', 1, '["non_financial","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'FCF / NetIncome_Parent', 'Cash conversion quality from accounting earnings to free cash flow'),
    ('DIV_YIELD', 'Dividend Yield', 'valuation', '%', 'percent', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'DPS / SharePrice', 'Annual cash dividend yield'),
    ('VALUATION_UPSIDE_PCT', 'Valuation Model Implied Upside', 'valuation', '%', 'percent', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', '(FairValue / Price) - 1', 'Implied upside/downside from active analyst valuation model'),
    ('PEER_REL_MARGIN_SPREAD', 'Peer-Relative Margin Spread', 'operating_kpi', '%', 'percent', 1, '["non_financial","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'CompanyMargin - PeerMedianMargin', 'Operating margin advantage over GICS sub-industry peers'),
    ('SEGMENT_SCALE_RANK', 'Industry Scale Positioning', 'operating_kpi', 'score', 'decimal', 1, '["non_financial","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'RevenueScalePercentile', 'Relative revenue scale inside GICS sector/industry'),
    ('FEE_INCOME_SHARE', 'Non-Interest / Fee Income Share', 'banking_kpi', '%', 'percent', 1, '["bank"]', 'NonInterestIncome / TotalOperatingIncome', 'Diversification of banking operating revenue beyond net interest income'),
    ('LOAN_MARKET_SHARE_PROXY', 'Banking Asset / Loan Scale Proxy', 'banking_kpi', 'score', 'decimal', 1, '["bank"]', 'BankScalePercentile', 'Relative lending franchise scale among IDX banks'),
    ('CATALYST_SCORE', 'Research Catalyst Score', 'operating_kpi', 'score', 'decimal', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'ActiveCatalystWeightedCount', 'Structured score from active research-tagged positive/negative catalysts'),
    ('EARNINGS_MOMENTUM', 'Earnings Momentum', 'ratio', '%', 'percent', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'TTM_NI_Acceleration', 'Recent earnings acceleration or revision momentum'),
    ('DATA_QUALITY_SCORE', 'Data Completeness & Quality Score', 'operating_kpi', '%', 'percent', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'DataCompletenessPct', 'Audit-readiness and disclosure completeness score (0-100)'),
    ('CLASSIFICATION_CONFIDENCE_SCORE', 'GICS Classification Confidence Score', 'operating_kpi', 'score', 'decimal', 1, '["non_financial","bank","mining_energy","retail_consumer","telecom","healthcare","property_reit"]', 'high=100, medium=75, low=45, pending=20', 'Evidence confidence score for GICS classification')
ON CONFLICT(metric_code) DO UPDATE SET
    metric_name = excluded.metric_name,
    is_higher_better = excluded.is_higher_better,
    description = excluded.description;

-- 2. Seed 5 System Screening Templates
INSERT INTO screening_templates (id, code, name, archetype, description, default_filters_json, min_completeness_pct, is_system)
VALUES
    ('tpl_non_financial', 'non_financial', 'Non-Financial Corporate (Standard 9-Pillar)', 'non_financial',
     'Balanced 9-pillar institutional framework for general PSAK non-financial IDX corporates. Zero metric overlap across pillars.',
     '{"excludePending":false,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_bank', 'bank', 'Banking & Multifinance (NIM / CASA / CAR / NPL)', 'bank',
     'Bank-native 9-pillar model replacing EV/EBITDA, DER, ROIC, and FCF with CASA, NIM, CAR, LDR, COF, COC, NPL, and P/B.',
     '{"archetypes":["bank"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_mining_energy', 'mining_energy', 'Mining & Energy (Cash Yield & Balance Sheet Discipline)', 'mining_energy',
     'Cyclical commodity template emphasizing FCF Yield, Net Debt/EBITDA discipline, EV/EBITDA valuation, and ROIC across cycles.',
     '{"archetypes":["mining_energy"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_retail_consumer', 'retail_consumer', 'Consumer & Retail (ROIC, Gross Margin & Compounding)', 'retail_consumer',
     'Quality-compounding consumer template emphasizing Gross Margin pricing power, ROIC, ROE, revenue growth, and P/E.',
     '{"archetypes":["retail_consumer"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_telecom', 'telecom', 'Telecommunications & Towers (EBITDA Margin & FCF)', 'telecom',
     'Capital-intensive telecom template emphasizing EBITDA Margin, FCF Yield, lease-adjusted leverage, and EV/EBITDA.',
     '{"archetypes":["telecom"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_property_reit', 'property_reit', 'Property & Real Estate (PBV, RNAV & Solvency)', 'property_reit',
     'Indonesian property & township template emphasizing P/B, Valuation Upside (RNAV discount), ROE, revenue growth, and balance-sheet leverage.',
     '{"archetypes":["property_reit"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_healthcare', 'healthcare', 'Healthcare & Hospitals (ROIC, Margin & EV/EBITDA)', 'healthcare',
     'Hospital & pharma template emphasizing ROIC, Gross & EBITDA Margins, cash flow conversion, and disciplined EV/EBITDA valuation.',
     '{"archetypes":["healthcare"],"excludePending":true,"minCompletenessPct":60}', 60.0, 1),
    ('tpl_dividend_value', 'dividend_value', 'IDX Dividend Income & Value Compounders', 'non_financial',
     'Cash-return & value template tailored for IDX high-dividend payers, emphasizing Dividend Yield, FCF Yield, low P/E & P/B, and conservative leverage.',
     '{"excludePending":false,"minCompletenessPct":60}', 60.0, 1)
ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    description = excluded.description,
    default_filters_json = excluded.default_filters_json,
    min_completeness_pct = excluded.min_completeness_pct;

-- 3. Seed 9 Non-Overlapping Pillars per Template (sum = 100% each)
-- Template 1: non_financial (12+14+14+12+10+16+8+6+8 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_non_financial', 'business_quality', 12, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_non_financial', 'growth', 14, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_non_financial', 'profitability', 14, '["ROE","EBITDA_MARGIN","NET_MARGIN"]'),
    ('tpl_non_financial', 'financial_strength', 12, '["DER","NET_DEBT_EBITDA"]'),
    ('tpl_non_financial', 'cash_flow_quality', 10, '["FCF_CONVERSION","FCF_YIELD"]'),
    ('tpl_non_financial', 'valuation', 16, '["EV_EBITDA","PE","PB"]'),
    ('tpl_non_financial', 'industry_positioning', 8, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_non_financial', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_non_financial', 'risk_assessment', 8, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 2: bank (12+12+16+12+8+16+8+6+10 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_bank', 'business_quality', 12, '["BANK_CASA","FEE_INCOME_SHARE"]'),
    ('tpl_bank', 'growth', 12, '["BANK_LOAN_GROWTH","NI_GROWTH"]'),
    ('tpl_bank', 'profitability', 16, '["ROE","BANK_NIM","ROA"]'),
    ('tpl_bank', 'financial_strength', 12, '["BANK_CAR","BANK_LDR"]'),
    ('tpl_bank', 'cash_flow_quality', 8, '["DIV_YIELD"]'),
    ('tpl_bank', 'valuation', 16, '["PB","PE","VALUATION_UPSIDE_PCT"]'),
    ('tpl_bank', 'industry_positioning', 8, '["LOAN_MARKET_SHARE_PROXY","BANK_COF"]'),
    ('tpl_bank', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_bank', 'risk_assessment', 10, '["BANK_NPL","BANK_COC","DATA_QUALITY_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 3: mining_energy (10+12+12+14+14+18+6+6+8 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_mining_energy', 'business_quality', 10, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_mining_energy', 'growth', 12, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_mining_energy', 'profitability', 12, '["ROE","EBITDA_MARGIN","NET_MARGIN"]'),
    ('tpl_mining_energy', 'financial_strength', 14, '["NET_DEBT_EBITDA","DER"]'),
    ('tpl_mining_energy', 'cash_flow_quality', 14, '["FCF_YIELD","FCF_CONVERSION"]'),
    ('tpl_mining_energy', 'valuation', 18, '["EV_EBITDA","PE","PB"]'),
    ('tpl_mining_energy', 'industry_positioning', 6, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_mining_energy', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_mining_energy', 'risk_assessment', 8, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 4: retail_consumer (15+15+16+10+10+14+8+6+6 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_retail_consumer', 'business_quality', 15, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_retail_consumer', 'growth', 15, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_retail_consumer', 'profitability', 16, '["ROE","EBITDA_MARGIN","NET_MARGIN"]'),
    ('tpl_retail_consumer', 'financial_strength', 10, '["DER","NET_DEBT_EBITDA"]'),
    ('tpl_retail_consumer', 'cash_flow_quality', 10, '["FCF_CONVERSION","FCF_YIELD"]'),
    ('tpl_retail_consumer', 'valuation', 14, '["PE","EV_EBITDA","PB"]'),
    ('tpl_retail_consumer', 'industry_positioning', 8, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_retail_consumer', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_retail_consumer', 'risk_assessment', 6, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 5: telecom (12+10+16+14+14+16+6+6+6 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_telecom', 'business_quality', 12, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_telecom', 'growth', 10, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_telecom', 'profitability', 16, '["EBITDA_MARGIN","ROE","NET_MARGIN"]'),
    ('tpl_telecom', 'financial_strength', 14, '["NET_DEBT_EBITDA","DER"]'),
    ('tpl_telecom', 'cash_flow_quality', 14, '["FCF_YIELD","FCF_CONVERSION"]'),
    ('tpl_telecom', 'valuation', 16, '["EV_EBITDA","PE","PB"]'),
    ('tpl_telecom', 'industry_positioning', 6, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_telecom', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_telecom', 'risk_assessment', 6, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 6: property_reit (10+14+12+16+10+18+6+6+8 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_property_reit', 'business_quality', 10, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_property_reit', 'growth', 14, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_property_reit', 'profitability', 12, '["ROE","EBITDA_MARGIN","NET_MARGIN"]'),
    ('tpl_property_reit', 'financial_strength', 16, '["DER","NET_DEBT_EBITDA"]'),
    ('tpl_property_reit', 'cash_flow_quality', 10, '["FCF_CONVERSION","FCF_YIELD"]'),
    ('tpl_property_reit', 'valuation', 18, '["PB","VALUATION_UPSIDE_PCT","PE"]'),
    ('tpl_property_reit', 'industry_positioning', 6, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_property_reit', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_property_reit', 'risk_assessment', 8, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 7: healthcare (16+14+16+10+12+14+6+6+6 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_healthcare', 'business_quality', 16, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_healthcare', 'growth', 14, '["REV_GROWTH","EBITDA_GROWTH","NI_GROWTH"]'),
    ('tpl_healthcare', 'profitability', 16, '["EBITDA_MARGIN","ROE","NET_MARGIN"]'),
    ('tpl_healthcare', 'financial_strength', 10, '["DER","NET_DEBT_EBITDA"]'),
    ('tpl_healthcare', 'cash_flow_quality', 12, '["FCF_CONVERSION","FCF_YIELD"]'),
    ('tpl_healthcare', 'valuation', 14, '["EV_EBITDA","PE","PB"]'),
    ('tpl_healthcare', 'industry_positioning', 6, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_healthcare', 'catalysts', 6, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_healthcare', 'risk_assessment', 6, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;

-- Template 8: dividend_value (10+8+12+16+18+18+6+4+8 = 100)
INSERT INTO scoring_weights (template_id, pillar_code, weight_pct, metrics_json) VALUES
    ('tpl_dividend_value', 'business_quality', 10, '["ROIC","GROSS_MARGIN"]'),
    ('tpl_dividend_value', 'growth', 8, '["REV_GROWTH","NI_GROWTH"]'),
    ('tpl_dividend_value', 'profitability', 12, '["ROE","NET_MARGIN","EBITDA_MARGIN"]'),
    ('tpl_dividend_value', 'financial_strength', 16, '["DER","NET_DEBT_EBITDA"]'),
    ('tpl_dividend_value', 'cash_flow_quality', 18, '["DIV_YIELD","FCF_YIELD","FCF_CONVERSION"]'),
    ('tpl_dividend_value', 'valuation', 18, '["PE","PB","EV_EBITDA"]'),
    ('tpl_dividend_value', 'industry_positioning', 6, '["PEER_REL_MARGIN_SPREAD","SEGMENT_SCALE_RANK"]'),
    ('tpl_dividend_value', 'catalysts', 4, '["CATALYST_SCORE","EARNINGS_MOMENTUM"]'),
    ('tpl_dividend_value', 'risk_assessment', 8, '["DATA_QUALITY_SCORE","CLASSIFICATION_CONFIDENCE_SCORE"]')
ON CONFLICT(template_id, pillar_code) DO UPDATE SET
    weight_pct = excluded.weight_pct,
    metrics_json = excluded.metrics_json;
