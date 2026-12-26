import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const roles = sqliteTable("roles", {
  code: text("code").primaryKey(),
  description: text("description").notNull(),
  tierCode: text("tier_code").notNull().default("standard"),
  createdAt: text("created_at").notNull(),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  roleCode: text("role_code").notNull().default("viewer"),
  isActive: integer("is_active").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  token: text("token").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  providerId: text("provider_id").notNull(),
  accountId: text("account_id").notNull(),
  password: text("password_hash"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: text("access_token_expires_at"),
  refreshTokenExpiresAt: text("refresh_token_expires_at"),
  scope: text("scope"),
  expiresAt: text("expires_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const verifications = sqliteTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const researchSources = sqliteTable("research_sources", {
  sourceId: text("source_id").primaryKey(),
  sourceName: text("source_name").notNull(),
  sourceTier: integer("source_tier").notNull(),
  sourceType: text("source_type").notNull(),
  publicationDateText: text("publication_date_text"),
  dateAccessed: text("date_accessed"),
  informationUsed: text("information_used"),
  url: text("url"),
  reliabilityNotes: text("reliability_notes"),
  isActive: integer("is_active").notNull().default(1),
});

export const universeControlSnapshots = sqliteTable("universe_control_snapshots", {
  id: text("id").primaryKey(),
  cutOffDate: text("cut_off_date").notNull(),
  workbookIssuerCount: integer("workbook_issuer_count").notNull(),
  provisionalMappedCount: integer("provisional_mapped_count").notNull(),
  pendingCount: integer("pending_count").notNull(),
  highConfidenceCount: integer("high_confidence_count").notNull().default(0),
  officialGicsCount: integer("official_gics_count").notNull().default(0),
  idxDirectoryRowCount: integer("idx_directory_row_count"),
  idxStockSummaryRowCount: integer("idx_stock_summary_row_count"),
  secondaryCsvRowCount: integer("secondary_csv_row_count"),
  reconciliationStatus: text("reconciliation_status").notNull(),
  coverageStatus: text("coverage_status").notNull(),
  notes: text("notes"),
});

export const gicsTaxonomyVersions = sqliteTable("gics_taxonomy_versions", {
  versionCode: text("version_code").primaryKey(),
  label: text("label").notNull(),
  effectiveDate: text("effective_date"),
  methodologyDate: text("methodology_date"),
  status: text("status").notNull(),
  isActive: integer("is_active").notNull().default(0),
  sourceId: text("source_id"),
  notes: text("notes"),
});

export const gicsSectors = sqliteTable("gics_sectors", {
  code: text("code").primaryKey(),
  versionCode: text("version_code").notNull(),
  name: text("name").notNull(),
  definition: text("definition"),
  idxMarketNotes: text("idx_market_notes"),
});

export const gicsIndustryGroups = sqliteTable("gics_industry_groups", {
  code: text("code").primaryKey(),
  sectorCode: text("sector_code").notNull(),
  versionCode: text("version_code").notNull(),
  name: text("name").notNull(),
  definition: text("definition"),
});

export const gicsIndustries = sqliteTable("gics_industries", {
  code: text("code").primaryKey(),
  industryGroupCode: text("industry_group_code").notNull(),
  sectorCode: text("sector_code").notNull(),
  versionCode: text("version_code").notNull(),
  name: text("name").notNull(),
  definition: text("definition"),
});

export const gicsSubIndustries = sqliteTable("gics_sub_industries", {
  code: text("code").primaryKey(),
  industryCode: text("industry_code").notNull(),
  industryGroupCode: text("industry_group_code").notNull(),
  sectorCode: text("sector_code").notNull(),
  versionCode: text("version_code").notNull(),
  name: text("name").notNull(),
  definition: text("definition"),
  accountingArchetype: text("accounting_archetype").notNull().default("non_financial"),
  effectiveStatus: text("effective_status"),
});

export const companies = sqliteTable("companies", {
  id: text("id").primaryKey(),
  primaryTicker: text("primary_ticker").notNull().unique(),
  officialName: text("official_name").notNull(),
  legalEntityKey: text("legal_entity_key"),
  listingBoard: text("listing_board"),
  listingDate: text("listing_date"),
  listingStatus: text("listing_status").notNull(),
  listingStatusNote: text("listing_status_note"),
  parentGroup: text("parent_group"),
  officialWebsite: text("official_website"),
  mainBusinessLocation: text("main_business_location"),
  reportingCurrency: text("reporting_currency").notNull().default("IDR"),
  isOperatingEquity: integer("is_operating_equity").notNull().default(1),
  isSynthetic: integer("is_synthetic").notNull().default(0),
  exchangeCode: text("exchange_code").notNull().default("IDX"),
  countryName: text("country_name").notNull().default("Indonesia"),
  logoR2Key: text("logo_r2_key"),
  logoUrl: text("logo_url"),
  logoMimeType: text("logo_mime_type"),
  logoOriginalBytes: integer("logo_original_bytes"),
  logoCompressedBytes: integer("logo_compressed_bytes"),
  logoWidth: integer("logo_width"),
  logoHeight: integer("logo_height"),
  dataSourceLabel: text("data_source_label").default("IDX Daftar Saham (2026-12-22)"),
  isActive: integer("is_active").notNull().default(1),
  canonicalSymbol: text("canonical_symbol"),
  isin: text("isin"),
  countryCode: text("country_code").notNull().default("ID"),
  accountingStandard: text("accounting_standard").notNull().default("PSAK"),
  fiscalYearEndMonth: integer("fiscal_year_end_month").notNull().default(12),
  createdAt: text("created_at"),
  updatedAt: text("updated_at"),
});

export const companyProfiles = sqliteTable("company_profiles", {
  companyId: text("company_id").primaryKey(),
  principalBusinessActivity: text("principal_business_activity"),
  mainProductsServices: text("main_products_services"),
  operatingSegmentsSummary: text("operating_segments_summary"),
  businessModelSummary: text("business_model_summary"),
  pricingMechanism: text("pricing_mechanism"),
  costStructureSummary: text("cost_structure_summary"),
  competitiveAdvantages: text("competitive_advantages"),
  materialRisks: text("material_risks"),
  latestFinancialPeriodText: text("latest_financial_period_text"),
  fiscalYearUsed: text("fiscal_year_used"),
  latestInterimPeriod: text("latest_interim_period"),
});

export const companyClassifications = sqliteTable("company_classifications", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  versionCode: text("version_code").notNull(),
  subIndustryCode: text("sub_industry_code"),
  isPrimary: integer("is_primary").notNull().default(1),
  classificationStatus: text("classification_status").notNull(),
  confidenceLevel: text("confidence_level").notNull(),
  isOfficialGics: integer("is_official_gics").notNull().default(0),
  officialGicsNote: text("official_gics_note"),
  financialEvidenceStatus: text("financial_evidence_status"),
  specialCaseFlag: integer("special_case_flag").notNull().default(0),
  specialCaseNote: text("special_case_note"),
  rationale: text("rationale"),
  reviewStatus: text("review_status"),
  analystNotes: text("analyst_notes"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  dateAccessed: text("date_accessed"),
  effectiveFrom: text("effective_from").notNull(),
  effectiveTo: text("effective_to"),
});

export const companyLatestSnapshots = sqliteTable("company_latest_snapshots", {
  companyId: text("company_id").primaryKey(),
  primaryTicker: text("primary_ticker").notNull().unique(),
  officialName: text("official_name").notNull(),
  sectorCode: text("sector_code"),
  sectorName: text("sector_name"),
  industryGroupCode: text("industry_group_code"),
  industryCode: text("industry_code"),
  subIndustryCode: text("sub_industry_code"),
  subIndustryName: text("sub_industry_name"),
  accountingArchetype: text("accounting_archetype").notNull().default("non_financial"),
  classificationStatus: text("classification_status").notNull(),
  confidenceLevel: text("confidence_level").notNull(),
  isOfficialGics: integer("is_official_gics").notNull().default(0),
  specialCaseFlag: integer("special_case_flag").notNull().default(0),
  reviewStatus: text("review_status"),
  listingBoard: text("listing_board"),
  listingStatus: text("listing_status").notNull(),
  latestPeriodLabel: text("latest_period_label"),
  latestPeriodId: text("latest_period_id"),
  reportingCurrency: text("reporting_currency").notNull().default("IDR"),
  marketCapIdrBn: real("market_cap_idr_bn"),
  closePriceIdr: real("close_price_idr"),
  revenueIdrBn: real("revenue_idr_bn"),
  ebitdaIdrBn: real("ebitda_idr_bn"),
  netIncomeIdrBn: real("net_income_idr_bn"),
  revGrowthPct: real("rev_growth_pct"),
  ebitdaMarginPct: real("ebitda_margin_pct"),
  roePct: real("roe_pct"),
  roicPct: real("roic_pct"),
  derX: real("der_x"),
  peX: real("pe_x"),
  pbX: real("pb_x"),
  evEbitdaX: real("ev_ebitda_x"),
  fcfYieldPct: real("fcf_yield_pct"),
  dividendYieldPct: real("dividend_yield_pct"),
  hasFinancials: integer("has_financials").notNull().default(0),
  hasSegments: integer("has_segments").notNull().default(0),
  hasOperatingKpis: integer("has_operating_kpis").notNull().default(0),
  dataCompletenessPct: real("data_completeness_pct").notNull().default(0),
  refreshedAt: text("refreshed_at").notNull(),
  exchangeCode: text("exchange_code").notNull().default("IDX"),
  countryName: text("country_name").notNull().default("Indonesia"),
  officialWebsite: text("official_website"),
  logoUrl: text("logo_url"),
  dataSourceLabel: text("data_source_label").default("IDX Daftar Saham (2026-12-22)"),
  isActive: integer("is_active").notNull().default(1),
  canonicalSymbol: text("canonical_symbol"),
  isin: text("isin"),
  countryCode: text("country_code").notNull().default("ID"),
  accountingStandard: text("accounting_standard").notNull().default("PSAK"),
  fiscalYearEndMonth: integer("fiscal_year_end_month").notNull().default(12),
  indexMembershipsCsv: text("index_memberships_csv"),
  revenueUsdMn: real("revenue_usd_mn"),
  netIncomeUsdMn: real("net_income_usd_mn"),
  marketCapUsdMn: real("market_cap_usd_mn"),
  updatedAt: text("updated_at"),
});

export const industryProfiles = sqliteTable("industry_profiles", {
  id: text("id").primaryKey(),
  subIndustryCode: text("sub_industry_code").unique(),
  industryCode: text("industry_code"),
  indonesianPrincipalActivities: text("indonesian_principal_activities"),
  keyIndustryDrivers: text("key_industry_drivers"),
  relevantOperatingKpis: text("relevant_operating_kpis"),
  typicalFinancialMetrics: text("typical_financial_metrics"),
  peerDifferentiationNotes: text("peer_differentiation_notes"),
  coverageLimitation: text("coverage_limitation"),
  supplyDemandSummary: text("supply_demand_summary"),
  costStructureSummary: text("cost_structure_summary"),
  regulatorySummary: text("regulatory_summary"),
  sourceId: text("source_id"),
});

export const dataQualityLogs = sqliteTable("data_quality_logs", {
  id: text("id").primaryKey(),
  qaCode: text("qa_code").unique(),
  category: text("category").notNull(),
  entityScope: text("entity_scope").notNull(),
  companyId: text("company_id"),
  issueObservation: text("issue_observation").notNull(),
  treatmentImpact: text("treatment_impact"),
  requiredAction: text("required_action"),
  priority: text("priority").notNull(),
  status: text("status").notNull(),
  sourceReference: text("source_reference"),
});

export const driverDefinitions = sqliteTable("driver_definitions", {
  driverCode: text("driver_code").primaryKey(),
  driverName: text("driver_name").notNull(),
  layer: integer("layer").notNull(),
  category: text("category").notNull(),
  unit: text("unit").notNull(),
  frequency: text("frequency").notNull(),
  description: text("description"),
  sourceId: text("source_id"),
  geography: text("geography").notNull().default("Indonesia"),
  defaultChartType: text("default_chart_type").notNull().default("line"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  isArchived: integer("is_archived").notNull().default(0),
  updatedAt: text("updated_at"),
});

export const driverObservations = sqliteTable("driver_observations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  driverCode: text("driver_code").notNull(),
  observationDate: text("observation_date").notNull(),
  value: real("value"),
  unit: text("unit").notNull(),
  currencyCode: text("currency_code"),
  dataType: text("data_type").notNull().default("reported"),
  sourceId: text("source_id"),
  collectedAt: text("collected_at").notNull(),
  publicationDate: text("publication_date"),
  revisionNo: integer("revision_no").notNull().default(1),
  revisionReason: text("revision_reason"),
  sourceName: text("source_name"),
  editedBy: text("edited_by"),
  importBatchId: text("import_batch_id"),
});

export const driverObservationRevisions = sqliteTable("driver_observation_revisions", {
  id: text("id").primaryKey(),
  driverCode: text("driver_code").notNull(),
  observationDate: text("observation_date").notNull(),
  revisionNo: integer("revision_no").notNull().default(1),
  value: real("value"),
  unit: text("unit").notNull(),
  dataType: text("data_type").notNull().default("reported"),
  sourceId: text("source_id"),
  sourceName: text("source_name"),
  publicationDate: text("publication_date"),
  revisionReason: text("revision_reason"),
  editedBy: text("edited_by"),
  importBatchId: text("import_batch_id"),
  createdAt: text("created_at").notNull(),
});

export const driverImportBatches = sqliteTable("driver_import_batches", {
  id: text("id").primaryKey(),
  sourceName: text("source_name").notNull(),
  filename: text("filename"),
  conflictPolicy: text("conflict_policy").notNull().default("skip"),
  totalRows: integer("total_rows").notNull().default(0),
  insertedRows: integer("inserted_rows").notNull().default(0),
  revisedRows: integer("revised_rows").notNull().default(0),
  skippedRows: integer("skipped_rows").notNull().default(0),
  failedRows: integer("failed_rows").notNull().default(0),
  errorSummaryJson: text("error_summary_json"),
  actorUserId: text("actor_user_id"),
  createdAt: text("created_at").notNull(),
});

export const sectorDrivers = sqliteTable("sector_drivers", {
  id: text("id").primaryKey(),
  sectorCode: text("sector_code").notNull(),
  driverCode: text("driver_code").notNull(),
  importance: text("importance").notNull().default("primary"),
  impactDirection: text("impact_direction").notNull().default("mixed"),
  analyticalNote: text("analytical_note"),
  scenarioText: text("scenario_text"),
  targetMetricText: text("target_metric_text"),
  lagText: text("lag_text"),
  evidenceNote: text("evidence_note"),
  reviewStatus: text("review_status").notNull().default("draft"),
  recommendedChartType: text("recommended_chart_type"),
  updatedAt: text("updated_at"),
});

export const industryDrivers = sqliteTable("industry_drivers", {
  id: text("id").primaryKey(),
  subIndustryCode: text("sub_industry_code").notNull(),
  driverCode: text("driver_code").notNull(),
  importance: text("importance").notNull().default("primary"),
  impactDirection: text("impact_direction").notNull().default("mixed"),
  kpiLinkMetricCode: text("kpi_link_metric_code"),
  analyticalNote: text("analytical_note"),
});

export const companyDriverExposures = sqliteTable("company_driver_exposures", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  segmentId: text("segment_id"),
  driverCode: text("driver_code").notNull(),
  direction: text("direction").notNull(),
  lagQuarters: integer("lag_quarters").notNull().default(0),
  sensitivityScore: real("sensitivity_score"),
  sensitivityUnit: text("sensitivity_unit"),
  confidenceLevel: text("confidence_level").notNull().default("medium"),
  evidenceNote: text("evidence_note"),
  sourceId: text("source_id"),
});

export const driverTransmissionRelationships = sqliteTable("driver_transmission_relationships", {
  id: text("id").primaryKey(),
  sourceDriverCode: text("source_driver_code").notNull(),
  targetDriverCode: text("target_driver_code"),
  targetMetricCode: text("target_metric_code"),
  sectorCode: text("sector_code"),
  subIndustryCode: text("sub_industry_code"),
  direction: text("direction").notNull(),
  typicalLagQuarters: integer("typical_lag_quarters").notNull().default(0),
  mechanismDescription: text("mechanism_description").notNull(),
  confidenceLevel: text("confidence_level").notNull().default("medium"),
  sourceId: text("source_id"),
});

export const catalysts = sqliteTable("catalysts", {
  id: text("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  expectedTimeframe: text("expected_timeframe"),
  impactDirection: text("impact_direction").notNull().default("positive"),
  probabilityLevel: text("probability_level").notNull().default("medium"),
  status: text("status").notNull().default("active"),
  sourceId: text("source_id"),
  createdAt: text("created_at").notNull(),
});

export const risks = sqliteTable("risks", {
  id: text("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  riskCategory: text("risk_category").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  severity: text("severity").notNull().default("medium"),
  mitigantNote: text("mitigant_note"),
  sourceId: text("source_id"),
  createdAt: text("created_at").notNull(),
});

export const peerGroups = sqliteTable("peer_groups", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull(),
  description: text("description"),
  subIndustryCode: text("sub_industry_code"),
  isSystem: integer("is_system").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const peerGroupMembers = sqliteTable("peer_group_members", {
  peerGroupId: text("peer_group_id").notNull(),
  companyId: text("company_id").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const metricDictionary = sqliteTable("metric_dictionary", {
  metricCode: text("metric_code").primaryKey(),
  metricName: text("metric_name").notNull(),
  category: text("category").notNull(),
  defaultUnit: text("default_unit").notNull(),
  valueFormat: text("value_format").notNull(),
  isHigherBetter: integer("is_higher_better"),
  applicableArchetypesJson: text("applicable_archetypes_json"),
  formulaDefinition: text("formula_definition"),
  description: text("description"),
});

export const fxRates = sqliteTable("fx_rates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  baseCurrency: text("base_currency").notNull().default("USD"),
  quoteCurrency: text("quote_currency").notNull().default("IDR"),
  rateDate: text("rate_date").notNull(),
  rateType: text("rate_type").notNull(),
  rateValue: real("rate_value").notNull(),
  sourceId: text("source_id"),
});

export const financialPeriods = sqliteTable("financial_periods", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  reportingFrequency: text("reporting_frequency").notNull(),
  fiscalYear: integer("fiscal_year").notNull(),
  fiscalQuarter: integer("fiscal_quarter"),
  periodStart: text("period_start"),
  periodEnd: text("period_end").notNull(),
  currencyCode: text("currency_code").notNull().default("IDR"),
  unitScale: text("unit_scale").notNull().default("IDR_MN"),
  isAudited: integer("is_audited").notNull().default(0),
  isRestated: integer("is_restated").notNull().default(0),
  publicationDate: text("publication_date"),
  sourceId: text("source_id"),
});

export const financialMetrics = sqliteTable("financial_metrics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  companyId: text("company_id").notNull(),
  periodId: text("period_id").notNull(),
  statementId: text("statement_id"),
  metricCode: text("metric_code").notNull(),
  value: real("value"),
  unit: text("unit").notNull(),
  currencyCode: text("currency_code"),
  dataType: text("data_type").notNull(),
  versionNo: integer("version_no").notNull().default(1),
  sourceId: text("source_id"),
  verificationStatus: text("verification_status").notNull().default("pending_verification"),
  publicationDate: text("publication_date"),
  collectedAt: text("collected_at").notNull(),
});

export const operatingSegments = sqliteTable("operating_segments", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  segmentCode: text("segment_code").notNull(),
  segmentName: text("segment_name").notNull(),
  mappedSubIndustryCode: text("mapped_sub_industry_code"),
  description: text("description"),
  isActive: integer("is_active").notNull().default(1),
});

export const segmentFinancials = sqliteTable("segment_financials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  companyId: text("company_id").notNull(),
  periodId: text("period_id").notNull(),
  segmentId: text("segment_id").notNull(),
  revenue: real("revenue"),
  revenueSharePct: real("revenue_share_pct"),
  operatingProfit: real("operating_profit"),
  profitSharePct: real("profit_share_pct"),
  assets: real("assets"),
  currencyCode: text("currency_code").notNull().default("IDR"),
  unit: text("unit").notNull().default("IDR_MN"),
  dataType: text("data_type").notNull().default("reported"),
  sourceId: text("source_id"),
  verificationStatus: text("verification_status").notNull().default("pending_verification"),
});

export const financialRatios = sqliteTable("financial_ratios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  companyId: text("company_id").notNull(),
  periodId: text("period_id").notNull(),
  metricCode: text("metric_code").notNull(),
  value: real("value"),
  normalizationCurrency: text("normalization_currency").notNull().default("IDR"),
  fxRateUsed: real("fx_rate_used"),
  balanceBasis: text("balance_basis").notNull().default("na"),
  formulaVersion: text("formula_version").notNull().default("v1.0.0"),
  calcNote: text("calc_note"),
  computedAt: text("computed_at").notNull(),
});

