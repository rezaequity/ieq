import { env } from "cloudflare:workers";
import { shouldProtectExistingManualObservation } from "@/lib/driver-update-policy";
import { writeAuditLog } from "@/services/admin-service";
import { ensureDriverUpdatePolicySchema } from "@/services/driver-policy-service";

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export interface UpsertDriverMasterInput {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  geography: string;
  unit: string;
  frequency: "daily" | "weekly" | "monthly" | "quarterly" | "annual" | "event";
  sourceName?: string | null;
  sourceUrl?: string | null;
  defaultChartType: "line" | "area" | "bar" | "step" | "timeline";
  description?: string | null;
}

export async function upsertDriverMaster(
  input: UpsertDriverMasterInput,
  actorUserId: string,
  ipAddress?: string | null
) {
  const code = input.driverCode.trim().toUpperCase();
  const now = new Date().toISOString();

  const existing = await env.DB.prepare(
    `SELECT driver_code AS driverCode, driver_name AS driverName, unit, frequency
     FROM driver_definitions WHERE driver_code = ? LIMIT 1`
  )
    .bind(code)
    .first<{ driverCode: string; driverName: string; unit: string; frequency: string }>();

  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO driver_definitions (
         driver_code, driver_name, layer, category, unit, frequency, description,
         geography, default_chart_type, source_name, source_url, is_archived, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
      .bind(
        code,
        input.driverName.trim(),
        input.layer,
        input.category.trim(),
        input.unit.trim(),
        input.frequency,
        input.description?.trim() || null,
        input.geography.trim(),
        input.defaultChartType,
        input.sourceName?.trim() || null,
        input.sourceUrl?.trim() || null,
        now
      )
      .run();

    await writeAuditLog({
      actorUserId,
      action: "DRIVER_MASTER_CREATED",
      entityType: "driver_definition",
      entityId: code,
      after: { ...input, driverCode: code },
      ipAddress,
    });

    return { action: "created" as const, driverCode: code, updatedAt: now };
  }

  // Prevent silently mutating unit if observations already exist with a different unit
  if (existing.unit !== input.unit.trim()) {
    const obsCount = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM driver_observations WHERE driver_code = ?`
    )
      .bind(code)
      .first<{ cnt: number }>();
    if (Number(obsCount?.cnt ?? 0) > 0) {
      throw new Error(
        `Tidak dapat mengubah satuan '${existing.unit}' menjadi '${input.unit.trim()}' karena sudah ada ${obsCount?.cnt} observasi historis. Buat variabel baru untuk satuan berbeda.`
      );
    }
  }

  await env.DB.prepare(
    `UPDATE driver_definitions
     SET driver_name = ?,
         layer = ?,
         category = ?,
         geography = ?,
         unit = ?,
         frequency = ?,
         default_chart_type = ?,
         source_name = ?,
         source_url = ?,
         description = ?,
         updated_at = ?
     WHERE driver_code = ?`
  )
    .bind(
      input.driverName.trim(),
      input.layer,
      input.category.trim(),
      input.geography.trim(),
      input.unit.trim(),
      input.frequency,
      input.defaultChartType,
      input.sourceName?.trim() || null,
      input.sourceUrl?.trim() || null,
      input.description?.trim() || null,
      now,
      code
    )
    .run();

  await writeAuditLog({
    actorUserId,
    action: "DRIVER_MASTER_UPDATED",
    entityType: "driver_definition",
    entityId: code,
    before: existing,
    after: { ...input, driverCode: code },
    ipAddress,
  });

  return { action: "updated" as const, driverCode: code, updatedAt: now };
}

export async function archiveDriverMaster(
  driverCode: string,
  isArchived: boolean,
  actorUserId: string,
  ipAddress?: string | null
) {
  const code = driverCode.trim().toUpperCase();
  const existing = await env.DB.prepare(
    `SELECT driver_code AS driverCode, is_archived AS isArchived FROM driver_definitions WHERE driver_code = ? LIMIT 1`
  )
    .bind(code)
    .first<{ driverCode: string; isArchived: number }>();
  if (!existing) return null;

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE driver_definitions SET is_archived = ?, updated_at = ? WHERE driver_code = ?`
  )
    .bind(isArchived ? 1 : 0, now, code)
    .run();

  await writeAuditLog({
    actorUserId,
    action: isArchived ? "DRIVER_MASTER_ARCHIVED" : "DRIVER_MASTER_RESTORED",
    entityType: "driver_definition",
    entityId: code,
    before: { isArchived: existing.isArchived === 1 },
    after: { isArchived },
    ipAddress,
  });

  return { driverCode: code, isArchived, updatedAt: now };
}

