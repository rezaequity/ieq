import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { gicsIndustries, gicsSubIndustries, industryCoverPhotos } from "@/database/schema";
import {
  extensionForCoverMime,
  normalizeFocalPoint,
  sanitizeAltText,
  validateCoverUpload,
  type AllowedCoverMime,
  type SectorFocalPoint,
} from "@/lib/sector-cover";
import { writeAuditLog } from "@/services/admin-service";

export interface IndustryCoverMeta {
  taxonomyCode: string;
  coverUrl: string;
  altText: string;
  focalPoint: SectorFocalPoint;
  mimeType: AllowedCoverMime;
  byteSize: number;
  updatedAt: string;
}

let industryCoverTableEnsured = false;

async function ensureIndustryCoverTable() {
  if (industryCoverTableEnsured) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS industry_cover_photos (
      taxonomy_code TEXT PRIMARY KEY,
      r2_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      focal_point TEXT NOT NULL DEFAULT 'center',
      updated_by TEXT,
      updated_at TEXT NOT NULL
    )`
  ).run();
  industryCoverTableEnsured = true;
}

function buildIndustryCoverUrl(code: string, updatedAt: string): string {
  return `/api/v1/industries/${encodeURIComponent(code)}/cover?v=${encodeURIComponent(updatedAt)}`;
}

export async function listIndustryCoverPhotos(): Promise<Record<string, IndustryCoverMeta>> {
  try {
    await ensureIndustryCoverTable();
    const db = getDb();
    const rows = await db.select().from(industryCoverPhotos);
    const map: Record<string, IndustryCoverMeta> = {};
    for (const row of rows) {
      map[row.taxonomyCode] = {
        taxonomyCode: row.taxonomyCode,
        coverUrl: buildIndustryCoverUrl(row.taxonomyCode, row.updatedAt),
        altText: row.altText,
        focalPoint: normalizeFocalPoint(row.focalPoint),
        mimeType: row.mimeType as AllowedCoverMime,
        byteSize: Number(row.byteSize ?? 0),
        updatedAt: row.updatedAt,
      };
    }
    return map;
  } catch {
    return {};
  }
}

export async function getIndustryCoverPhotoStream(code: string): Promise<{
  body: ReadableStream | ArrayBuffer;
  mimeType: string;
  updatedAt: string;
} | null> {
  await ensureIndustryCoverTable();
  const db = getDb();
  const [row] = await db
    .select()
    .from(industryCoverPhotos)
    .where(eq(industryCoverPhotos.taxonomyCode, code))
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

async function resolveTaxonomyName(code: string): Promise<string | null> {
  const db = getDb();
  if (code.length === 8) {
    const [sub] = await db
      .select({ name: gicsSubIndustries.name })
      .from(gicsSubIndustries)
      .where(eq(gicsSubIndustries.code, code))
      .limit(1);
    return sub?.name ?? null;
  }
  const [ind] = await db
    .select({ name: gicsIndustries.name })
    .from(gicsIndustries)
    .where(eq(gicsIndustries.code, code))
    .limit(1);
  return ind?.name ?? null;
}

export async function upsertIndustryCoverPhoto(params: {
  taxonomyCode: string;
  fileBytes: Uint8Array;
  altText?: string | null;
  focalPoint?: string | null;
  actorUserId: string;
  ipAddress: string | null;
}): Promise<IndustryCoverMeta> {
  await ensureIndustryCoverTable();
  const name = await resolveTaxonomyName(params.taxonomyCode);
  if (!name) {
    throw new Error(`Kode industri/sub-industri GICS ${params.taxonomyCode} tidak ditemukan.`);
  }

  const check = validateCoverUpload(params.fileBytes);
  if (!check.ok) {
    throw new Error(check.message);
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(industryCoverPhotos)
    .where(eq(industryCoverPhotos.taxonomyCode, params.taxonomyCode))
    .limit(1);

  const now = new Date().toISOString();
  const ext = extensionForCoverMime(check.mimeType);
  const r2Key = `industry-covers/${params.taxonomyCode}/${Date.now()}.${ext}`;
  const focalPoint = normalizeFocalPoint(params.focalPoint);
  const altText = sanitizeAltText(params.altText, name);

  await env.RAW_BUCKET.put(r2Key, params.fileBytes, {
    httpMetadata: {
      contentType: check.mimeType,
      cacheControl: "public, max-age=3600",
    },
    customMetadata: {
      taxonomyCode: params.taxonomyCode,
      uploadedBy: params.actorUserId,
    },
  });

  if (existing) {
    await db
      .update(industryCoverPhotos)
      .set({
        r2Key,
        mimeType: check.mimeType,
        byteSize: params.fileBytes.byteLength,
        altText,
        focalPoint,
        updatedBy: params.actorUserId,
        updatedAt: now,
      })
      .where(eq(industryCoverPhotos.taxonomyCode, params.taxonomyCode));

    if (existing.r2Key && existing.r2Key !== r2Key) {
      await env.RAW_BUCKET.delete(existing.r2Key).catch(() => {});
    }
  } else {
    await db.insert(industryCoverPhotos).values({
      taxonomyCode: params.taxonomyCode,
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
    action: existing ? "industry_cover.replace" : "industry_cover.upload",
    entityType: "gics_industry",
    entityId: params.taxonomyCode,
    ipAddress: params.ipAddress,
    after: { mimeType: check.mimeType, byteSize: params.fileBytes.byteLength, focalPoint },
  }).catch(() => {});

  return {
    taxonomyCode: params.taxonomyCode,
    coverUrl: buildIndustryCoverUrl(params.taxonomyCode, now),
    altText,
    focalPoint,
    mimeType: check.mimeType,
    byteSize: params.fileBytes.byteLength,
    updatedAt: now,
  };
}

export async function deleteIndustryCoverPhoto(params: {
  taxonomyCode: string;
  actorUserId: string;
  ipAddress: string | null;
}): Promise<boolean> {
  await ensureIndustryCoverTable();
  const db = getDb();
  const [existing] = await db
    .select()
    .from(industryCoverPhotos)
    .where(eq(industryCoverPhotos.taxonomyCode, params.taxonomyCode))
    .limit(1);

  if (!existing) return false;

  await db
    .delete(industryCoverPhotos)
    .where(eq(industryCoverPhotos.taxonomyCode, params.taxonomyCode));

  if (existing.r2Key) {
    await env.RAW_BUCKET.delete(existing.r2Key).catch(() => {});
  }

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "industry_cover.delete",
    entityType: "gics_industry",
    entityId: params.taxonomyCode,
    ipAddress: params.ipAddress,
    before: { r2Key: existing.r2Key },
  }).catch(() => {});

  return true;
}
