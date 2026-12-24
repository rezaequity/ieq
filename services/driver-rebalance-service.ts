import { env } from "cloudflare:workers";
import {
  BLUEPRINT_NEW_DRIVERS,
  BLUEPRINT_SECTOR_TARGETS,
  BLUEPRINT_SUB_INDUSTRY_KPI_LINKS,
  COMPOSITE_DRIVER_SPLITS,
  computeDriverRebalancePreview,
  inferDriverGovernanceMeta,
  type DriverRebalancePreviewReport,
} from "@/lib/driver-blueprint";
import { writeAuditLog } from "@/services/admin-service";

let blueprintSchemaReady = false;

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

async function addColumnIfMissing(table: string, column: string, ddl: string): Promise<void> {
  const colsRes = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  const existing = new Set((colsRes.results ?? []).map((c) => c.name));
  if (!existing.has(column)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${ddl}`).run();
  }
}

/**
 * Ensures all non-destructive 0012 blueprint columns & audit tables exist in D1
 * (safe for both fresh migrations and existing Vite/Miniflare local SQLite state).
 */
export async function ensureDriverBlueprintSchema(): Promise<void> {
  if (blueprintSchemaReady) return;
  try {
    await addColumnIfMissing("driver_definitions", "geography_code", "geography_code TEXT NOT NULL DEFAULT 'ID'");
    await addColumnIfMissing("driver_definitions", "scope_type", "scope_type TEXT NOT NULL DEFAULT 'macro'");
    await addColumnIfMissing("driver_definitions", "transformation", "transformation TEXT NOT NULL DEFAULT 'level'");
    await addColumnIfMissing("driver_definitions", "data_status", "data_status TEXT NOT NULL DEFAULT 'unavailable'");
    await addColumnIfMissing("driver_definitions", "ingestion_mode", "ingestion_mode TEXT NOT NULL DEFAULT 'manual'");
    await addColumnIfMissing("driver_definitions", "replaced_by_codes_json", "replaced_by_codes_json TEXT");
    await addColumnIfMissing("driver_definitions", "deprecation_reason", "deprecation_reason TEXT");

    await addColumnIfMissing("sector_drivers", "is_active", "is_active INTEGER NOT NULL DEFAULT 1");
    await addColumnIfMissing("sector_drivers", "deactivated_reason", "deactivated_reason TEXT");
    await addColumnIfMissing("sector_drivers", "impact_channels_json", "impact_channels_json TEXT");
    await addColumnIfMissing("sector_drivers", "sub_industry_scope", "sub_industry_scope TEXT");

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS driver_rebalance_runs (
        id TEXT PRIMARY KEY,
        blueprint_version TEXT NOT NULL DEFAULT 'blueprint-v2026-11s',
        mode TEXT NOT NULL CHECK (mode IN ('preview', 'apply')),
        drivers_added INTEGER NOT NULL DEFAULT 0,
        drivers_enriched INTEGER NOT NULL DEFAULT 0,
        links_kept INTEGER NOT NULL DEFAULT 0,
        links_moved INTEGER NOT NULL DEFAULT 0,
        links_added INTEGER NOT NULL DEFAULT 0,
        links_deactivated INTEGER NOT NULL DEFAULT 0,
        sub_industry_links_upserted INTEGER NOT NULL DEFAULT 0,
        conflicts_count INTEGER NOT NULL DEFAULT 0,
        high_corr_pairs_count INTEGER NOT NULL DEFAULT 0,
        report_json TEXT NOT NULL,
        actor_user_id TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
      )`
    ).run();
    await env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_sd_sector_active ON sector_drivers(sector_code, is_active)`
    ).run();
    blueprintSchemaReady = true;
  } catch (err) {
    console.warn("[driver-rebalance-service] ensureDriverBlueprintSchema warning:", err);
  }
}

/**
 * Generates a read-only preview of all per-sector rebalancing changes, composite splits,
 * integrity checks, and Pearson correlation alerts against live D1 observations.
 */
export async function previewDriverBlueprintRebalance(): Promise<DriverRebalancePreviewReport> {
  await ensureDriverBlueprintSchema();

  const [sectorsRes, driversRes, linksRes, obsRes] = await Promise.all([
    env.DB.prepare(`SELECT code, name FROM gics_sectors ORDER BY code ASC`).all<{
      code: string;
      name: string;
    }>(),
    env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.unit,
        d.frequency,
        (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount
       FROM driver_definitions d
       WHERE COALESCE(d.is_archived, 0) = 0
       ORDER BY d.layer ASC, d.driver_code ASC`
    ).all<{
      driverCode: string;
      driverName: string;
      layer: number;
      unit: string;
      frequency: string;
      observationCount: number;
    }>(),
    env.DB.prepare(
      `SELECT
        sector_code AS sectorCode,
        driver_code AS driverCode,
        importance,
        COALESCE(is_active, 1) AS isActive
       FROM sector_drivers
       ORDER BY sector_code ASC, driver_code ASC`
    ).all<{
      sectorCode: string;
      driverCode: string;
      importance: string;
      isActive: number;
    }>(),
    env.DB.prepare(
      `SELECT driver_code AS driverCode, observation_date AS observationDate, value
       FROM driver_observations
       WHERE value IS NOT NULL
       ORDER BY driver_code ASC, observation_date ASC`
    ).all<{
      driverCode: string;
      observationDate: string;
      value: number;
    }>(),
  ]);

  const obsMap = new Map<string, Array<{ date: string; value: number }>>();
  for (const row of obsRes.results ?? []) {
    const arr = obsMap.get(row.driverCode) ?? [];
    arr.push({ date: row.observationDate, value: Number(row.value) });
    obsMap.set(row.driverCode, arr);
  }

  return computeDriverRebalancePreview({
    sectors: sectorsRes.results ?? [],
    existingDrivers: driversRes.results ?? [],
    existingSectorLinks: linksRes.results ?? [],
    observationsByDriver: obsMap,
  });
}

