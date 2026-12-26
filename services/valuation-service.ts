import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/database";
import {
  companies,
  companyLatestSnapshots,
  investmentTheses,
  valuationAssumptions,
  valuationModels,
  valuationOutputs,
  valuationScenarios,
  watchlistItems,
  watchlists,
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
  payload: ValuationRequestPayload,
  options?: { syncToThesis?: boolean; syncToWatchlists?: boolean }
): Promise<{
  modelId: string;
  computedAt: string;
  result: ValuationResult;
  syncedThesisId: string | null;
  syncedWatchlistItems: number;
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

  const roundedFv = Math.round(preview.result.baseFairValuePerShare * 100) / 100;
  let syncedThesisId: string | null = null;
  let syncedWatchlistItems = 0;

  // Optional propagation to the user's Investment Thesis for this company
  if (options?.syncToThesis && Number.isFinite(roundedFv) && roundedFv > 0) {
    const [existingThesis] = await db
      .select()
      .from(investmentTheses)
      .where(
        and(
          eq(investmentTheses.companyId, preview.company.id),
          eq(investmentTheses.userId, userId)
        )
      )
      .limit(1);

    const valuationSummaryLine = `[Auto-linked Valuation ${now.slice(0, 10)}] ${payload.methodCode} Base FV: ${payload.currencyCode ?? "IDR"} ${roundedFv.toLocaleString("en-US")} (Bear: ${preview.result.bearFairValuePerShare ? Math.round(preview.result.bearFairValuePerShare).toLocaleString("en-US") : "N/A"}, Bull: ${preview.result.bullFairValuePerShare ? Math.round(preview.result.bullFairValuePerShare).toLocaleString("en-US") : "N/A"}).`;

    if (existingThesis) {
      const nextNote = existingThesis.valuationAttractivenessNote
        ? `${existingThesis.valuationAttractivenessNote}\n${valuationSummaryLine}`
        : valuationSummaryLine;
      await db
        .update(investmentTheses)
        .set({
          targetPriceIdr: roundedFv,
          valuationAttractivenessNote: nextNote,
          updatedAt: now,
        })
        .where(eq(investmentTheses.id, existingThesis.id));
      syncedThesisId = existingThesis.id;
    } else {
      const newThesisId = `th_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      await db.insert(investmentTheses).values({
        id: newThesisId,
        companyId: preview.company.id,
        userId,
        visibility: "private",
        stance: "watchlist",
        valuationAttractivenessNote: valuationSummaryLine,
        targetPriceIdr: roundedFv,
        horizonMonths: 12,
        updatedAt: now,
      });
      syncedThesisId = newThesisId;
    }
  }

  // Optional propagation to the user's matching Watchlist items
  if (options?.syncToWatchlists && Number.isFinite(roundedFv) && roundedFv > 0) {
    const userLists = await db
      .select({ id: watchlists.id })
      .from(watchlists)
      .where(eq(watchlists.userId, userId));

    if (userLists.length > 0) {
      const wlIds = userLists.map((l) => l.id);
      const upperTicker = preview.company.primaryTicker.toUpperCase();
      const matchingItems = await db
        .select({ id: watchlistItems.id })
        .from(watchlistItems)
        .where(
          and(
            inArray(watchlistItems.watchlistId, wlIds),
            eq(watchlistItems.entityType, "company"),
            eq(watchlistItems.entityId, upperTicker)
          )
        );

      for (const item of matchingItems) {
        await db
          .update(watchlistItems)
          .set({ targetPriceIdr: roundedFv })
          .where(eq(watchlistItems.id, item.id));
        syncedWatchlistItems++;
      }
    }
  }

  return {
    modelId,
    computedAt: now,
    result: preview.result,
    syncedThesisId,
    syncedWatchlistItems,
  };
}
