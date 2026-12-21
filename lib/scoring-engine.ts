/**
 * Explainable 9-Pillar Stock Picker & Scoring Engine (Formula Engine v1.0.0)
 * TypeScript Runtime Parity with Python `analytics/scoring.py`
 *
 * Verified against identical golden test vectors in `tests/test_phase6_scoring.py`
 * and `tests/unit/scoring.test.ts`.
 */

import { isMetricSuppressedForArchetype } from "@/lib/archetypes";

export const SCORING_FORMULA_VERSION = "v1.0.0";

export type RankingLens =
  | "best_overall"
  | "best_growth"
  | "best_value"
  | "best_quality"
  | "best_risk_adjusted";

export interface PillarDefinition {
  pillarCode: string;
  weightPct: number;
  metrics: string[];
}

export interface ScoringCandidateInput {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryCode?: string | null;
  subIndustryName?: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
  marketCapIdrBn?: number | null;
  metrics: Record<string, number | null | undefined>;
}

export interface ScreenerFiltersInput {
  sectorCodes?: string[];
  subIndustryCodes?: string[];
  archetypes?: string[];
  classificationStatuses?: string[];
  confidenceLevels?: string[];
  excludePending?: boolean;
  minMarketCapIdrBn?: number | null;
}

export interface PillarScoreOutput {
  score: number | null;
  weightPct: number;
  availableMetrics: number;
  totalMetrics: number;
  reweightedNote: string | null;
}

export interface MetricContributionOutput {
  pillarCode: string;
  metricCode: string;
  rawValue: number | null;
  peerMedian: number | null;
  normalizedScore: number | null;
  direction: "higher_better" | "lower_better";
  winsorized: boolean;
}

export interface ScoredIssuerOutput {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
  isEligible: boolean;
  eligibilityReason: string | null;
  dataCoveragePct: number;
  overallScore: number | null;
  growthScore: number | null;
  valueScore: number | null;
  qualityScore: number | null;
  riskAdjustedScore: number | null;
  activeLensScore: number | null;
  overallRank: number | null;
  pillarScores: Record<string, PillarScoreOutput>;
  metricContributions: MetricContributionOutput[];
  strengths: string[];
  weaknesses: string[];
  cohortSize: number;
  normalizationScope: string;
}

export interface ScoringEngineResult {
  formulaVersion: string;
  lens: RankingLens;
  cohortCount: number;
  filteredOutCount: number;
  eligibleCount: number;
  ineligibleCount: number;
  winsorizationActive: boolean;
  eligible: ScoredIssuerOutput[];
  ineligible: ScoredIssuerOutput[];
}

export class ScoringValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoringValidationError";
  }
}

export function validateNonOverlappingPillars(pillars: PillarDefinition[]): void {
  const seen = new Map<string, string>();
  let totalWeight = 0;
  for (const p of pillars) {
    if (!Number.isFinite(p.weightPct) || p.weightPct < 0 || p.weightPct > 100) {
      throw new ScoringValidationError(`Pillar '${p.pillarCode}' weight must be between 0 and 100.`);
    }
    totalWeight += p.weightPct;
    for (const m of p.metrics) {
      const mc = m.trim().toUpperCase();
      const prev = seen.get(mc);
      if (prev) {
        throw new ScoringValidationError(
          `Metric '${mc}' overlaps between pillars '${prev}' and '${p.pillarCode}'. Each metric must map to exactly one pillar.`
        );
      }
      seen.set(mc, p.pillarCode);
    }
  }
  if (Math.abs(totalWeight - 100) > 0.05) {
    throw new ScoringValidationError(`Pillar weights must sum to 100% (got ${totalWeight.toFixed(2)}%).`);
  }
}

