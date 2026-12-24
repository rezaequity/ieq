import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { gicsSectors, sectorCoverPhotos } from "@/database/schema";
import {
  extensionForCoverMime,
  normalizeFocalPoint,
  sanitizeAltText,
  validateCoverUpload,
  type AllowedCoverMime,
  type SectorCoverMeta,
  type SectorFocalPoint,
} from "@/lib/sector-cover";
import { writeAuditLog } from "@/services/admin-service";

function buildCoverUrl(sectorCode: string, updatedAt: string): string {
  return `/api/v1/sectors/${encodeURIComponent(sectorCode)}/cover?v=${encodeURIComponent(updatedAt)}`;
}

let tableEnsured = false;

async function ensureSectorCoverTable() {
  if (tableEnsured) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS sector_cover_photos (
      sector_code TEXT PRIMARY KEY REFERENCES gics_sectors(code) ON DELETE CASCADE,
      r2_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      focal_point TEXT NOT NULL DEFAULT 'center',
      updated_by TEXT,
      updated_at TEXT NOT NULL
    )`
  ).run();
  tableEnsured = true;
}

export async function listSectorCoverPhotos(): Promise<Record<string, SectorCoverMeta>> {
  try {
    await ensureSectorCoverTable();
    const db = getDb();
    const rows = await db.select().from(sectorCoverPhotos);
    const map: Record<string, SectorCoverMeta> = {};
    for (const row of rows) {
      map[row.sectorCode] = {
        sectorCode: row.sectorCode,
        coverUrl: buildCoverUrl(row.sectorCode, row.updatedAt),
        altText: row.altText,
        focalPoint: normalizeFocalPoint(row.focalPoint),
        mimeType: row.mimeType as AllowedCoverMime,
        byteSize: Number(row.byteSize ?? 0),
        updatedAt: row.updatedAt,
      };
    }
    return map;
  } catch {
    // Graceful fallback if migration not yet applied
    return {};
  }
}

export async function getSectorCoverPhotoStream(sectorCode: string): Promise<{
  body: ReadableStream | ArrayBuffer;
  mimeType: string;
  updatedAt: string;
} | null> {
  await ensureSectorCoverTable();
  const db = getDb();
  const [row] = await db
    .select()
    .from(sectorCoverPhotos)
    .where(eq(sectorCoverPhotos.sectorCode, sectorCode))
    .limit(1);

  if (!row) return null;

  const obj = await env.RAW_BUCKET.get(row.r2Key);
  if (!obj) return null;

  return {
    body: obj.body,
    mimeType: row.mimeType,
    updatedAt: row.updatedAt,
  };
}

export async function upsertSectorCoverPhoto(params: {
  sectorCode: string;
  fileBytes: Uint8Array;
  altText?: string | null;
  focalPoint?: string | null;
  actorUserId: string;
  ipAddress: string | null;
}): Promise<SectorCoverMeta> {
  await ensureSectorCoverTable();
  const db = getDb();
  const [sector] = await db
    .select({ code: gicsSectors.code, name: gicsSectors.name })
    .from(gicsSectors)
    .where(eq(gicsSectors.code, params.sectorCode))
    .limit(1);

  if (!sector) {
    throw new Error(`Sektor GICS ${params.sectorCode} tidak ditemukan.`);
  }

  const check = validateCoverUpload(params.fileBytes);
  if (!check.ok) {
    throw new Error(check.message);
  }

  const [existing] = await db
    .select()
    .from(sectorCoverPhotos)
    .where(eq(sectorCoverPhotos.sectorCode, sector.code))
    .limit(1);

  const now = new Date().toISOString();
  const ext = extensionForCoverMime(check.mimeType);
  const r2Key = `sector-covers/${sector.code}/${Date.now()}.${ext}`;
  const focalPoint = normalizeFocalPoint(params.focalPoint);
  const altText = sanitizeAltText(params.altText, sector.name);

  await env.RAW_BUCKET.put(r2Key, params.fileBytes, {
    httpMetadata: {
      contentType: check.mimeType,
      cacheControl: "public, max-age=3600",
    },
    customMetadata: {
      sectorCode: sector.code,
      uploadedBy: params.actorUserId,
    },
  });

  if (existing) {
    await db
      .update(sectorCoverPhotos)
      .set({
        r2Key,
        mimeType: check.mimeType,
        byteSize: params.fileBytes.byteLength,
        altText,
        focalPoint,
        updatedBy: params.actorUserId,
        updatedAt: now,
      })
      .where(eq(sectorCoverPhotos.sectorCode, sector.code));

    if (existing.r2Key && existing.r2Key !== r2Key) {
      await env.RAW_BUCKET.delete(existing.r2Key).catch(() => {});
    }
  } else {
    await db.insert(sectorCoverPhotos).values({
      sectorCode: sector.code,
      r2Key,
      mimeType: check.mimeType,
      byteSize: params.fileBytes.byteLength,
      altText,
      focalPoint,
      updatedBy: params.actorUserId,
      updatedAt: now,
    });
  }

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: existing ? "sector_cover.replace" : "sector_cover.upload",
    entityType: "gics_sector",
    entityId: sector.code,
    ipAddress: params.ipAddress,
    after: {
      mimeType: check.mimeType,
      byteSize: params.fileBytes.byteLength,
      focalPoint,
      altText,
    },
  }).catch(() => {});

  return {
    sectorCode: sector.code,
    coverUrl: buildCoverUrl(sector.code, now),
    altText,
    focalPoint,
    mimeType: check.mimeType,
    byteSize: params.fileBytes.byteLength,
    updatedAt: now,
  };
}

export async function updateSectorCoverMeta(params: {
  sectorCode: string;
  altText?: string | null;
  focalPoint?: string | null;
  actorUserId: string;
  ipAddress: string | null;
}): Promise<SectorCoverMeta> {
  await ensureSectorCoverTable();
  const db = getDb();
  const [sector] = await db
    .select({ code: gicsSectors.code, name: gicsSectors.name })
    .from(gicsSectors)
    .where(eq(gicsSectors.code, params.sectorCode))
    .limit(1);

  if (!sector) {
    throw new Error(`Sektor GICS ${params.sectorCode} tidak ditemukan.`);
  }

  const [existing] = await db
    .select()
    .from(sectorCoverPhotos)
    .where(eq(sectorCoverPhotos.sectorCode, sector.code))
    .limit(1);

  if (!existing) {
    throw new Error("Belum ada cover foto untuk sektor ini. Unggah foto terlebih dahulu.");
  }

  const now = new Date().toISOString();
  const focalPoint: SectorFocalPoint = normalizeFocalPoint(params.focalPoint ?? existing.focalPoint);
  const altText = sanitizeAltText(params.altText ?? existing.altText, sector.name);

  await db
    .update(sectorCoverPhotos)
    .set({
      altText,
      focalPoint,
      updatedBy: params.actorUserId,
      updatedAt: now,
    })
    .where(eq(sectorCoverPhotos.sectorCode, sector.code));

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "sector_cover.update_meta",
    entityType: "gics_sector",
    entityId: sector.code,
    ipAddress: params.ipAddress,
    after: { focalPoint, altText },
  }).catch(() => {});

  return {
    sectorCode: sector.code,
    coverUrl: buildCoverUrl(sector.code, now),
    altText,
    focalPoint,
    mimeType: existing.mimeType as AllowedCoverMime,
    byteSize: Number(existing.byteSize ?? 0),
    updatedAt: now,
  };
}

export async function deleteSectorCoverPhoto(params: {
  sectorCode: string;
  actorUserId: string;
  ipAddress: string | null;
}): Promise<boolean> {
  await ensureSectorCoverTable();
  const db = getDb();
  const [existing] = await db
    .select()
    .from(sectorCoverPhotos)
    .where(eq(sectorCoverPhotos.sectorCode, params.sectorCode))
    .limit(1);

  if (!existing) return false;

  await db
    .delete(sectorCoverPhotos)
    .where(eq(sectorCoverPhotos.sectorCode, params.sectorCode));

  if (existing.r2Key) {
    await env.RAW_BUCKET.delete(existing.r2Key).catch(() => {});
  }

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "sector_cover.delete",
    entityType: "gics_sector",
    entityId: params.sectorCode,
    ipAddress: params.ipAddress,
    before: { r2Key: existing.r2Key },
  }).catch(() => {});

  return true;
}
