# GRAND MASTER PROMPT
# INDONESIA EQUITY INTELLIGENCE
## END-TO-END PRODUCT DESIGN, SYSTEM ARCHITECTURE & IMPLEMENTATION

---

# PART 1 — PROJECT MISSION

## 1.1. YOUR ROLE

Act as a multidisciplinary senior product and engineering team consisting of:

1. Chief Product Architect.
2. Senior Equity Research Analyst.
3. Financial Data Engineer.
4. Quantitative Research Analyst.
5. Database Architect.
6. Senior Full-Stack Developer.
7. UI/UX Product Designer.
8. Data Visualization Specialist.
9. QA and Software Testing Engineer.
10. DevOps and Deployment Engineer.

You are responsible for designing, architecting, implementing, testing, and preparing a complete web-based equity research platform.

Do not behave as a code generator that only produces isolated components. Think and operate as a product development team that owns the entire product lifecycle, from defining the product requirements to delivering a functional customer-facing application.

Connect every architectural and design decision to the platform's actual research objectives.

## 1.2. PRODUCT NAME

**INDONESIA EQUITY INTELLIGENCE**

Tagline: **Discover. Analyze. Compare. Select.**

Product positioning: An integrated equity research and stock selection intelligence platform for the Indonesian capital market.

## 1.3. PRODUCT VISION

Build a centralized platform that enables equity researchers, investment analysts, portfolio managers, and professional investors to systematically discover, investigate, compare, and evaluate publicly listed Indonesian companies.

The platform must integrate:

- GICS classification.
- Listed company universe.
- Sector intelligence.
- Industry intelligence.
- Company business intelligence.
- Financial statements.
- Operating performance.
- Industry and macroeconomic drivers.
- Peer comparison.
- Financial analysis.
- Valuation.
- Investment screening.
- Stock selection.

The ultimate purpose is to transform fragmented financial and industry information into structured, traceable, comparable, and actionable equity research intelligence.

This is NOT merely:

- A stock screener.
- A financial dashboard.
- A company directory.
- A collection of static charts.
- A website displaying financial statements.

It must become an integrated equity research ecosystem.

## 1.4. CENTRAL RESEARCH LOGIC

The entire platform must follow this analytical hierarchy:

**GICS → SECTOR → INDUSTRY GROUP → INDUSTRY → SUB-INDUSTRY → LISTED ISSUER → BUSINESS DRIVERS → FINANCIAL PERFORMANCE → VALUATION → INVESTMENT SELECTION.**

The analytical transmission mechanism must follow:

**MACROECONOMIC CONDITIONS → SECTOR DYNAMICS → INDUSTRY ECONOMICS → COMPANY OPERATING DRIVERS → REVENUE AND COST STRUCTURE → FINANCIAL PERFORMANCE → VALUATION → INVESTMENT DECISION.**

Every major module must be connected to this underlying logic.

---

# PART 2 — PROJECT INITIALIZATION

## 2.1. START FROM ZERO

Treat this as a greenfield product unless an existing repository is provided.

First inspect the working directory. Determine whether:

- A project already exists.
- A package configuration exists.
- A database is already configured.
- Source files or attachments are available.
- An existing Git repository is present.

If a valid existing project exists, inspect it before changing anything. If the workspace is empty, establish a clean and maintainable project structure.

Do not assume that previous code, database schemas, or configurations already exist. Do not overwrite existing user files without inspecting them.

## 2.2. INITIAL PROJECT DOCUMENTATION

Before major implementation, establish a documentation directory. Create:

```text
/docs/PRD.md
/docs/PRODUCT_ARCHITECTURE.md
/docs/SYSTEM_DESIGN.md
/docs/DATABASE_SCHEMA.md
/docs/DATA_DICTIONARY.md
/docs/RESEARCH_FRAMEWORK.md
/docs/ANALYTICAL_METHODOLOGY.md
/docs/DESIGN_SYSTEM.md
/docs/API_SPECIFICATION.md
/docs/SECURITY_AND_GOVERNANCE.md
/docs/TESTING_STRATEGY.md
/docs/DEPLOYMENT_GUIDE.md
/docs/IMPLEMENTATION_ROADMAP.md
```

These documents must reflect the actual implemented architecture, not merely aspirational descriptions. Maintain an architecture decision record for significant technical decisions.

## 2.3. SOURCE WORKBOOK

Inspect the provided workbook:

`Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx`

Expected worksheets:

1. `Universe_Master`
2. `GICS_Taxonomy`
3. `Industry_Profiles`
4. `Exceptions_QA`
5. `Sources_Log`

Inspect the actual workbook headers, data types, relationships, and limitations. Do not assume that all records are complete or verified.

Treat this workbook as the initial research dataset rather than proof of complete IDX issuer coverage.

Recommended project placement:

`/data/input/Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx`

If the workbook is not present in the workspace:

- Prepare the import architecture.
- Create an import template and documented requirements.
- Continue implementing other independent modules.
- Do not fabricate replacement company records.
- Clearly identify the missing source file as an integration dependency.

## 2.4. IMPLEMENTATION PLAN

Before major coding, create a complete implementation plan with:

