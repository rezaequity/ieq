import { z } from "zod";

export const createWatchlistSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

export const addWatchlistItemSchema = z.object({
  entityType: z.enum(["company", "sector", "industry", "sub_industry"]).default("company"),
  entityId: z.string().trim().min(2).max(32),
  targetPriceIdr: z.number().positive().nullable().optional(),
  convictionTag: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const updateWatchlistItemSchema = z.object({
  targetPriceIdr: z.number().positive().nullable().optional(),
  convictionTag: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const createNoteSchema = z.object({
  entityType: z.enum(["sector", "industry", "sub_industry", "company", "comparison"]),
  entityId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(2).max(160),
  bodyMarkdown: z.string().trim().min(1).max(20000),
  visibility: z.enum(["private", "team"]).default("private"),
});

export const updateNoteSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  bodyMarkdown: z.string().trim().min(1).max(20000).optional(),
  visibility: z.enum(["private", "team"]).optional(),
});

export const upsertThesisSchema = z.object({
  visibility: z.enum(["private", "team", "published"]).default("private"),
  stance: z.enum(["constructive", "neutral", "cautious", "watch"]).nullable().optional(),
  businessQualityNote: z.string().trim().max(5000).nullable().optional(),
  growthDriversNote: z.string().trim().max(5000).nullable().optional(),
  competitiveAdvantagesNote: z.string().trim().max(5000).nullable().optional(),
  valuationAttractivenessNote: z.string().trim().max(5000).nullable().optional(),
  invalidationConditions: z.string().trim().max(5000).nullable().optional(),
  targetPriceIdr: z.number().positive().nullable().optional(),
  horizonMonths: z.number().int().min(1).max(120).nullable().optional(),
});

export const createSavedComparisonSchema = z.object({
  name: z.string().trim().min(2).max(120),
  comparisonDimension: z.enum(["sector", "industry", "company"]),
  entityIds: z.array(z.string().trim().min(1).max(32)).min(2).max(8),
  metricCodes: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  periodConfig: z.record(z.string(), z.unknown()).optional(),
});

export const createClassificationReviewSchema = z.object({
  ticker: z.string().trim().min(2).max(8),
  proposedSubIndustryCode: z.string().regex(/^\d{8}$/).nullable(),
  proposedStatus: z.enum(["verified", "provisional", "pending", "under_review", "excluded"]),
  proposedConfidence: z.enum(["high", "medium", "low", "pending"]),
  evidenceSummary: z.string().trim().min(10).max(2000),
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "needs_info"]),
  reviewerNotes: z.string().trim().max(1000).optional(),
});

export const createSupportTicketSchema = z.object({
  ticketType: z.enum(["data_issue", "coverage_request", "bug_report", "feedback", "support"]),
  entityType: z.string().trim().max(32).nullable().optional(),
  entityId: z.string().trim().max(64).nullable().optional(),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(4000),
});
