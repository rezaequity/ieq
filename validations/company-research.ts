import { z } from "zod";

export const coordinatePrecisionSchema = z.enum(["verified", "approximate", "administrative_only"]);
export const assetStatusSchema = z.enum([
  "operating",
  "development",
  "exploration",
  "care_and_maintenance",
  "planned",
  "divested",
  "inactive",
]);
export const permitStatusSchema = z.enum(["active", "renewal", "expired", "suspended", "pending"]);
export const productStatusSchema = z.enum(["active", "pilot", "discontinued"]);
export const operatingPeriodTypeSchema = z.enum(["annual", "quarterly", "monthly", "point_in_time"]);
export const operatingDataTypeSchema = z.enum(["reported", "estimated", "derived"]);
export const usageRightsSchema = z.enum([
  "official_press_kit",
  "public_filing",
  "licensed",
  "internal_research",
  "user_uploaded",
]);

export const companyAssetUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  assetCode: z.string().trim().min(1).max(64),
  assetName: z.string().trim().min(2).max(180),
  assetType: z.string().trim().min(2).max(80),
  sectorModule: z.string().trim().min(2).max(40).default("general"),
  commodityOrFocus: z.string().trim().max(120).nullable().optional(),
  status: assetStatusSchema.default("operating"),
  province: z.string().trim().max(80).nullable().optional(),
  regencyCity: z.string().trim().max(100).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  coordinatePrecision: coordinatePrecisionSchema.default("administrative_only"),
  capacityValue: z.number().nullable().optional(),
  capacityUnit: z.string().trim().max(40).nullable().optional(),
  ownershipPct: z.number().min(0).max(100).nullable().optional(),
  sourceName: z.string().trim().max(160).nullable().optional(),
  sourceUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  asOfDate: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const companyPermitUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  assetId: z.string().trim().nullable().optional(),
  assetCode: z.string().trim().max(64).nullable().optional(),
  permitType: z.string().trim().min(2).max(80),
  permitNumber: z.string().trim().min(2).max(120),
  issuingAuthority: z.string().trim().max(160).nullable().optional(),
  holderEntity: z.string().trim().max(160).nullable().optional(),
  areaValue: z.number().nonnegative().nullable().optional(),
  areaUnit: z.string().trim().max(32).nullable().optional(),
  issueDate: z.string().trim().max(20).nullable().optional(),
  expiryDate: z.string().trim().max(20).nullable().optional(),
  status: permitStatusSchema.default("active"),
  sourceName: z.string().trim().max(160).nullable().optional(),
  sourceUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  asOfDate: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const companyProductUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  segmentId: z.string().trim().nullable().optional(),
  productCode: z.string().trim().min(1).max(64),
  productName: z.string().trim().min(2).max(180),
  brandName: z.string().trim().max(120).nullable().optional(),
  category: z.string().trim().min(2).max(80),
  subCategory: z.string().trim().max(80).nullable().optional(),
  targetMarket: z.string().trim().max(120).nullable().optional(),
  revenueSharePct: z.number().min(0).max(100).nullable().optional(),
  status: productStatusSchema.default("active"),
  primaryMediaId: z.string().trim().nullable().optional(),
  sourceName: z.string().trim().max(160).nullable().optional(),
  sourceUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  asOfDate: z.string().trim().max(20).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const operatingObservationRowSchema = z.object({
  assetId: z.string().trim().nullable().optional(),
  assetCode: z.string().trim().max(64).nullable().optional(),
  productId: z.string().trim().nullable().optional(),
  productCode: z.string().trim().max(64).nullable().optional(),
  sectorModule: z.string().trim().min(2).max(40).default("general"),
  metricCode: z.string().trim().min(2).max(64),
  metricLabel: z.string().trim().min(2).max(140),
  category: z.string().trim().max(40).default("operating_kpi"),
  periodDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal periode harus YYYY-MM-DD"),
  periodLabel: z.string().trim().min(2).max(40),
  periodType: operatingPeriodTypeSchema.default("annual"),
  value: z.number().finite(),
  unit: z.string().trim().min(1).max(40),
  dataType: operatingDataTypeSchema.default("reported"),
  sourceName: z.string().trim().min(2).max(160),
  sourceUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  asOfDate: z.string().trim().max(20).nullable().optional(),
  revisionReason: z.string().trim().max(300).nullable().optional(),
});

export const operatingObservationsBatchSchema = z.object({
  mode: z.enum(["dry_run", "commit"]).default("commit"),
  conflictPolicy: z.enum(["skip", "revise"]).default("revise"),
  sourceName: z.string().trim().min(2).max(160),
  filename: z.string().trim().max(200).nullable().optional(),
  rows: z.array(operatingObservationRowSchema).min(1).max(500),
});

export const bulkImportRequestSchema = z.object({
  datasetType: z.enum(["assets", "permits", "products", "operating_kpis"]),
  mode: z.enum(["dry_run", "commit"]).default("dry_run"),
  conflictPolicy: z.enum(["skip", "revise"]).default("revise"),
  sourceName: z.string().trim().min(2).max(160),
  filename: z.string().trim().min(1).max(200),
  csvText: z.string().min(1).optional(),
  rows: z.array(z.record(z.string(), z.unknown())).optional(),
});