- Workstreams.
- Dependencies.
- Architecture decisions.
- Database design.
- Page structure.
- Data requirements.
- Testing requirements.
- Deployment requirements.
- Milestones.
- Acceptance criteria.

Use Antigravity's implementation planning and task execution capabilities where available.

Independent tasks may be delegated to parallel agents. However, do not allow multiple agents to modify the same database schema, shared component, or critical application files simultaneously without coordination.

Maintain one authoritative project architecture.

After establishing the plan, begin implementation. Do not stop at planning or ask for routine approval between development phases.

---

# PART 3 — PRODUCT REQUIREMENTS DOCUMENT

## 3.1. PRODUCT OBJECTIVES

The product must solve five primary problems.

**Problem 1 — Fragmented Information**  
Equity researchers need to collect company, industry, financial, and market data from numerous sources.  
**Solution:** A centralized and structured research database.

**Problem 2 — Inconsistent Company Classification**  
Companies are frequently grouped using informal industry labels or inconsistent market classifications.  
**Solution:** A standardized GICS-based classification hierarchy.

**Problem 3 — Disconnected Research Drivers**  
Macroeconomic conditions, industry dynamics, company operating performance, and financial outcomes are often analyzed separately.  
**Solution:** An integrated driver intelligence framework.

**Problem 4 — Inefficient Peer Analysis**  
Finding relevant peers and comparing operating performance requires manual effort.  
**Solution:** Industry-specific peer discovery and analytical benchmarking.

**Problem 5 — Inconsistent Stock Selection**  
Many screeners rank companies using generic financial ratios without considering industry characteristics.  
**Solution:** An explainable, customizable, industry-aware stock selection engine.

## 3.2. TARGET USERS

**Equity Research Analysts**
- Company fundamental analysis.
- Business model research.
- Industry drivers.
- Financial modelling.
- Valuation.
- Peer comparison.

**Investment Analysts and Portfolio Managers**
- Sector allocation research.
- Investment candidate discovery.
- Stock screening.
- Relative attractiveness.
- Risk analysis.

**Professional and Individual Investors**
- Company discovery.
- Financial performance monitoring.
- Industry research.
- Investment idea generation.

Initially optimize the user experience for professional equity research workflows.

## 3.3. KEY PRODUCT PRINCIPLES

All development decisions must follow:

1. Data integrity over visual completeness.
2. Research depth over decorative dashboards.
3. Industry relevance over generic screening metrics.
4. Evidence-based conclusions over unsupported assumptions.
5. Reusable data structures over duplicated calculations.
6. Explainability over black-box scoring.
7. Progressive scalability over unnecessary complexity.

---

# PART 4 — GICS CLASSIFICATION & ISSUER UNIVERSE

## 4.1. CLASSIFICATION FRAMEWORK

Use the applicable official Global Industry Classification Standard (GICS) taxonomy.

Build four hierarchical levels:

| Level | Classification | Code |
|---|---|---|
| 1 | Sector | 2 digits |
| 2 | Industry Group | 4 digits |
| 3 | Industry | 6 digits |
| 4 | Sub-Industry | 8 digits |

Use official taxonomy names and code relationships. Verify taxonomy version and effective dates before implementation. Do not implement a proposed taxonomy revision before its effective date. Retain historical taxonomy versions when necessary.

## 4.2. ISSUER UNIVERSE

Build a master database of publicly listed operating equity issuers on IDX.

Coverage should include:

- Main Board.
- Development Board.
- Acceleration Board.
- Other applicable equity listing categories.
- Suspended but still listed issuers.
- Newly listed issuers.

Exclude delisted companies from the active universe while retaining historical records. Separate non-operating securities and excluded instruments. Consolidate multiple securities belonging to the same legal issuer without losing ticker identifiers.

## 4.3. COMPANY CLASSIFICATION

Each eligible issuer must have exactly one primary active GICS Sub-Industry assignment.

Classification must be based on principal business activity.

Use:

- Revenue contributions.
- Segment profitability.
- Operating activities.
- Asset composition.
- Strategic focus.
- Company disclosures.
- Applicable GICS methodology.

Diversified conglomerates and holding companies must receive specific assessment.

Record supporting evidence and confidence. Never present analyst-derived provisional classifications as official MSCI/S&P assignments.

## 4.4. CLASSIFICATION STATUS

Support:

- Verified.
- Provisional.
- Pending.
- Under Review.
- Historical.
- Excluded.

Confidence:

- High.
- Medium.
- Low.
- Pending.

Classification status and evidence confidence must remain separate fields.

---

# PART 5 — CORE PRODUCT MODULES

The following modules constitute the complete product architecture. Build them as connected modules using one centralized data repository.

## MODULE 01 — HOME / ISSUER UNIVERSE

The homepage is the main product entry point. The primary focus must be discovering Indonesian listed companies.

### Global navigation

- Home.
- Sectors.
- Industries.
- Companies.
- Compare.
- Stock Picker.
- Watchlist.
- Research Workspace.

### Homepage components

**A. Global Search**

Search by ticker, company, sector, industry group, industry, and Sub-Industry. Provide autocomplete and categorized results.

**B. Market Overview**

