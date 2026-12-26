import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  catalysts,
  companyLatestSnapshots,
  financialPeriods,
  financialRatios,
  metricDictionary,
  rankingSnapshots,
  scoringWeights,
  screeningTemplates,
  stockScores,
} from "@/database/schema";
import {
  type PillarDefinition,
  type ScoringCandidateInput,
  type ScoringEngineResult,
  ScoringValidationError,
  runScoringEngine,
} from "@/lib/scoring-engine";
import type { SaveSnapshotRequest, ScreenerPreviewRequest } from "@/validations/screener";

export interface ScreeningTemplateDto {
  id: string;
  code: string;
  name: string;
  archetype: string;
  description: string | null;
  minCompletenessPct: number;
  defaultFilters: Record<string, unknown>;
  pillars: PillarDefinition[];
}

export async function listScreeningTemplates(): Promise<ScreeningTemplateDto[]> {
  const db = getDb();
  const [templates, weights] = await Promise.all([
    db.select().from(screeningTemplates).orderBy(asc(screeningTemplates.id)),
    db.select().from(scoringWeights).orderBy(asc(scoringWeights.id)),
  ]);

  const byTpl = new Map<string, PillarDefinition[]>();
  for (const w of weights) {
    const list = byTpl.get(w.templateId) ?? [];
    let metrics: string[] = [];
    try {
      metrics = JSON.parse(w.metricsJson) as string[];
    } catch {
      metrics = [];
    }
    list.push({
      pillarCode: w.pillarCode,
      weightPct: w.weightPct,
      metrics,
    });
    byTpl.set(w.templateId, list);
  }

  return templates.map((t) => {
    let defaultFilters: Record<string, unknown> = {};
    try {
      if (t.defaultFiltersJson) defaultFilters = JSON.parse(t.defaultFiltersJson) as Record<string, unknown>;
    } catch {
      defaultFilters = {};
    }
    return {
      id: t.id,
      code: t.code,
      name: t.name,
      archetype: t.archetype,
      description: t.description,
      minCompletenessPct: t.minCompletenessPct,
      defaultFilters,
      pillars: byTpl.get(t.id) ?? [],
    };
  });
}

function confidenceToScore(level: string): number {
  switch (level) {
    case "high":
      return 100;
    case "medium":
      return 75;
    case "low":
      return 45;
    default:
      return 20;
  }
}

/**
 * Isolated Synthetic Benchmark Cohort (strictly opt-in via `simulationMode: true`).
 * Uses clearly labeled synthetic IDs (`SIM-*`) — NEVER attaches fabricated figures
 * to real IDX issuers (`BBCA`, `PTBA`, etc.).
 */
