import { env } from "cloudflare:workers";
import {
  classifyDriverUpdatePolicy,
  findVerifiedConnectorForDriver,
  validatePolicyTransition,
  VERIFIED_AUTO_CONNECTORS,
  type DriverConnectionStatus,
  type DriverSyncSchedule,
  type DriverUpdatePolicy,
} from "@/lib/driver-update-policy";
import { writeAuditLog } from "@/services/admin-service";
import { ensureDriverBlueprintSchema } from "@/services/driver-rebalance-service";

let policySchemaReady = false;

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

async function addColIfMissing(table: string, col: string, ddl: string): Promise<void> {
  const res = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  const cols = new Set((res.results ?? []).map((r) => r.name));
  if (!cols.has(col)) {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${ddl}`).run();
  }
}

/**
 * Ensures 0013 additive columns & transition audit table exist cleanly in D1.
 */
export async function ensureDriverUpdatePolicySchema(): Promise<void> {
  await ensureDriverBlueprintSchema();
  if (policySchemaReady) return;
  try {
    await addColIfMissing("driver_definitions", "update_policy", "update_policy TEXT NOT NULL DEFAULT 'MANUAL'");
    await addColIfMissing("driver_definitions", "policy_reason", "policy_reason TEXT");
    await addColIfMissing("driver_definitions", "verified_connector_id", "verified_connector_id TEXT");
    await addColIfMissing("driver_definitions", "sync_schedule", "sync_schedule TEXT NOT NULL DEFAULT 'manual'");
    await addColIfMissing("driver_definitions", "connection_status", "connection_status TEXT NOT NULL DEFAULT 'manual_only'");
    await addColIfMissing("driver_definitions", "last_sync_at", "last_sync_at TEXT");
    await addColIfMissing("driver_definitions", "last_sync_status", "last_sync_status TEXT");
    await addColIfMissing("driver_definitions", "last_sync_error", "last_sync_error TEXT");

    await addColIfMissing("driver_observations", "entry_origin", "entry_origin TEXT NOT NULL DEFAULT 'manual_verified'");

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS driver_policy_transitions (
        id TEXT PRIMARY KEY,
        driver_code TEXT NOT NULL REFERENCES driver_definitions(driver_code) ON DELETE CASCADE,
        from_policy TEXT NOT NULL CHECK (from_policy IN ('AUTO', 'MANUAL', 'UNAVAILABLE')),
        to_policy TEXT NOT NULL CHECK (to_policy IN ('AUTO', 'MANUAL', 'UNAVAILABLE')),
        verified_connector_id TEXT,
        reason TEXT NOT NULL,
        verified_by TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
      )`
    ).run();
    await env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_dpt_driver ON driver_policy_transitions(driver_code, created_at DESC)`
    ).run();
    policySchemaReady = true;
  } catch (err) {
    console.warn("[driver-policy-service] ensureDriverUpdatePolicySchema warning:", err);
  }
}

/**
 * Reconciles `update_policy` (`AUTO` | `MANUAL` | `UNAVAILABLE`), `sync_schedule`,
 * `connection_status`, `verified_connector_id`, and `policy_reason` for all drivers in D1
 * strictly based on verified connector capability & actual observations (zero fabrication).
 */
export async function reconcileDriverUpdatePolicies(
  actorUserId?: string,
  ipAddress?: string | null
) {
  await ensureDriverUpdatePolicySchema();

  // Backfill `entry_origin = 'auto_sync'` on historical observations clearly sourced from automated connectors
  await env.DB.prepare(
    `UPDATE driver_observations
     SET entry_origin = 'auto_sync'
     WHERE entry_origin = 'manual_verified'
       AND (
         LOWER(COALESCE(source_name, '')) LIKE 'auto-sync%'
         OR LOWER(COALESCE(source_name, '')) LIKE '%world bank%'
         OR LOWER(COALESCE(source_name, '')) LIKE '%frankfurter%'
       )`
  ).run();

  const rowsRes = await env.DB.prepare(
    `SELECT
      d.driver_code AS driverCode,
      d.layer,
      d.frequency,
      d.ingestion_mode AS ingestionMode,
      d.update_policy AS existingPolicy,
      d.last_sync_status AS lastSyncStatus,
      d.last_sync_error AS lastSyncError,
      d.replaced_by_codes_json AS replacedByCodesJson,
      (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
      (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate,
      (SELECT o.collected_at FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.entry_origin = 'auto_sync' ORDER BY o.collected_at DESC LIMIT 1) AS latestAutoCollectedAt
     FROM driver_definitions d
     WHERE COALESCE(d.is_archived, 0) = 0`
  ).all<{
    driverCode: string;
    layer: number;
    frequency: string;
    ingestionMode: string | null;
    existingPolicy: string | null;
    lastSyncStatus: string | null;
    lastSyncError: string | null;
    replacedByCodesJson: string | null;
    observationCount: number;
    latestDate: string | null;
    latestAutoCollectedAt: string | null;
  }>();

  const transitionsRes = await env.DB.prepare(
    `SELECT driver_code AS driverCode, to_policy AS toPolicy
     FROM driver_policy_transitions
     ORDER BY created_at DESC`
  ).all<{ driverCode: string; toPolicy: string }>();
  const explicitManualOverrideSet = new Set<string>();
  const seenTrans = new Set<string>();
  for (const t of transitionsRes.results ?? []) {
    if (seenTrans.has(t.driverCode)) continue;
    seenTrans.add(t.driverCode);
    if (t.toPolicy === "MANUAL") explicitManualOverrideSet.add(t.driverCode);
  }

  let autoCount = 0;
  let manualCount = 0;
  let unavailableCount = 0;
  const now = new Date().toISOString();

  for (const row of rowsRes.results ?? []) {
    const cls = classifyDriverUpdatePolicy({
      driverCode: row.driverCode,
      layer: row.layer,
      frequency: row.frequency,
      ingestionMode: row.ingestionMode,
      observationCount: Number(row.observationCount ?? 0),
      latestDate: row.latestDate,
      lastSyncStatus: row.lastSyncStatus,
      lastSyncError: row.lastSyncError,
      isDeprecatedSplit: Boolean(row.replacedByCodesJson),
      existingManualPolicyOverride: explicitManualOverrideSet.has(row.driverCode) ? "MANUAL" : null,
    });

    if (cls.updatePolicy === "AUTO") autoCount++;
    else if (cls.updatePolicy === "MANUAL") manualCount++;
    else unavailableCount++;

    const inferredLastSyncAt =
      cls.updatePolicy === "AUTO" ? row.latestAutoCollectedAt ?? null : null;
    const inferredLastSyncStatus =
      cls.updatePolicy === "AUTO"
        ? row.lastSyncStatus ?? (row.latestAutoCollectedAt ? "succeeded" : "never")
        : null;

    await env.DB.prepare(
      `UPDATE driver_definitions
       SET update_policy = ?,
           policy_reason = ?,
           verified_connector_id = ?,
           sync_schedule = ?,
           connection_status = ?,
           last_sync_at = COALESCE(last_sync_at, ?),
           last_sync_status = COALESCE(last_sync_status, ?),
           updated_at = ?
       WHERE driver_code = ?`
    )
      .bind(
        cls.updatePolicy,
        cls.policyReason,
        cls.verifiedConnectorId,
        cls.syncSchedule,
        cls.connectionStatus,
        inferredLastSyncAt,
        inferredLastSyncStatus,
        now,
        row.driverCode
      )
      .run();
  }

  if (actorUserId) {
    await writeAuditLog({
      actorUserId,
      action: "DRIVER_UPDATE_POLICY_RECONCILED",
      entityType: "driver_update_policy",
      entityId: "all",
      after: { autoCount, manualCount, unavailableCount },
      ipAddress,
    });
  }

  return {
    reconciledAt: now,
    total: autoCount + manualCount + unavailableCount,
    autoCount,
    manualCount,
    unavailableCount,
  };
}

export interface PolicyDriverRow {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  sourceName: string | null;
  updatePolicy: DriverUpdatePolicy;
  policyReason: string | null;
  verifiedConnectorId: string | null;
  hasVerifiedConnectorAvailable: boolean;
  syncSchedule: DriverSyncSchedule;
  connectionStatus: DriverConnectionStatus;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  observationCount: number;
  latestDate: string | null;
  latestValue: number | null;
  isStale: boolean;
  isDeprecatedSplit: boolean;
}

export interface SectorPolicySummary {
  sectorCode: string;
  sectorName: string;
  counts: { auto: number; manual: number; unavailable: number; total: number };
  drivers: Array<
    PolicyDriverRow & {
      importance: string;
      impactDirection: string;
    }
  >;
}

/**
 * Returns the complete verified update policy matrix across all 11 sectors and all master drivers,
 * plus active connectors and recent MANUAL <-> AUTO policy transitions.
 */
export async function getDriverUpdatePolicyMatrix() {
  await ensureDriverUpdatePolicySchema();

  // Auto-reconcile once if policy_reason is still NULL on any driver
  const uninitRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM driver_definitions WHERE COALESCE(is_archived, 0) = 0 AND policy_reason IS NULL`
  ).first<{ cnt: number }>();
  if (Number(uninitRow?.cnt ?? 0) > 0) {
    await reconcileDriverUpdatePolicies();
  }

  const [sectorsRes, driversRes, linksRes, transitionsRes] = await Promise.all([
    env.DB.prepare(`SELECT code, name FROM gics_sectors ORDER BY code ASC`).all<{
      code: string;
      name: string;
    }>(),
    env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.category,
        d.unit,
        d.frequency,
        COALESCE(d.source_name, rs.source_name) AS sourceName,
        COALESCE(d.update_policy, 'MANUAL') AS updatePolicy,
        d.policy_reason AS policyReason,
        d.verified_connector_id AS verifiedConnectorId,
        COALESCE(d.sync_schedule, 'manual') AS syncSchedule,
        COALESCE(d.connection_status, 'manual_only') AS connectionStatus,
        d.last_sync_at AS lastSyncAt,
        d.last_sync_status AS lastSyncStatus,
        d.last_sync_error AS lastSyncError,
        d.replaced_by_codes_json AS replacedByCodesJson,
        (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
        (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate,
        (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestValue
       FROM driver_definitions d
       LEFT JOIN research_sources rs ON rs.source_id = d.source_id
       WHERE COALESCE(d.is_archived, 0) = 0
       ORDER BY CASE d.update_policy WHEN 'AUTO' THEN 1 WHEN 'MANUAL' THEN 2 ELSE 3 END, d.layer ASC, d.driver_code ASC`
    ).all<{
      driverCode: string;
      driverName: string;
      layer: number;
      category: string;
      unit: string;
      frequency: string;
      sourceName: string | null;
      updatePolicy: DriverUpdatePolicy;
      policyReason: string | null;
      verifiedConnectorId: string | null;
      syncSchedule: DriverSyncSchedule;
      connectionStatus: DriverConnectionStatus;
      lastSyncAt: string | null;
      lastSyncStatus: string | null;
      lastSyncError: string | null;
      replacedByCodesJson: string | null;
      observationCount: number;
      latestDate: string | null;
      latestValue: number | null;
    }>(),
    env.DB.prepare(
      `SELECT sector_code AS sectorCode, driver_code AS driverCode, importance, impact_direction AS impactDirection
       FROM sector_drivers
       WHERE COALESCE(is_active, 1) = 1
       ORDER BY sector_code ASC, CASE importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END, driver_code ASC`
    ).all<{
      sectorCode: string;
      driverCode: string;
      importance: string;
      impactDirection: string;
    }>(),
    env.DB.prepare(
      `SELECT
        id,
        driver_code AS driverCode,
        from_policy AS fromPolicy,
        to_policy AS toPolicy,
        verified_connector_id AS verifiedConnectorId,
        reason,
        verified_by AS verifiedBy,
        created_at AS createdAt
       FROM driver_policy_transitions
       ORDER BY created_at DESC
       LIMIT 25`
    ).all(),
  ]);

  const drivers: PolicyDriverRow[] = (driversRes.results ?? []).map((d) => {
    const liveCls = classifyDriverUpdatePolicy({
      driverCode: d.driverCode,
      layer: d.layer,
      frequency: d.frequency,
      observationCount: Number(d.observationCount ?? 0),
      latestDate: d.latestDate,
      lastSyncStatus: d.lastSyncStatus,
      lastSyncError: d.lastSyncError,
      isDeprecatedSplit: Boolean(d.replacedByCodesJson),
      existingManualPolicyOverride: d.updatePolicy === "MANUAL" ? "MANUAL" : null,
    });
    return {
      driverCode: d.driverCode,
      driverName: d.driverName,
      layer: d.layer,
      category: d.category,
      unit: d.unit,
      frequency: d.frequency,
      sourceName: d.sourceName,
      updatePolicy: d.updatePolicy,
      policyReason: d.policyReason ?? liveCls.policyReason,
      verifiedConnectorId: d.verifiedConnectorId,
      hasVerifiedConnectorAvailable: Boolean(findVerifiedConnectorForDriver(d.driverCode)),
      syncSchedule: d.syncSchedule,
      connectionStatus: d.updatePolicy === "AUTO" ? liveCls.connectionStatus : d.connectionStatus,
      lastSyncAt: d.lastSyncAt,
      lastSyncStatus: d.lastSyncStatus,
      lastSyncError: d.lastSyncError,
      observationCount: Number(d.observationCount ?? 0),
      latestDate: d.latestDate,
      latestValue: d.latestValue,
      isStale: liveCls.isStale,
      isDeprecatedSplit: Boolean(d.replacedByCodesJson),
    };
  });

  const driverByCode = new Map(drivers.map((d) => [d.driverCode, d]));

  const perSector: SectorPolicySummary[] = (sectorsRes.results ?? []).map((sec) => {
    const secLinks = (linksRes.results ?? []).filter((l) => l.sectorCode === sec.code);
    const secDrivers = secLinks
      .map((l) => {
        const drv = driverByCode.get(l.driverCode);
        if (!drv) return null;
        return { ...drv, importance: l.importance, impactDirection: l.impactDirection };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      sectorCode: sec.code,
      sectorName: sec.name,
      counts: {
        auto: secDrivers.filter((d) => d.updatePolicy === "AUTO").length,
        manual: secDrivers.filter((d) => d.updatePolicy === "MANUAL").length,
        unavailable: secDrivers.filter((d) => d.updatePolicy === "UNAVAILABLE").length,
        total: secDrivers.length,
      },
      drivers: secDrivers,
    };
  });

  return {
    summary: {
      totalDrivers: drivers.length,
      autoCount: drivers.filter((d) => d.updatePolicy === "AUTO").length,
      manualCount: drivers.filter((d) => d.updatePolicy === "MANUAL").length,
      unavailableCount: drivers.filter((d) => d.updatePolicy === "UNAVAILABLE").length,
      connectedCount: drivers.filter((d) => d.connectionStatus === "connected").length,
      staleOrErrorAutoCount: drivers.filter(
        (d) => d.updatePolicy === "AUTO" && (d.connectionStatus === "stale" || d.connectionStatus === "error")
      ).length,
      driversWithActualData: drivers.filter((d) => d.observationCount > 0).length,
    },
    connectors: Object.values(VERIFIED_AUTO_CONNECTORS).map((c) => ({
      connectorId: c.connectorId,
      providerName: c.providerName,
      sourceUrl: c.sourceUrl,
      publicationSchedule: c.publicationSchedule,
      accessType: c.accessType,
      seriesCount: Object.keys(c.verifiedDrivers).length,
    })),
    perSector,
    drivers,
    transitions: transitionsRes.results ?? [],
  };
}

/**
 * Transitions a driver between MANUAL, UNAVAILABLE, and AUTO with strict connector verification
 * and full audit history (preserving all historical observations).
 */
export async function transitionDriverUpdatePolicy(params: {
  driverCode: string;
  toPolicy: DriverUpdatePolicy;
  verifiedConnectorId?: string | null;
  reason: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await ensureDriverUpdatePolicySchema();
  const code = params.driverCode.trim().toUpperCase();

  const existing = await env.DB.prepare(
    `SELECT
      driver_code AS driverCode,
      COALESCE(update_policy, 'MANUAL') AS updatePolicy,
      (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = driver_definitions.driver_code AND o.value IS NOT NULL) AS observationCount,
      (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = driver_definitions.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate
     FROM driver_definitions
     WHERE driver_code = ?
     LIMIT 1`
  )
    .bind(code)
    .first<{
      driverCode: string;
      updatePolicy: DriverUpdatePolicy;
      observationCount: number;
      latestDate: string | null;
    }>();

  if (!existing) {
    throw new Error(`Driver '${code}' tidak ditemukan.`);
  }

  const check = validatePolicyTransition({
    driverCode: code,
    fromPolicy: existing.updatePolicy,
    toPolicy: params.toPolicy,
    verifiedConnectorId: params.verifiedConnectorId,
  });

  if (!check.ok) {
    throw new Error(check.error);
  }

  const now = new Date().toISOString();
  const nextConnStatus: DriverConnectionStatus =
    params.toPolicy === "AUTO"
      ? existing.observationCount > 0
        ? "connected"
        : "error"
      : params.toPolicy === "MANUAL"
        ? "manual_only"
        : "unavailable";

  await env.DB.prepare(
    `UPDATE driver_definitions
     SET update_policy = ?,
         verified_connector_id = ?,
         sync_schedule = ?,
         connection_status = ?,
         policy_reason = ?,
         updated_at = ?
     WHERE driver_code = ?`
  )
    .bind(
      params.toPolicy,
      check.connectorId,
      check.schedule,
      nextConnStatus,
      params.reason.trim(),
      now,
      code
    )
    .run();

  const transitionId = makeId("dpol");
  await env.DB.prepare(
    `INSERT INTO driver_policy_transitions
      (id, driver_code, from_policy, to_policy, verified_connector_id, reason, verified_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      transitionId,
      code,
      existing.updatePolicy,
      params.toPolicy,
      check.connectorId,
      params.reason.trim(),
      params.actorUserId,
      now
    )
    .run();

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "DRIVER_UPDATE_POLICY_TRANSITIONED",
    entityType: "driver_definition",
    entityId: code,
    before: { updatePolicy: existing.updatePolicy },
    after: {
      updatePolicy: params.toPolicy,
      verifiedConnectorId: check.connectorId,
      syncSchedule: check.schedule,
      reason: params.reason.trim(),
    },
    ipAddress: params.ipAddress,
  });

  return {
    transitionId,
    driverCode: code,
    fromPolicy: existing.updatePolicy,
    toPolicy: params.toPolicy,
    verifiedConnectorId: check.connectorId,
    syncSchedule: check.schedule,
    connectionStatus: nextConnStatus,
    updatedAt: now,
  };
}
