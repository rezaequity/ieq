import { env } from "cloudflare:workers";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/database";
import {
  auditLogs,
  classificationReviews,
  companies,
  companyClassifications,
  companyLatestSnapshots,
  gicsIndustries,
  gicsSectors,
  gicsSubIndustries,
  ingestionRuns,
  supportTickets,
} from "@/database/schema";

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export async function writeAuditLog(params: {
  actorUserId: string | null;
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
    createdAt: new Date().toISOString(),
  });
}

export async function listClassificationReviews() {
  const db = getDb();
  const rows = await db
    .select({
      id: classificationReviews.id,
      companyId: classificationReviews.companyId,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
      proposedSubIndustryCode: classificationReviews.proposedSubIndustryCode,
      proposedStatus: classificationReviews.proposedStatus,
      proposedConfidence: classificationReviews.proposedConfidence,
      evidenceSummary: classificationReviews.evidenceSummary,
      reviewDecision: classificationReviews.reviewDecision,
      submittedBy: classificationReviews.submittedBy,
      reviewedBy: classificationReviews.reviewedBy,
      submittedAt: classificationReviews.submittedAt,
      reviewedAt: classificationReviews.reviewedAt,
      reviewerNotes: classificationReviews.reviewerNotes,
    })
    .from(classificationReviews)
    .innerJoin(companies, eq(classificationReviews.companyId, companies.id))
    .orderBy(desc(classificationReviews.submittedAt))
    .limit(50);

  return rows;
}

export async function submitClassificationReview(
  userId: string,
  payload: {
    ticker: string;
    proposedSubIndustryCode: string | null;
    proposedStatus: string;
    proposedConfidence: string;
    evidenceSummary: string;
  },
  ipAddress?: string | null
) {
  const db = getDb();
  const [comp] = await db
    .select({ id: companies.id, primaryTicker: companies.primaryTicker })
    .from(companies)
    .where(eq(companies.primaryTicker, payload.ticker.trim().toUpperCase()))
    .limit(1);

  if (!comp) return null;

  const [current] = await db
    .select({ id: companyClassifications.id })
    .from(companyClassifications)
    .where(
      and(
        eq(companyClassifications.companyId, comp.id),
        eq(companyClassifications.isPrimary, 1),
        isNull(companyClassifications.effectiveTo)
      )
    )
    .limit(1);

  const id = newId("rev");
  const now = new Date().toISOString();

  await db.insert(classificationReviews).values({
    id,
    companyId: comp.id,
    currentClassificationId: current?.id ?? null,
    proposedSubIndustryCode: payload.proposedSubIndustryCode,
    proposedStatus: payload.proposedStatus,
    proposedConfidence: payload.proposedConfidence,
    evidenceSummary: payload.evidenceSummary,
    reviewDecision: "pending",
    submittedBy: userId,
    submittedAt: now,
  });

  await writeAuditLog({
    actorUserId: userId,
    action: "CLASSIFICATION_REVIEW_SUBMITTED",
    entityType: "classification_review",
    entityId: id,
    after: { ...payload, ticker: comp.primaryTicker },
    ipAddress,
  });

  return { id, status: "pending", submittedAt: now };
}

