import { env } from "cloudflare:workers";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  catalysts,
  companyLatestSnapshots,
  driverDefinitions,
  driverObservations,
  driverTransmissionRelationships,
  peerGroups,
  risks,
} from "@/database/schema";
import { getIndustryDetail, getSectorDetail } from "@/services/universe-service";
import { ensureDriverBlueprintSchema } from "@/services/driver-rebalance-service";
import { ensureDriverUpdatePolicySchema } from "@/services/driver-policy-service";
import type { ConditionalImpactChannels } from "@/lib/driver-blueprint";

export interface DriverListItem {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  description: string | null;
  sourceId: string | null;
  observationCount: number;
  latestDate: string | null;
  latestValue: number | null;
  linkedSectors: string | null;
}

export async function listDrivers(filters: {
  layer?: number;
  sector?: string;
  subIndustry?: string;
  q?: string;
}) {
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (filters.layer) {
    clauses.push("d.layer = ?");
    binds.push(filters.layer);
  }
  if (filters.sector) {
    clauses.push(
      "EXISTS (SELECT 1 FROM sector_drivers sd2 WHERE sd2.driver_code = d.driver_code AND sd2.sector_code = ?)"
    );
    binds.push(filters.sector);
  }
  if (filters.subIndustry) {
    clauses.push(
      "EXISTS (SELECT 1 FROM industry_drivers id2 WHERE id2.driver_code = d.driver_code AND id2.sub_industry_code = ?)"
    );
    binds.push(filters.subIndustry);
  }
  if (filters.q) {
    clauses.push("(d.driver_name LIKE ? OR d.driver_code LIKE ? OR d.category LIKE ?)");
    const pat = `%${filters.q}%`;
    binds.push(pat, pat, pat);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const stmt = env.DB.prepare(
    `SELECT
      d.driver_code AS driverCode,
      d.driver_name AS driverName,
      d.layer,
      d.category,
      d.unit,
      d.frequency,
      d.description,
      d.source_id AS sourceId,
      (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
      (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate,
      (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestValue,
      (SELECT GROUP_CONCAT(DISTINCT sd.sector_code) FROM sector_drivers sd WHERE sd.driver_code = d.driver_code) AS linkedSectors
     FROM driver_definitions d
     ${whereSql}
     ORDER BY d.layer ASC, d.category ASC, d.driver_code ASC`
  );

  const { results } = binds.length > 0 ? await stmt.bind(...binds).all<DriverListItem>() : await stmt.all<DriverListItem>();
  return results ?? [];
}

export async function getDriverDetail(driverCodeRaw: string) {
  const driverCode = driverCodeRaw.trim().toUpperCase();
  const db = getDb();

  const [driver] = await db
    .select()
    .from(driverDefinitions)
    .where(eq(driverDefinitions.driverCode, driverCode))
    .limit(1);

  if (!driver) return null;

  const [observations, linkedSectorsRes, linkedSubIndustriesRes, outgoingRes, incomingRes, revisionsRes] =
    await Promise.all([
      db
        .select()
        .from(driverObservations)
        .where(eq(driverObservations.driverCode, driverCode))
        .orderBy(asc(driverObservations.observationDate)),
      env.DB.prepare(
        `SELECT
          sd.id,
          sd.sector_code AS sectorCode,
          s.name AS sectorName,
          sd.importance,
          sd.impact_direction AS impactDirection,
          sd.analytical_note AS analyticalNote,
          sd.scenario_text AS scenarioText,
          sd.target_metric_text AS targetMetricText,
          sd.lag_text AS lagText,
          sd.evidence_note AS evidenceNote,
          sd.review_status AS reviewStatus,
          sd.recommended_chart_type AS recommendedChartType
         FROM sector_drivers sd
         JOIN gics_sectors s ON s.code = sd.sector_code
         WHERE sd.driver_code = ?
         ORDER BY sd.sector_code ASC`
      )
        .bind(driverCode)
        .all(),
      env.DB.prepare(
        `SELECT idr.sub_industry_code AS subIndustryCode, sub.name AS subIndustryName, idr.importance, idr.impact_direction AS impactDirection, idr.kpi_link_metric_code AS kpiLinkMetricCode, idr.analytical_note AS analyticalNote
         FROM industry_drivers idr
         JOIN gics_sub_industries sub ON sub.code = idr.sub_industry_code
         WHERE idr.driver_code = ?
         ORDER BY idr.sub_industry_code ASC`
      )
        .bind(driverCode)
        .all(),
      env.DB.prepare(
        `SELECT
          t.id,
          t.source_driver_code AS sourceDriverCode,
          t.target_driver_code AS targetDriverCode,
          td.driver_name AS targetDriverName,
          t.target_metric_code AS targetMetricCode,
          m.metric_name AS targetMetricName,
          t.sector_code AS sectorCode,
          s.name AS sectorName,
          t.sub_industry_code AS subIndustryCode,
          t.direction,
          t.typical_lag_quarters AS typicalLagQuarters,
          t.mechanism_description AS mechanismDescription,
          t.confidence_level AS confidenceLevel
         FROM driver_transmission_relationships t
         LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
         LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
         LEFT JOIN gics_sectors s ON s.code = t.sector_code
         WHERE t.source_driver_code = ?
         ORDER BY t.typical_lag_quarters ASC, t.id ASC`
      )
        .bind(driverCode)
        .all(),
      env.DB.prepare(
        `SELECT
          t.id,
          t.source_driver_code AS sourceDriverCode,
          sd.driver_name AS sourceDriverName,
          t.target_driver_code AS targetDriverCode,
          t.target_metric_code AS targetMetricCode,
          t.sector_code AS sectorCode,
          s.name AS sectorName,
          t.sub_industry_code AS subIndustryCode,
          t.direction,
          t.typical_lag_quarters AS typicalLagQuarters,
          t.mechanism_description AS mechanismDescription,
          t.confidence_level AS confidenceLevel
         FROM driver_transmission_relationships t
         JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
         LEFT JOIN gics_sectors s ON s.code = t.sector_code
         WHERE t.target_driver_code = ?
         ORDER BY t.typical_lag_quarters ASC, t.id ASC`
      )
        .bind(driverCode)
        .all(),
      env.DB.prepare(
        `SELECT
          id,
          driver_code AS driverCode,
          observation_date AS observationDate,
          revision_no AS revisionNo,
          value,
          unit,
          data_type AS dataType,
          source_name AS sourceName,
          publication_date AS publicationDate,
          revision_reason AS revisionReason,
          edited_by AS editedBy,
          created_at AS createdAt
         FROM driver_observation_revisions
         WHERE driver_code = ?
         ORDER BY observation_date DESC, revision_no DESC
         LIMIT 100`
      )
        .bind(driverCode)
        .all(),
    ]);

  const linkedSectors = (linkedSectorsRes.results ?? []) as Array<{
    id: string;
    sectorCode: string;
    sectorName: string;
    importance: string;
    impactDirection: string;
    analyticalNote: string | null;
    scenarioText: string | null;
    targetMetricText: string | null;
    lagText: string | null;
    evidenceNote: string | null;
    reviewStatus: string;
    recommendedChartType: string | null;
  }>;
  const linkedSubIndustries = (linkedSubIndustriesRes.results ?? []) as Array<{
    subIndustryCode: string;
    subIndustryName: string;
    importance: string;
    impactDirection: string;
    kpiLinkMetricCode: string | null;
    analyticalNote: string | null;
  }>;

  // Fetch affected IDX companies strictly based on linked sub-industries & sectors
  const subCodes = linkedSubIndustries.map((s) => s.subIndustryCode);
  const secCodes = linkedSectors.map((s) => s.sectorCode);
  let affectedCompanies: Array<{
    primaryTicker: string;
    officialName: string;
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryCode: string | null;
    subIndustryName: string | null;
    listingBoard: string | null;
    logoUrl: string | null;
    linkBasis: "sub_industry" | "sector";
  }> = [];

  if (subCodes.length > 0 || secCodes.length > 0) {
    const conds: string[] = [];
    const binds: unknown[] = [];
    if (subCodes.length > 0) {
      conds.push(`s.sub_industry_code IN (${subCodes.map(() => "?").join(",")})`);
      binds.push(...subCodes);
    }
    if (secCodes.length > 0) {
      conds.push(`s.sector_code IN (${secCodes.map(() => "?").join(",")})`);
      binds.push(...secCodes);
    }
    const compRes = await env.DB.prepare(
      `SELECT
        s.primary_ticker AS primaryTicker,
        s.official_name AS officialName,
        s.sector_code AS sectorCode,
        s.sector_name AS sectorName,
        s.sub_industry_code AS subIndustryCode,
        s.sub_industry_name AS subIndustryName,
        s.listing_board AS listingBoard,
        s.logo_url AS logoUrl
       FROM company_latest_snapshots s
       WHERE s.is_active = 1 AND (${conds.join(" OR ")})
       ORDER BY CASE WHEN s.listing_board = 'Main' THEN 0 ELSE 1 END, s.primary_ticker ASC
       LIMIT 160`
    )
      .bind(...binds)
      .all<{
        primaryTicker: string;
        officialName: string;
        sectorCode: string | null;
        sectorName: string | null;
        subIndustryCode: string | null;
        subIndustryName: string | null;
        listingBoard: string | null;
        logoUrl: string | null;
      }>();

    const subSet = new Set(subCodes);
    affectedCompanies = (compRes.results ?? []).map((c) => ({
      ...c,
      linkBasis: c.subIndustryCode && subSet.has(c.subIndustryCode) ? "sub_industry" : "sector",
    }));
  }

  return {
    driver,
    observations,
    revisions: revisionsRes.results ?? [],
    linkedSectors,
    linkedSubIndustries,
    outgoingTransmissions: outgoingRes.results ?? [],
    incomingTransmissions: incomingRes.results ?? [],
    affectedCompanies,
  };
}

export async function getSectorIntelligence(sectorCode: string) {
  const base = await getSectorDetail(sectorCode);
  if (!base) return null;

  const db = getDb();
  const [driversRes, transmissionsRes, sectorCatalysts, sectorRisks, distributionRes] =
    await Promise.all([
      env.DB.prepare(
        `SELECT
          d.driver_code AS driverCode,
          d.driver_name AS driverName,
          d.layer,
          d.category,
          d.unit,
          d.frequency,
          sd.importance,
          sd.impact_direction AS impactDirection,
          sd.analytical_note AS analyticalNote,
          (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
          (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestValue,
          (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate
         FROM sector_drivers sd
         JOIN driver_definitions d ON d.driver_code = sd.driver_code
         WHERE sd.sector_code = ?
         ORDER BY d.layer ASC, sd.importance ASC, d.driver_code ASC`
      )
        .bind(sectorCode)
        .all(),
      env.DB.prepare(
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
          t.mechanism_description AS mechanismDescription,
          t.confidence_level AS confidenceLevel
         FROM driver_transmission_relationships t
         JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
         LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
         LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
         WHERE t.sector_code = ?
         ORDER BY sd.layer ASC, t.id ASC`
      )
        .bind(sectorCode)
        .all(),
      db
        .select()
        .from(catalysts)
        .where(eq(catalysts.entityId, sectorCode))
        .orderBy(desc(catalysts.createdAt)),
      db
        .select()
        .from(risks)
        .where(eq(risks.entityId, sectorCode))
        .orderBy(desc(risks.createdAt)),
      env.DB.prepare(
        `SELECT
          sub_industry_code AS code,
          sub_industry_name AS name,
          COUNT(*) AS issuerCount
         FROM company_latest_snapshots
         WHERE sector_code = ? AND sub_industry_code IS NOT NULL
         GROUP BY sub_industry_code, sub_industry_name
         ORDER BY issuerCount DESC, sub_industry_code ASC`
      )
        .bind(sectorCode)
        .all<{ code: string; name: string; issuerCount: number }>(),
    ]);

  return {
    ...base,
    drivers: driversRes.results ?? [],
    transmissions: transmissionsRes.results ?? [],
    catalysts: sectorCatalysts.filter((c) => c.entityType === "sector"),
    risks: sectorRisks.filter((r) => r.entityType === "sector"),
    issuerDistribution: distributionRes.results ?? [],
  };
}

export async function getIndustryIntelligence(code: string) {
  const base = await getIndustryDetail(code);
  if (!base) return null;

  const isSub = code.length === 8;
  const [driversRes, transmissionsRes, peerGroupsRes] = await Promise.all([
    isSub
      ? env.DB.prepare(
          `SELECT
            d.driver_code AS driverCode,
            d.driver_name AS driverName,
            d.layer,
            d.category,
            d.unit,
            d.frequency,
            idr.importance,
            idr.impact_direction AS impactDirection,
            idr.kpi_link_metric_code AS kpiLinkMetricCode,
            idr.analytical_note AS analyticalNote,
            (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount
           FROM industry_drivers idr
           JOIN driver_definitions d ON d.driver_code = idr.driver_code
           WHERE idr.sub_industry_code = ?
           ORDER BY d.layer ASC, idr.importance ASC`
        )
          .bind(code)
          .all()
      : Promise.resolve({ results: [] }),
    isSub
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
            t.mechanism_description AS mechanismDescription,
            t.confidence_level AS confidenceLevel
           FROM driver_transmission_relationships t
           JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
           LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
           LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
           WHERE t.sub_industry_code = ?
           ORDER BY sd.layer ASC, t.id ASC`
        )
          .bind(code)
          .all()
      : Promise.resolve({ results: [] }),
    isSub
      ? getDb()
          .select()
          .from(peerGroups)
          .where(eq(peerGroups.subIndustryCode, code))
      : Promise.resolve([]),
  ]);

  return {
    ...base,
    drivers: driversRes.results ?? [],
    transmissions: transmissionsRes.results ?? [],
    peerGroups: peerGroupsRes,
  };
}

export async function listSystemPeerGroups() {
  const { results } = await env.DB.prepare(
    `SELECT
      pg.id,
      pg.name,
      pg.description,
      pg.sub_industry_code AS subIndustryCode,
      COUNT(pgm.company_id) AS memberCount,
      GROUP_CONCAT(c.primary_ticker, ',') AS tickersCsv
     FROM peer_groups pg
     LEFT JOIN peer_group_members pgm ON pgm.peer_group_id = pg.id
     LEFT JOIN companies c ON c.id = pgm.company_id
     WHERE pg.is_system = 1
     GROUP BY pg.id
     ORDER BY memberCount DESC, pg.name ASC`
  ).all<{
    id: string;
    name: string;
    description: string | null;
    subIndustryCode: string | null;
    memberCount: number;
    tickersCsv: string | null;
  }>();

  return (results ?? []).map((r) => ({
    ...r,
    tickers: r.tickersCsv ? r.tickersCsv.split(",") : [],
  }));
}

export async function listAllTransmissionEdges() {
  const { results } = await env.DB.prepare(
    `SELECT
      t.id,
      t.source_driver_code AS sourceDriverCode,
      sd.driver_name AS sourceDriverName,
      sd.layer AS sourceLayer,
      t.target_driver_code AS targetDriverCode,
      td.driver_name AS targetDriverName,
      t.target_metric_code AS targetMetricCode,
      m.metric_name AS targetMetricName,
      t.sector_code AS sectorCode,
      s.name AS sectorName,
      t.sub_industry_code AS subIndustryCode,
      t.direction,
      t.typical_lag_quarters AS typicalLagQuarters,
      t.mechanism_description AS mechanismDescription,
      t.confidence_level AS confidenceLevel
     FROM driver_transmission_relationships t
     JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
     LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
     LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
     LEFT JOIN gics_sectors s ON s.code = t.sector_code
     ORDER BY t.sector_code ASC, sd.layer ASC, t.id ASC`
  ).all();

  return results ?? [];
}

export async function getPeerCandidatesBySector(sectorCode: string) {
  return getDb()
    .select({
      ticker: companyLatestSnapshots.primaryTicker,
      name: companyLatestSnapshots.officialName,
      subIndustryCode: companyLatestSnapshots.subIndustryCode,
      subIndustryName: companyLatestSnapshots.subIndustryName,
      confidence: companyLatestSnapshots.confidenceLevel,
    })
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.sectorCode, sectorCode))
    .orderBy(asc(companyLatestSnapshots.primaryTicker));
}