export const subsidiaries = sqliteTable("subsidiaries", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  subsidiaryName: text("subsidiary_name").notNull(),
  linkedCompanyId: text("linked_company_id"),
  ownershipPct: real("ownership_pct"),
  principalActivity: text("principal_activity"),
  country: text("country"),
  isConsolidated: integer("is_consolidated").notNull().default(1),
  asOfDate: text("as_of_date"),
  sourceId: text("source_id"),
});

export const geographicExposures = sqliteTable("geographic_exposures", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  fiscalYear: integer("fiscal_year").notNull(),
  regionName: text("region_name").notNull(),
  countryCode: text("country_code"),
  revenueSharePct: real("revenue_share_pct"),
  assetSharePct: real("asset_share_pct"),
  sourceId: text("source_id"),
});

export const marketCapitalization = sqliteTable("market_capitalization", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  companyId: text("company_id").notNull(),
  asOfDate: text("as_of_date").notNull(),
  closePriceIdr: real("close_price_idr"),
  closePrice: real("close_price"),
  sharesOutstanding: real("shares_outstanding"),
  marketCapIdrBn: real("market_cap_idr_bn").notNull(),
  marketCap: real("market_cap"),
  currencyCode: text("currency_code").notNull().default("IDR"),
  dataSourceName: text("data_source_name"),
  avgDailyTurnover30dIdrBn: real("avg_daily_turnover_30d_idr_bn"),
  sourceId: text("source_id"),
  createdAt: text("created_at"),
});