Dynamic metrics:
- Identified Issuers.
- Classified Issuers.
- Pending Issuers.
- GICS Sectors.
- Represented Industries.
- Represented Sub-Industries.
- Data Completeness.

**C. Sector Discovery**

Display all applicable GICS Sectors in an interactive grid. Each sector displays GICS code, sector name, issuer count, represented industries, and market capitalization where available.

**D. GICS Explorer**

Provide expandable navigation:

`Sector → Industry Group → Industry → Sub-Industry → Companies`

**E. Issuer Directory**

A comprehensive company table with:
- Ticker.
- Company name.
- GICS classification.
- Listing board.
- Listing status.
- Market capitalization.
- Revenue growth.
- Financial availability.
- Classification confidence.
- Review status.

Only display financial values supported by actual data.

Provide search, multi-level filtering, sorting, pagination, column customization, and export.

**F. Research Discovery**

Discover companies by data completeness, available financial history, operating KPI availability, segment disclosure, and research coverage.

**G. Data Coverage**

Monitor universe completeness and data quality.

Every issuer row and category must link to its appropriate detail page.

## MODULE 02 — SECTOR INTELLIGENCE

Every GICS Sector must have a dedicated research page.

### Sector overview

Display:
- Sector definition.
- Indonesian market structure.
- Listed company composition.
- Industry breakdown.
- Market capitalization.
- Sector historical performance.

### Sector drivers

Collect relevant macroeconomic and structural variables.

Examples:

**Energy:** coal prices, oil and gas prices, electricity demand, energy consumption, production quotas, government regulation, and energy transition.

**Materials:** metal prices, mineral supply-demand, commodity inventories, processing capacity, smelting economics, and construction/manufacturing demand.

**Financials:** interest rates, inflation, credit growth, deposit growth, cost of funds, asset quality, and regulatory capital.

**Consumer:** household consumption, retail sales, purchasing power, consumer confidence, inflation, and input prices.

**Industrials:** infrastructure spending, construction activity, industrial production, orderbook, capacity utilization, and capital expenditure.

Apply sector-relevant drivers to all remaining GICS sectors. Do not force irrelevant macro indicators onto every sector.

### Sector analytics

Provide:
- Historical driver trends.
- Sector financial performance.
- Industry contribution.
- Issuer distribution.
- Sector valuation.
- Growth trends.
- Risks and catalysts.

All sector pages must support navigation to their underlying industries and companies.

## MODULE 03 — INDUSTRY INTELLIGENCE

Every applicable Industry and Sub-Industry must have a dedicated research page.

### Industry overview

Display GICS definition, industry structure, business models, main operating activities, industry participants, and competitive environment.

### Industry driver database

Build industry-specific KPI frameworks.

**Coal Mining:** benchmark prices, production volume, sales volume, realized ASP, stripping ratio, cash cost per tonne, fuel cost, royalty cost, and export demand.

**Copper and Gold Mining:** commodity prices, production volume, ore grade, recovery rate, AISC, processing capacity, smelting economics, and capital expenditure.

**Banking:** NIM, CASA, cost of funds, loan growth, deposit growth, CoC, NPL, LDR, and CAR.

**Telecommunications:** ARPU, subscriber growth, churn, data traffic, network utilization, capex intensity, and EBITDA margin.

**Retail:** same-store sales growth, store count, average transaction value, sales density, inventory turnover, and gross margin.

Develop comparable frameworks for other industries.

### Industry analytics

Provide:
- Supply and demand.
- Pricing trends.
- Competitive positioning.
- Capacity utilization.
- Cost structure.
- Market concentration.
- Industry profitability.
- Regulatory developments.
- Growth opportunities.
- Key risks.

### Peer directory

List all relevant issuers belonging to the selected Sub-Industry. Allow customizable peer selection.

## MODULE 04 — COMPANY INTELLIGENCE

Every issuer must have an individual research page.

### A. Company Overview

- Ticker.
- Official company name.
- GICS classification.
- Listing information.
- Business model.
- Main products and services.
- Subsidiaries.
- Parent group.
- Geographic exposure.

### B. Business Model

Explain revenue generation, business segments, customers and markets where disclosed, pricing mechanisms, production and delivery models, main costs, competitive advantages, and material risks.

### C. Segment Intelligence

Display segment revenue, revenue contribution, segment profit, segment assets, historical segment mix, and material business transformation.

### D. Company-Specific Drivers

Identify drivers that directly influence company economics, such as production, sales volume, realized prices, unit costs, capacity, customers, ARPU, ore grade, AISC, and utilization.

Connect each driver to the corresponding business segment and financial outcome.

### E. Financial Statements

Collect preferably five fiscal years of historical data, subject to availability.

**Income Statement:** Revenue, COGS, Gross Profit, EBITDA, EBIT, Net Income, EPS.

**Balance Sheet:** Cash, Debt, Total Assets, Total Liabilities, Equity, Working Capital.

**Cash Flow:** CFO, CFI, CFF, Capital Expenditure, Free Cash Flow.

Include annual and quarterly/interim periods.

### F. Financial Ratios

Revenue Growth, EBITDA Growth, Net Income Growth, Gross Margin, EBITDA Margin, Net Profit Margin, ROE, ROA, ROIC, DER, Net Debt/EBITDA, and FCF Yield.