function buildSyntheticSimulationCandidates(archetype: string): ScoringCandidateInput[] {
  if (archetype === "bank") {
    return Array.from({ length: 12 }, (_, i) => {
      const idx = i + 1;
      return {
        companyId: `sim_bank_${idx}`,
        primaryTicker: `SIMB${idx < 10 ? "0" : ""}${idx}`,
        officialName: `Synthetic Bank Benchmark #${idx} (Simulasi)`,
        sectorCode: "40",
        sectorName: "Financials (Simulasi)",
        accountingArchetype: "bank",
        classificationStatus: "verified",
        confidenceLevel: "high",
        marketCapIdrBn: 45000 + idx * 32000,
        metrics: {
          BANK_CASA: 0.48 + (idx % 6) * 0.06,
          FEE_INCOME_SHARE: 0.14 + (idx % 5) * 0.03,
          BANK_LOAN_GROWTH: 0.06 + (idx % 4) * 0.025,
          NI_GROWTH: 0.05 + ((idx * 3) % 7) * 0.025,
          ROE: 0.11 + (idx % 6) * 0.02,
          BANK_NIM: 0.042 + (idx % 5) * 0.005,
          ROA: 0.015 + (idx % 5) * 0.004,
          BANK_CAR: 0.19 + (idx % 4) * 0.025,
          BANK_LDR: 0.76 + (idx % 5) * 0.03,
          DIV_YIELD: 0.03 + (idx % 4) * 0.012,
          PB: 1.0 + (idx % 6) * 0.45,
          PE: 7.5 + (idx % 5) * 2.2,
          VALUATION_UPSIDE_PCT: -0.05 + (idx % 6) * 0.07,
          LOAN_MARKET_SHARE_PROXY: 30 + idx * 5.5,
          BANK_COF: 0.038 - (idx % 5) * 0.004,
          CATALYST_SCORE: 45 + (idx % 5) * 10,
          EARNINGS_MOMENTUM: 0.02 + (idx % 4) * 0.03,
          BANK_NPL: 0.032 - (idx % 5) * 0.004,
          BANK_COC: 0.018 - (idx % 4) * 0.003,
          DATA_QUALITY_SCORE: 82 + (idx % 4) * 5,
        },
      };
    });
  }

  const sectorMap: Record<string, { code: string; name: string }> = {
    mining_energy: { code: "10", name: "Energy (Simulasi)" },
    retail_consumer: { code: "30", name: "Consumer Staples (Simulasi)" },
    telecom: { code: "50", name: "Communication Services (Simulasi)" },
    property_reit: { code: "60", name: "Real Estate (Simulasi)" },
    healthcare: { code: "35", name: "Health Care (Simulasi)" },
    non_financial: { code: "20", name: "Industrials (Simulasi)" },
  };
  const sec = sectorMap[archetype] ?? sectorMap.non_financial;

  return Array.from({ length: 12 }, (_, i) => {
    const idx = i + 1;
    // Include 1 intentionally sparse synthetic issuer (#12) to demonstrate Cohort Isolation & Eligibility Gate!
    if (idx === 12) {
      return {
        companyId: `sim_corp_${idx}`,
        primaryTicker: `SIMX12`,
        officialName: `Synthetic Sparse Issuer #12 (Demo Ineligible)`,
        sectorCode: sec.code,
        sectorName: sec.name,
        accountingArchetype: archetype,
        classificationStatus: "provisional",
        confidenceLevel: "low",
        marketCapIdrBn: 12000,
        metrics: {
          DATA_QUALITY_SCORE: 25,
          CLASSIFICATION_CONFIDENCE_SCORE: 45,
        },
      };
    }
    return {
      companyId: `sim_corp_${idx}`,
      primaryTicker: `SIMC${idx < 10 ? "0" : ""}${idx}`,
      officialName: `Synthetic Corporate Benchmark #${idx} (Simulasi)`,
      sectorCode: sec.code,
      sectorName: sec.name,
      accountingArchetype: archetype,
      classificationStatus: "verified",
      confidenceLevel: idx % 3 === 0 ? "medium" : "high",
      marketCapIdrBn: 18000 + idx * 14500,
      metrics: {
        ROIC: 0.09 + (idx % 6) * 0.035,
        GROSS_MARGIN: 0.24 + (idx % 5) * 0.06,
        REV_GROWTH: 0.04 + ((idx * 2) % 6) * 0.035,
        EBITDA_GROWTH: 0.03 + ((idx * 3) % 6) * 0.04,
        NI_GROWTH: 0.02 + ((idx * 5) % 6) * 0.045,
        ROE: 0.10 + (idx % 6) * 0.032,
        EBITDA_MARGIN: 0.16 + (idx % 5) * 0.055,
        NET_MARGIN: 0.08 + (idx % 5) * 0.03,
        DER: 0.25 + ((11 - idx) % 5) * 0.28,
        NET_DEBT_EBITDA: -0.4 + ((11 - idx) % 6) * 0.65,
        FCF_CONVERSION: 0.55 + (idx % 5) * 0.12,
        FCF_YIELD: 0.035 + (idx % 6) * 0.02,
        DIV_YIELD: 0.025 + (idx % 6) * 0.015,
        VALUATION_UPSIDE_PCT: -0.05 + (idx % 6) * 0.08,
        EV_EBITDA: 4.5 + ((12 - idx) % 6) * 1.9,
        PE: 7.0 + ((12 - idx) % 6) * 2.8,
        PB: 1.1 + ((12 - idx) % 5) * 0.75,
        PEER_REL_MARGIN_SPREAD: -0.04 + (idx % 6) * 0.025,
        SEGMENT_SCALE_RANK: 25 + idx * 6.5,
        CATALYST_SCORE: 40 + (idx % 5) * 12,
        EARNINGS_MOMENTUM: 0.01 + (idx % 5) * 0.035,
        DATA_QUALITY_SCORE: 78 + (idx % 5) * 5,
        CLASSIFICATION_CONFIDENCE_SCORE: idx % 3 === 0 ? 75 : 100,
      },
    };
  });
}