/**
 * Applies the 11-sector Equity Driver Blueprint non-destructively in D1:
 * - Inserts new atomic master drivers without modifying any legacy driver unit or deleting historical observations
 * - Marks composite splits with replaced_by_codes_json & deprecation_reason while keeping legacy IDs intact
 * - Updates active sector_drivers with target priority tiers & conditional impact channels
 * - Soft-deactivates (is_active = 0) redundant/split sector links with documented reason
 * - Upserts Section 4 sub-industry KPI links into industry_drivers
 * - Writes full audit trail to driver_rebalance_runs & audit_logs
 */
export async function applyDriverBlueprintRebalance(
  actorUserId: string,
  ipAddress?: string | null
) {
  await ensureDriverBlueprintSchema();
  const preview = await previewDriverBlueprintRebalance();

  if (!preview.integrityChecks.allElevenSectorsCovered || !preview.integrityChecks.zeroDuplicateTargetLinks) {
    throw new Error("Validasi integritas blueprint gagal (cakupan 11 sektor atau duplikasi terdeteksi).");
  }

  const now = new Date().toISOString();

  // 1. Insert all new atomic master drivers (never overwriting existing definitions)
  let driversAdded = 0;
  for (const spec of BLUEPRINT_NEW_DRIVERS) {
    const existing = await env.DB.prepare(
      `SELECT driver_code FROM driver_definitions WHERE driver_code = ? LIMIT 1`
    )
      .bind(spec.driverCode)
      .first<{ driver_code: string }>();

    if (!existing) {
      await env.DB.prepare(
        `INSERT INTO driver_definitions (
          driver_code, driver_name, layer, category, unit, frequency, description,
          geography, geography_code, default_chart_type, source_name, source_url,
          is_archived, updated_at, scope_type, transformation, data_status, ingestion_mode
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
      )
        .bind(
          spec.driverCode,
          spec.driverName,
          spec.layer,
          spec.category,
          spec.unit,
          spec.frequency,
          spec.description,
          spec.geography,
          spec.geographyCode,
          spec.defaultChartType,
          spec.sourceName,
          spec.sourceUrl ?? null,
          now,
          spec.scopeType,
          spec.transformation,
          spec.defaultDataStatus,
          spec.ingestionMode
        )
        .run();
      driversAdded++;
    }
  }

  // 2. Enrich governance metadata on ALL master drivers (preserving legacy IDs, units & observations!)
  const allMastersRes = await env.DB.prepare(
    `SELECT
      d.driver_code AS driverCode,
      d.layer,
      d.category,
      d.unit,
      d.frequency,
      (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount
     FROM driver_definitions d`
  ).all<{
    driverCode: string;
    layer: number;
    category: string;
    unit: string;
    frequency: string;
    observationCount: number;
  }>();

  const splitByLegacy = new Map(COMPOSITE_DRIVER_SPLITS.map((s) => [s.legacyCode, s]));
  let driversEnriched = 0;

  for (const m of allMastersRes.results ?? []) {
    const gov = inferDriverGovernanceMeta(m);
    const split = splitByLegacy.get(m.driverCode);
    await env.DB.prepare(
      `UPDATE driver_definitions
       SET scope_type = ?,
           transformation = ?,
           data_status = ?,
           ingestion_mode = ?,
           replaced_by_codes_json = COALESCE(?, replaced_by_codes_json),
           deprecation_reason = COALESCE(?, deprecation_reason),
           updated_at = ?
       WHERE driver_code = ?`
    )
      .bind(
        gov.scopeType,
        gov.transformation,
        gov.dataStatus,
        gov.ingestionMode,
        split ? JSON.stringify(split.replacedByCodes) : null,
        split ? split.reason : null,
        now,
        m.driverCode
      )
      .run();
    driversEnriched++;
  }

  // 3. Rebalance sector_drivers across all 11 sectors (upsert active targets + soft-deactivate redundant/split rows)
  const targetByKey = new Map(
    BLUEPRINT_SECTOR_TARGETS.map((t) => [`${t.sectorCode}|${t.driverCode}`, t])
  );

  for (const t of BLUEPRINT_SECTOR_TARGETS) {
    const existingLink = await env.DB.prepare(
      `SELECT id FROM sector_drivers WHERE sector_code = ? AND driver_code = ? LIMIT 1`
    )
      .bind(t.sectorCode, t.driverCode)
      .first<{ id: string }>();

    if (existingLink) {
      await env.DB.prepare(
        `UPDATE sector_drivers
         SET importance = ?,
             impact_direction = ?,
             analytical_note = ?,
             target_metric_text = COALESCE(?, target_metric_text),
             lag_text = COALESCE(?, lag_text),
             impact_channels_json = ?,
             sub_industry_scope = ?,
             review_status = 'reviewed',
             is_active = 1,
             deactivated_reason = NULL,
             updated_at = ?
         WHERE id = ?`
      )
        .bind(
          t.importance,
          t.impactDirection,
          t.analyticalNote,
          t.targetMetricText ?? null,
          t.lagText ?? null,
          JSON.stringify(t.impactChannels),
          t.subIndustryScope ?? null,
          now,
          existingLink.id
        )
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO sector_drivers (
          id, sector_code, driver_code, importance, impact_direction,
          analytical_note, target_metric_text, lag_text,
          impact_channels_json, sub_industry_scope,
          review_status, is_active, deactivated_reason, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reviewed', 1, NULL, ?)`
      )
        .bind(
          makeId("sdrv"),
          t.sectorCode,
          t.driverCode,
          t.importance,
          t.impactDirection,
          t.analyticalNote,
          t.targetMetricText ?? null,
          t.lagText ?? null,
          JSON.stringify(t.impactChannels),
          t.subIndustryScope ?? null,
          now
        )
        .run();
    }
  }

  // Soft-deactivate sector links that are no longer in the active blueprint target for that sector
  const existingLinksRes = await env.DB.prepare(
    `SELECT id, sector_code AS sectorCode, driver_code AS driverCode, COALESCE(is_active, 1) AS isActive
     FROM sector_drivers`
  ).all<{ id: string; sectorCode: string; driverCode: string; isActive: number }>();

  let deactivatedNow = 0;
  for (const row of existingLinksRes.results ?? []) {
    const key = `${row.sectorCode}|${row.driverCode}`;
    if (!targetByKey.has(key) && row.isActive === 1) {
      const sp = splitByLegacy.get(row.driverCode);
      const reason = sp
        ? `Dinonaktifkan karena seri gabungan dipecah menjadi [${sp.replacedByCodes.join(", ")}] (ID & riwayat lama tetap tersimpan).`
        : `Dinonaktifkan secara tercatat dari sektor ${row.sectorCode} pada rebalancing blueprint 11 sektor (ID & riwayat tetap dipertahankan).`;
      await env.DB.prepare(
        `UPDATE sector_drivers
         SET is_active = 0,
             deactivated_reason = ?,
             updated_at = ?
         WHERE id = ?`
      )
        .bind(reason, now, row.id)
        .run();
      deactivatedNow++;
    }
  }

  // 4. Upsert Section 4 Sub-Industry KPI Links into industry_drivers (checking valid sub-industry codes first)
  const validSubsRes = await env.DB.prepare(`SELECT code FROM gics_sub_industries`).all<{
    code: string;
  }>();
  const validSubSet = new Set((validSubsRes.results ?? []).map((s) => s.code));

  let subIndustryLinksUpserted = 0;
  for (const link of BLUEPRINT_SUB_INDUSTRY_KPI_LINKS) {
    if (!validSubSet.has(link.subIndustryCode)) continue;
    const existingSubLink = await env.DB.prepare(
      `SELECT id FROM industry_drivers WHERE sub_industry_code = ? AND driver_code = ? LIMIT 1`
    )
      .bind(link.subIndustryCode, link.driverCode)
      .first<{ id: string }>();

    if (existingSubLink) {
      await env.DB.prepare(
        `UPDATE industry_drivers
         SET importance = ?,
             impact_direction = ?,
             kpi_link_metric_code = COALESCE(?, kpi_link_metric_code),
             analytical_note = ?
         WHERE id = ?`
      )
        .bind(
          link.importance,
          link.impactDirection,
          link.kpiLinkMetricCode ?? null,
          link.analyticalNote,
          existingSubLink.id
        )
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO industry_drivers (id, sub_industry_code, driver_code, importance, impact_direction, kpi_link_metric_code, analytical_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          makeId("idrv"),
          link.subIndustryCode,
          link.driverCode,
          link.importance,
          link.impactDirection,
          link.kpiLinkMetricCode ?? null,
          link.analyticalNote
        )
        .run();
    }
    subIndustryLinksUpserted++;
  }

  // 5. Persist rebalance audit run
  const runId = makeId("drebal");
  await env.DB.prepare(
    `INSERT INTO driver_rebalance_runs (
      id, blueprint_version, mode, drivers_added, drivers_enriched,
      links_kept, links_moved, links_added, links_deactivated,
      sub_industry_links_upserted, conflicts_count, high_corr_pairs_count,
      report_json, actor_user_id, created_at
    ) VALUES (?, ?, 'apply', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      runId,
      preview.blueprintVersion,
      driversAdded,
      driversEnriched,
      preview.summary.linksKept,
      preview.summary.linksMoved,
      preview.summary.linksAdded,
      deactivatedNow,
      subIndustryLinksUpserted,
      preview.summary.conflictCount,
      preview.summary.highCorrelationPairCount,
      JSON.stringify(preview),
      actorUserId,
      now
    )
    .run();

  await writeAuditLog({
    actorUserId,
    action: "DRIVER_BLUEPRINT_REBALANCE_APPLIED",
    entityType: "driver_rebalance_run",
    entityId: runId,
    after: {
      blueprintVersion: preview.blueprintVersion,
      driversAdded,
      driversEnriched,
      linksKept: preview.summary.linksKept,
      linksMoved: preview.summary.linksMoved,
      linksAdded: preview.summary.linksAdded,
      linksDeactivated: deactivatedNow,
      subIndustryLinksUpserted,
      highCorrelationPairs: preview.summary.highCorrelationPairCount,
    },
    ipAddress,
  });

  return {
    runId,
    appliedAt: now,
    driversAdded,
    driversEnriched,
    linksKept: preview.summary.linksKept,
    linksMoved: preview.summary.linksMoved,
    linksAdded: preview.summary.linksAdded,
    linksDeactivated: deactivatedNow,
    subIndustryLinksUpserted,
    preview,
  };
}

export async function listDriverRebalanceRuns(limit = 10) {
  await ensureDriverBlueprintSchema();
  const res = await env.DB.prepare(
    `SELECT
      id,
      blueprint_version AS blueprintVersion,
      mode,
      drivers_added AS driversAdded,
      drivers_enriched AS driversEnriched,
      links_kept AS linksKept,
      links_moved AS linksMoved,
      links_added AS linksAdded,
      links_deactivated AS linksDeactivated,
      sub_industry_links_upserted AS subIndustryLinksUpserted,
      conflicts_count AS conflictsCount,
      high_corr_pairs_count AS highCorrPairsCount,
      actor_user_id AS actorUserId,
      created_at AS createdAt
     FROM driver_rebalance_runs
     ORDER BY created_at DESC
     LIMIT ?`
  )
    .bind(limit)
    .all();
  return res.results ?? [];
}