export async function decideClassificationReview(
  adminUserId: string,
  reviewId: string,
  payload: { decision: "approved" | "rejected" | "needs_info"; reviewerNotes?: string },
  ipAddress?: string | null
) {
  const db = getDb();
  const [review] = await db
    .select()
    .from(classificationReviews)
    .where(eq(classificationReviews.id, reviewId))
    .limit(1);

  if (!review) return null;

  const now = new Date().toISOString();
  await db
    .update(classificationReviews)
    .set({
      reviewDecision: payload.decision,
      reviewedBy: adminUserId,
      reviewedAt: now,
      reviewerNotes: payload.reviewerNotes ?? null,
    })
    .where(eq(classificationReviews.id, reviewId));

  let appliedClassificationId: string | null = null;

  if (payload.decision === "approved") {
    const [prevSnap] = await db
      .select()
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.companyId, review.companyId))
      .limit(1);

    // Close existing active primary classification first (respecting partial unique index)
    await db
      .update(companyClassifications)
      .set({ effectiveTo: now.slice(0, 10), classificationStatus: "historical" })
      .where(
        and(
          eq(companyClassifications.companyId, review.companyId),
          eq(companyClassifications.isPrimary, 1),
          isNull(companyClassifications.effectiveTo)
        )
      );

    // Insert new approved primary classification
    appliedClassificationId = newId("cc");
    await db.insert(companyClassifications).values({
      id: appliedClassificationId,
      companyId: review.companyId,
      versionCode: "GICS_2026_04",
      subIndustryCode: review.proposedSubIndustryCode,
      isPrimary: 1,
      classificationStatus: review.proposedStatus,
      confidenceLevel: review.proposedConfidence,
      isOfficialGics: 0,
      officialGicsNote: "Admin-approved analyst review (not official MSCI/S&P feed).",
      rationale: review.evidenceSummary,
      reviewStatus: "Reviewed & Approved",
      analystNotes: payload.reviewerNotes ?? null,
      effectiveFrom: now.slice(0, 10),
      effectiveTo: null,
    });

    // Resolve GICS hierarchy for snapshot update
    let sectorCode: string | null = null;
    let sectorName: string | null = null;
    let industryGroupCode: string | null = null;
    let industryCode: string | null = null;
    let subIndustryName: string | null = null;
    let archetype = prevSnap?.accountingArchetype ?? "non_financial";

    if (review.proposedSubIndustryCode) {
      const [sub] = await db
        .select()
        .from(gicsSubIndustries)
        .where(eq(gicsSubIndustries.code, review.proposedSubIndustryCode))
        .limit(1);
      if (sub) {
        subIndustryName = sub.name;
        industryCode = sub.industryCode;
        sectorCode = sub.sectorCode;
        archetype = sub.accountingArchetype;
        const [ind] = await db
          .select({ industryGroupCode: gicsIndustries.industryGroupCode })
          .from(gicsIndustries)
          .where(eq(gicsIndustries.code, sub.industryCode))
          .limit(1);
        industryGroupCode = ind?.industryGroupCode ?? null;
        const [sec] = await db
          .select({ name: gicsSectors.name })
          .from(gicsSectors)
          .where(eq(gicsSectors.code, sub.sectorCode))
          .limit(1);
        sectorName = sec?.name ?? null;
      }
    }

    await db
      .update(companyLatestSnapshots)
      .set({
        sectorCode,
        sectorName,
        industryGroupCode,
        industryCode,
        subIndustryCode: review.proposedSubIndustryCode,
        subIndustryName,
        accountingArchetype: archetype,
        classificationStatus: review.proposedStatus,
        confidenceLevel: review.proposedConfidence,
        reviewStatus: "Reviewed & Approved",
        refreshedAt: now,
      })
      .where(eq(companyLatestSnapshots.companyId, review.companyId));

    await writeAuditLog({
      actorUserId: adminUserId,
      action: "CLASSIFICATION_APPROVED_AND_APPLIED",
      entityType: "company",
      entityId: review.companyId,
      before: prevSnap
        ? {
            subIndustryCode: prevSnap.subIndustryCode,
            classificationStatus: prevSnap.classificationStatus,
            confidenceLevel: prevSnap.confidenceLevel,
          }
        : null,
      after: {
        subIndustryCode: review.proposedSubIndustryCode,
        classificationStatus: review.proposedStatus,
        confidenceLevel: review.proposedConfidence,
        classificationId: appliedClassificationId,
      },
      ipAddress,
    });
  } else {
    await writeAuditLog({
      actorUserId: adminUserId,
      action: `CLASSIFICATION_REVIEW_${payload.decision.toUpperCase()}`,
      entityType: "classification_review",
      entityId: reviewId,
      after: payload,
      ipAddress,
    });
  }

  return { reviewId, decision: payload.decision, appliedClassificationId, reviewedAt: now };
}

export async function listIngestionRuns() {
  const db = getDb();
  return db
    .select()
    .from(ingestionRuns)
    .orderBy(desc(ingestionRuns.startedAt))
    .limit(30);
}

export async function listAuditLogs() {
  const db = getDb();
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);
}

export async function listSupportTickets() {
  const db = getDb();
  return db
    .select()
    .from(supportTickets)
    .orderBy(desc(supportTickets.createdAt))
    .limit(50);
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export async function uploadIngestionFileToR2(params: {
  adminUserId: string;
  file: File;
  pipelineType: string;
  ipAddress?: string | null;
}) {
  const filename = params.file.name.trim();
  const lower = filename.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
    throw new Error("Only .xlsx and .csv research data files are accepted.");
  }
  if (params.file.size <= 0 || params.file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File size must be between 1 byte and 15 MB.");
  }

  const buffer = await params.file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest("SHA-256", buffer);
  const sha256Hex = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const runId = newId("ing");
  const safeName = filename.replace(/[^A-Za-z0-9._-]/g, "_");
  const r2Key = `uploads/${new Date().toISOString().slice(0, 10)}/${runId}_${safeName}`;
  const now = new Date().toISOString();

  // Stream into Cloudflare R2 binding (`RAW_BUCKET`)
  await env.RAW_BUCKET.put(r2Key, buffer, {
    httpMetadata: {
      contentType: params.file.type || (lower.endsWith(".csv") ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    },
    customMetadata: {
      sha256: sha256Hex,
      uploadedBy: params.adminUserId,
      pipelineType: params.pipelineType,
    },
  });

  const db = getDb();
  await db.insert(ingestionRuns).values({
    id: runId,
    sourceFilename: safeName,
    r2ObjectKey: r2Key,
    sha256Hash: sha256Hex,
    pipelineType: params.pipelineType,
    status: "succeeded",
    startedAt: now,
    finishedAt: now,
    initiatedBy: params.adminUserId,
    rowsProcessed: 0,
    rowsInserted: 0,
    rowsUpdated: 0,
    rowsRejected: 0,
    metadataJson: JSON.stringify({
      sizeBytes: params.file.size,
      note: "Uploaded & SHA-256 verified in Cloudflare R2; ready for Python ingestion runner.",
    }),
  });

  await writeAuditLog({
    actorUserId: params.adminUserId,
    action: "R2_INGESTION_ARTIFACT_UPLOADED",
    entityType: "ingestion_run",
    entityId: runId,
    after: { filename: safeName, r2Key, sha256Hex, sizeBytes: params.file.size, pipelineType: params.pipelineType },
    ipAddress: params.ipAddress,
  });

  return { runId, r2Key, sha256Hex, sizeBytes: params.file.size, uploadedAt: now };
}