export interface ObservationBatchInputRow {
  rowNumber: number;
  driverCode: string;
  observationDate: string;
  publicationDate?: string | null;
  value: number | null;
  unit: string;
  sourceName?: string | null;
  revisionReason?: string | null;
  dataType: string;
}

export interface ObservationPreviewRow {
  rowNumber: number;
  driverCode: string;
  observationDate: string;
  publicationDate: string | null;
  value: number | null;
  unit: string;
  existingValue: number | null;
  nextRevisionNo: number;
  action: "insert" | "revise" | "skip_duplicate" | "skip_conflict" | "skip_protected_manual" | "error";
  errors: string[];
  note: string;
}

export async function previewOrCommitDriverObservations(params: {
  mode: "preview" | "commit";
  conflictPolicy: "skip" | "revise";
  sourceName: string;
  filename?: string | null;
  origin?: "auto_sync" | "manual";
  rows: ObservationBatchInputRow[];
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await ensureDriverUpdatePolicySchema();
  const incomingOrigin = params.origin ?? "manual";
  const targetEntryOrigin = incomingOrigin === "auto_sync" ? "auto_sync" : "manual_verified";

  const [driversRes, existingObsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT driver_code AS driverCode, unit, COALESCE(is_archived, 0) AS isArchivedInt, COALESCE(update_policy, 'MANUAL') AS updatePolicy FROM driver_definitions`
    ).all<{ driverCode: string; unit: string; isArchivedInt: number; updatePolicy: string }>(),
    env.DB.prepare(
      `SELECT driver_code AS driverCode, observation_date AS observationDate, value, unit, COALESCE(revision_no, 1) AS revisionNo, COALESCE(entry_origin, 'manual_verified') AS entryOrigin, source_name AS sourceName
       FROM driver_observations`
    ).all<{
      driverCode: string;
      observationDate: string;
      value: number | null;
      unit: string;
      revisionNo: number;
      entryOrigin: string;
      sourceName: string | null;
    }>(),
  ]);

  const masterMap = new Map(
    (driversRes.results ?? []).map((d) => [d.driverCode.toUpperCase(), d])
  );
  const existingMap = new Map<
    string,
    { value: number | null; unit: string; revisionNo: number; entryOrigin: string; sourceName: string | null }
  >();
  for (const o of existingObsRes.results ?? []) {
    existingMap.set(`${o.driverCode.toUpperCase()}::${o.observationDate}`, {
      value: o.value,
      unit: o.unit,
      revisionNo: Number(o.revisionNo ?? 1),
      entryOrigin: o.entryOrigin,
      sourceName: o.sourceName,
    });
  }

  const seenInBatch = new Set<string>();
  const previewRows: ObservationPreviewRow[] = [];
  const statementsToExecute: D1PreparedStatement[] = [];
  const batchId = newId("dbat");
  const now = new Date().toISOString();

  let insertedRows = 0;
  let revisedRows = 0;
  let skippedRows = 0;
  let failedRows = 0;

  for (const row of params.rows) {
    const code = row.driverCode.trim().toUpperCase();
    const obsDate = row.observationDate.trim();
    const pubDate = row.publicationDate?.trim() || null;
    const unit = row.unit.trim();
    const errors: string[] = [];

    const master = masterMap.get(code);
    if (!master) {
      errors.push(`Variabel '${code}' tidak terdaftar pada Master Variabel.`);
    } else if (master.isArchivedInt === 1) {
      errors.push(`Variabel '${code}' sedang diarsipkan (aktif kembali di Master Variabel untuk menambah observasi).`);
    } else if (unit.toLowerCase() !== master.unit.toLowerCase()) {
      errors.push(`Satuan tidak cocok: input '${unit}', sedangkan Master Variabel mengharuskan '${master.unit}'.`);
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(obsDate) || Number.isNaN(new Date(`${obsDate}T00:00:00Z`).getTime())) {
      errors.push(`Tanggal observasi '${obsDate}' tidak valid (gunakan YYYY-MM-DD).`);
    }
    if (pubDate && (!/^\d{4}-\d{2}-\d{2}$/.test(pubDate) || Number.isNaN(new Date(`${pubDate}T00:00:00Z`).getTime()))) {
      errors.push(`Tanggal publikasi '${pubDate}' tidak valid (gunakan YYYY-MM-DD).`);
    }
    if (row.value !== null && !Number.isFinite(row.value)) {
      errors.push("Nilai observasi harus berupa angka finite atau kosong.");
    }

    const key = `${code}::${obsDate}`;
    if (seenInBatch.has(key)) {
      errors.push(`Duplikat tanggal '${obsDate}' untuk '${code}' dalam batch yang sama.`);
    } else if (code && obsDate) {
      seenInBatch.add(key);
    }

    if (errors.length > 0) {
      failedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit,
        existingValue: null,
        nextRevisionNo: 1,
        action: "error",
        errors,
        note: "Gagal validasi",
      });
      continue;
    }

    const canonicalUnit = master!.unit;
    const effectiveSource = row.sourceName?.trim() || params.sourceName;
    const existing = existingMap.get(key);

    if (!existing) {
      insertedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit: canonicalUnit,
        existingValue: null,
        nextRevisionNo: 1,
        action: "insert",
        errors: [],
        note: "Observasi baru (v1)",
      });

      if (params.mode === "commit") {
        statementsToExecute.push(
          env.DB.prepare(
            `INSERT INTO driver_observations (
               driver_code, observation_date, value, unit, data_type,
               collected_at, publication_date, revision_no, revision_reason,
               source_name, edited_by, import_batch_id, entry_origin
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
          ).bind(
            code,
            obsDate,
            row.value,
            canonicalUnit,
            row.dataType,
            now,
            pubDate,
            row.revisionReason?.trim() || "Initial verified entry",
            effectiveSource,
            params.actorUserId,
            batchId,
            targetEntryOrigin
          ),
          env.DB.prepare(
            `INSERT INTO driver_observation_revisions (
               id, driver_code, observation_date, revision_no, value, unit,
               data_type, source_name, publication_date, revision_reason,
               edited_by, import_batch_id, created_at
             ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            newId("drev"),
            code,
            obsDate,
            row.value,
            canonicalUnit,
            row.dataType,
            effectiveSource,
            pubDate,
            row.revisionReason?.trim() || "Initial verified entry",
            params.actorUserId,
            batchId,
            now
          )
        );
      }
    } else if (existing.value === row.value) {
      skippedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit: canonicalUnit,
        existingValue: existing.value,
        nextRevisionNo: existing.revisionNo,
        action: "skip_duplicate",
        errors: [],
        note: "Duplikat identik — dilewati otomatis",
      });
    } else if (
      shouldProtectExistingManualObservation({
        incomingOrigin,
        existingEntryOrigin: existing.entryOrigin,
        existingSourceName: existing.sourceName,
      })
    ) {
      skippedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit: canonicalUnit,
        existingValue: existing.value,
        nextRevisionNo: existing.revisionNo,
        action: "skip_protected_manual",
        errors: [],
        note: `Dilindungi: data manual terverifikasi (${existing.value ?? "NULL"}) tidak ditimpa oleh Auto-Sync.`,
      });
    } else if (params.conflictPolicy === "skip") {
      skippedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit: canonicalUnit,
        existingValue: existing.value,
        nextRevisionNo: existing.revisionNo,
        action: "skip_conflict",
        errors: [],
        note: `Konflik nilai (lama: ${existing.value ?? "NULL"} vs baru: ${row.value ?? "NULL"}) — dilewati sesuai kebijakan`,
      });
    } else {
      const nextRev = existing.revisionNo + 1;
      revisedRows++;
      previewRows.push({
        rowNumber: row.rowNumber,
        driverCode: code,
        observationDate: obsDate,
        publicationDate: pubDate,
        value: row.value,
        unit: canonicalUnit,
        existingValue: existing.value,
        nextRevisionNo: nextRev,
        action: "revise",
        errors: [],
        note: `Revisi eksplisit v${existing.revisionNo} → v${nextRev} (nilai ${existing.value ?? "NULL"} → ${row.value ?? "NULL"})`,
      });

      if (params.mode === "commit") {
        const reason = row.revisionReason?.trim() || `Explicit revision v${nextRev} via editor/import`;
        statementsToExecute.push(
          env.DB.prepare(
            `UPDATE driver_observations
             SET value = ?,
                 unit = ?,
                 data_type = ?,
                 collected_at = ?,
                 publication_date = COALESCE(?, publication_date),
                 revision_no = ?,
                 revision_reason = ?,
                 source_name = ?,
                 edited_by = ?,
                 import_batch_id = ?,
                 entry_origin = ?
             WHERE driver_code = ? AND observation_date = ?`
          ).bind(
            row.value,
            canonicalUnit,
            row.dataType,
            now,
            pubDate,
            nextRev,
            reason,
            effectiveSource,
            params.actorUserId,
            batchId,
            targetEntryOrigin,
            code,
            obsDate
          ),
          env.DB.prepare(
            `INSERT INTO driver_observation_revisions (
               id, driver_code, observation_date, revision_no, value, unit,
               data_type, source_name, publication_date, revision_reason,
               edited_by, import_batch_id, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            newId("drev"),
            code,
            obsDate,
            nextRev,
            row.value,
            canonicalUnit,
            row.dataType,
            effectiveSource,
            pubDate,
            reason,
            params.actorUserId,
            batchId,
            now
          )
        );
      }
    }
  }

  let savedBatchId: string | null = null;
  if (params.mode === "commit") {
    // Execute atomically in chunks of 50 statements for Cloudflare D1 batch safety
    const CHUNK_SIZE = 50;
    for (let i = 0; i < statementsToExecute.length; i += CHUNK_SIZE) {
      await env.DB.batch(statementsToExecute.slice(i, i + CHUNK_SIZE));
    }

    // If manual observations were committed for UNAVAILABLE drivers, automatically activate them as MANUAL with actual data
    if (incomingOrigin === "manual") {
      const touchedManualCodes = new Set(
        previewRows
          .filter((r) => (r.action === "insert" || r.action === "revise") && r.value !== null)
          .map((r) => r.driverCode)
      );
      for (const code of touchedManualCodes) {
        await env.DB.prepare(
          `UPDATE driver_definitions
           SET data_status = 'actual',
               update_policy = CASE WHEN update_policy = 'UNAVAILABLE' THEN 'MANUAL' ELSE update_policy END,
               connection_status = CASE WHEN update_policy = 'UNAVAILABLE' THEN 'manual_only' ELSE connection_status END,
               policy_reason = CASE
                 WHEN update_policy = 'UNAVAILABLE'
                   THEN 'Diaktifkan ke MANUAL setelah observasi aktual berreferensi sumber diinput secara manual.'
                 ELSE policy_reason
               END,
               updated_at = ?
           WHERE driver_code = ?`
        )
          .bind(now, code)
          .run();
      }
    }

    const errorRowsSummary = previewRows
      .filter((r) => r.action === "error")
      .slice(0, 25)
      .map((r) => ({ row: r.rowNumber, code: r.driverCode, errors: r.errors }));

    await env.DB.prepare(
      `INSERT INTO driver_import_batches (
         id, source_name, filename, conflict_policy,
         total_rows, inserted_rows, revised_rows, skipped_rows, failed_rows,
         error_summary_json, actor_user_id, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        batchId,
        params.sourceName,
        params.filename ?? null,
        params.conflictPolicy,
        params.rows.length,
        insertedRows,
        revisedRows,
        skippedRows,
        failedRows,
        errorRowsSummary.length > 0 ? JSON.stringify(errorRowsSummary) : null,
        params.actorUserId,
        now
      )
      .run();

    savedBatchId = batchId;

    await writeAuditLog({
      actorUserId: params.actorUserId,
      action: "DRIVER_OBSERVATIONS_BATCH_COMMITTED",
      entityType: "driver_import_batch",
      entityId: batchId,
      after: {
        sourceName: params.sourceName,
        conflictPolicy: params.conflictPolicy,
        totalRows: params.rows.length,
        insertedRows,
        revisedRows,
        skippedRows,
        failedRows,
      },
      ipAddress: params.ipAddress,
    });
  }

  return {
    mode: params.mode,
    batchId: savedBatchId,
    summary: {
      totalRows: params.rows.length,
      insertedRows,
      revisedRows,
      skippedRows,
      failedRows,
    },
    previewRows: previewRows.slice(0, 250),
    truncated: previewRows.length > 250,
  };
}

export async function upsertSectorDriverCuration(
  input: {
    driverCode: string;
    sectorCode: string;
    importance: "primary" | "secondary" | "contextual";
    impactDirection: "positive" | "negative" | "mixed";
    scenarioText?: string | null;
    targetMetricText?: string | null;
    lagText?: string | null;
    analyticalNote?: string | null;
    evidenceNote?: string | null;
    reviewStatus: "draft" | "reviewed";
    recommendedChartType?: string | null;
  },
  actorUserId: string,
  ipAddress?: string | null
) {
  const code = input.driverCode.trim().toUpperCase();
  const now = new Date().toISOString();

  const existing = await env.DB.prepare(
    `SELECT id, importance, impact_direction AS impactDirection, review_status AS reviewStatus
     FROM sector_drivers WHERE sector_code = ? AND driver_code = ? LIMIT 1`
  )
    .bind(input.sectorCode, code)
    .first<{ id: string; importance: string; impactDirection: string; reviewStatus: string }>();

  const id = existing?.id ?? newId("sd");

  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO sector_drivers (
         id, sector_code, driver_code, importance, impact_direction,
         analytical_note, scenario_text, target_metric_text, lag_text,
         evidence_note, review_status, recommended_chart_type, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        input.sectorCode,
        code,
        input.importance,
        input.impactDirection,
        input.analyticalNote?.trim() || null,
        input.scenarioText?.trim() || null,
        input.targetMetricText?.trim() || null,
        input.lagText?.trim() || null,
        input.evidenceNote?.trim() || null,
        input.reviewStatus,
        input.recommendedChartType || null,
        now
      )
      .run();
  } else {
    await env.DB.prepare(
      `UPDATE sector_drivers
       SET importance = ?,
           impact_direction = ?,
           analytical_note = ?,
           scenario_text = ?,
           target_metric_text = ?,
           lag_text = ?,
           evidence_note = ?,
           review_status = ?,
           recommended_chart_type = ?,
           updated_at = ?
       WHERE id = ?`
    )
      .bind(
        input.importance,
        input.impactDirection,
        input.analyticalNote?.trim() || null,
        input.scenarioText?.trim() || null,
        input.targetMetricText?.trim() || null,
        input.lagText?.trim() || null,
        input.evidenceNote?.trim() || null,
        input.reviewStatus,
        input.recommendedChartType || null,
        now,
        id
      )
      .run();
  }

  await writeAuditLog({
    actorUserId,
    action: existing ? "SECTOR_DRIVER_CURATION_UPDATED" : "SECTOR_DRIVER_CURATION_CREATED",
    entityType: "sector_driver",
    entityId: id,
    before: existing ?? null,
    after: { ...input, driverCode: code, id },
    ipAddress,
  });

  return { id, action: existing ? "updated" : "created", updatedAt: now };
}

export async function deleteSectorDriverCuration(
  id: string,
  actorUserId: string,
  ipAddress?: string | null
) {
  const existing = await env.DB.prepare(
    `SELECT id, sector_code AS sectorCode, driver_code AS driverCode FROM sector_drivers WHERE id = ? LIMIT 1`
  )
    .bind(id)
    .first<{ id: string; sectorCode: string; driverCode: string }>();

  if (!existing) return null;

  await env.DB.prepare(`DELETE FROM sector_drivers WHERE id = ?`).bind(id).run();

  await writeAuditLog({
    actorUserId,
    action: "SECTOR_DRIVER_CURATION_DELETED",
    entityType: "sector_driver",
    entityId: id,
    before: existing,
    ipAddress,
  });

  return existing;
}

export async function listDriverImportBatches(limit = 25) {
  const res = await env.DB.prepare(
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
      error_summary_json AS errorSummaryJson,
      actor_user_id AS actorUserId,
      created_at AS createdAt
     FROM driver_import_batches
     ORDER BY created_at DESC
     LIMIT ?`
  )
    .bind(Math.min(Math.max(limit, 1), 100))
    .all();

  return res.results ?? [];
}