export const companyResearch = sqliteTable("company_research", {
  companyId: text("company_id").primaryKey(),
  executiveSummary: text("executive_summary"),
  moatAssessment: text("moat_assessment"),
  managementGovernanceNote: text("management_governance_note"),
  coverageStatus: text("coverage_status").notNull().default("not_started"),
  leadAnalystId: text("lead_analyst_id"),
  updatedAt: text("updated_at").notNull(),
});

export const valuationModels = sqliteTable("valuation_models", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  userId: text("user_id").notNull(),
  methodCode: text("method_code").notNull(),
  modelName: text("model_name").notNull(),
  basePeriodId: text("base_period_id"),
  currencyCode: text("currency_code").notNull().default("IDR"),
  sharesOutstanding: real("shares_outstanding").notNull(),
  currentPriceIdr: real("current_price_idr"),
  isActive: integer("is_active").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const valuationAssumptions = sqliteTable("valuation_assumptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  modelId: text("model_id").notNull(),
  scenarioName: text("scenario_name").notNull(),
  assumptionKey: text("assumption_key").notNull(),
  assumptionValueJson: text("assumption_value_json").notNull(),
  isAnalystOverride: integer("is_analyst_override").notNull().default(1),
  note: text("note"),
});

export const valuationScenarios = sqliteTable("valuation_scenarios", {
  id: text("id").primaryKey(),
  modelId: text("model_id").notNull(),
  scenarioName: text("scenario_name").notNull(),
  enterpriseValue: real("enterprise_value"),
  equityValue: real("equity_value"),
  fairValuePerShare: real("fair_value_per_share").notNull(),
  upsideDownsidePct: real("upside_downside_pct"),
  probabilityWeight: real("probability_weight"),
});

