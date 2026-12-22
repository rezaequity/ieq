import { z } from "zod";

const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const u = new URL(v);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "URL sumber harus menggunakan http:// atau https:// yang valid." }
  );

export const driverMasterUpsertSchema = z.object({
  driverCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,64}$/, "Kode variabel harus 2–64 karakter huruf kapital, angka, atau underscore."),
  driverName: z.string().trim().min(2, "Nama variabel minimal 2 karakter.").max(180),
  layer: z.coerce.number().int().min(1).max(4).default(1),
  category: z.string().trim().min(2, "Kategori wajib diisi.").max(80),
  geography: z.string().trim().min(2).max(80).default("Indonesia"),
  unit: z.string().trim().min(1, "Satuan (unit) wajib diisi.").max(40),
  frequency: z.enum(["daily", "weekly", "monthly", "quarterly", "annual", "event"]),
  sourceName: z.string().trim().max(160).optional().nullable(),
  sourceUrl: optionalUrlSchema,
  defaultChartType: z.enum(["line", "area", "bar", "step", "timeline"]).default("line"),
  description: z.string().trim().max(1000).optional().nullable(),
});

export const driverMasterArchiveSchema = z.object({
  driverCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,64}$/),
  isArchived: z.boolean(),
});

export const driverObservationRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  driverCode: z.string().trim().toUpperCase(),
  observationDate: z.string().trim(),
  publicationDate: z.string().trim().nullable().optional(),
  value: z.number().finite().nullable(),
  unit: z.string().trim(),
  sourceName: z.string().trim().max(160).nullable().optional(),
  revisionReason: z.string().trim().max(300).nullable().optional(),
  dataType: z
    .enum([
      "reported",
      "calculated",
      "estimated",
      "forecast",
      "unavailable",
      "not_disclosed",
      "pending_verification",
    ])
    .default("reported"),
});

export const driverObservationBatchRequestSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  conflictPolicy: z.enum(["skip", "revise"]).default("skip"),
  sourceName: z.string().trim().min(2).max(160).default("Manual Editor Input"),
  filename: z.string().trim().max(180).nullable().optional(),
  rows: z.array(driverObservationRowSchema).min(1, "Minimal 1 baris observasi diperlukan.").max(1000),
});

export const sectorDriverCurationSchema = z.object({
  driverCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,64}$/),
  sectorCode: z.string().trim().regex(/^\d{2}$/, "Kode sektor GICS harus 2 digit."),
  importance: z.enum(["primary", "secondary", "contextual"]).default("primary"),
  impactDirection: z.enum(["positive", "negative", "mixed"]).default("mixed"),
  scenarioText: z.string().trim().max(240).optional().nullable(),
  targetMetricText: z.string().trim().max(240).optional().nullable(),
  lagText: z.string().trim().max(80).optional().nullable(),
  analyticalNote: z.string().trim().max(1000).optional().nullable(),
  evidenceNote: z.string().trim().max(500).optional().nullable(),
  reviewStatus: z.enum(["draft", "reviewed"]).default("draft"),
  recommendedChartType: z.enum(["line", "area", "bar", "step", "timeline"]).optional().nullable(),
});