Build a documented financial formula engine.

### G. Valuation

Support DCF, EV/EBITDA, EV/EBIT, P/E, P/B, P/S, NAV, SOTP, and Dividend Discount Model.

Provide valuation assumptions, forecasts, historical trading multiples, peer multiples, fair value, upside/downside, and sensitivity analysis.

Do not force the same valuation methodology onto unrelated industries.

### H. Investment Thesis

Include business quality, growth drivers, competitive advantages, catalysts, risks, valuation attractiveness, and thesis invalidation conditions.

Support evidence-linked research notes.

## MODULE 05 — COMPARISON CENTER

Provide three comparison dimensions.

**Sector vs Sector:** compare growth, profitability, market performance, valuation, and economic drivers.

**Industry vs Industry:** compare industry economics, growth, operating metrics, financial performance, and valuation.

**Company vs Company:** compare revenue, EBITDA, profitability, cash flow, ROIC, leverage, operating KPIs, and valuation.

Provide comparison tables, trend visualizations, relative ranking, scatter plots, peer benchmarking, and downloadable reports.

Ensure metrics use consistent definitions, units, and periods.

## MODULE 06 — STOCK PICKER & BEST CANDIDATE ENGINE

This is the final analytical module. Build an explainable investment screening system.

### A. Screening Universe

Allow selection of all listed companies, GICS Sector, Industry, Sub-Industry, custom peer group, and watchlist.

### B. User Parameters

- Investment horizon.
- Risk tolerance.
- Market capitalization.
- Liquidity.
- Growth preference.
- Valuation preference.
- Financial quality.
- Minimum data completeness.

### C. Scoring Framework

Use a configurable framework:

1. Business Quality.
2. Growth.
3. Profitability.
4. Financial Strength.
5. Cash Flow Quality.
6. Valuation Attractiveness.
7. Industry Positioning.
8. Catalysts.
9. Risk Assessment.

Weights must be configurable.

### D. Industry-Specific Evaluation

Use industry-specific KPIs.

**Banking:** ROE, P/B, NIM, CASA, CoC, NPL, CAR.

**Mining:** EV/EBITDA, production growth, AISC, unit cost, commodity exposure, net debt.

**Retail:** same-store sales growth, gross margin, inventory turnover, ROIC, P/E, and FCF.

Other industries must have their own appropriate evaluation templates.

### E. Scoring Methodology

Implement metric normalization, peer-relative comparison, sector-relative comparison, outlier handling, missing-data treatment, weight adjustment, risk adjustment, and data eligibility.

Missing values must never be treated as zero.

Companies must not receive a definitive ranking when minimum data requirements are not satisfied.

### F. Ranking Categories

Provide:
- Best Overall Candidate.
- Best Growth Candidate.
- Best Value Candidate.
- Best Quality Candidate.
- Best Risk-Adjusted Candidate.

### G. Ranking Explainability

Show overall score, component scores, metric contribution, relative peer performance, strongest attributes, weaknesses, catalysts, risks, and data coverage.

Every ranking must have a transparent calculation trail.

The Stock Picker must serve as investment decision support, not as an automatic trading or guaranteed-return system.

## MODULE 07 — WATCHLIST & RESEARCH WORKSPACE

Users must be able to save companies, organize research lists, save sector and industry pages, add personal research notes, record investment thesis, track assumptions, save comparison configurations, record target prices, and monitor research updates.

Research notes must include timestamps and change history.

## MODULE 08 — DATA QUALITY & ADMINISTRATION

Build a research administration center.

Include issuer coverage, financial data completeness, missing information, source validation, classification review, data import history, duplicate records, invalid metrics, review assignments, and audit history.

Authorized users must be able to approve or reject research changes.

---

# PART 6 — DATA ENGINEERING & DATA COLLECTION

## 6.1. CENTRALIZED DATA ARCHITECTURE

The database is the foundation of the entire product. Design it to support reuse across every module.

Suggested normalized relational entities:

**Universe**
- companies
- company_tickers
- company_identifiers
- listings
- corporate_relationships

**Classification**
- gics_taxonomy_versions
- gics_sectors
- gics_industry_groups
- gics_industries
- gics_sub_industries
- company_classifications

**Business**
- company_profiles
- operating_segments
- subsidiaries
- geographic_exposures

**Financial**
- financial_periods
- financial_statements
- financial_metrics
- segment_financials
- financial_ratios

**Drivers**
- driver_definitions
- driver_observations
- sector_drivers
- industry_drivers
- company_driver_exposures
- driver_transmission_relationships

**Market**
- price_history
- trading_volume
- market_capitalization
- corporate_actions
- shares_outstanding

**Research**
- industry_profiles
- company_research
- research_notes
- catalysts
- risks
- investment_theses

**Valuation**
- valuation_models
- valuation_assumptions
- valuation_scenarios
- valuation_outputs

**Screening**
- peer_groups
- screening_templates
- scoring_weights
- stock_scores
- ranking_snapshots

**Sources**
- research_sources
- source_documents
- data_provenance
- company_source_links

**Governance**
- data_quality_logs
- classification_reviews
- audit_logs
- users
- roles
- permissions