export const valuationOutputs = sqliteTable("valuation_outputs", {
  id: text("id").primaryKey(),
  modelId: text("model_id").notNull(),
  baseFairValuePerShare: real("base_fair_value_per_share"),
  bearFairValuePerShare: real("bear_fair_value_per_share"),
  bullFairValuePerShare: real("bull_fair_value_per_share"),
  probabilityWeightedFv: real("probability_weighted_fv"),
  sensitivityMatrixJson: text("sensitivity_matrix_json"),
  formulaVersion: text("formula_version").notNull().default("v1.0.0"),
  computedAt: text("computed_at").notNull(),
});

export const savedComparisons = sqliteTable("saved_comparisons", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  comparisonDimension: text("comparison_dimension").notNull(),
  entityIdsJson: text("entity_ids_json").notNull(),
  metricCodesJson: text("metric_codes_json"),
  periodConfigJson: text("period_config_json"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const screeningTemplates = sqliteTable("screening_templates", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  archetype: text("archetype").notNull().default("non_financial"),
  description: text("description"),
  defaultFiltersJson: text("default_filters_json"),
  minCompletenessPct: real("min_completeness_pct").notNull().default(60),
  isSystem: integer("is_system").notNull().default(1),
  createdBy: text("created_by"),
});

export const scoringWeights = sqliteTable("scoring_weights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  templateId: text("template_id").notNull(),
  pillarCode: text("pillar_code").notNull(),
  weightPct: real("weight_pct").notNull(),
  metricsJson: text("metrics_json").notNull(),
});