async function loadLiveScoringCandidates(): Promise<ScoringCandidateInput[]> {
  const db = getDb();
  const [snaps, periods, ratios, catRows] = await Promise.all([
    db.select().from(companyLatestSnapshots).orderBy(asc(companyLatestSnapshots.primaryTicker)),
    db
      .select()
      .from(financialPeriods)
      .orderBy(desc(financialPeriods.fiscalYear), desc(financialPeriods.fiscalQuarter), desc(financialPeriods.isRestated)),
    db.select().from(financialRatios),
    db.select().from(catalysts).where(eq(catalysts.status, "active")),
  ]);

  const latestPeriodByCompany = new Map<string, string>();
  for (const p of periods) {
    if (!latestPeriodByCompany.has(p.companyId)) {
      latestPeriodByCompany.set(p.companyId, p.id);
    }
  }

  const ratioMap = new Map<string, Record<string, number | null>>();
  for (const r of ratios) {
    const targetPid = latestPeriodByCompany.get(r.companyId);
    if (!targetPid || r.periodId !== targetPid) continue;
    const bag = ratioMap.get(r.companyId) ?? {};
    bag[r.metricCode.toUpperCase()] = r.value;
    ratioMap.set(r.companyId, bag);
  }

  const catScoreByEntity = new Map<string, number>();
  for (const c of catRows) {
    const key = `${c.entityType}:${c.entityId}`;
    const delta = c.impactDirection === "positive" ? 15 : c.impactDirection === "negative" ? -15 : 5;
    catScoreByEntity.set(key, (catScoreByEntity.get(key) ?? 50) + delta);
  }

  return snaps.map((s) => {
    const m: Record<string, number | null> = {
      ...(ratioMap.get(s.companyId) ?? {}),
      DATA_QUALITY_SCORE: s.dataCompletenessPct,
      CLASSIFICATION_CONFIDENCE_SCORE: confidenceToScore(s.confidenceLevel),
    };

    // Map any populated snapshot metrics if not already present from financial_ratios
    if (m.REV_GROWTH === undefined && s.revGrowthPct !== null) m.REV_GROWTH = s.revGrowthPct / 100;
    if (m.EBITDA_MARGIN === undefined && s.ebitdaMarginPct !== null) m.EBITDA_MARGIN = s.ebitdaMarginPct / 100;
    if (m.ROE === undefined && s.roePct !== null) m.ROE = s.roePct / 100;
    if (m.ROIC === undefined && s.roicPct !== null) m.ROIC = s.roicPct / 100;
    if (m.DER === undefined && s.derX !== null) m.DER = s.derX;
    if (m.PE === undefined && s.peX !== null) m.PE = s.peX;
    if (m.PB === undefined && s.pbX !== null) m.PB = s.pbX;
    if (m.EV_EBITDA === undefined && s.evEbitdaX !== null) m.EV_EBITDA = s.evEbitdaX;
    if (m.FCF_YIELD === undefined && s.fcfYieldPct !== null) m.FCF_YIELD = s.fcfYieldPct / 100;

    const compCat = catScoreByEntity.get(`company:${s.companyId}`);
    const secCat = s.sectorCode ? catScoreByEntity.get(`sector:${s.sectorCode}`) : undefined;
    if (compCat !== undefined) {
      m.CATALYST_SCORE = Math.max(0, Math.min(100, compCat));
    } else if (secCat !== undefined) {
      m.CATALYST_SCORE = Math.max(0, Math.min(100, secCat));
    }

    return {
      companyId: s.companyId,
      primaryTicker: s.primaryTicker,
      officialName: s.officialName,
      sectorCode: s.sectorCode,
      sectorName: s.sectorName,
      subIndustryCode: s.subIndustryCode,
      subIndustryName: s.subIndustryName,
      accountingArchetype: s.accountingArchetype,
      classificationStatus: s.classificationStatus,
      confidenceLevel: s.confidenceLevel,
      marketCapIdrBn: s.marketCapIdrBn,
      metrics: m,
    };
  });
}

export interface ScreenerPreviewOutput {
  template: ScreeningTemplateDto;
  appliedPillars: PillarDefinition[];
  isSyntheticSimulation: boolean;
  coverageSummary: {
    totalUniverse: number;
    withFinancialsCount: number;
  };
  result: ScoringEngineResult;
}