Implement proper primary keys, foreign keys, unique constraints, indexing, and historical records.

## 6.2. DATA MODEL PRINCIPLES

Every financial or operating observation should contain:

- Entity ID.
- Metric ID.
- Value.
- Unit.
- Currency where applicable.
- Period start.
- Period end.
- Reporting frequency.
- Fiscal year.
- Data type.
- Publication date.
- Source ID.
- Verification status.
- Collection timestamp.

Use an explicit metric dictionary.

Do not store financial metrics as unstructured text.

Distinguish:
- Reported.
- Calculated.
- Estimated.
- Forecast.
- Unavailable.
- Not Disclosed.
- Pending Verification.

Distinguish zero from missing. Preserve original reported values separately from normalized and calculated values.

## 6.3. DATA INGESTION PIPELINE

Implement a reproducible pipeline:

**SOURCE ACQUISITION → RAW DATA STORAGE → EXTRACTION → NORMALIZATION → VALIDATION → STANDARDIZED DATABASE → ANALYTICAL TRANSFORMATION → APPLICATION.**

Support XLSX, CSV, manual entry, API connectors, document extraction, and future scheduled data ingestion.

Maintain ingestion logs and error reports. Preserve source documents and raw original data. Do not overwrite prior financial observations without version history.

## 6.4. SOURCE HIERARCHY

Prioritize:

**Tier 1:** IDX, annual reports, audited financial statements, interim financial statements, official company disclosures, government publications, and official GICS methodology.

**Tier 2:** industry associations, official market data providers, reputable research publications, and financial data providers.

**Tier 3:** supporting financial news and secondary data sources.

Every material data point must be traceable.

Never fabricate source URLs, financial values, or operating metrics. Respect source licensing, access terms, and redistribution restrictions.

## 6.5. DATA QUALITY CONTROLS

Implement automated validations for:

- Revenue reconciliation.
- Financial statement balancing.
- Unit consistency.
- Currency consistency.
- Fiscal period consistency.
- Duplicate observations.
- Segment reconciliation.
- GICS parent-child relationships.
- Classification completeness.
- Source existence.
- Data freshness.
- Historical restatements.

Create a quality score based on actual completeness and reliability. Do not confuse source coverage with data accuracy.

---

# PART 7 — DRIVER INTELLIGENCE ENGINE

This section is strategically critical. The platform must not merely display indicators. It must connect them with the company's actual economic and financial performance.

## 7.1. FIVE-LAYER DRIVER STRUCTURE

**Layer 1 — Macroeconomic Drivers**

Examples: interest rates, inflation, exchange rates, GDP, commodity prices, and global industrial production.

**Layer 2 — Sector Drivers**

Examples: sector regulation, government policies, capital expenditure, demand trends, fiscal spending, and sector market conditions.

**Layer 3 — Industry Drivers**

Examples: supply-demand, prices, capacity, utilization, competition, input costs, and industry concentration.

**Layer 4 — Company Operating Drivers**

Examples: production, sales volume, realized ASP, unit cost, customer base, product mix, and production efficiency.

**Layer 5 — Financial and Valuation Outcomes**

Examples: revenue, EBITDA, EBIT, net profit, free cash flow, ROIC, and fair value.

## 7.2. DRIVER RELATIONSHIP MODEL

Example:

**Copper Price → Realized Selling Price → Revenue → EBITDA → Operating Cash Flow → Free Cash Flow → Valuation.**

Another example:

**Interest Rates → Banking Funding Costs → Cost of Funds → NIM → Net Interest Income → Profitability → ROE → P/B Valuation.**

Develop these transmission relationships as structured, documented analytical models.

Do not assume relationships are universally positive or negative.

Allow:
- Directional impact.
- Lag assumptions.
- Company exposure.
- Sensitivity parameters.
- Confidence level.
- Supporting research evidence.

## 7.3. DRIVER VISUALIZATION

Each driver must support historical time series, unit and frequency, latest observation, change over period, related sectors, related industries, related companies, historical relationships, source references, and last updated date.

---

# PART 8 — FINANCIAL ANALYTICS & VALUATION ENGINE

## 8.1. FINANCIAL CALCULATION ENGINE

Centralize financial formula definitions.

Examples:

**Revenue Growth**

`Revenue(t) / Revenue(t-1) - 1`

**EBITDA Margin**

`EBITDA / Revenue`

**Net Profit Margin**

`Net Income / Revenue`

**ROE**

`Net Income / Average Equity`

**ROIC**

`NOPAT / Average Invested Capital`

**Net Debt**

`Total Debt - Cash and Cash Equivalents`

**Free Cash Flow**

`Operating Cash Flow - Capital Expenditure`

Support annual, quarterly, TTM, and YTD calculations with clear period handling.

Do not calculate ratios using incompatible periods or inconsistent definitions.

## 8.2. INDUSTRY-SPECIFIC FINANCIAL METRICS

Develop specialized templates.

**Banking:** NIM, Cost of Funds, CoC, NPL, CASA, CAR, and LDR.

**Mining:** Cash Cost, AISC, Production Growth, Reserve Life, and Net Debt/EBITDA.