export const rankingSnapshots = sqliteTable("ranking_snapshots", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  templateId: text("template_id"),
  universeScope: text("universe_scope").notNull(),
  filtersJson: text("filters_json").notNull(),
  weightsJson: text("weights_json").notNull(),
  cohortCount: integer("cohort_count").notNull(),
  eligibleCount: integer("eligible_count").notNull(),
  ineligibleCount: integer("ineligible_count").notNull(),
  formulaVersion: text("formula_version").notNull().default("v1.0.0"),
  createdAt: text("created_at").notNull(),
});

export const stockScores = sqliteTable("stock_scores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  snapshotId: text("snapshot_id").notNull(),
  companyId: text("company_id").notNull(),
  isEligible: integer("is_eligible").notNull(),
  eligibilityReason: text("eligibility_reason"),
  dataCoveragePct: real("data_coverage_pct").notNull(),
  overallScore: real("overall_score"),
  growthScore: real("growth_score"),
  valueScore: real("value_score"),
  qualityScore: real("quality_score"),
  riskAdjustedScore: real("risk_adjusted_score"),
  overallRank: integer("overall_rank"),
  pillarScoresJson: text("pillar_scores_json"),
  metricContributionsJson: text("metric_contributions_json"),
  strengthsJson: text("strengths_json"),
  weaknessesJson: text("weaknesses_json"),
});