export async function runScreenerPreview(req: ScreenerPreviewRequest): Promise<ScreenerPreviewOutput> {
  const db = getDb();
  const [templates, dictRows, covRow] = await Promise.all([
    listScreeningTemplates(),
    db.select().from(metricDictionary),
    db
      .select({
        hasFinancials: companyLatestSnapshots.hasFinancials,
      })
      .from(companyLatestSnapshots),
  ]);

  const totalUniverse = covRow.length;
  const withFinancialsCount = covRow.filter((r) => r.hasFinancials === 1).length;

  const template = templates.find((t) => t.code === req.templateCode) ?? templates[0];
  if (!template) {
    throw new ScoringValidationError("No screening templates seeded in D1.");
  }

  const appliedPillars: PillarDefinition[] = template.pillars.map((p) => ({
    ...p,
    weightPct:
      req.customWeights && req.customWeights[p.pillarCode] !== undefined
        ? req.customWeights[p.pillarCode]
        : p.weightPct,
  }));

  const metricDirections: Record<string, number> = {};
  for (const row of dictRows) {
    metricDirections[row.metricCode.toUpperCase()] = row.isHigherBetter === 0 ? 0 : 1;
  }

  let candidates = req.simulationMode
    ? buildSyntheticSimulationCandidates(template.archetype)
    : await loadLiveScoringCandidates();

  if (!req.simulationMode && req.filters?.onlyWithFinancials) {
    const finSnapIds = new Set(
      (
        await db
          .select({ companyId: companyLatestSnapshots.companyId })
          .from(companyLatestSnapshots)
          .where(eq(companyLatestSnapshots.hasFinancials, 1))
      ).map((r) => r.companyId)
    );
    candidates = candidates.filter((c) => finSnapIds.has(c.companyId));
  }

  const result = runScoringEngine({
    candidates,
    pillars: appliedPillars,
    metricDirections,
    filters: req.simulationMode ? {} : req.filters ?? {},
    minCompletenessPct: req.minCompletenessPct,
    lens: req.lens,
    peerRelative: req.peerRelative,
  });

  return {
    template,
    appliedPillars,
    isSyntheticSimulation: req.simulationMode,
    coverageSummary: {
      totalUniverse,
      withFinancialsCount,
    },
    result,
  };
}

export async function saveUserRankingSnapshot(userId: string, req: SaveSnapshotRequest) {
  if (req.simulationMode) {
    throw new ScoringValidationError(
      "Synthetic simulation runs cannot be persisted as official ranking snapshots."
    );
  }
  const preview = await runScreenerPreview({ ...req, simulationMode: false });
  const db = getDb();
  const now = new Date().toISOString();
  const snapshotId = `rnk_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

  await db.insert(rankingSnapshots).values({
    id: snapshotId,
    userId,
    templateId: preview.template.id,
    universeScope: req.universeScope ?? `IDX ${preview.template.name}`,
    filtersJson: JSON.stringify(req.filters ?? {}),
    weightsJson: JSON.stringify(preview.appliedPillars),
    cohortCount: preview.result.cohortCount,
    eligibleCount: preview.result.eligibleCount,
    ineligibleCount: preview.result.ineligibleCount,
    formulaVersion: preview.result.formulaVersion,
    createdAt: now,
  });

  const allScored = [...preview.result.eligible, ...preview.result.ineligible];
  for (const row of allScored) {
    await db.insert(stockScores).values({
      snapshotId,
      companyId: row.companyId,
      isEligible: row.isEligible ? 1 : 0,
      eligibilityReason: row.eligibilityReason,
      dataCoveragePct: row.dataCoveragePct,
      overallScore: row.overallScore,
      growthScore: row.growthScore,
      valueScore: row.valueScore,
      qualityScore: row.qualityScore,
      riskAdjustedScore: row.riskAdjustedScore,
      overallRank: row.overallRank,
      pillarScoresJson: JSON.stringify(row.pillarScores),
      metricContributionsJson: JSON.stringify(row.metricContributions),
      strengthsJson: JSON.stringify(row.strengths),
      weaknessesJson: JSON.stringify(row.weaknesses),
    });
  }

  return { snapshotId, preview };
}

export async function listUserRankingSnapshots(userId: string) {
  const db = getDb();
  return db
    .select()
    .from(rankingSnapshots)
    .where(eq(rankingSnapshots.userId, userId))
    .orderBy(desc(rankingSnapshots.createdAt))
    .limit(25);
}

export async function getUserRankingSnapshotById(userId: string, snapshotId: string) {
  const db = getDb();
  const [snap] = await db
    .select()
    .from(rankingSnapshots)
    .where(and(eq(rankingSnapshots.id, snapshotId), eq(rankingSnapshots.userId, userId)))
    .limit(1);

  if (!snap) return null;

  const scores = await db
    .select()
    .from(stockScores)
    .where(eq(stockScores.snapshotId, snap.id))
    .orderBy(asc(stockScores.overallRank));

  return { snapshot: snap, scores };
}