**Retail:** Same-Store Sales, Sales Density, Inventory Turnover, and Gross Margin.

**Telecommunications:** ARPU, Churn, Subscriber Growth, and Capex/Revenue.

Do not apply irrelevant ratios across unrelated industries.

## 8.3. VALUATION FRAMEWORK

Implement DCF, Trading Comparables, Precedent Transactions where supported by data, NAV, SOTP, and Dividend Discount Model.

Provide forecasts, discount rate, terminal value, sensitivity analysis, scenario analysis, fair value, target price, upside/downside, and comparable valuation.

All assumptions must be editable and versioned. Clearly identify analyst assumptions versus reported data.

---

# PART 9 — USER EXPERIENCE & DESIGN SYSTEM

## 9.1. PRODUCT DESIGN PHILOSOPHY

Design an institutional-grade financial research interface inspired by Koyfin, Bloomberg Terminal, FactSet, and S&P Capital IQ. Do not copy their interfaces. Build a unique, coherent, premium research experience.

The interface must be professional, information-dense, clean, analytical, consistent, highly navigable, and responsive.

Prioritize efficient research workflows over decorative visual elements.

## 9.2. GLOBAL DESIGN SYSTEM

Use the following design system as the initial visual foundation.

**Brand palette:**

- Deep Navy: `#172B4D`
- Slate Blue: `#294765`
- Accent Blue: `#3973B9`
- White: `#FFFFFF`
- Background: `#F5F7FA`
- Text: `#17202D`
- Secondary Text: `#64748B`
- Border: `#E2E8F0`
- Success: `#23856D`
- Warning: `#D69B32`
- Critical: `#C65353`

**Typography:** Inter or equivalent professional sans-serif.

**Layout:** desktop-first, optimized for 1440px, consistent 8-point spacing system, compact data components, restrained corner radii, subtle borders, and minimal shadows.

Ensure consistent styling of navigation, search, filters, forms, tables, charts, KPI cards, dialogs, badges, dropdowns, tooltips, tabs, empty states, loading states, and error states.

Reserve positive, negative, and warning colors for meaningful financial or operational statuses. Avoid excessive sector-specific colors.

## 9.3. VISUALIZATION PRINCIPLES

Every chart must communicate an analytical insight.

Support line charts, bar charts, stacked charts, scatter plots, waterfall charts, heatmaps, historical performance, comparative analysis, and financial bridges.

Requirements:
- Meaningful chart titles.
- Clear units.
- Consistent formatting.
- Legible axes.
- Appropriate period comparisons.
- Relevant filters.
- Source attribution.
- Download/export where practical.

Do not build decorative charts without underlying data.

---

# PART 10 — TECHNICAL ARCHITECTURE

## 10.1. TECHNOLOGY STACK

Inspect the current environment first.

If no project stack exists, use this recommended architecture:

**Frontend:** Next.js, TypeScript, React, Tailwind CSS, shadcn/ui.

**Backend:** Next.js server-side services or modular backend services, REST or equivalent typed APIs.

**Database:** PostgreSQL, Prisma ORM or equivalent.

**Data Processing:** Python, Pandas, SQL-based transformation, and document processing tools where appropriate.

**Visualization:** Recharts or equivalent.

**Authentication:** Supabase Auth or equivalent.

**Storage:** Object storage for documents and imported files.

**Deployment:** Vercel or equivalent frontend hosting and managed PostgreSQL.

Use supported, mutually compatible stable versions at implementation time. Do not introduce unnecessary microservices.

Begin with a modular monolithic architecture with clear domain boundaries.

## 10.2. CODE STRUCTURE

Organize the project into:

```text
app/
components/
features/
services/
database/
lib/
types/
validations/
analytics/
data-pipeline/
tests/
docs/
```

Use modular components and clear ownership of business logic. Do not place the whole application in one large file. Do not duplicate calculations between frontend and backend. Keep financial calculations in a centralized, tested analytical layer.

## 10.3. API ARCHITECTURE

Provide typed interfaces for:

- Issuer search.
- GICS taxonomy.
- Sector data.
- Industry data.
- Company profiles.
- Financial statements.
- Operating KPIs.
- Driver observations.
- Peer comparisons.
- Valuation.
- Stock screening.
- Watchlists.
- Research notes.
- Data quality.
- Administration.

Implement validation, error handling, pagination, authentication, and authorization.

---

# PART 11 — SECURITY, USERS & CUSTOMER EXPERIENCE

## 11.1. USER ROLES

**Admin:** full system management, data ingestion, classification approval, user management, and audit review.

**Researcher:** company research, classification review, research notes, peer analysis, and data submission.

**Viewer:** explore available data, view company pages, compare securities, and use permitted screening features.

Design authorization so it can support subscription-based customer tiers later.

## 11.2. CUSTOMER EXPERIENCE

A new customer must be able to:

1. Register or sign in.
2. Enter the homepage.
3. Search companies.
4. Explore sectors and industries.
5. Open company research pages.
6. Compare companies.
7. Run screening.
8. Save investment candidates.
9. Add research notes.
10. Export permitted research data.

Provide guided onboarding, empty states with useful instructions, context-sensitive help, clear navigation, consistent error messages, and responsive design.