export const watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const watchlistItems = sqliteTable("watchlist_items", {
  id: text("id").primaryKey(),
  watchlistId: text("watchlist_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  targetPriceIdr: real("target_price_idr"),
  convictionTag: text("conviction_tag"),
  note: text("note"),
  addedAt: text("added_at").notNull(),
});

export const researchNotes = sqliteTable("research_notes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  title: text("title").notNull(),
  bodyMarkdown: text("body_markdown").notNull(),
  visibility: text("visibility").notNull().default("private"),
  versionNo: integer("version_no").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const researchNoteHistory = sqliteTable("research_note_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  noteId: text("note_id").notNull(),
  versionNo: integer("version_no").notNull(),
  title: text("title").notNull(),
  bodyMarkdown: text("body_markdown").notNull(),
  editedBy: text("edited_by").notNull(),
  editedAt: text("edited_at").notNull(),
});

export const investmentTheses = sqliteTable("investment_theses", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  userId: text("user_id").notNull(),
  visibility: text("visibility").notNull().default("private"),
  stance: text("stance"),
  businessQualityNote: text("business_quality_note"),
  growthDriversNote: text("growth_drivers_note"),
  competitiveAdvantagesNote: text("competitive_advantages_note"),
  valuationAttractivenessNote: text("valuation_attractiveness_note"),
  invalidationConditions: text("invalidation_conditions"),
  targetPriceIdr: real("target_price_idr"),
  horizonMonths: integer("horizon_months"),
  updatedAt: text("updated_at").notNull(),
});

export const classificationReviews = sqliteTable("classification_reviews", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  currentClassificationId: text("current_classification_id"),
  proposedSubIndustryCode: text("proposed_sub_industry_code"),
  proposedStatus: text("proposed_status").notNull(),
  proposedConfidence: text("proposed_confidence").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  sourceDocumentId: text("source_document_id"),
  reviewDecision: text("review_decision").notNull().default("pending"),
  submittedBy: text("submitted_by").notNull(),
  reviewedBy: text("reviewed_by"),
  submittedAt: text("submitted_at").notNull(),
  reviewedAt: text("reviewed_at"),
  reviewerNotes: text("reviewer_notes"),
});

export const ingestionRuns = sqliteTable("ingestion_runs", {
  id: text("id").primaryKey(),
  sourceFilename: text("source_filename").notNull(),
  r2ObjectKey: text("r2_object_key"),
  sha256Hash: text("sha256_hash").notNull(),
  pipelineType: text("pipeline_type").notNull(),
  status: text("status").notNull(),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  initiatedBy: text("initiated_by"),
  rowsProcessed: integer("rows_processed").notNull().default(0),
  rowsInserted: integer("rows_inserted").notNull().default(0),
  rowsUpdated: integer("rows_updated").notNull().default(0),
  rowsRejected: integer("rows_rejected").notNull().default(0),
  errorSummary: text("error_summary"),
  metadataJson: text("metadata_json"),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actorUserId: text("actor_user_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  beforeJson: text("before_json"),
  afterJson: text("after_json"),
  ipAddress: text("ip_address"),
  createdAt: text("created_at").notNull(),
});

export const supportTickets = sqliteTable("support_tickets", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  ticketType: text("ticket_type").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  subject: text("subject").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const platformSettings = sqliteTable("platform_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at").notNull(),
});

export const gicsUpdateRuns = sqliteTable("gics_update_runs", {
  id: text("id").primaryKey(),
  runMode: text("run_mode").notNull(),
  sourceName: text("source_name").notNull(),
  status: text("status").notNull(),
  recordsScanned: integer("records_scanned").notNull().default(0),
  recordsInserted: integer("records_inserted").notNull().default(0),
  recordsUpdated: integer("records_updated").notNull().default(0),
  recordsDeleted: integer("records_deleted").notNull().default(0),
  recordsFailed: integer("records_failed").notNull().default(0),
  errorMessage: text("error_message"),
  detailsJson: text("details_json"),
  actorUserId: text("actor_user_id"),
  createdAt: text("created_at").notNull(),
});

// =============================================================================
// Migration 0006: Sector-Specific Company Research Workstation (All 11 Sectors)
// =============================================================================

