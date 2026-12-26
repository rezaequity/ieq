export type GicsBatchReviewDecision = "verified" | "provisional";
export type GicsConfidenceLevel = "high" | "medium" | "low";

export interface GicsBatchCandidate {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  subIndustryCode: string | null;
  classificationStatus: string;
}

export interface GicsBatchEvaluation {
  eligible: Array<{
    companyId: string;
    primaryTicker: string;
    nextStatus: GicsBatchReviewDecision;
    nextConfidence: GicsConfidenceLevel;
  }>;
  skipped: Array<{
    companyId: string;
    primaryTicker: string;
    reason: string;
  }>;
}

/**
 * Pure governance rule evaluator for batch GICS review:
 * - Source reference is mandatory (minimum 5 chars) for every review decision.
 * - A company without a mapped GICS Sub-Industry CANNOT be promoted to `verified`
 *   (preserves provisional/pending integrity when evidence is incomplete).
 * - Low confidence cannot be combined with `verified`; it is downgraded or preserved as provisional.
 */
export function evaluateGicsBatchReview(params: {
  candidates: GicsBatchCandidate[];
  decision: GicsBatchReviewDecision;
  confidenceLevel: GicsConfidenceLevel;
  sourceReference: string;
}): { ok: boolean; error?: string; evaluation?: GicsBatchEvaluation } {
  const ref = params.sourceReference.trim();
  if (ref.length < 5) {
    return {
      ok: false,
      error: "Referensi sumber klasifikasi wajib diisi (minimal 5 karakter, mis. Annual Report 2025 / MSCI GICS).",
    };
  }
  if (params.candidates.length === 0) {
    return { ok: false, error: "Pilih minimal satu emiten untuk direview." };
  }

  const eligible: GicsBatchEvaluation["eligible"] = [];
  const skipped: GicsBatchEvaluation["skipped"] = [];

  for (const c of params.candidates) {
    const hasSubIndustry = Boolean(c.subIndustryCode && c.subIndustryCode.trim().length > 0);
    if (params.decision === "verified" && !hasSubIndustry) {
      skipped.push({
        companyId: c.companyId,
        primaryTicker: c.primaryTicker,
        reason: "Sub-Industri GICS belum terpetakan — tidak dapat diverifikasi sebelum bukti klasifikasi lengkap.",
      });
      continue;
    }

    if (params.decision === "verified" && params.confidenceLevel === "low") {
      eligible.push({
        companyId: c.companyId,
        primaryTicker: c.primaryTicker,
        nextStatus: "provisional",
        nextConfidence: "low",
      });
      continue;
    }

    eligible.push({
      companyId: c.companyId,
      primaryTicker: c.primaryTicker,
      nextStatus: params.decision,
      nextConfidence: params.confidenceLevel,
    });
  }

  return { ok: true, evaluation: { eligible, skipped } };
}