export function linearPercentile(sortedValues: number[], p: number): number {
  const n = sortedValues.length;
  if (n === 0) throw new Error("Cannot compute percentile of empty array.");
  if (n === 1) return sortedValues[0];
  const idx = (n - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sortedValues[lo] * (1 - frac) + sortedValues[hi] * frac;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeMetricGroup(
  valuesById: Map<string, number>,
  isHigherBetter: number
): { scores: Map<string, number>; winsorized: boolean; peerMedian: number | null } {
  const n = valuesById.size;
  const scores = new Map<string, number>();
  if (n === 0) return { scores, winsorized: false, peerMedian: null };

  const sortedVals = Array.from(valuesById.values()).sort((a, b) => a - b);
  const med = median(sortedVals);

  if (n === 1) {
    const onlyKey = valuesById.keys().next().value as string;
    scores.set(onlyKey, 50);
    return { scores, winsorized: false, peerMedian: med };
  }

  let low: number;
  let high: number;
  let winsorized: boolean;
  if (n >= 10) {
    low = linearPercentile(sortedVals, 0.05);
    high = linearPercentile(sortedVals, 0.95);
    winsorized = true;
  } else {
    low = sortedVals[0];
    high = sortedVals[sortedVals.length - 1];
    winsorized = false;
  }

  const span = high - low;
  for (const [cid, raw] of valuesById.entries()) {
    if (span <= 1e-12) {
      scores.set(cid, 50);
      continue;
    }
    const clamped = Math.min(Math.max(raw, low), high);
    const scaled = ((clamped - low) / span) * 100;
    scores.set(cid, isHigherBetter === 0 ? 100 - scaled : scaled);
  }

  return { scores, winsorized, peerMedian: med };
}

function weightedAvg(pairs: Array<[number | null | undefined, number]>): number | null {
  let num = 0;
  let den = 0;
  for (const [val, w] of pairs) {
    if (val !== null && val !== undefined && Number.isFinite(val) && w > 0) {
      num += val * w;
      den += w;
    }
  }
  return den > 0 ? num / den : null;
}

function formatPillarLabel(code: string): string {
  return code
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function runScoringEngine(params: {
  candidates: ScoringCandidateInput[];
  pillars: PillarDefinition[];
  metricDirections: Record<string, number>;
  filters?: ScreenerFiltersInput;
  minCompletenessPct?: number;
  lens?: RankingLens;
  peerRelative?: boolean;
}): ScoringEngineResult {
  const {
    candidates,
    pillars,
    metricDirections,
    filters = {},
    minCompletenessPct = 60,
    lens = "best_overall",
    peerRelative = true,
  } = params;

  validateNonOverlappingPillars(pillars);

  const sectorSet = new Set(filters.sectorCodes ?? []);
  const subSet = new Set(filters.subIndustryCodes ?? []);
  const archSet = new Set(filters.archetypes ?? []);
  const statusSet = new Set(filters.classificationStatuses ?? []);
  const confSet = new Set(filters.confidenceLevels ?? []);
  const excludePending = Boolean(filters.excludePending);
  const minMcap = filters.minMarketCapIdrBn ?? null;

  // 1. Hard Filters (strict: NULL market cap fails when minMarketCapIdrBn is set)
  const filtered: ScoringCandidateInput[] = [];
  let filteredOutCount = 0;
  for (const c of candidates) {
    if (sectorSet.size > 0 && (!c.sectorCode || !sectorSet.has(c.sectorCode))) {
      filteredOutCount++;
      continue;
    }
    if (subSet.size > 0 && (!c.subIndustryCode || !subSet.has(c.subIndustryCode))) {
      filteredOutCount++;
      continue;
    }
    if (archSet.size > 0 && !archSet.has(c.accountingArchetype)) {
      filteredOutCount++;
      continue;
    }
    if (statusSet.size > 0 && !statusSet.has(c.classificationStatus)) {
      filteredOutCount++;
      continue;
    }
    if (confSet.size > 0 && !confSet.has(c.confidenceLevel)) {
      filteredOutCount++;
      continue;
    }
    if (excludePending && c.classificationStatus === "pending") {
      filteredOutCount++;
      continue;
    }
    if (minMcap !== null) {
      if (c.marketCapIdrBn === null || c.marketCapIdrBn === undefined || c.marketCapIdrBn < minMcap) {
        filteredOutCount++;
        continue;
      }
    }
    filtered.push(c);
  }

  // 2. Eligibility Gate BEFORE normalization (Cohort Isolation)
  const eligible: ScoringCandidateInput[] = [];
  const ineligible: ScoredIssuerOutput[] = [];
  const coverageById = new Map<string, number>();
  const validMetricsById = new Map<string, Map<string, number>>();
  const totalWeight = pillars.reduce((acc, p) => acc + p.weightPct, 0);

  for (const c of filtered) {
    const usable = new Map<string, number>();
    for (const [k, v] of Object.entries(c.metrics ?? {})) {
      const ku = k.toUpperCase();
      if (isMetricSuppressedForArchetype(c.accountingArchetype, ku)) continue;
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        usable.set(ku, v);
      }
    }
    validMetricsById.set(c.companyId, usable);

    const pillarCov = new Map<string, number>();
    let weightedCovSum = 0;
    for (const p of pillars) {
      const mList = p.metrics.map((m) => m.toUpperCase());
      if (mList.length === 0) {
        pillarCov.set(p.pillarCode, 0);
        continue;
      }
      const avail = mList.filter((m) => usable.has(m)).length;
      const cov = avail / mList.length;
      pillarCov.set(p.pillarCode, cov);
      weightedCovSum += p.weightPct * cov;
    }

    const overallCovPct = totalWeight > 0 ? (weightedCovSum / totalWeight) * 100 : 0;
    coverageById.set(c.companyId, overallCovPct);

    const reasons: string[] = [];
    if (c.classificationStatus === "excluded") {
      reasons.push("Classification status is excluded");
    }
    if (overallCovPct < minCompletenessPct - 1e-9) {
      reasons.push(`Coverage ${overallCovPct.toFixed(1)}% < ${minCompletenessPct.toFixed(0)}% minimum`);
    }
    const valCov = pillarCov.get("valuation");
    if (valCov !== undefined && valCov < 0.5 - 1e-9) {
      reasons.push(`Valuation pillar ${Math.round(valCov * 100)}% < 50% required`);
    }
    const profCov = pillarCov.get("profitability");
    if (profCov !== undefined && profCov < 0.5 - 1e-9) {
      reasons.push(`Profitability pillar ${Math.round(profCov * 100)}% < 50% required`);
    }

    if (reasons.length > 0) {
      ineligible.push({
        companyId: c.companyId,
        primaryTicker: c.primaryTicker,
        officialName: c.officialName,
        sectorCode: c.sectorCode,
        sectorName: c.sectorName,
        accountingArchetype: c.accountingArchetype,
        classificationStatus: c.classificationStatus,
        confidenceLevel: c.confidenceLevel,
        isEligible: false,
        eligibilityReason: reasons.join("; "),
        dataCoveragePct: round2(overallCovPct),
        overallScore: null,
        growthScore: null,
        valueScore: null,
        qualityScore: null,
        riskAdjustedScore: null,
        activeLensScore: null,
        overallRank: null,
        pillarScores: {},
        metricContributions: [],
        strengths: [],
        weaknesses: reasons.slice(0, 3),
        cohortSize: 0,
        normalizationScope: "ineligible",
      });
    } else {
      eligible.push(c);
    }
  }

  // 3. Peer-Relative Normalization strictly across Eligible Cohort
  const distinctSectors = new Set(eligible.map((c) => c.sectorCode).filter(Boolean));
  const useSectorGroups = peerRelative && distinctSectors.size > 1;

  const groupMembers = new Map<string, string[]>();
  const scopeById = new Map<string, string>();
  const allEligibleIds = eligible.map((c) => c.companyId);

  if (useSectorGroups) {
    const buckets = new Map<string, string[]>();
    for (const c of eligible) {
      const key = c.sectorCode || c.accountingArchetype || "other";
      const list = buckets.get(key) ?? [];
      list.push(c.companyId);
      buckets.set(key, list);
    }
    for (const [key, ids] of buckets.entries()) {
      if (ids.length >= 5) {
        groupMembers.set(`sector:${key}`, ids);
        for (const cid of ids) scopeById.set(cid, "sector_peer_group");
      } else {
        groupMembers.set("overall_fallback", allEligibleIds);
        for (const cid of ids) scopeById.set(cid, "overall_cohort_fallback");
      }
    }
  } else if (allEligibleIds.length > 0) {
    groupMembers.set("overall", allEligibleIds);
    for (const cid of allEligibleIds) scopeById.set(cid, "eligible_cohort");
  }

  const allTemplateMetrics = pillars.flatMap((p) => p.metrics.map((m) => m.toUpperCase()));
  const normScores = new Map<string, Map<string, number>>();
  const peerMedians = new Map<string, Map<string, number | null>>();
  const winsorizedFlags = new Map<string, Map<string, boolean>>();
  const cohortSizeById = new Map<string, number>();

  for (const cid of allEligibleIds) {
    normScores.set(cid, new Map());
    peerMedians.set(cid, new Map());
    winsorizedFlags.set(cid, new Map());
  }

  for (const [gkey, gids] of groupMembers.entries()) {
    for (const mcode of allTemplateMetrics) {
      const vals = new Map<string, number>();
      for (const cid of gids) {
        const v = validMetricsById.get(cid)?.get(mcode);
        if (v !== undefined) vals.set(cid, v);
      }
      const dir = metricDirections[mcode] ?? 1;
      const { scores, winsorized, peerMedian } = normalizeMetricGroup(vals, dir);
      for (const cid of gids) {
        if (gkey === "overall_fallback" && scopeById.get(cid) === "sector_peer_group") continue;
        cohortSizeById.set(cid, gids.length);
        const sc = scores.get(cid);
        if (sc !== undefined) {
          normScores.get(cid)!.set(mcode, sc);
          peerMedians.get(cid)!.set(mcode, peerMedian);
          winsorizedFlags.get(cid)!.set(mcode, winsorized);
        }
      }
    }
  }

  // 4. Pillar Aggregation, 5 Lenses, Explainability Ledger
  const scoredEligible: ScoredIssuerOutput[] = [];
  for (const c of eligible) {
    const cid = c.companyId;
    const pScores: Record<string, PillarScoreOutput> = {};
    const contributions: MetricContributionOutput[] = [];
    const pNumeric = new Map<string, number | null>();

    for (const p of pillars) {
      const mList = p.metrics.map((m) => m.toUpperCase());
      const availScores: number[] = [];
      const missingCodes: string[] = [];

      for (const mcode of mList) {
        const rawVal = validMetricsById.get(cid)?.get(mcode) ?? null;
        const scVal = normScores.get(cid)?.get(mcode) ?? null;
        const dir = metricDirections[mcode] ?? 1;
        if (scVal !== null) {
          availScores.push(scVal);
        } else {
          missingCodes.push(mcode);
        }
        contributions.push({
          pillarCode: p.pillarCode,
          metricCode: mcode,
          rawValue: rawVal,
          peerMedian: peerMedians.get(cid)?.get(mcode) ?? null,
          normalizedScore: scVal !== null ? round2(scVal) : null,
          direction: dir === 0 ? "lower_better" : "higher_better",
          winsorized: winsorizedFlags.get(cid)?.get(mcode) ?? false,
        });
      }

      const pVal = availScores.length > 0 ? availScores.reduce((a, b) => a + b, 0) / availScores.length : null;
      pNumeric.set(p.pillarCode, pVal);
      const reweightedNote =
        missingCodes.length > 0 && availScores.length > 0
          ? `Re-weighted across ${availScores.length}/${mList.length} metrics (missing: ${missingCodes.join(", ")})`
          : availScores.length === 0
            ? "No available metrics in pillar"
            : null;

      pScores[p.pillarCode] = {
        score: pVal !== null ? round2(pVal) : null,
        weightPct: p.weightPct,
        availableMetrics: availScores.length,
        totalMetrics: mList.length,
        reweightedNote,
      };
    }

    const overallScore = weightedAvg(pillars.map((p) => [pNumeric.get(p.pillarCode), p.weightPct]));
    const growthScore = weightedAvg([
      [pNumeric.get("growth"), 50],
      [pNumeric.get("business_quality"), 30],
      [pNumeric.get("catalysts"), 20],
    ]);
    const valueScore = weightedAvg([
      [pNumeric.get("valuation"), 65],
      [pNumeric.get("cash_flow_quality"), 35],
    ]);
    const qualityScore = weightedAvg([
      [pNumeric.get("business_quality"), 30],
      [pNumeric.get("profitability"), 30],
      [pNumeric.get("financial_strength"), 20],
      [pNumeric.get("cash_flow_quality"), 20],
    ]);
    const riskAdjScore = weightedAvg([
      [overallScore, 70],
      [pNumeric.get("financial_strength"), 15],
      [pNumeric.get("risk_assessment"), 15],
    ]);

    const lensMap: Record<RankingLens, number | null> = {
      best_overall: overallScore,
      best_growth: growthScore,
      best_value: valueScore,
      best_quality: qualityScore,
      best_risk_adjusted: riskAdjScore,
    };
    const activeLensScore = lensMap[lens] ?? overallScore;

    const rankedPillars = Array.from(pNumeric.entries())
      .filter((entry): entry is [string, number] => entry[1] !== null)
      .sort((a, b) => b[1] - a[1]);

    const strengths = rankedPillars
      .slice(0, 3)
      .filter(([, sc]) => sc >= 60)
      .map(([pc, sc]) => `${formatPillarLabel(pc)} (${sc.toFixed(1)}/100)`);

    const weaknesses = [...rankedPillars]
      .reverse()
      .slice(0, 3)
      .filter(([, sc]) => sc <= 45)
      .map(([pc, sc]) => `${formatPillarLabel(pc)} (${sc.toFixed(1)}/100)`);

    scoredEligible.push({
      companyId: cid,
      primaryTicker: c.primaryTicker,
      officialName: c.officialName,
      sectorCode: c.sectorCode,
      sectorName: c.sectorName,
      accountingArchetype: c.accountingArchetype,
      classificationStatus: c.classificationStatus,
      confidenceLevel: c.confidenceLevel,
      isEligible: true,
      eligibilityReason: null,
      dataCoveragePct: round2(coverageById.get(cid) ?? 0),
      overallScore: overallScore !== null ? round2(overallScore) : null,
      growthScore: growthScore !== null ? round2(growthScore) : null,
      valueScore: valueScore !== null ? round2(valueScore) : null,
      qualityScore: qualityScore !== null ? round2(qualityScore) : null,
      riskAdjustedScore: riskAdjScore !== null ? round2(riskAdjScore) : null,
      activeLensScore: activeLensScore !== null ? round2(activeLensScore) : null,
      overallRank: null,
      pillarScores: pScores,
      metricContributions: contributions,
      strengths,
      weaknesses,
      cohortSize: cohortSizeById.get(cid) ?? eligible.length,
      normalizationScope: scopeById.get(cid) ?? "eligible_cohort",
    });
  }

  scoredEligible.sort((a, b) => {
    const sa = a.activeLensScore ?? -1;
    const sb = b.activeLensScore ?? -1;
    if (sb !== sa) return sb - sa;
    const oa = a.overallScore ?? -1;
    const ob = b.overallScore ?? -1;
    if (ob !== oa) return ob - oa;
    return a.primaryTicker.localeCompare(b.primaryTicker);
  });

  scoredEligible.forEach((row, idx) => {
    row.overallRank = idx + 1;
  });

  ineligible.sort((a, b) => {
    if (b.dataCoveragePct !== a.dataCoveragePct) return b.dataCoveragePct - a.dataCoveragePct;
    return a.primaryTicker.localeCompare(b.primaryTicker);
  });

  return {
    formulaVersion: SCORING_FORMULA_VERSION,
    lens,
    cohortCount: filtered.length,
    filteredOutCount,
    eligibleCount: scoredEligible.length,
    ineligibleCount: ineligible.length,
    winsorizationActive: scoredEligible.length >= 10,
    eligible: scoredEligible,
    ineligible,
  };
}