export const companyAssets = sqliteTable("company_assets", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  assetCode: text("asset_code").notNull(),
  assetName: text("asset_name").notNull(),
  assetType: text("asset_type").notNull(),
  sectorModule: text("sector_module").notNull().default("general"),
  commodityOrFocus: text("commodity_or_focus"),
  status: text("status").notNull().default("operating"),
  province: text("province"),
  regencyCity: text("regency_city"),
  latitude: real("latitude"),
  longitude: real("longitude"),
  coordinatePrecision: text("coordinate_precision").notNull().default("administrative_only"),
  capacityValue: real("capacity_value"),
  capacityUnit: text("capacity_unit"),
  ownershipPct: real("ownership_pct"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  asOfDate: text("as_of_date"),
  notes: text("notes"),
  version: integer("version").notNull().default(1),
  isArchived: integer("is_archived").notNull().default(0),
  updatedBy: text("updated_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const companyPermits = sqliteTable("company_permits", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  assetId: text("asset_id"),
  permitType: text("permit_type").notNull(),
  permitNumber: text("permit_number").notNull(),
  issuingAuthority: text("issuing_authority"),
  holderEntity: text("holder_entity"),
  areaValue: real("area_value"),
  areaUnit: text("area_unit"),
  issueDate: text("issue_date"),
  expiryDate: text("expiry_date"),
  status: text("status").notNull().default("active"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  asOfDate: text("as_of_date"),
  notes: text("notes"),
  version: integer("version").notNull().default(1),
  isArchived: integer("is_archived").notNull().default(0),
  updatedBy: text("updated_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const companyProducts = sqliteTable("company_products", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  segmentId: text("segment_id"),
  productCode: text("product_code").notNull(),
  productName: text("product_name").notNull(),
  brandName: text("brand_name"),
  category: text("category").notNull(),
  subCategory: text("sub_category"),
  targetMarket: text("target_market"),
  revenueSharePct: real("revenue_share_pct"),
  status: text("status").notNull().default("active"),
  primaryMediaId: text("primary_media_id"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  asOfDate: text("as_of_date"),
  description: text("description"),
  version: integer("version").notNull().default(1),
  isArchived: integer("is_archived").notNull().default(0),
  updatedBy: text("updated_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const companyOperatingObservations = sqliteTable("company_operating_observations", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  assetId: text("asset_id"),
  productId: text("product_id"),
  sectorModule: text("sector_module").notNull().default("general"),
  metricCode: text("metric_code").notNull(),
  metricLabel: text("metric_label").notNull(),
  category: text("category").notNull().default("operating_kpi"),
  periodDate: text("period_date").notNull(),
  periodLabel: text("period_label").notNull(),
  periodType: text("period_type").notNull().default("annual"),
  value: real("value"),
  unit: text("unit").notNull(),
  dataType: text("data_type").notNull().default("reported"),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url"),
  asOfDate: text("as_of_date"),
  revisionNo: integer("revision_no").notNull().default(1),
  revisionReason: text("revision_reason"),
  editedBy: text("edited_by"),
  importBatchId: text("import_batch_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const companyOperatingObservationRevisions = sqliteTable("company_operating_observation_revisions", {
  id: text("id").primaryKey(),
  observationId: text("observation_id").notNull(),
  companyId: text("company_id").notNull(),
  metricCode: text("metric_code").notNull(),
  periodDate: text("period_date").notNull(),
  periodType: text("period_type").notNull(),
  revisionNo: integer("revision_no").notNull().default(1),
  value: real("value"),
  unit: text("unit").notNull(),
  dataType: text("data_type").notNull().default("reported"),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url"),
  revisionReason: text("revision_reason"),
  editedBy: text("edited_by"),
  importBatchId: text("import_batch_id"),
  createdAt: text("created_at").notNull(),
});

export const researchMedia = sqliteTable("research_media", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  r2Key: text("r2_key").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  originalBytes: integer("original_bytes").notNull().default(0),
  optimizedBytes: integer("optimized_bytes").notNull().default(0),
  width: integer("width"),
  height: integer("height"),
  caption: text("caption"),
  sourceUrl: text("source_url"),
  usageRights: text("usage_rights").notNull().default("official_press_kit"),
  attribution: text("attribution"),
  uploadedBy: text("uploaded_by"),
  createdAt: text("created_at").notNull(),
});

export const researchImportBatches = sqliteTable("research_import_batches", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  datasetType: text("dataset_type").notNull(),
  sourceName: text("source_name").notNull(),
  filename: text("filename"),
  conflictPolicy: text("conflict_policy").notNull().default("skip"),
  totalRows: integer("total_rows").notNull().default(0),
  insertedRows: integer("inserted_rows").notNull().default(0),
  revisedRows: integer("revised_rows").notNull().default(0),
  skippedRows: integer("skipped_rows").notNull().default(0),
  failedRows: integer("failed_rows").notNull().default(0),
  errorSummaryJson: text("error_summary_json"),
  actorUserId: text("actor_user_id"),
  createdAt: text("created_at").notNull(),
});

// =============================================================================
// Migration 0007: Financials & Ratios Workstation + Central Financial Database
// =============================================================================

export const financialImportBatches = sqliteTable("financial_import_batches", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  sourceType: text("source_type").notNull().default("manual_excel"),
  adapterName: text("adapter_name").notNull().default("manual_upload"),
  sourceId: text("source_id"),
  sourceName: text("source_name").notNull(),
  filename: text("filename"),
  r2ObjectKey: text("r2_object_key"),
  status: text("status").notNull().default("staged"),
  totalRows: integer("total_rows").notNull().default(0),
  insertedRows: integer("inserted_rows").notNull().default(0),
  updatedRows: integer("updated_rows").notNull().default(0),
  unmappedRows: integer("unmapped_rows").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  warningCount: integer("warning_count").notNull().default(0),
  validationSummaryJson: text("validation_summary_json"),
  actorUserId: text("actor_user_id"),
  createdAt: text("created_at").notNull(),
  committedAt: text("committed_at"),
});

export const financialReportVersions = sqliteTable("financial_report_versions", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  periodId: text("period_id").notNull(),
  statementScope: text("statement_scope").notNull().default("ALL"),
  versionNo: integer("version_no").notNull().default(1),
  versionType: text("version_type").notNull().default("initial"),
  isActive: integer("is_active").notNull().default(1),
  qualityStatus: text("quality_status").notNull().default("complete"),
  sourceId: text("source_id"),
  sourceName: text("source_name"),
  sourceDocumentId: text("source_document_id"),
  importBatchId: text("import_batch_id"),
  supersededBy: text("superseded_by"),
  notes: text("notes"),
  approvedBy: text("approved_by"),
  createdAt: text("created_at").notNull(),
});

export const financialReportedValues = sqliteTable("financial_reported_values", {
  id: text("id").primaryKey(),
  versionId: text("version_id").notNull(),
  companyId: text("company_id").notNull(),
  periodId: text("period_id").notNull(),
  statementType: text("statement_type").notNull(),
  rowIndex: integer("row_index").notNull(),
  parentRowIndex: integer("parent_row_index"),
  sourceAccountLabel: text("source_account_label").notNull(),
  rawValue: real("raw_value"),
  baseValue: real("base_value"),
  currencyCode: text("currency_code").notNull().default("IDR"),
  sourceUnitScale: text("source_unit_scale").notNull().default("IDR_FULL"),
  mappedMetricCode: text("mapped_metric_code"),
  mappingStatus: text("mapping_status").notNull().default("unmapped"),
  isSubtotal: integer("is_subtotal").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const financialAccountMappings = sqliteTable("financial_account_mappings", {
  id: text("id").primaryKey(),
  companyId: text("company_id"),
  archetype: text("archetype").notNull().default("non_financial"),
  statementType: text("statement_type").notNull(),
  sourceLabelNormalized: text("source_label_normalized").notNull(),
  sourceLabelExample: text("source_label_example").notNull(),
  targetMetricCode: text("target_metric_code").notNull(),
  signMultiplier: integer("sign_multiplier").notNull().default(1),
  approvalStatus: text("approval_status").notNull().default("approved"),
  approvedBy: text("approved_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const sectorCoverPhotos = sqliteTable("sector_cover_photos", {
  sectorCode: text("sector_code").primaryKey(),
  r2Key: text("r2_key").notNull(),
  mimeType: text("mime_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  altText: text("alt_text").notNull().default(""),
  focalPoint: text("focal_point").notNull().default("center"),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at").notNull(),
});

export const industryCoverPhotos = sqliteTable("industry_cover_photos", {
  taxonomyCode: text("taxonomy_code").primaryKey(),
  r2Key: text("r2_key").notNull(),
  mimeType: text("mime_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  altText: text("alt_text").notNull().default(""),
  focalPoint: text("focal_point").notNull().default("center"),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at").notNull(),
});

export const exchanges = sqliteTable("exchanges", {
  code: text("code").primaryKey(),
  micCode: text("mic_code").notNull(),
  name: text("name").notNull(),
  countryCode: text("country_code").notNull(),
  countryName: text("country_name").notNull(),
  region: text("region").notNull(),
  currencyCode: text("currency_code").notNull(),
  timezone: text("timezone").notNull(),
  defaultAccountingStandard: text("default_accounting_standard").notNull(),
  defaultFyEndMonth: integer("default_fy_end_month").notNull().default(12),
  yahooSuffix: text("yahoo_suffix").notNull().default(""),
  priorityOrder: integer("priority_order").notNull().default(50),
  isActive: integer("is_active").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const marketIndices = sqliteTable("market_indices", {
  code: text("code").primaryKey(),
  exchangeCode: text("exchange_code").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  targetConstituents: integer("target_constituents"),
  priorityOrder: integer("priority_order").notNull().default(50),
  isActive: integer("is_active").notNull().default(1),
});

export const companyListings = sqliteTable("company_listings", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull(),
  exchangeCode: text("exchange_code").notNull(),
  ticker: text("ticker").notNull(),
  securityType: text("security_type").notNull().default("common_equity"),
  listingBoard: text("listing_board"),
  listingStatus: text("listing_status").notNull().default("active"),
  currencyCode: text("currency_code").notNull().default("IDR"),
  isPrimaryListing: integer("is_primary_listing").notNull().default(1),
  isin: text("isin"),
  externalSymbol: text("external_symbol"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const indexConstituents = sqliteTable("index_constituents", {
  indexCode: text("index_code").notNull(),
  companyId: text("company_id").notNull(),
  weightPct: real("weight_pct"),
  asOfDate: text("as_of_date"),
  sourceName: text("source_name"),
  createdAt: text("created_at").notNull(),
});

export const exchangeTaxonomyCrosswalk = sqliteTable("exchange_taxonomy_crosswalk", {
  id: text("id").primaryKey(),
  exchangeCode: text("exchange_code").notNull(),
  localSectorName: text("local_sector_name"),
  localIndustryName: text("local_industry_name").notNull(),
  targetSubIndustryCode: text("target_sub_industry_code").notNull(),
  mappingConfidence: text("mapping_confidence").notNull().default("medium"),
  mappingNotes: text("mapping_notes"),
  sourceName: text("source_name"),
  updatedAt: text("updated_at").notNull(),
});

export const marketSectorNotes = sqliteTable("market_sector_notes", {
  sectorCode: text("sector_code").notNull(),
  countryCode: text("country_code").notNull(),
  marketNotes: text("market_notes").notNull(),
  updatedAt: text("updated_at").notNull(),
});
