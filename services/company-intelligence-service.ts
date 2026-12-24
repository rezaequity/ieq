import { env } from "cloudflare:workers";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  catalysts,
  companies,
  companyLatestSnapshots,
  companyResearch,
  financialPeriods,
  geographicExposures,
  marketCapitalization,
  operatingSegments,
  risks,
  subsidiaries,
} from "@/database/schema";
import { getArchetypeMetricPolicy } from "@/lib/archetypes";
import { ensureDriverBlueprintSchema } from "@/services/driver-rebalance-service";
import type { CompanyFinancialsQuery } from "@/validations/financials";

export interface FinancialPeriodSummary {
  id: string;
  label: string;
  reportingFrequency: string;
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  unitScale: string;
  isAudited: number;
  isRestated: number;
}

export interface FinancialMetricCell {
  periodId: string;
  metricCode: string;
  metricName: string;
  category: string;
  value: number | null;
  unit: string;
  currencyCode: string | null;
  dataType: string;
  verificationStatus: string;
  sourceId: string | null;
}

export interface FinancialRatioCell {
  periodId: string;
  metricCode: string;
  metricName: string;
  value: number | null;
  valueFormat: string;
  normalizationCurrency: string;
  fxRateUsed: number | null;
  balanceBasis: string;
  formulaVersion: string;
  calcNote: string | null;
}

