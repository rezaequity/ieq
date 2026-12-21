import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  companies,
  companyLatestSnapshots,
  valuationAssumptions,
  valuationModels,
  valuationOutputs,
  valuationScenarios,
} from "@/database/schema";
import {
  type AnyValuationInput,
  type ValuationResult,
  runValuationEngine,
} from "@/lib/valuation-engine";
import type { ValuationRequestPayload } from "@/validations/valuation";

export interface SavedValuationModelSummary {
  id: string;
  companyId: string;
  methodCode: string;
  modelName: string;
  currencyCode: string;
  sharesOutstanding: number;
  currentPriceIdr: number | null;
  createdAt: string;
  updatedAt: string;
  output: {
    baseFairValuePerShare: number | null;
    bearFairValuePerShare: number | null;
    bullFairValuePerShare: number | null;
    probabilityWeightedFv: number | null;
    formulaVersion: string;
    computedAt: string;
  } | null;
}

export async function runCompanyValuationPreview(
  ticker: string,
  payload: ValuationRequestPayload
): Promise<{
  company: {
    id: string;
    primaryTicker: string;
    officialName: string;
    accountingArchetype: string;
    reportingCurrency: string;
  };
  result: ValuationResult;
} | null> {
  const db = getDb();
  const upper = ticker.trim().toUpperCase();
  const [company] = await db
    .select({
      id: companyLatestSnapshots.companyId,
      primaryTicker: companyLatestSnapshots.primaryTicker,
      officialName: companyLatestSnapshots.officialName,
      accountingArchetype: companyLatestSnapshots.accountingArchetype,
      reportingCurrency: companyLatestSnapshots.reportingCurrency,
    })
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.primaryTicker, upper))
    .limit(1);

  if (!company) return null;

  const result = runValuationEngine(
    payload as unknown as AnyValuationInput,
    company.accountingArchetype
  );

  return { company, result };
}

export async function listUserCompanyValuations(
  ticker: string,
  userId: string
): Promise<SavedValuationModelSummary[] | null> {
  const db = getDb();
  const upper = ticker.trim().toUpperCase();
  const [company] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.primaryTicker, upper))
    .limit(1);

  if (!company) return null;

  const models = await db
    .select()
    .from(valuationModels)
    .where(
      and(
        eq(valuationModels.companyId, company.id),
        eq(valuationModels.userId, userId),
        eq(valuationModels.isActive, 1)
      )
    )
    .orderBy(desc(valuationModels.updatedAt))
    .limit(20);

  if (models.length === 0) return [];

  const summaries: SavedValuationModelSummary[] = [];
  for (const m of models) {
    const [out] = await db
      .select()
      .from(valuationOutputs)
      .where(eq(valuationOutputs.modelId, m.id))
      .limit(1);
    summaries.push({
      id: m.id,
      companyId: m.companyId,
      methodCode: m.methodCode,
      modelName: m.modelName,
      currencyCode: m.currencyCode,
      sharesOutstanding: m.sharesOutstanding,
      currentPriceIdr: m.currentPriceIdr,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      output: out
        ? {
            baseFairValuePerShare: out.baseFairValuePerShare,
            bearFairValuePerShare: out.bearFairValuePerShare,
            bullFairValuePerShare: out.bullFairValuePerShare,
            probabilityWeightedFv: out.probabilityWeightedFv,
            formulaVersion: out.formulaVersion,
            computedAt: out.computedAt,
          }
        : null,
    });
  }
  return summaries;
}

export async function saveUserCompanyValuation(
  ticker: string,
  userId: string,
  payload: ValuationRequestPayload
): Promise<{
  modelId: string;
  result: ValuationResult;
} | null> {
  const preview = await runCompanyValuationPreview(ticker, payload);
  if (!preview) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const modelId = `val_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

  const [snap] = await db
    .select({ latestPeriodId: companyLatestSnapshots.latestPeriodId })
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.companyId, preview.company.id))
    .limit(1);

  const modelName =
    payload.modelName?.trim() ||
    `${preview.company.primaryTicker} ${payload.methodCode.replace("_", "/")} Model`;

  await db.insert(valuationModels).values({
    id: modelId,
    companyId: preview.company.id,
    userId,
    methodCode: payload.methodCode,
    modelName,
    basePeriodId: snap?.latestPeriodId ?? null,
    currencyCode: payload.currencyCode ?? "IDR",
    sharesOutstanding: payload.sharesOutstanding,
    currentPriceIdr: payload.currentPrice ?? null,
    isActive: 1,
    createdAt: now,
    updatedAt: now,
  });

  // Persist scenario outputs + structured assumption snapshots
  for (const scName of ["bear", "base", "bull"] as const) {
    const scOut = preview.result.scenarios[scName];
    const scIn = payload.scenarios[scName];
    if (scOut) {
      await db.insert(valuationScenarios).values({
        id: `${modelId}_${scName}`,
        modelId,
        scenarioName: scName,
        enterpriseValue: scOut.enterpriseValue,
        equityValue: scOut.equityValue,
        fairValuePerShare: scOut.fairValuePerShare,
        upsideDownsidePct: scOut.upsideDownsidePct,
        probabilityWeight: scOut.probabilityWeight,
      });
    }
    if (scIn) {
      await db.insert(valuationAssumptions).values({
        modelId,
        scenarioName: scName,
        assumptionKey: "scenario_payload",
        assumptionValueJson: JSON.stringify(scIn),
        isAnalystOverride: 1,
        note: `Saved ${payload.methodCode} ${scName} scenario inputs`,
      });
    }
  }

  await db.insert(valuationOutputs).values({
    id: `vout_${modelId}`,
    modelId,
    baseFairValuePerShare: preview.result.baseFairValuePerShare,
    bearFairValuePerShare: preview.result.bearFairValuePerShare,
    bullFairValuePerShare: preview.result.bullFairValuePerShare,
    probabilityWeightedFv: preview.result.probabilityWeightedFairValue,
    sensitivityMatrixJson: JSON.stringify(preview.result.sensitivityMatrix),
    formulaVersion: preview.result.formulaVersion,
    computedAt: now,
  });

  return { modelId, result: preview.result };
}
