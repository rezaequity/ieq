import { env } from "cloudflare:workers";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  auditLogs,
  companies,
  companyAssets,
  companyLatestSnapshots,
  companyOperatingObservationRevisions,
  companyOperatingObservations,
  companyPermits,
  companyProducts,
  researchImportBatches,
  researchMedia,
} from "@/database/schema";
import {
  normalizeCode,
  parseCompanyResearchImport,
  resolveSectorModules,
  validateIndonesiaCoordinates,
  type CoordinatePrecision,
  type ResearchDatasetType,
} from "@/lib/company-research";
import { optimizeAndSanitizeSvg, ALLOWED_LOGO_MIME_TYPES, MAX_LOGO_BYTES } from "@/lib/logo-optimizer";
import type {
  companyAssetUpsertSchema,
  companyPermitUpsertSchema,
  companyProductUpsertSchema,
  operatingObservationRowSchema,
} from "@/validations/company-research";
import type { z } from "zod";

type AssetUpsertInput = z.infer<typeof companyAssetUpsertSchema>;
type PermitUpsertInput = z.infer<typeof companyPermitUpsertSchema>;
type ProductUpsertInput = z.infer<typeof companyProductUpsertSchema>;
type OperatingRowInput = z.infer<typeof operatingObservationRowSchema>;

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

async function resolveCompanyByTicker(tickerRaw: string) {
  const ticker = tickerRaw.trim().toUpperCase();
  const db = getDb();
  const [company] = await db
    .select({
      id: companies.id,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
    })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker))
    .limit(1);
  if (!company) return null;

  const [snapshot] = await db
    .select({
      sectorCode: companyLatestSnapshots.sectorCode,
      sectorName: companyLatestSnapshots.sectorName,
      subIndustryCode: companyLatestSnapshots.subIndustryCode,
      subIndustryName: companyLatestSnapshots.subIndustryName,
    })
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.companyId, company.id))
    .limit(1);

  return { company, snapshot: snapshot ?? null };
}

async function writeAudit(params: {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
}) {
  const db = getDb();
  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    beforeJson: params.before !== undefined ? JSON.stringify(params.before) : null,
    afterJson: params.after !== undefined ? JSON.stringify(params.after) : null,
    ipAddress: params.ipAddress ?? null,
    createdAt: nowIso(),
  });
}

export interface LinkedMacroSnapshot {
  driverCode: string;
  driverName: string;
  unit: string;
  latestValue: number | null;
  latestDate: string | null;
  sourceName: string | null;
}