export interface HomepageMacroDriverDto {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  description: string | null;
  observationCount: number;
  latestDate: string | null;
  latestValue: number | null;
  previousDate: string | null;
  previousValue: number | null;
}

export interface HomepageSectorDriverDto {
  id: string;
  sectorCode: string;
  sectorName: string;
  driverCode: string;
  driverName: string;
  driverLayer: number;
  importance: string;
  impactDirection: string;
  analyticalNote: string | null;
  typicalLagQuarters: number | null;
}

export async function getHomepageMacroShowcaseData() {
  await ensureDriverBlueprintSchema();
  const [driversRes, transmissionsRes, sectorDriversRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.category,
        d.unit,
        d.frequency,
        d.description,
        (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
        (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate,
        (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestValue,
        (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1 OFFSET 1) AS previousDate,
        (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1 OFFSET 1) AS previousValue
       FROM driver_definitions d
       ORDER BY d.layer ASC, d.category ASC, d.driver_code ASC`
    ).all<HomepageMacroDriverDto>(),
    env.DB.prepare(
      `SELECT
        t.id,
        t.source_driver_code AS sourceDriverCode,
        sd.driver_name AS sourceDriverName,
        sd.layer AS sourceLayer,
        sd.description AS sourceDescription,
        sd.unit AS sourceUnit,
        sd.frequency AS sourceFrequency,
        t.target_driver_code AS targetDriverCode,
        td.driver_name AS targetDriverName,
        td.layer AS targetDriverLayer,
        t.target_metric_code AS targetMetricCode,
        m.metric_name AS targetMetricName,
        t.sector_code AS sectorCode,
        s.name AS sectorName,
        t.sub_industry_code AS subIndustryCode,
        t.direction,
        t.typical_lag_quarters AS typicalLagQuarters,
        t.mechanism_description AS mechanismDescription,
        t.confidence_level AS confidenceLevel
       FROM driver_transmission_relationships t
       JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
       LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
       LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
       LEFT JOIN gics_sectors s ON s.code = t.sector_code
       ORDER BY sd.layer ASC, t.sector_code ASC, t.id ASC`
    ).all(),
    env.DB.prepare(
      `SELECT
        sd.id,
        sd.sector_code AS sectorCode,
        s.name AS sectorName,
        sd.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer AS driverLayer,
        sd.importance,
        sd.impact_direction AS impactDirection,
        sd.analytical_note AS analyticalNote,
        (SELECT MIN(t.typical_lag_quarters)
         FROM driver_transmission_relationships t
         WHERE t.source_driver_code = sd.driver_code AND t.sector_code = sd.sector_code) AS typicalLagQuarters
       FROM sector_drivers sd
       JOIN gics_sectors s ON s.code = sd.sector_code
       JOIN driver_definitions d ON d.driver_code = sd.driver_code
       WHERE COALESCE(sd.is_active, 1) = 1 AND COALESCE(d.is_archived, 0) = 0
       ORDER BY sd.sector_code ASC, CASE sd.importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END, d.layer ASC`
    ).all<HomepageSectorDriverDto>(),
  ]);

  return {
    drivers: driversRes.results ?? [],
    transmissions: (transmissionsRes.results ?? []) as Array<{
      id: string;
      sourceDriverCode: string;
      sourceDriverName: string;
      sourceLayer: number;
      sourceDescription: string | null;
      sourceUnit: string | null;
      sourceFrequency: string | null;
      targetDriverCode: string | null;
      targetDriverName: string | null;
      targetDriverLayer: number | null;
      targetMetricCode: string | null;
      targetMetricName: string | null;
      sectorCode: string | null;
      sectorName: string | null;
      subIndustryCode: string | null;
      direction: string;
      typicalLagQuarters: number | null;
      mechanismDescription: string;
      confidenceLevel: string;
    }>,
    sectorDrivers: sectorDriversRes.results ?? [],
  };
}

export interface HomepageSparklineCardDto {
  driverCode: string;
  label: string;
  sourceLabel: string;
  unit: string;
  latestDate: string | null;
  latestValue: number | null;
  deltaPct: number | null;
  accentHex: string;
  series: number[];
}

const PULSE_SPARKLINE_SPECS: Array<{
  code: string;
  label: string;
  sourceLabel: string;
  accentHex: string;
}> = [
  { code: "USD_IDR_RATE", label: "USD / IDR Spot", sourceLabel: "ECB Frankfurter", accentHex: "#059669" },
  { code: "BI_POLICY_RATE", label: "BI Policy Rate", sourceLabel: "Bank Indonesia", accentHex: "#2563EB" },
  { code: "NEWCASTLE_COAL_USD", label: "Newcastle Coal", sourceLabel: "World Bank Pink Sheet", accentHex: "#E11D48" },
  { code: "LBMA_GOLD_USD", label: "LBMA Gold", sourceLabel: "World Bank Pink Sheet", accentHex: "#D97706" },
  { code: "BRENT_CRUDE_USD", label: "Brent Crude", sourceLabel: "World Bank Pink Sheet", accentHex: "#0F172A" },
];

export async function getHomepageMacroPulseSparklines(): Promise<HomepageSparklineCardDto[]> {
  const codes = PULSE_SPARKLINE_SPECS.map((s) => s.code);
  const placeholders = codes.map(() => "?").join(",");

  const [defsRes, obsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT driver_code AS driverCode, unit FROM driver_definitions WHERE driver_code IN (${placeholders})`
    )
      .bind(...codes)
      .all<{ driverCode: string; unit: string }>(),
    env.DB.prepare(
      `SELECT driver_code AS driverCode, observation_date AS observationDate, value
       FROM (
         SELECT
           driver_code,
           observation_date,
           value,
           ROW_NUMBER() OVER (PARTITION BY driver_code ORDER BY observation_date DESC) AS rn
         FROM driver_observations
         WHERE driver_code IN (${placeholders}) AND value IS NOT NULL
       )
       WHERE rn <= 16
       ORDER BY driver_code ASC, observation_date ASC`
    )
      .bind(...codes)
      .all<{ driverCode: string; observationDate: string; value: number }>(),
  ]);

  const unitByCode = new Map((defsRes.results ?? []).map((r) => [r.driverCode, r.unit]));
  const ptsByCode = new Map<string, Array<{ date: string; value: number }>>();
  for (const row of obsRes.results ?? []) {
    const arr = ptsByCode.get(row.driverCode) ?? [];
    arr.push({ date: row.observationDate, value: Number(row.value) });
    ptsByCode.set(row.driverCode, arr);
  }

  const cards: HomepageSparklineCardDto[] = [];
  for (const spec of PULSE_SPARKLINE_SPECS) {
    if (cards.length >= 4) break;
    const pts = ptsByCode.get(spec.code) ?? [];
    if (pts.length === 0) continue;
    const latest = pts[pts.length - 1];
    const prev = pts.length > 1 ? pts[pts.length - 2] : null;
    const deltaPct =
      prev && prev.value !== 0
        ? Number((((latest.value - prev.value) / Math.abs(prev.value)) * 100).toFixed(2))
        : null;
    cards.push({
      driverCode: spec.code,
      label: spec.label,
      sourceLabel: spec.sourceLabel,
      unit: unitByCode.get(spec.code) ?? "",
      latestDate: latest.date,
      latestValue: latest.value,
      deltaPct,
      accentHex: spec.accentHex,
      series: pts.map((p) => p.value),
    });
  }

  return cards;
}

export interface WorkspaceSectorSummary {
  code: string;
  name: string;
  definition: string | null;
  curatedDriverCount: number;
  primaryDriverCount: number;
  reviewedLinkCount: number;
  draftLinkCount: number;
  availableSeriesCount: number;
}

export interface WorkspaceDriverMaster {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  geography: string;
  unit: string;
  frequency: string;
  defaultChartType: string;
  sourceId: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  description: string | null;
  isArchived: boolean;
  scopeType?: string;
  transformation?: string;
  dataStatus?: string;
  ingestionMode?: string;
  replacedByCodes?: string[];
  deprecationReason?: string | null;
  updatePolicy?: "AUTO" | "MANUAL" | "UNAVAILABLE";
  policyReason?: string | null;
  verifiedConnectorId?: string | null;
  syncSchedule?: string;
  connectionStatus?: "connected" | "stale" | "error" | "manual_only" | "unavailable";
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  lastSyncError?: string | null;
  observationCount: number;
  latestDate: string | null;
  latestValue: number | null;
  previousDate: string | null;
  previousValue: number | null;
  observations: Array<{
    observationDate: string;
    value: number | null;
    unit: string;
    dataType: string;
    sourceName: string | null;
    publicationDate: string | null;
    revisionNo: number;
    revisionReason: string | null;
  }>;
}

export interface WorkspaceSectorDriverLink {
  id: string;
  sectorCode: string;
  sectorName: string;
  driverCode: string;
  importance: "primary" | "secondary" | "contextual";
  impactDirection: string;
  scenarioText: string | null;
  targetMetricText: string | null;
  lagText: string | null;
  analyticalNote: string | null;
  evidenceNote: string | null;
  reviewStatus: "draft" | "reviewed";
  recommendedChartType: string | null;
  subIndustryScope?: string | null;
  impactChannels?: ConditionalImpactChannels | null;
}

export interface WorkspacePeerCohort {
  id: string;
  name: string;
  description: string | null;
  subIndustryCode: string | null;
  memberCount: number;
  members: Array<{
    ticker: string;
    name: string;
    sectorCode: string | null;
    logoUrl: string | null;
  }>;
}

export interface WorkspaceTransmissionEdge {
  id: string;
  sourceDriverCode: string;
  sourceDriverName: string;
  sourceLayer: number;
  targetDriverCode: string | null;
  targetDriverName: string | null;
  targetMetricCode: string | null;
  targetMetricName: string | null;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryCode: string | null;
  direction: string;
  typicalLagQuarters: number | null;
  mechanismDescription: string;
  confidenceLevel: string;
}

export interface WorkspaceImportBatch {
  id: string;
  sourceName: string;
  filename: string | null;
  conflictPolicy: string;
  totalRows: number;
  insertedRows: number;
  revisedRows: number;
  skippedRows: number;
  failedRows: number;
  createdAt: string;
}

export async function getSectorMacroWorkspaceData() {
  await ensureDriverUpdatePolicySchema();
  const [
    sectorsRes,
    driversRes,
    obsRes,
    linksRes,
    transmissionsRes,
    peerGroupsRaw,
    peerMembersRes,
    batchesRes,
  ] = await Promise.all([
    env.DB.prepare(
      `SELECT code, name, definition FROM gics_sectors ORDER BY code ASC`
    ).all<{ code: string; name: string; definition: string | null }>(),
    env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.category,
        COALESCE(d.geography, 'Indonesia') AS geography,
        d.unit,
        d.frequency,
        COALESCE(d.default_chart_type, 'line') AS defaultChartType,
        d.source_id AS sourceId,
        d.source_name AS sourceName,
        d.source_url AS sourceUrl,
        d.description,
        COALESCE(d.is_archived, 0) AS isArchivedInt,
        COALESCE(d.scope_type, 'macro') AS scopeType,
        COALESCE(d.transformation, 'level') AS transformation,
        COALESCE(d.data_status, 'unavailable') AS dataStatus,
        COALESCE(d.ingestion_mode, 'manual') AS ingestionMode,
        d.replaced_by_codes_json AS replacedByCodesJson,
        d.deprecation_reason AS deprecationReason,
        COALESCE(d.update_policy, 'MANUAL') AS updatePolicy,
        d.policy_reason AS policyReason,
        d.verified_connector_id AS verifiedConnectorId,
        COALESCE(d.sync_schedule, 'manual') AS syncSchedule,
        COALESCE(d.connection_status, 'manual_only') AS connectionStatus,
        d.last_sync_at AS lastSyncAt,
        d.last_sync_status AS lastSyncStatus,
        d.last_sync_error AS lastSyncError
       FROM driver_definitions d
       ORDER BY d.layer ASC, d.category ASC, d.driver_name ASC`
    ).all<{
      driverCode: string;
      driverName: string;
      layer: number;
      category: string;
      geography: string;
      unit: string;
      frequency: string;
      defaultChartType: string;
      sourceId: string | null;
      sourceName: string | null;
      sourceUrl: string | null;
      description: string | null;
      isArchivedInt: number;
      scopeType: string;
      transformation: string;
      dataStatus: string;
      ingestionMode: string;
      replacedByCodesJson: string | null;
      deprecationReason: string | null;
      updatePolicy: "AUTO" | "MANUAL" | "UNAVAILABLE";
      policyReason: string | null;
      verifiedConnectorId: string | null;
      syncSchedule: string;
      connectionStatus: "connected" | "stale" | "error" | "manual_only" | "unavailable";
      lastSyncAt: string | null;
      lastSyncStatus: string | null;
      lastSyncError: string | null;
    }>(),
    env.DB.prepare(
      `SELECT
        driver_code AS driverCode,
        observation_date AS observationDate,
        value,
        unit,
        data_type AS dataType,
        source_name AS sourceName,
        publication_date AS publicationDate,
        COALESCE(revision_no, 1) AS revisionNo,
        revision_reason AS revisionReason
       FROM driver_observations
       ORDER BY driver_code ASC, observation_date ASC`
    ).all<{
      driverCode: string;
      observationDate: string;
      value: number | null;
      unit: string;
      dataType: string;
      sourceName: string | null;
      publicationDate: string | null;
      revisionNo: number;
      revisionReason: string | null;
    }>(),
    env.DB.prepare(
      `SELECT
        sd.id,
        sd.sector_code AS sectorCode,
        gs.name AS sectorName,
        sd.driver_code AS driverCode,
        sd.importance,
        sd.impact_direction AS impactDirection,
        sd.scenario_text AS scenarioText,
        sd.target_metric_text AS targetMetricText,
        sd.lag_text AS lagText,
        sd.analytical_note AS analyticalNote,
        sd.evidence_note AS evidenceNote,
        COALESCE(sd.review_status, 'draft') AS reviewStatus,
        sd.recommended_chart_type AS recommendedChartType,
        sd.sub_industry_scope AS subIndustryScope,
        sd.impact_channels_json AS impactChannelsJson
       FROM sector_drivers sd
       JOIN gics_sectors gs ON gs.code = sd.sector_code
       JOIN driver_definitions d ON d.driver_code = sd.driver_code
       WHERE COALESCE(d.is_archived, 0) = 0
         AND COALESCE(sd.is_active, 1) = 1
       ORDER BY sd.sector_code ASC,
                CASE sd.importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END,
                d.layer ASC,
                d.driver_name ASC`
    ).all<
      WorkspaceSectorDriverLink & { impactChannelsJson?: string | null }
    >(),
    listAllTransmissionEdges(),
    env.DB.prepare(
      `SELECT id, name, description, sub_industry_code AS subIndustryCode
       FROM peer_groups
       WHERE is_system = 1
       ORDER BY name ASC`
    ).all<{ id: string; name: string; description: string | null; subIndustryCode: string | null }>(),
    env.DB.prepare(
      `SELECT
        pgm.peer_group_id AS peerGroupId,
        c.primary_ticker AS ticker,
        c.official_name AS name,
        s.sector_code AS sectorCode,
        c.logo_url AS logoUrl
       FROM peer_group_members pgm
       JOIN companies c ON c.id = pgm.company_id
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
       ORDER BY pgm.sort_order ASC, c.primary_ticker ASC`
    ).all<{
      peerGroupId: string;
      ticker: string;
      name: string;
      sectorCode: string | null;
      logoUrl: string | null;
    }>(),
    env.DB.prepare(
      `SELECT
        id,
        source_name AS sourceName,
        filename,
        conflict_policy AS conflictPolicy,
        total_rows AS totalRows,
        inserted_rows AS insertedRows,
        revised_rows AS revisedRows,
        skipped_rows AS skippedRows,
        failed_rows AS failedRows,
        created_at AS createdAt
       FROM driver_import_batches
       ORDER BY created_at DESC
       LIMIT 20`
    ).all<WorkspaceImportBatch>(),
  ]);

  const obsByDriver = new Map<string, WorkspaceDriverMaster["observations"]>();
  for (const pt of obsRes.results ?? []) {
    const arr = obsByDriver.get(pt.driverCode) ?? [];
    arr.push({
      observationDate: pt.observationDate,
      value: pt.value,
      unit: pt.unit,
      dataType: pt.dataType,
      sourceName: pt.sourceName,
      publicationDate: pt.publicationDate,
      revisionNo: Number(pt.revisionNo ?? 1),
      revisionReason: pt.revisionReason,
    });
    obsByDriver.set(pt.driverCode, arr);
  }

  const drivers: WorkspaceDriverMaster[] = (driversRes.results ?? []).map((d) => {
    const allPts = obsByDriver.get(d.driverCode) ?? [];
    const validPts = allPts.filter((p) => p.value !== null);
    const latest = validPts.length > 0 ? validPts[validPts.length - 1] : null;
    const prev = validPts.length > 1 ? validPts[validPts.length - 2] : null;
    let replacedByCodes: string[] | undefined;
    if (d.replacedByCodesJson) {
      try {
        replacedByCodes = JSON.parse(d.replacedByCodesJson) as string[];
      } catch {
        replacedByCodes = undefined;
      }
    }
    return {
      driverCode: d.driverCode,
      driverName: d.driverName,
      layer: d.layer,
      category: d.category,
      geography: d.geography,
      unit: d.unit,
      frequency: d.frequency,
      defaultChartType: d.defaultChartType,
      sourceId: d.sourceId,
      sourceName: d.sourceName,
      sourceUrl: d.sourceUrl,
      description: d.description,
      isArchived: Number(d.isArchivedInt ?? 0) === 1,
      scopeType: d.scopeType,
      transformation: d.transformation,
      dataStatus: validPts.length > 0 ? "actual" : d.dataStatus,
      ingestionMode: d.ingestionMode,
      replacedByCodes,
      deprecationReason: d.deprecationReason,
      updatePolicy: d.updatePolicy,
      policyReason: d.policyReason,
      verifiedConnectorId: d.verifiedConnectorId,
      syncSchedule: d.syncSchedule,
      connectionStatus: d.connectionStatus,
      lastSyncAt: d.lastSyncAt,
      lastSyncStatus: d.lastSyncStatus,
      lastSyncError: d.lastSyncError,
      observationCount: validPts.length,
      latestDate: latest?.observationDate ?? null,
      latestValue: latest?.value ?? null,
      previousDate: prev?.observationDate ?? null,
      previousValue: prev?.value ?? null,
      observations: allPts.slice(-120),
    };
  });

  const parsedSectorLinks: WorkspaceSectorDriverLink[] = (linksRes.results ?? []).map((row) => {
    let impactChannels: ConditionalImpactChannels | null = null;
    if (row.impactChannelsJson) {
      try {
        impactChannels = JSON.parse(row.impactChannelsJson) as ConditionalImpactChannels;
      } catch {
        impactChannels = null;
      }
    }
    return {
      id: row.id,
      sectorCode: row.sectorCode,
      sectorName: row.sectorName,
      driverCode: row.driverCode,
      importance: row.importance,
      impactDirection: row.impactDirection,
      scenarioText: row.scenarioText,
      targetMetricText: row.targetMetricText,
      lagText: row.lagText,
      analyticalNote: row.analyticalNote,
      evidenceNote: row.evidenceNote,
      reviewStatus: row.reviewStatus,
      recommendedChartType: row.recommendedChartType,
      subIndustryScope: row.subIndustryScope ?? null,
      impactChannels,
    };
  });

  const driverMap = new Map(drivers.map((d) => [d.driverCode, d]));
  const sectorLinks = parsedSectorLinks;

  const sectors: WorkspaceSectorSummary[] = (sectorsRes.results ?? []).map((s) => {
    const links = sectorLinks.filter((l) => l.sectorCode === s.code);
    const available = links.filter((l) => (driverMap.get(l.driverCode)?.observationCount ?? 0) > 0).length;
    return {
      code: s.code,
      name: s.name,
      definition: s.definition,
      curatedDriverCount: links.length,
      primaryDriverCount: links.filter((l) => l.importance === "primary").length,
      reviewedLinkCount: links.filter((l) => l.reviewStatus === "reviewed").length,
      draftLinkCount: links.filter((l) => l.reviewStatus === "draft").length,
      availableSeriesCount: available,
    };
  });

  const membersByGroup = new Map<string, WorkspacePeerCohort["members"]>();
  for (const m of peerMembersRes.results ?? []) {
    const list = membersByGroup.get(m.peerGroupId) ?? [];
    list.push({
      ticker: m.ticker,
      name: m.name,
      sectorCode: m.sectorCode,
      logoUrl: m.logoUrl,
    });
    membersByGroup.set(m.peerGroupId, list);
  }

  const peerCohorts: WorkspacePeerCohort[] = (peerGroupsRaw.results ?? [])
    .map((pg) => {
      const members = membersByGroup.get(pg.id) ?? [];
      return {
        ...pg,
        memberCount: members.length,
        members,
      };
    })
    .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name));

  return {
    sectors,
    drivers,
    sectorLinks,
    transmissions: transmissionsRes as unknown as WorkspaceTransmissionEdge[],
    peerCohorts,
    importBatches: batchesRes.results ?? [],
  };
}
