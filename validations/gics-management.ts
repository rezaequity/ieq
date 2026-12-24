import { z } from "zod";

const optionalWebsiteSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    return /^https?:\/\//i.test(val) ? val : `https://${val}`;
  })
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.hostname.includes(".");
      } catch {
        return false;
      }
    },
    { message: "URL website perusahaan tidak valid." }
  );

export const gicsCompanyUpsertSchema = z.object({
  primaryTicker: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9.:&-]{1,24}$/,
      "Ticker harus 1–24 karakter huruf/angka/simbol bursa (contoh: BBCA, NSE:TCS, AAPL)."
    ),
  officialName: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(200, "Nama perusahaan maksimal 200 karakter."),
  exchangeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Kode bursa wajib diisi.")
    .max(16)
    .default("IDX"),
  countryName: z
    .string()
    .trim()
    .min(2, "Nama negara wajib diisi.")
    .max(80)
    .default("Indonesia"),
  subIndustryCode: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine((v) => !v || /^\d{8}$/.test(v), "Kode GICS Sub-Industry harus 8 digit."),
  officialWebsite: optionalWebsiteSchema,
  listingBoard: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  dataSourceLabel: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : "Manual GICS Management Entry")),
  isActive: z.boolean().default(true),
  rationale: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable(),
});

export const gicsBulkImportRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  ticker: z.string().trim().toUpperCase(),
  officialName: z.string().trim(),
  exchangeCode: z.string().trim().toUpperCase().default("IDX"),
  countryName: z.string().trim().default("Indonesia"),
  isin: z.string().trim().toUpperCase().nullable().optional(),
  indexCode: z.string().trim().toUpperCase().nullable().optional(),
  localIndustryName: z.string().trim().nullable().optional(),
  subIndustryCode: z.string().trim().nullable().optional(),
  officialWebsite: z.string().trim().nullable().optional(),
  listingBoard: z.string().trim().nullable().optional(),
  dataSourceLabel: z.string().trim().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const gicsBulkImportRequestSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  sourceName: z.string().trim().min(2).max(160).default("Bulk CSV/Excel Import"),
  defaultExchangeCode: z.string().trim().toUpperCase().optional(),
  defaultIndexCode: z.string().trim().toUpperCase().nullable().optional(),
  rows: z.array(gicsBulkImportRowSchema).min(1, "Minimal 1 baris data diperlukan.").max(3000),
});

export const gicsSyncConfigSchema = z.object({
  schedule: z.enum(["manual", "daily", "weekly", "monthly"]),
  enabled: z.boolean(),
  sourceName: z.string().trim().min(2, "Nama sumber wajib diisi.").max(180),
  sourceUrl: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "URL sumber otomatis harus menggunakan HTTPS yang valid." }
    ),
});