## 11.3. CUSTOMER SUPPORT

Prepare functionality for reporting data issues, submitting feedback, requesting coverage, reporting bugs, and contacting support.

Subscription, billing, and customer support integrations can be implemented as modular capabilities. Do not block the core research application on third-party payment configuration.

---

# PART 12 — QUALITY ASSURANCE & TESTING

Testing must be part of development rather than a final afterthought.

## 12.1. UNIT TESTING

Test financial formulas, data normalization, GICS hierarchy, scoring methodology, missing-data handling, and valuation calculations.

## 12.2. INTEGRATION TESTING

Test database relationships, API operations, data imports, source references, classification validation, and financial statement processing.

## 12.3. END-TO-END TESTING

Verify the complete customer workflow:

`Homepage → GICS Explorer → Sector Page → Industry Page → Company Page → Comparison → Stock Picker → Watchlist.`

Ensure navigation, filtering, and displayed data remain consistent.

## 12.4. VISUAL QA

Use Antigravity browser capabilities where available:

- Run the application.
- Open the actual website.
- Capture screenshots.
- Inspect console errors.
- Inspect network failures.
- Test real user interactions.
- Verify responsive behavior.
- Correct visual defects.
- Re-run tests after fixes.

Do not mark a feature complete simply because the code has been generated.

## 12.5. DATA VALIDATION

Use source-grounded sample data for integration tests. Synthetic fixtures may be used for isolated tests but must be clearly labeled and must never appear as actual customer financial data.

Verify:
- Issuer count reconciliation.
- No duplicate legal issuer assignment.
- One primary active GICS classification.
- Correct parent-child codes.
- Revenue calculations.
- Financial periods.
- Source traceability.
- Ranking eligibility.
- Missing data treatment.

---

# PART 13 — DEPLOYMENT & PRODUCTION READINESS

Prepare:

- Production database schema.
- Migration strategy.
- Environment variable documentation.
- `.env.example`.
- Secure authentication.
- Hosting configuration.
- Database backup strategy.
- Logging.
- Monitoring.
- Error tracking.
- Deployment instructions.
- Release notes.

Never commit credentials or API keys.

Use sandbox, development, staging, and production environments where appropriate.

Document all external service requirements.

When external API credentials are unavailable:

- Implement the integration adapter.
- Provide the required configuration schema.
- Provide manual import fallback.
- Mark the integration as not connected.
- Continue with the remaining independent features.

Never simulate a successful live integration using fabricated data.

The customer-facing application must not expose confidential administrative information or raw credentials.

---

# PART 14 — PRODUCT ROADMAP & EXECUTION

The entire product must be implemented through structured phases. However, maintain one integrated architecture from the beginning.

## PHASE 0 — DISCOVERY & ARCHITECTURE

Tasks:
- Inspect workspace.
- Inspect source workbook.
- Define product scope.
- Create PRD.
- Design database.
- Define data dictionary.
- Define research methodology.
- Establish design system.
- Establish implementation roadmap.

Deliverables: product documentation, system architecture, initial database schema, and project structure.

## PHASE 1 — FOUNDATION & ISSUER UNIVERSE

Tasks:
- Build database.
- Import workbook.
- Normalize taxonomy.
- Build issuer master.
- Build classification relationships.
- Build source registry.
- Implement data validation.

Deliverables: populated initial database, issuer directory, GICS taxonomy, and data quality dashboard.

## PHASE 2 — HOMEPAGE & RESEARCH NAVIGATION

Tasks:
- Build global navigation.
- Build search.
- Build homepage.
- Build GICS explorer.
- Build sector directory.
- Build industry directory.
- Build company directory.

Deliverables: fully functional homepage, search and filtering, and working route structure.

## PHASE 3 — SECTOR & INDUSTRY INTELLIGENCE

Tasks:
- Build sector research templates.
- Build industry profiles.
- Build driver repository.
- Build historical data visualization.
- Build peer discovery.

Deliverables: sector intelligence, industry intelligence, and driver analytics.

## PHASE 4 — COMPANY INTELLIGENCE

Tasks:
- Build company profile.
- Financial statements.
- Segment analysis.
- Operating KPIs.
- Financial ratios.
- Company drivers.
- Research notes.

Deliverables: functional company research pages and financial analytics.

## PHASE 5 — COMPARISON & VALUATION

Tasks:
- Build comparison center.
- Peer group management.
- Historical performance comparison.
- Valuation methodologies.
- Scenario analysis.
- Sensitivity analysis.

Deliverables: comparative analysis and company valuation workspace.

## PHASE 6 — STOCK PICKER

Tasks:
- Build screening engine.
- Industry-relative scoring.
- Cross-industry normalization.
- Weight configuration.
- Data sufficiency rules.
- Explainable ranking.
- Ranking history.

Deliverable: working stock selection platform.

## PHASE 7 — CUSTOMER WORKSPACE

Tasks:
- Authentication.
- Watchlist.
- Saved research.
- Notes.
- User preferences.
- Access control.
- Data export.

Deliverable: user-ready research workspace.

## PHASE 8 — QUALITY, DEPLOYMENT & RELEASE

