import { z } from "zod";

export const rankingLensSchema = z.enum([
  "best_overall",
  "best_growth",
  "best_value",
  "best_quality",
  "best_risk_adjusted",
]);

export const screenerFiltersSchema = z
  .object({
    sectorCodes: z.array(z.string().regex(/^\d{2}$/)).max(11).optional(),
    subIndustryCodes: z.array(z.string().regex(/^\d{8}$/)).max(30).optional(),
    archetypes: z
      .array(
        z.enum([
          "non_financial",
          "bank",
          "mining_energy",
          "retail_consumer",
          "telecom",
          "property_reit",
          "healthcare",
        ])
      )
      .max(7)
      .optional(),
    classificationStatuses: z.array(z.enum(["provisional", "pending", "verified", "under_review"])).optional(),
    confidenceLevels: z.array(z.enum(["high", "medium", "low", "pending"])).optional(),
    excludePending: z.boolean().optional(),
    onlyWithFinancials: z.boolean().optional(),
    minMarketCapIdrBn: z.number().min(0).nullable().optional(),
  })
  .default({});

export const screenerPreviewRequestSchema = z.object({
  templateCode: z
    .enum([
      "non_financial",
      "bank",
      "mining_energy",
      "retail_consumer",
      "telecom",
      "property_reit",
      "healthcare",
      "dividend_value",
    ])
    .default("non_financial"),
  lens: rankingLensSchema.default("best_overall"),
  minCompletenessPct: z.number().min(20).max(100).default(60),
  peerRelative: z.boolean().default(true),
  filters: screenerFiltersSchema.optional(),
  customWeights: z.record(z.string(), z.number().min(0).max(100)).optional(),
  simulationMode: z.boolean().default(false),
});

export type ScreenerPreviewRequest = z.infer<typeof screenerPreviewRequestSchema>;

export const saveSnapshotRequestSchema = screenerPreviewRequestSchema.extend({
  universeScope: z.string().min(2).max(120).optional(),
});

export type SaveSnapshotRequest = z.infer<typeof saveSnapshotRequestSchema>;