export async function getCompanyFinancials(
  tickerRaw: string,
  options: CompanyFinancialsQuery = { frequency: "annual", currency: "reported" }
) {
  const ticker = tickerRaw.trim().toUpperCase();
  const db = getDb();

  const [company] = await db
    .select({
      id: companies.id,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
      reportingCurrency: companies.reportingCurrency,
    })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker))
    .limit(1);

  if (!company) return null;

  const [snapshotRows, periodRows, mcapRows] = await Promise.all([
    db
      .select({
        accountingArchetype: companyLatestSnapshots.accountingArchetype,
        subIndustryCode: companyLatestSnapshots.subIndustryCode,
        subIndustryName: companyLatestSnapshots.subIndustryName,
      })
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.companyId, company.id))
      .limit(1),
    db
      .select()
      .from(financialPeriods)
      .where(
        and(
          eq(financialPeriods.companyId, company.id),
          eq(financialPeriods.reportingFrequency, options.frequency)
        )
      )
      .orderBy(
        asc(financialPeriods.fiscalYear),
        asc(financialPeriods.fiscalQuarter),
        desc(financialPeriods.isRestated)
      ),
    db
      .select()
      .from(marketCapitalization)
      .where(eq(marketCapitalization.companyId, company.id))
      .orderBy(desc(marketCapitalization.asOfDate))
      .limit(1),
  ]);

  const archetype = snapshotRows[0]?.accountingArchetype ?? "non_financial";
  const archetypePolicy = getArchetypeMetricPolicy(archetype);

  // Deduplicate keeping highest is_restated per (fy, fq)
  const dedupedPeriods: FinancialPeriodSummary[] = [];
  const seen = new Set<string>();
  for (const p of periodRows) {
    const key = `${p.fiscalYear}-${p.fiscalQuarter ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dedupedPeriods.push({
      id: p.id,
      label: p.fiscalQuarter ? `${p.fiscalYear}Q${p.fiscalQuarter}` : `FY${p.fiscalYear}`,
      reportingFrequency: p.reportingFrequency,
      fiscalYear: p.fiscalYear,
      fiscalQuarter: p.fiscalQuarter,
      periodEnd: p.periodEnd,
      currencyCode: p.currencyCode,
      unitScale: p.unitScale,
      isAudited: p.isAudited,
      isRestated: p.isRestated,
    });
  }

  if (dedupedPeriods.length === 0) {
    return {
      company,
      archetypePolicy,
      requestedFrequency: options.frequency,
      requestedCurrency: options.currency,
      latestMarketCap: mcapRows[0] ?? null,
      periods: [] as FinancialPeriodSummary[],
      statements: {
        income_statement: [] as FinancialMetricCell[],
        balance_sheet: [] as FinancialMetricCell[],
        cash_flow: [] as FinancialMetricCell[],
        banking_kpi: [] as FinancialMetricCell[],
        operating_kpi: [] as FinancialMetricCell[],
      },
      ratios: [] as FinancialRatioCell[],
      segments: [] as Array<Record<string, unknown>>,
    };
  }

  const [metricsRes, ratiosRes, segmentsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
        fm.period_id AS periodId,
        fm.metric_code AS metricCode,
        md.metric_name AS metricName,
        md.category,
        fm.value,
        fm.unit,
        fm.currency_code AS currencyCode,
        fm.data_type AS dataType,
        fm.verification_status AS verificationStatus,
        fm.source_id AS sourceId
       FROM financial_metrics fm
       JOIN metric_dictionary md ON md.metric_code = fm.metric_code
       INNER JOIN (
         SELECT period_id, metric_code, MAX(version_no) AS max_ver
         FROM financial_metrics
         WHERE company_id = ? AND verification_status != 'rejected'
         GROUP BY period_id, metric_code
       ) latest
         ON latest.period_id = fm.period_id
        AND latest.metric_code = fm.metric_code
        AND latest.max_ver = fm.version_no
       WHERE fm.company_id = ? AND fm.verification_status != 'rejected'
       ORDER BY md.category ASC, fm.metric_code ASC`
    )
      .bind(company.id, company.id)
      .all<FinancialMetricCell>(),
    env.DB.prepare(
      `SELECT
        fr.period_id AS periodId,
        fr.metric_code AS metricCode,
        md.metric_name AS metricName,
        fr.value,
        md.value_format AS valueFormat,
        fr.normalization_currency AS normalizationCurrency,
        fr.fx_rate_used AS fxRateUsed,
        fr.balance_basis AS balanceBasis,
        fr.formula_version AS formulaVersion,
        fr.calc_note AS calcNote
       FROM financial_ratios fr
       JOIN metric_dictionary md ON md.metric_code = fr.metric_code
       WHERE fr.company_id = ?
       ORDER BY fr.metric_code ASC`
    )
      .bind(company.id)
      .all<FinancialRatioCell>(),
    env.DB.prepare(
      `SELECT
        sf.period_id AS periodId,
        fp.fiscal_year AS fiscalYear,
        os.segment_code AS segmentCode,
        os.segment_name AS segmentName,
        os.mapped_sub_industry_code AS mappedSubIndustryCode,
        sf.revenue,
        sf.revenue_share_pct AS revenueSharePct,
        sf.operating_profit AS operatingProfit,
        sf.profit_share_pct AS profitSharePct,
        sf.assets,
        sf.currency_code AS currencyCode,
        sf.unit
       FROM segment_financials sf
       JOIN operating_segments os ON os.id = sf.segment_id
       JOIN financial_periods fp ON fp.id = sf.period_id
       WHERE sf.company_id = ?
       ORDER BY fp.fiscal_year DESC, sf.revenue DESC`
    )
      .bind(company.id)
      .all(),
  ]);

  const periodIdSet = new Set(dedupedPeriods.map((p) => p.id));
  const statements = {
    income_statement: [] as FinancialMetricCell[],
    balance_sheet: [] as FinancialMetricCell[],
    cash_flow: [] as FinancialMetricCell[],
    banking_kpi: [] as FinancialMetricCell[],
    operating_kpi: [] as FinancialMetricCell[],
  };

  for (const row of metricsRes.results ?? []) {
    if (!periodIdSet.has(row.periodId)) continue;
    if (row.category in statements) {
      statements[row.category as keyof typeof statements].push(row);
    }
  }

  return {
    company,
    archetypePolicy,
    requestedFrequency: options.frequency,
    requestedCurrency: options.currency,
    latestMarketCap: mcapRows[0] ?? null,
    periods: dedupedPeriods,
    statements,
    ratios: (ratiosRes.results ?? []).filter((r) => periodIdSet.has(r.periodId)),
    segments: segmentsRes.results ?? [],
  };
}

