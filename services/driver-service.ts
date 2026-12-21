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

  const [observations, linkedSectorsRes, linkedSubIndustriesRes, outgoingRes, incomingRes] =
    await Promise.all([
      db
        .select()
        .from(driverObservations)
        .where(eq(driverObservations.driverCode, driverCode))
        .orderBy(asc(driverObservations.observationDate)),
      env.DB.prepare(
        `SELECT sd.sector_code AS sectorCode, s.name AS sectorName, sd.importance, sd.impact_direction AS impactDirection, sd.analytical_note AS analyticalNote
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
          t.sub_industry_code AS subIndustryCode,
          t.direction,
          t.typical_lag_quarters AS typicalLagQuarters,
          t.mechanism_description AS mechanismDescription,
          t.confidence_level AS confidenceLevel
         FROM driver_transmission_relationships t
         LEFT JOIN driver_definitions td ON td.driver_code = t.target_driver_code
         LEFT JOIN metric_dictionary m ON m.metric_code = t.target_metric_code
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
          t.sub_industry_code AS subIndustryCode,
          t.direction,
          t.typical_lag_quarters AS typicalLagQuarters,
          t.mechanism_description AS mechanismDescription,
          t.confidence_level AS confidenceLevel
         FROM driver_transmission_relationships t
         JOIN driver_definitions sd ON sd.driver_code = t.source_driver_code
         WHERE t.target_driver_code = ?
         ORDER BY t.typical_lag_quarters ASC, t.id ASC`
      )
        .bind(driverCode)
        .all(),
    ]);

  return {
    driver,
    observations,
    linkedSectors: linkedSectorsRes.results ?? [],
    linkedSubIndustries: linkedSubIndustriesRes.results ?? [],
    outgoingTransmissions: outgoingRes.results ?? [],
    incomingTransmissions: incomingRes.results ?? [],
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
       ORDER BY sd.sector_code ASC, sd.importance ASC, d.layer ASC`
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