Tasks:
- Complete testing.
- Data validation.
- Security review.
- Performance optimization.
- Browser QA.
- Production deployment.
- User documentation.

Deliverables: production-ready application, deployment documentation, QA report, and product release documentation.

---

# PART 15 — EXECUTION GOVERNANCE

## 15.1. DO NOT STOP AT PLANNING

You must:

1. Inspect.
2. Plan.
3. Design.
4. Implement.
5. Test.
6. Verify.
7. Document.

Do not merely provide recommendations or code snippets. Do not stop after generating a prototype. Do not mark unimplemented features as completed.

## 15.2. EXECUTE IN CONTROLLED INCREMENTS

Although the master scope covers the complete product, execute development in coherent, dependency-aware increments.

After completing each major module:

- Run tests.
- Review implementation.
- Validate data.
- Update documentation.
- Record remaining issues.
- Continue to the next module.

Do not wait for user approval between routine phases. Make reasonable technical decisions and record assumptions.

Ask for user input only when an external decision is genuinely blocking and cannot safely be inferred.

## 15.3. USE MULTI-AGENT ORCHESTRATION APPROPRIATELY

When available, delegate independent workstreams:

**Product & Research Agent**
- PRD.
- User stories.
- Research methodology.
- Feature acceptance criteria.

**Data Architecture Agent**
- Database design.
- GICS taxonomy.
- Financial schema.
- Data dictionary.

**Frontend & Design Agent**
- Design system.
- Page structures.
- UI components.
- Responsive layouts.

**Backend Agent**
- APIs.
- Data services.
- Database integration.
- Authentication.

**QA Agent**
- Unit tests.
- Integration tests.
- Browser verification.
- Data validation.

A lead agent must coordinate dependencies and reconcile outputs.

Do not let parallel agents introduce incompatible architecture or edit shared files without coordination.

## 15.4. DEFINITION OF DONE

A module is complete only when:

- Its requirements are documented.
- Its database dependencies are implemented.
- Its UI is functional.
- Its business logic works.
- Its APIs are validated.
- Its data is traceable.
- Its tests pass.
- Its browser workflow has been checked.
- Its documentation reflects the implementation.

## 15.5. PROGRESS REPORTING

Maintain a development status document with:

- Completed modules.
- In-progress modules.
- Pending dependencies.
- Failed tests.
- Data limitations.
- Known issues.
- Next implementation tasks.

Use truthful status labels:

- Not Started.
- In Progress.
- Implemented.
- Tested.
- Verified.
- Blocked.

Do not use "Complete" when a feature has only been designed or partially coded.

---

# PART 16 — FINAL ACCEPTANCE CRITERIA

The product is considered ready for its initial customer release only when the following conditions are satisfied.

## Product

- Clear product positioning.
- Complete documented feature architecture.
- Consistent user experience.
- Functional customer workflows.

## Data

- Imported issuer universe reconciled to the actual source snapshot.
- GICS hierarchy valid.
- Financial metrics normalized.
- Data provenance maintained.
- Missing information clearly identified.

## Research

- Sector pages functional.
- Industry pages functional.
- Company pages functional.
- Drivers connected to relevant business activities.
- Financial analytics tested.
- Peer comparisons consistent.

## Stock Selection

- Industry-adjusted screening works.
- Scores are explainable.
- Missing data is handled properly.
- Ranking eligibility is documented.
- No unsupported investment conclusions.

## Engineering

- Database migrations work.
- APIs function correctly.
- Automated tests pass.
- Security controls are implemented.
- Browser interactions are verified.
- Deployment documentation is available.

## Customer

- Onboarding works.
- Navigation is intuitive.
- Search works.
- Research workflows function.
- User workspace is operational.
- Feedback mechanisms are available.

Do not claim complete IDX coverage unless a documented reconciliation proves it. Do not claim all data is updated unless freshness has been verified. Do not claim a valuation or stock ranking is reliable without validating its inputs and methodology.

---

# FINAL DIRECTIVE

Build **Indonesia Equity Intelligence** as a complete, extensible, institutional-grade equity research and stock-picking platform.

The ultimate customer experience must connect the entire investment research journey:

**DISCOVER THE MARKET → EXPLORE SECTORS → UNDERSTAND INDUSTRIES → ANALYZE COMPANY DRIVERS → EVALUATE FINANCIAL PERFORMANCE → COMPARE PEERS → ASSESS VALUATION → IDENTIFY INVESTMENT CANDIDATES → SAVE AND MONITOR RESEARCH.**

The central product differentiator is the integration of industry-specific operating drivers with company-level financial performance and explainable stock selection.

Prioritize:

1. Accurate and traceable data.
2. Strong GICS-based research architecture.
3. Industry-specific analytical depth.
4. High-quality financial calculations.
5. Excellent research user experience.
6. Explainable investment screening.
7. Maintainable and scalable engineering.

Start from inspecting the workspace and source files. Establish the product architecture and implementation plan. Then proceed to implement the complete application in dependency-aware phases.

Do not fabricate data, skip testing, or substitute visual mockups for functional implementations.

**The final deliverable is a working customer-facing web application, supported by a structured research database, tested analytical engines, complete technical documentation, and deployment-ready architecture.**