export async function getCompanyDriversAndBusiness(tickerRaw: string) {
  const ticker = tickerRaw.trim().toUpperCase();
  const db = getDb();

  const [snapshot] = await db
    .select()
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.primaryTicker, ticker))
    .limit(1);

  if (!snapshot) return null;
  await ensureDriverBlueprintSchema();

  const [
    segmentsList,
    subsidiariesList,
    geoList,
    companyExposuresRes,
    inheritedDriversRes,
    transmissionsRes,
    researchRows,
    companyCatalysts,
    companyRisks,
  ] = await Promise.all([
    db
      .select()
      .from(operatingSegments)
      .where(eq(operatingSegments.companyId, snapshot.companyId))
      .orderBy(asc(operatingSegments.segmentCode)),
    db
      .select()
      .from(subsidiaries)
      .where(eq(subsidiaries.companyId, snapshot.companyId))
      .orderBy(desc(subsidiaries.ownershipPct)),
    db
      .select()
      .from(geographicExposures)
      .where(eq(geographicExposures.companyId, snapshot.companyId))
      .orderBy(desc(geographicExposures.fiscalYear), desc(geographicExposures.revenueSharePct)),
    env.DB.prepare(
      `SELECT
        cde.id,
        cde.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.unit,
        cde.direction,
        cde.lag_quarters AS lagQuarters,
        cde.sensitivity_score AS sensitivityScore,
        cde.confidence_level AS confidenceLevel,
        cde.evidence_note AS evidenceNote,
        os.segment_name AS segmentName
       FROM company_driver_exposures cde
       JOIN driver_definitions d ON d.driver_code = cde.driver_code
       LEFT JOIN operating_segments os ON os.id = cde.segment_id
       WHERE cde.company_id = ?
       ORDER BY d.layer ASC, cde.driver_code ASC`
    )
      .bind(snapshot.companyId)
      .all(),
    snapshot.subIndustryCode
      ? env.DB.prepare(
          `SELECT
            d.driver_code AS driverCode,
            d.driver_name AS driverName,
            d.layer,
            d.category,
            d.unit,
            d.frequency,
            idr.importance,
            CASE idr.importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END AS importanceRank,
            idr.impact_direction AS impactDirection,
            idr.kpi_link_metric_code AS kpiLinkMetricCode,
            idr.analytical_note AS analyticalNote,
            'sub_industry' AS scope
           FROM industry_drivers idr
           JOIN driver_definitions d ON d.driver_code = idr.driver_code
           WHERE idr.sub_industry_code = ?
           UNION ALL
           SELECT
            d.driver_code AS driverCode,
            d.driver_name AS driverName,
            d.layer,
            d.category,
            d.unit,
            d.frequency,
            sd.importance,
            CASE sd.importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END AS importanceRank,
            sd.impact_direction AS impactDirection,
            NULL AS kpiLinkMetricCode,
            sd.analytical_note AS analyticalNote,
            'sector' AS scope
           FROM sector_drivers sd
           JOIN driver_definitions d ON d.driver_code = sd.driver_code
           WHERE sd.sector_code = ?
             AND COALESCE(sd.is_active, 1) = 1
             AND COALESCE(d.is_archived, 0) = 0
             AND sd.driver_code NOT IN (SELECT driver_code FROM industry_drivers WHERE sub_industry_code = ?)
           ORDER BY scope DESC, importanceRank ASC, layer ASC`
        )
          .bind(snapshot.subIndustryCode, snapshot.sectorCode ?? "", snapshot.subIndustryCode)
          .all()
      : Promise.resolve({ results: [] }),
    snapshot.sectorCode
      ? env.DB.prepare(
          `SELECT
            t.id,
            t.source_driver_code AS sourceDriverCode,
            sd.driver_name AS sourceDriverName,
            sd.layer AS sourceLayer,
            t.target_driver_code AS targetDriverCode,
            td.driver_name AS targetDriverName,
            t.target_metric_code AS targetMetricCode,
            m.metric_name AS targetMetricName,
            t.direction,
            t.typical_lag_quarters AS typicalLagQuarters,
            t.mechanism_description AS mechanismDescription
           FROM driver_transmission_relationships t
           JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
           LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
           LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
           WHERE t.sub_industry_code = ? OR (t.sector_code = ? AND t.sub_industry_code IS NULL)
           ORDER BY sd.layer ASC, t.id ASC`
        )
          .bind(snapshot.subIndustryCode ?? "", snapshot.sectorCode)
          .all()
      : Promise.resolve({ results: [] }),
    db.select().from(companyResearch).where(eq(companyResearch.companyId, snapshot.companyId)).limit(1),
    db
      .select()
      .from(catalysts)
      .where(and(eq(catalysts.entityType, "company"), eq(catalysts.entityId, snapshot.companyId))),
    db
      .select()
      .from(risks)
      .where(and(eq(risks.entityType, "company"), eq(risks.entityId, snapshot.companyId))),
  ]);

  return {
    segments: segmentsList,
    subsidiaries: subsidiariesList,
    geographicExposures: geoList,
    companyDriverExposures: companyExposuresRes.results ?? [],
    inheritedDrivers: inheritedDriversRes.results ?? [],
    transmissions: transmissionsRes.results ?? [],
    companyResearch: researchRows[0] ?? null,
    catalysts: companyCatalysts,
    risks: companyRisks,
  };
}
