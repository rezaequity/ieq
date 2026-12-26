import { z } from "zod";

export const companyQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  exchange: z.enum(["IDX", "NSE", "BSE", "NASDAQ", "NYSE", "SET", "MYX"]).optional(),
  sector: z.string().trim().regex(/^\d{2}$/).optional(),
  industryGroup: z.string().trim().regex(/^\d{4}$/).optional(),
  industry: z.string().trim().regex(/^\d{6}$/).optional(),
  subIndustry: z.string().trim().regex(/^\d{8}$/).optional(),
  board: z.enum(["Main", "Development", "Acceleration", "New Economy", "Watchlist"]).optional(),
  mappedOnly: z.enum(["true", "false"]).optional(),
  status: z.enum(["verified", "provisional", "pending", "under_review", "historical", "excluded"]).optional(),
  confidence: z.enum(["high", "medium", "low", "pending"]).optional(),
  specialCase: z.enum(["true", "false"]).optional(),
  hasFinancials: z.enum(["true", "false"]).optional(),
  sort: z
    .enum(["ticker", "name", "sector", "status", "confidence", "completeness"])
    .default("ticker"),
  order: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(400).default(25),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(25).default(8),
});

export const industryQuerySchema = z.object({
  sector: z.string().trim().regex(/^\d{2}$/).optional(),
  representedOnly: z.enum(["true", "false"]).default("false"),
  q: z.string().trim().max(100).optional(),
});

export type CompanyQueryInput = z.infer<typeof companyQuerySchema>;
