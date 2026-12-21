import { describe, expect, it } from "vitest";
import { hasRole, type SessionUser } from "@/lib/rbac";
import {
  addWatchlistItemSchema,
  createClassificationReviewSchema,
  createNoteSchema,
  createSupportTicketSchema,
  reviewDecisionSchema,
  upsertThesisSchema,
} from "@/validations/workspace";

describe("Phase 7 Workspace, RBAC & Admin Governance Validations", () => {
  it("enforces strict RBAC role hierarchy checks", () => {
    const viewer: SessionUser = { id: "u1", email: "v@ieq.id", name: "Viewer", roleCode: "viewer" };
    const researcher: SessionUser = { id: "u2", email: "r@ieq.id", name: "Analyst", roleCode: "researcher" };
    const admin: SessionUser = { id: "u3", email: "a@ieq.id", name: "Admin", roleCode: "admin" };

    expect(hasRole(null, ["viewer", "researcher", "admin"])).toBe(false);
    expect(hasRole(viewer, ["researcher", "admin"])).toBe(false);
    expect(hasRole(researcher, ["researcher", "admin"])).toBe(true);
    expect(hasRole(researcher, ["admin"])).toBe(false);
    expect(hasRole(admin, ["admin"])).toBe(true);
  });

  it("validates watchlist items, versioned notes, theses, and support tickets", () => {
    expect(
      addWatchlistItemSchema.safeParse({
        entityType: "company",
        entityId: "BBCA",
        targetPriceIdr: 11500,
        convictionTag: "Core Compounder",
      }).success
    ).toBe(true);

    expect(
      addWatchlistItemSchema.safeParse({
        entityType: "company",
        entityId: "BBCA",
        targetPriceIdr: -500,
      }).success
    ).toBe(false);

    expect(
      createNoteSchema.safeParse({
        entityType: "company",
        entityId: "PTBA",
        title: "FY2025 Coal Strip Ratio Review",
        bodyMarkdown: "Audited report confirms stable stripping ratio.",
        visibility: "private",
      }).success
    ).toBe(true);

    expect(
      upsertThesisSchema.safeParse({
        visibility: "private",
        stance: "constructive",
        targetPriceIdr: 3200,
        horizonMonths: 12,
        invalidationConditions: "Newcastle coal drops below USD 90/t persistently",
      }).success
    ).toBe(true);

    expect(
      createSupportTicketSchema.safeParse({
        ticketType: "data_issue",
        subject: "Update segmen ASII",
        description: "Laporan keuangan FY2025 sudah terbit di keterbukaan IDX.",
      }).success
    ).toBe(true);
  });

  it("validates GICS classification review proposals and admin decisions", () => {
    expect(
      createClassificationReviewSchema.safeParse({
        ticker: "ASII",
        proposedSubIndustryCode: "20105010",
        proposedStatus: "verified",
        proposedConfidence: "high",
        evidenceSummary: "Audited consolidated segment revenue and EBIT split reviewed across FY2024-FY2025.",
      }).success
    ).toBe(true);

    expect(
      createClassificationReviewSchema.safeParse({
        ticker: "ASII",
        proposedSubIndustryCode: "1234", // invalid (must be 8 digits)
        proposedStatus: "verified",
        proposedConfidence: "high",
        evidenceSummary: "Too short",
      }).success
    ).toBe(false);

    expect(reviewDecisionSchema.safeParse({ decision: "approved", reviewerNotes: "Confirmed" }).success).toBe(true);
  });
});