export async function getCompanyResearchWorkspaceData(tickerRaw: string) {
  const resolved = await resolveCompanyByTicker(tickerRaw);
  if (!resolved) return null;

  const { company, snapshot } = resolved;
  const db = getDb();

  const [assets, permits, products, observations, mediaRows, importBatches] = await Promise.all([
    db
      .select()
      .from(companyAssets)
      .where(and(eq(companyAssets.companyId, company.id), eq(companyAssets.isArchived, 0)))
      .orderBy(desc(companyAssets.updatedAt)),
    db
      .select()
      .from(companyPermits)
      .where(and(eq(companyPermits.companyId, company.id), eq(companyPermits.isArchived, 0)))
      .orderBy(desc(companyPermits.updatedAt)),
    db
      .select()
      .from(companyProducts)
      .where(and(eq(companyProducts.companyId, company.id), eq(companyProducts.isArchived, 0)))
      .orderBy(desc(companyProducts.revenueSharePct), desc(companyProducts.updatedAt)),
    db
      .select()
      .from(companyOperatingObservations)
      .where(eq(companyOperatingObservations.companyId, company.id))
      .orderBy(desc(companyOperatingObservations.periodDate), desc(companyOperatingObservations.updatedAt)),
    db
      .select()
      .from(researchMedia)
      .where(eq(researchMedia.companyId, company.id))
      .orderBy(desc(researchMedia.createdAt)),
    db
      .select()
      .from(researchImportBatches)
      .where(eq(researchImportBatches.companyId, company.id))
      .orderBy(desc(researchImportBatches.createdAt))
      .limit(12),
  ]);

  const extraModules = Array.from(
    new Set([
      ...assets.map((a) => a.sectorModule),
      ...observations.map((o) => o.sectorModule),
    ].filter((m) => m && m !== "general"))
  );
  const { primary, activeModules } = resolveSectorModules(
    snapshot?.sectorCode,
    snapshot?.subIndustryCode,
    extraModules
  );

  // Pull actual live D1 observations for the sector's linked macro drivers (zero fabrication!)
  const linkedCodes = Array.from(new Set(activeModules.flatMap((m) => m.linkedMacroCodes)));
  let linkedMacros: LinkedMacroSnapshot[] = [];
  if (linkedCodes.length > 0) {
    const placeholders = linkedCodes.map(() => "?").join(", ");
    const res = await env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.unit AS unit,
        obs.value AS latestValue,
        obs.observation_date AS latestDate,
        COALESCE(obs.source_name, d.source_name) AS sourceName
       FROM driver_definitions d
       LEFT JOIN (
         SELECT o1.driver_code, o1.value, o1.observation_date, o1.source_name
         FROM driver_observations o1
         INNER JOIN (
           SELECT driver_code, MAX(observation_date) AS max_date
           FROM driver_observations
           WHERE value IS NOT NULL
           GROUP BY driver_code
         ) latest ON latest.driver_code = o1.driver_code AND latest.max_date = o1.observation_date
       ) obs ON obs.driver_code = d.driver_code
       WHERE d.driver_code IN (${placeholders})
       ORDER BY d.driver_code ASC`
    )
      .bind(...linkedCodes)
      .all<LinkedMacroSnapshot>();
    linkedMacros = res.results ?? [];
  }

  return {
    company,
    snapshot,
    primaryModule: primary.key,
    activeModules: activeModules.map((m) => m.key),
    assets,
    permits,
    products,
    observations,
    media: mediaRows,
    importBatches,
    linkedMacros,
  };
}

export async function upsertCompanyAsset(params: {
  ticker: string;
  input: AssetUpsertInput;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");

  const coordCheck = validateIndonesiaCoordinates({
    latitude: params.input.latitude ?? null,
    longitude: params.input.longitude ?? null,
    precision: params.input.coordinatePrecision as CoordinatePrecision,
  });
  if (!coordCheck.valid) {
    throw new Error(coordCheck.error ?? "Koordinat tidak valid.");
  }

  const db = getDb();
  const assetCode = normalizeCode(params.input.assetCode);
  const now = nowIso();

  const existing = params.input.id
    ? (
        await db
          .select()
          .from(companyAssets)
          .where(and(eq(companyAssets.id, params.input.id), eq(companyAssets.companyId, resolved.company.id)))
          .limit(1)
      )[0]
    : (
        await db
          .select()
          .from(companyAssets)
          .where(and(eq(companyAssets.companyId, resolved.company.id), eq(companyAssets.assetCode, assetCode)))
          .limit(1)
      )[0];

  if (existing) {
    if (params.input.expectedVersion !== undefined && existing.version !== params.input.expectedVersion) {
      throw new Error(`Konflik versi data aset (diharapkan v${params.input.expectedVersion}, aktual v${existing.version}). Muat ulang sebelum menyimpan.`);
    }
    const nextVersion = existing.version + 1;
    await db
      .update(companyAssets)
      .set({
        assetCode,
        assetName: params.input.assetName,
        assetType: params.input.assetType,
        sectorModule: params.input.sectorModule,
        commodityOrFocus: params.input.commodityOrFocus ?? null,
        status: params.input.status,
        province: params.input.province ?? null,
        regencyCity: params.input.regencyCity ?? null,
        latitude: coordCheck.latitude,
        longitude: coordCheck.longitude,
        coordinatePrecision: params.input.coordinatePrecision,
        capacityValue: params.input.capacityValue ?? null,
        capacityUnit: params.input.capacityUnit ?? null,
        ownershipPct: params.input.ownershipPct ?? null,
        sourceName: params.input.sourceName ?? null,
        sourceUrl: params.input.sourceUrl || null,
        asOfDate: params.input.asOfDate ?? null,
        notes: params.input.notes ?? null,
        version: nextVersion,
        isArchived: 0,
        updatedBy: params.actorUserId,
        updatedAt: now,
      })
      .where(eq(companyAssets.id, existing.id));

    await writeAudit({
      actorUserId: params.actorUserId,
      action: "update_company_asset",
      entityType: "company_asset",
      entityId: existing.id,
      before: existing,
      after: { ...params.input, assetCode, version: nextVersion },
      ipAddress: params.ipAddress,
    });
    return { id: existing.id, mode: "updated" as const, version: nextVersion };
  }

  const id = makeId("ast");
  await db.insert(companyAssets).values({
    id,
    companyId: resolved.company.id,
    assetCode,
    assetName: params.input.assetName,
    assetType: params.input.assetType,
    sectorModule: params.input.sectorModule,
    commodityOrFocus: params.input.commodityOrFocus ?? null,
    status: params.input.status,
    province: params.input.province ?? null,
    regencyCity: params.input.regencyCity ?? null,
    latitude: coordCheck.latitude,
    longitude: coordCheck.longitude,
    coordinatePrecision: params.input.coordinatePrecision,
    capacityValue: params.input.capacityValue ?? null,
    capacityUnit: params.input.capacityUnit ?? null,
    ownershipPct: params.input.ownershipPct ?? null,
    sourceName: params.input.sourceName ?? null,
    sourceUrl: params.input.sourceUrl || null,
    asOfDate: params.input.asOfDate ?? null,
    notes: params.input.notes ?? null,
    version: 1,
    isArchived: 0,
    updatedBy: params.actorUserId,
    createdAt: now,
    updatedAt: now,
  });

  await writeAudit({
    actorUserId: params.actorUserId,
    action: "create_company_asset",
    entityType: "company_asset",
    entityId: id,
    after: { ...params.input, assetCode, version: 1 },
    ipAddress: params.ipAddress,
  });

  return { id, mode: "inserted" as const, version: 1 };
}

export async function archiveCompanyAsset(params: {
  ticker: string;
  id: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const [existing] = await db
    .select()
    .from(companyAssets)
    .where(and(eq(companyAssets.id, params.id), eq(companyAssets.companyId, resolved.company.id)))
    .limit(1);
  if (!existing) throw new Error("Aset tidak ditemukan.");

  await db
    .update(companyAssets)
    .set({ isArchived: 1, updatedBy: params.actorUserId, updatedAt: nowIso() })
    .where(eq(companyAssets.id, existing.id));

  await writeAudit({
    actorUserId: params.actorUserId,
    action: "archive_company_asset",
    entityType: "company_asset",
    entityId: existing.id,
    before: existing,
    ipAddress: params.ipAddress,
  });
  return { id: existing.id, archived: true };
}

export async function upsertCompanyPermit(params: {
  ticker: string;
  input: PermitUpsertInput;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const now = nowIso();

  let assetId = params.input.assetId ?? null;
  if (!assetId && params.input.assetCode) {
    const [a] = await db
      .select({ id: companyAssets.id })
      .from(companyAssets)
      .where(
        and(
          eq(companyAssets.companyId, resolved.company.id),
          eq(companyAssets.assetCode, normalizeCode(params.input.assetCode))
        )
      )
      .limit(1);
    assetId = a?.id ?? null;
  }

  const existing = params.input.id
    ? (
        await db
          .select()
          .from(companyPermits)
          .where(and(eq(companyPermits.id, params.input.id), eq(companyPermits.companyId, resolved.company.id)))
          .limit(1)
      )[0]
    : (
        await db
          .select()
          .from(companyPermits)
          .where(
            and(
              eq(companyPermits.companyId, resolved.company.id),
              eq(companyPermits.permitNumber, params.input.permitNumber)
            )
          )
          .limit(1)
      )[0];

  if (existing) {
    if (params.input.expectedVersion !== undefined && existing.version !== params.input.expectedVersion) {
      throw new Error(`Konflik versi izin (diharapkan v${params.input.expectedVersion}, aktual v${existing.version}).`);
    }
    const nextVersion = existing.version + 1;
    await db
      .update(companyPermits)
      .set({
        assetId,
        permitType: params.input.permitType,
        permitNumber: params.input.permitNumber,
        issuingAuthority: params.input.issuingAuthority ?? null,
        holderEntity: params.input.holderEntity ?? null,
        areaValue: params.input.areaValue ?? null,
        areaUnit: params.input.areaUnit ?? null,
        issueDate: params.input.issueDate ?? null,
        expiryDate: params.input.expiryDate ?? null,
        status: params.input.status,
        sourceName: params.input.sourceName ?? null,
        sourceUrl: params.input.sourceUrl || null,
        asOfDate: params.input.asOfDate ?? null,
        notes: params.input.notes ?? null,
        version: nextVersion,
        isArchived: 0,
        updatedBy: params.actorUserId,
        updatedAt: now,
      })
      .where(eq(companyPermits.id, existing.id));

    await writeAudit({
      actorUserId: params.actorUserId,
      action: "update_company_permit",
      entityType: "company_permit",
      entityId: existing.id,
      before: existing,
      after: { ...params.input, version: nextVersion },
      ipAddress: params.ipAddress,
    });
    return { id: existing.id, mode: "updated" as const, version: nextVersion };
  }

  const id = makeId("prm");
  await db.insert(companyPermits).values({
    id,
    companyId: resolved.company.id,
    assetId,
    permitType: params.input.permitType,
    permitNumber: params.input.permitNumber,
    issuingAuthority: params.input.issuingAuthority ?? null,
    holderEntity: params.input.holderEntity ?? null,
    areaValue: params.input.areaValue ?? null,
    areaUnit: params.input.areaUnit ?? null,
    issueDate: params.input.issueDate ?? null,
    expiryDate: params.input.expiryDate ?? null,
    status: params.input.status,
    sourceName: params.input.sourceName ?? null,
    sourceUrl: params.input.sourceUrl || null,
    asOfDate: params.input.asOfDate ?? null,
    notes: params.input.notes ?? null,
    version: 1,
    isArchived: 0,
    updatedBy: params.actorUserId,
    createdAt: now,
    updatedAt: now,
  });

  await writeAudit({
    actorUserId: params.actorUserId,
    action: "create_company_permit",
    entityType: "company_permit",
    entityId: id,
    after: { ...params.input, version: 1 },
    ipAddress: params.ipAddress,
  });
  return { id, mode: "inserted" as const, version: 1 };
}

export async function archiveCompanyPermit(params: {
  ticker: string;
  id: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const [existing] = await db
    .select()
    .from(companyPermits)
    .where(and(eq(companyPermits.id, params.id), eq(companyPermits.companyId, resolved.company.id)))
    .limit(1);
  if (!existing) throw new Error("Data izin tidak ditemukan.");
  await db
    .update(companyPermits)
    .set({ isArchived: 1, updatedBy: params.actorUserId, updatedAt: nowIso() })
    .where(eq(companyPermits.id, existing.id));
  await writeAudit({
    actorUserId: params.actorUserId,
    action: "archive_company_permit",
    entityType: "company_permit",
    entityId: existing.id,
    before: existing,
    ipAddress: params.ipAddress,
  });
  return { id: existing.id, archived: true };
}

export async function upsertCompanyProduct(params: {
  ticker: string;
  input: ProductUpsertInput;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const productCode = normalizeCode(params.input.productCode);
  const now = nowIso();

  const existing = params.input.id
    ? (
        await db
          .select()
          .from(companyProducts)
          .where(and(eq(companyProducts.id, params.input.id), eq(companyProducts.companyId, resolved.company.id)))
          .limit(1)
      )[0]
    : (
        await db
          .select()
          .from(companyProducts)
          .where(
            and(
              eq(companyProducts.companyId, resolved.company.id),
              eq(companyProducts.productCode, productCode)
            )
          )
          .limit(1)
      )[0];

  if (existing) {
    if (params.input.expectedVersion !== undefined && existing.version !== params.input.expectedVersion) {
      throw new Error(`Konflik versi produk (diharapkan v${params.input.expectedVersion}, aktual v${existing.version}).`);
    }
    const nextVersion = existing.version + 1;
    await db
      .update(companyProducts)
      .set({
        segmentId: params.input.segmentId ?? null,
        productCode,
        productName: params.input.productName,
        brandName: params.input.brandName ?? null,
        category: params.input.category,
        subCategory: params.input.subCategory ?? null,
        targetMarket: params.input.targetMarket ?? null,
        revenueSharePct: params.input.revenueSharePct ?? null,
        status: params.input.status,
        primaryMediaId: params.input.primaryMediaId ?? existing.primaryMediaId,
        sourceName: params.input.sourceName ?? null,
        sourceUrl: params.input.sourceUrl || null,
        asOfDate: params.input.asOfDate ?? null,
        description: params.input.description ?? null,
        version: nextVersion,
        isArchived: 0,
        updatedBy: params.actorUserId,
        updatedAt: now,
      })
      .where(eq(companyProducts.id, existing.id));

    await writeAudit({
      actorUserId: params.actorUserId,
      action: "update_company_product",
      entityType: "company_product",
      entityId: existing.id,
      before: existing,
      after: { ...params.input, productCode, version: nextVersion },
      ipAddress: params.ipAddress,
    });
    return { id: existing.id, mode: "updated" as const, version: nextVersion };
  }

  const id = makeId("prd");
  await db.insert(companyProducts).values({
    id,
    companyId: resolved.company.id,
    segmentId: params.input.segmentId ?? null,
    productCode,
    productName: params.input.productName,
    brandName: params.input.brandName ?? null,
    category: params.input.category,
    subCategory: params.input.subCategory ?? null,
    targetMarket: params.input.targetMarket ?? null,
    revenueSharePct: params.input.revenueSharePct ?? null,
    status: params.input.status,
    primaryMediaId: params.input.primaryMediaId ?? null,
    sourceName: params.input.sourceName ?? null,
    sourceUrl: params.input.sourceUrl || null,
    asOfDate: params.input.asOfDate ?? null,
    description: params.input.description ?? null,
    version: 1,
    isArchived: 0,
    updatedBy: params.actorUserId,
    createdAt: now,
    updatedAt: now,
  });

  await writeAudit({
    actorUserId: params.actorUserId,
    action: "create_company_product",
    entityType: "company_product",
    entityId: id,
    after: { ...params.input, productCode, version: 1 },
    ipAddress: params.ipAddress,
  });
  return { id, mode: "inserted" as const, version: 1 };
}

export async function archiveCompanyProduct(params: {
  ticker: string;
  id: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const [existing] = await db
    .select()
    .from(companyProducts)
    .where(and(eq(companyProducts.id, params.id), eq(companyProducts.companyId, resolved.company.id)))
    .limit(1);
  if (!existing) throw new Error("Produk tidak ditemukan.");
  await db
    .update(companyProducts)
    .set({ isArchived: 1, updatedBy: params.actorUserId, updatedAt: nowIso() })
    .where(eq(companyProducts.id, existing.id));
  await writeAudit({
    actorUserId: params.actorUserId,
    action: "archive_company_product",
    entityType: "company_product",
    entityId: existing.id,
    before: existing,
    ipAddress: params.ipAddress,
  });
  return { id: existing.id, archived: true };
}

export async function previewOrCommitOperatingObservations(params: {
  ticker: string;
  mode: "dry_run" | "commit";
  conflictPolicy: "skip" | "revise";
  sourceName: string;
  filename?: string | null;
  rows: OperatingRowInput[];
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");
  const db = getDb();
  const now = nowIso();
  const batchId = params.mode === "commit" ? makeId("imp") : null;

  const [assets, products, existingObs] = await Promise.all([
    db.select({ id: companyAssets.id, code: companyAssets.assetCode }).from(companyAssets).where(eq(companyAssets.companyId, resolved.company.id)),
    db.select({ id: companyProducts.id, code: companyProducts.productCode }).from(companyProducts).where(eq(companyProducts.companyId, resolved.company.id)),
    db.select().from(companyOperatingObservations).where(eq(companyOperatingObservations.companyId, resolved.company.id)),
  ]);

  const assetByCode = new Map(assets.map((a) => [a.code, a.id]));
  const productByCode = new Map(products.map((p) => [p.code, p.id]));
  const existingMap = new Map(
    existingObs.map((o) => [
      `${o.assetId ?? ""}|${o.productId ?? ""}|${o.metricCode}|${o.periodDate}|${o.periodType}`,
      o,
    ])
  );

  let inserted = 0;
  let revised = 0;
  let skipped = 0;
  const errors: Array<{ rowIndex: number; message: string }> = [];

  for (let i = 0; i < params.rows.length; i++) {
    const r = params.rows[i];
    const metricCode = normalizeCode(r.metricCode);
    const assetId = r.assetId ?? (r.assetCode ? assetByCode.get(normalizeCode(r.assetCode)) ?? null : null);
    const productId = r.productId ?? (r.productCode ? productByCode.get(normalizeCode(r.productCode)) ?? null : null);
    const key = `${assetId ?? ""}|${productId ?? ""}|${metricCode}|${r.periodDate}|${r.periodType}`;
    const existing = existingMap.get(key);

    if (existing) {
      if (params.conflictPolicy === "skip") {
        skipped++;
        continue;
      }
      const nextRev = existing.revisionNo + 1;
      revised++;
      if (params.mode === "commit") {
        await db
          .update(companyOperatingObservations)
          .set({
            metricLabel: r.metricLabel,
            category: r.category,
            sectorModule: r.sectorModule,
            periodLabel: r.periodLabel,
            value: r.value,
            unit: r.unit,
            dataType: r.dataType,
            sourceName: r.sourceName,
            sourceUrl: r.sourceUrl || null,
            asOfDate: r.asOfDate ?? r.periodDate,
            revisionNo: nextRev,
            revisionReason: r.revisionReason ?? "Pembaruan observasi KPI",
            editedBy: params.actorUserId,
            importBatchId: batchId,
            updatedAt: now,
          })
          .where(eq(companyOperatingObservations.id, existing.id));

        await db.insert(companyOperatingObservationRevisions).values({
          id: makeId("orev"),
          observationId: existing.id,
          companyId: resolved.company.id,
          metricCode,
          periodDate: r.periodDate,
          periodType: r.periodType,
          revisionNo: nextRev,
          value: r.value,
          unit: r.unit,
          dataType: r.dataType,
          sourceName: r.sourceName,
          sourceUrl: r.sourceUrl || null,
          revisionReason: r.revisionReason ?? "Pembaruan observasi KPI",
          editedBy: params.actorUserId,
          importBatchId: batchId,
          createdAt: now,
        });
      }
    } else {
      inserted++;
      if (params.mode === "commit") {
        const obsId = makeId("kobs");
        await db.insert(companyOperatingObservations).values({
          id: obsId,
          companyId: resolved.company.id,
          assetId,
          productId,
          sectorModule: r.sectorModule,
          metricCode,
          metricLabel: r.metricLabel,
          category: r.category,
          periodDate: r.periodDate,
          periodLabel: r.periodLabel,
          periodType: r.periodType,
          value: r.value,
          unit: r.unit,
          dataType: r.dataType,
          sourceName: r.sourceName,
          sourceUrl: r.sourceUrl || null,
          asOfDate: r.asOfDate ?? r.periodDate,
          revisionNo: 1,
          revisionReason: r.revisionReason ?? "Input awal",
          editedBy: params.actorUserId,
          importBatchId: batchId,
          createdAt: now,
          updatedAt: now,
        });

        await db.insert(companyOperatingObservationRevisions).values({
          id: makeId("orev"),
          observationId: obsId,
          companyId: resolved.company.id,
          metricCode,
          periodDate: r.periodDate,
          periodType: r.periodType,
          revisionNo: 1,
          value: r.value,
          unit: r.unit,
          dataType: r.dataType,
          sourceName: r.sourceName,
          sourceUrl: r.sourceUrl || null,
          revisionReason: r.revisionReason ?? "Input awal",
          editedBy: params.actorUserId,
          importBatchId: batchId,
          createdAt: now,
        });
      }
    }
  }

  if (params.mode === "commit" && batchId) {
    await db.insert(researchImportBatches).values({
      id: batchId,
      companyId: resolved.company.id,
      datasetType: "operating_kpis",
      sourceName: params.sourceName,
      filename: params.filename ?? "inline-kpi-editor",
      conflictPolicy: params.conflictPolicy,
      totalRows: params.rows.length,
      insertedRows: inserted,
      revisedRows: revised,
      skippedRows: skipped,
      failedRows: errors.length,
      errorSummaryJson: errors.length ? JSON.stringify(errors.slice(0, 20)) : null,
      actorUserId: params.actorUserId,
      createdAt: now,
    });
    await writeAudit({
      actorUserId: params.actorUserId,
      action: "commit_operating_kpis",
      entityType: "research_import_batch",
      entityId: batchId,
      after: { ticker: resolved.company.primaryTicker, inserted, revised, skipped },
      ipAddress: params.ipAddress,
    });
  }

  return {
    mode: params.mode,
    batchId,
    totalRows: params.rows.length,
    insertedRows: inserted,
    revisedRows: revised,
    skippedRows: skipped,
    failedRows: errors.length,
    errors,
  };
}

export async function runBulkCompanyImport(params: {
  ticker: string;
  datasetType: ResearchDatasetType;
  mode: "dry_run" | "commit";
  conflictPolicy: "skip" | "revise";
  sourceName: string;
  filename: string;
  content: string | Uint8Array;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");

  const parsed = await parseCompanyResearchImport({
    datasetType: params.datasetType,
    filename: params.filename,
    content: params.content,
    defaultSourceName: params.sourceName,
  });

  if (params.datasetType === "operating_kpis") {
    const res = await previewOrCommitOperatingObservations({
      ticker: params.ticker,
      mode: params.mode,
      conflictPolicy: params.conflictPolicy,
      sourceName: params.sourceName,
      filename: params.filename,
      rows: parsed.validRows as OperatingRowInput[],
      actorUserId: params.actorUserId,
      ipAddress: params.ipAddress,
    });
    return {
      ...res,
      totalRows: parsed.totalRows,
      failedRows: parsed.errors.length + res.failedRows,
      parseErrors: parsed.errors,
      previewRows: parsed.validRows.slice(0, 15),
    };
  }

  let inserted = 0;
  let revised = 0;
  let skipped = 0;
  const db = getDb();
  const now = nowIso();
  const batchId = params.mode === "commit" ? makeId("imp") : null;

  for (const rawRow of parsed.validRows) {
    if (params.mode === "dry_run") {
      inserted++;
      continue;
    }
    if (params.datasetType === "assets") {
      const r = await upsertCompanyAsset({
        ticker: params.ticker,
        input: rawRow as unknown as AssetUpsertInput,
        actorUserId: params.actorUserId,
        ipAddress: params.ipAddress,
      });
      if (r.mode === "inserted") inserted++;
      else revised++;
    } else if (params.datasetType === "permits") {
      const r = await upsertCompanyPermit({
        ticker: params.ticker,
        input: rawRow as unknown as PermitUpsertInput,
        actorUserId: params.actorUserId,
        ipAddress: params.ipAddress,
      });
      if (r.mode === "inserted") inserted++;
      else revised++;
    } else if (params.datasetType === "products") {
      const r = await upsertCompanyProduct({
        ticker: params.ticker,
        input: rawRow as unknown as ProductUpsertInput,
        actorUserId: params.actorUserId,
        ipAddress: params.ipAddress,
      });
      if (r.mode === "inserted") inserted++;
      else revised++;
    }
  }

  if (params.mode === "commit" && batchId) {
    await db.insert(researchImportBatches).values({
      id: batchId,
      companyId: resolved.company.id,
      datasetType: params.datasetType,
      sourceName: params.sourceName,
      filename: params.filename,
      conflictPolicy: params.conflictPolicy,
      totalRows: parsed.totalRows,
      insertedRows: inserted,
      revisedRows: revised,
      skippedRows: skipped,
      failedRows: parsed.errors.length,
      errorSummaryJson: parsed.errors.length ? JSON.stringify(parsed.errors.slice(0, 20)) : null,
      actorUserId: params.actorUserId,
      createdAt: now,
    });
  }

  return {
    mode: params.mode,
    batchId,
    totalRows: parsed.totalRows,
    insertedRows: inserted,
    revisedRows: revised,
    skippedRows: skipped,
    failedRows: parsed.errors.length,
    parseErrors: parsed.errors,
    previewRows: parsed.validRows.slice(0, 15),
  };
}

export async function uploadResearchMediaToR2(params: {
  ticker: string;
  entityType: "company" | "asset" | "product" | "permit";
  entityId: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  width?: number | null;
  height?: number | null;
  caption?: string | null;
  sourceUrl?: string | null;
  usageRights: "official_press_kit" | "public_filing" | "licensed" | "internal_research" | "user_uploaded";
  attribution?: string | null;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const resolved = await resolveCompanyByTicker(params.ticker);
  if (!resolved) throw new Error("Emiten tidak ditemukan.");

  if (!ALLOWED_LOGO_MIME_TYPES.includes(params.mimeType as (typeof ALLOWED_LOGO_MIME_TYPES)[number])) {
    throw new Error(`Format media '${params.mimeType}' tidak didukung. Gunakan PNG, JPEG, WebP, atau SVG.`);
  }
  if (params.bytes.byteLength === 0 || params.bytes.byteLength > MAX_LOGO_BYTES) {
    throw new Error("Ukuran file media harus antara 1 byte hingga 5 MB.");
  }

  const originalBytes = params.bytes.byteLength;
  let finalBytes = params.bytes;
  let width = params.width ?? null;
  let height = params.height ?? null;

  if (params.mimeType === "image/svg+xml") {
    const rawSvg = new TextDecoder("utf-8").decode(params.bytes);
    const opt = optimizeAndSanitizeSvg(rawSvg);
    finalBytes = new TextEncoder().encode(opt.optimizedSvg);
    width = opt.width ?? width;
    height = opt.height ?? height;
  }

  const mediaId = makeId("med");
  const ext =
    params.mimeType === "image/webp"
      ? "webp"
      : params.mimeType === "image/png"
        ? "png"
        : params.mimeType === "image/jpeg"
          ? "jpg"
          : "svg";
  const r2Key = `research-media/${resolved.company.primaryTicker}/${params.entityType}/${mediaId}.${ext}`;

  await env.RAW_BUCKET.put(r2Key, finalBytes, {
    httpMetadata: { contentType: params.mimeType },
    customMetadata: {
      companyId: resolved.company.id,
      entityType: params.entityType,
      entityId: params.entityId,
    },
  });

  const db = getDb();
  const now = nowIso();
  await db.insert(researchMedia).values({
    id: mediaId,
    companyId: resolved.company.id,
    entityType: params.entityType,
    entityId: params.entityId,
    r2Key,
    filename: params.filename,
    mimeType: params.mimeType,
    originalBytes,
    optimizedBytes: finalBytes.byteLength,
    width,
    height,
    caption: params.caption ?? null,
    sourceUrl: params.sourceUrl || null,
    usageRights: params.usageRights,
    attribution: params.attribution ?? null,
    uploadedBy: params.actorUserId,
    createdAt: now,
  });

  // Auto-link product primary media if entityType === 'product'
  if (params.entityType === "product" && params.entityId) {
    await db
      .update(companyProducts)
      .set({ primaryMediaId: mediaId, updatedAt: now })
      .where(and(eq(companyProducts.id, params.entityId), eq(companyProducts.companyId, resolved.company.id)));
  }

  await writeAudit({
    actorUserId: params.actorUserId,
    action: "upload_research_media",
    entityType: "research_media",
    entityId: mediaId,
    after: { ticker: resolved.company.primaryTicker, r2Key, originalBytes, optimizedBytes: finalBytes.byteLength },
    ipAddress: params.ipAddress,
  });

  return {
    id: mediaId,
    url: `/api/v1/media/${mediaId}`,
    mimeType: params.mimeType,
    originalBytes,
    optimizedBytes: finalBytes.byteLength,
  };
}

export async function getResearchMediaObjectFromR2(mediaId: string) {
  const db = getDb();
  const [row] = await db.select().from(researchMedia).where(eq(researchMedia.id, mediaId)).limit(1);
  if (!row) return null;

  const obj = await env.RAW_BUCKET.get(row.r2Key);
  if (!obj) return null;

  return {
    body: obj.body,
    contentType: row.mimeType,
    etag: obj.httpEtag,
  };
}
