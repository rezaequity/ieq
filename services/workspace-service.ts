import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/database";
import {
  companies,
  companyLatestSnapshots,
  investmentTheses,
  researchNoteHistory,
  researchNotes,
  savedComparisons,
  supportTickets,
  valuationModels,
  valuationOutputs,
  watchlistItems,
  watchlists,
} from "@/database/schema";

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

// ============================================================================
// WATCHLISTS (STRICT OWNER ISOLATION)
// ============================================================================

export async function listUserWatchlists(userId: string) {
  const db = getDb();
  const lists = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.userId, userId))
    .orderBy(desc(watchlists.updatedAt));

  if (lists.length === 0) return [];

  const [allItems, snaps, userVals] = await Promise.all([
    db.select().from(watchlistItems).orderBy(desc(watchlistItems.addedAt)),
    db
      .select({
        companyId: companyLatestSnapshots.companyId,
        primaryTicker: companyLatestSnapshots.primaryTicker,
        officialName: companyLatestSnapshots.officialName,
        sectorCode: companyLatestSnapshots.sectorCode,
        sectorName: companyLatestSnapshots.sectorName,
        accountingArchetype: companyLatestSnapshots.accountingArchetype,
        classificationStatus: companyLatestSnapshots.classificationStatus,
      })
      .from(companyLatestSnapshots),
    db
      .select({
        companyId: valuationModels.companyId,
        methodCode: valuationModels.methodCode,
        currencyCode: valuationModels.currencyCode,
        baseFairValuePerShare: valuationOutputs.baseFairValuePerShare,
        computedAt: valuationOutputs.computedAt,
      })
      .from(valuationModels)
      .innerJoin(valuationOutputs, eq(valuationOutputs.modelId, valuationModels.id))
      .where(and(eq(valuationModels.userId, userId), eq(valuationModels.isActive, 1)))
      .orderBy(desc(valuationOutputs.computedAt)),
  ]);

  const snapByTicker = new Map(snaps.map((s) => [s.primaryTicker.toUpperCase(), s]));
  const latestValByCompanyId = new Map<
    string,
    {
      baseFairValuePerShare: number | null;
      methodCode: string;
      currencyCode: string;
      computedAt: string;
    }
  >();
  for (const v of userVals) {
    if (!latestValByCompanyId.has(v.companyId)) {
      latestValByCompanyId.set(v.companyId, {
        baseFairValuePerShare: v.baseFairValuePerShare,
        methodCode: v.methodCode,
        currencyCode: v.currencyCode,
        computedAt: v.computedAt,
      });
    }
  }
  const listIds = new Set(lists.map((l) => l.id));

  return lists.map((wl) => ({
    ...wl,
    items: allItems
      .filter((it) => listIds.has(it.watchlistId) && it.watchlistId === wl.id)
      .map((it) => {
        const meta = it.entityType === "company" ? snapByTicker.get(it.entityId.toUpperCase()) : undefined;
        const latestVal = meta ? latestValByCompanyId.get(meta.companyId) : undefined;
        return {
          ...it,
          companyName: meta?.officialName ?? null,
          sectorCode: meta?.sectorCode ?? null,
          sectorName: meta?.sectorName ?? null,
          accountingArchetype: meta?.accountingArchetype ?? null,
          classificationStatus: meta?.classificationStatus ?? null,
          latestFairValue: latestVal?.baseFairValuePerShare ?? null,
          latestFairValueMethod: latestVal?.methodCode ?? null,
          latestFairValueCurrency: latestVal?.currencyCode ?? null,
          latestFairValueAt: latestVal?.computedAt ?? null,
        };
      }),
  }));
}

export async function createUserWatchlist(
  userId: string,
  payload: { name: string; description?: string }
) {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId("wl");
  await db.insert(watchlists).values({
    id,
    userId,
    name: payload.name,
    description: payload.description ?? null,
    createdAt: now,
    updatedAt: now,
  });
  return { id, userId, name: payload.name, description: payload.description ?? null, createdAt: now, updatedAt: now };
}

export async function addUserWatchlistItem(
  userId: string,
  watchlistId: string,
  payload: {
    entityType: "company" | "sector" | "industry" | "sub_industry";
    entityId: string;
    targetPriceIdr?: number | null;
    convictionTag?: string | null;
    note?: string | null;
  }
) {
  const db = getDb();
  const [ownerList] = await db
    .select()
    .from(watchlists)
    .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
    .limit(1);

  if (!ownerList) return null;

  const cleanEntityId =
    payload.entityType === "company" ? payload.entityId.trim().toUpperCase() : payload.entityId.trim();
  const now = new Date().toISOString();

  // Check if item already exists -> update instead of throwing unique constraint
  const [existing] = await db
    .select()
    .from(watchlistItems)
    .where(
      and(
        eq(watchlistItems.watchlistId, watchlistId),
        eq(watchlistItems.entityType, payload.entityType),
        eq(watchlistItems.entityId, cleanEntityId)
      )
    )
    .limit(1);

  if (existing) {
    await db
      .update(watchlistItems)
      .set({
        targetPriceIdr: payload.targetPriceIdr ?? existing.targetPriceIdr,
        convictionTag: payload.convictionTag ?? existing.convictionTag,
        note: payload.note ?? existing.note,
      })
      .where(eq(watchlistItems.id, existing.id));
    await db.update(watchlists).set({ updatedAt: now }).where(eq(watchlists.id, watchlistId));
    return { id: existing.id, updated: true };
  }

  const itemId = newId("wli");
  await db.insert(watchlistItems).values({
    id: itemId,
    watchlistId,
    entityType: payload.entityType,
    entityId: cleanEntityId,
    targetPriceIdr: payload.targetPriceIdr ?? null,
    convictionTag: payload.convictionTag ?? null,
    note: payload.note ?? null,
    addedAt: now,
  });
  await db.update(watchlists).set({ updatedAt: now }).where(eq(watchlists.id, watchlistId));
  return { id: itemId, updated: false };
}

export async function updateUserWatchlistItem(
  userId: string,
  watchlistId: string,
  itemId: string,
  payload: {
    targetPriceIdr?: number | null;
    convictionTag?: string | null;
    note?: string | null;
  }
) {
  const db = getDb();
  const [ownerList] = await db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
    .limit(1);
  if (!ownerList) return false;

  const [item] = await db
    .select()
    .from(watchlistItems)
    .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.watchlistId, watchlistId)))
    .limit(1);
  if (!item) return false;

  await db
    .update(watchlistItems)
    .set({
      targetPriceIdr: payload.targetPriceIdr !== undefined ? payload.targetPriceIdr : item.targetPriceIdr,
      convictionTag: payload.convictionTag !== undefined ? payload.convictionTag : item.convictionTag,
      note: payload.note !== undefined ? payload.note : item.note,
    })
    .where(eq(watchlistItems.id, itemId));

  return true;
}

export async function removeUserWatchlistItem(userId: string, watchlistId: string, itemId: string) {
  const db = getDb();
  const [ownerList] = await db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
    .limit(1);
  if (!ownerList) return false;

  await db
    .delete(watchlistItems)
    .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.watchlistId, watchlistId)));
  return true;
}

// ============================================================================
// VERSIONED RESEARCH NOTES (STRICT OWNER ISOLATION + IMMUTABLE HISTORY)
// ============================================================================

export async function listUserNotes(
  userId: string,
  filters?: { entityType?: string; entityId?: string }
) {
  const db = getDb();
  const conds = [eq(researchNotes.userId, userId)];
  if (filters?.entityType) conds.push(eq(researchNotes.entityType, filters.entityType));
  if (filters?.entityId) conds.push(eq(researchNotes.entityId, filters.entityId));

  return db
    .select()
    .from(researchNotes)
    .where(and(...conds))
    .orderBy(desc(researchNotes.updatedAt))
    .limit(50);
}

export async function createUserNote(
  userId: string,
  payload: {
    entityType: string;
    entityId: string;
    title: string;
    bodyMarkdown: string;
    visibility: "private" | "team";
  }
) {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId("note");
  const cleanEntityId =
    payload.entityType === "company" ? payload.entityId.trim().toUpperCase() : payload.entityId.trim();

  await db.insert(researchNotes).values({
    id,
    userId,
    entityType: payload.entityType,
    entityId: cleanEntityId,
    title: payload.title,
    bodyMarkdown: payload.bodyMarkdown,
    visibility: payload.visibility,
    versionNo: 1,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(researchNoteHistory).values({
    noteId: id,
    versionNo: 1,
    title: payload.title,
    bodyMarkdown: payload.bodyMarkdown,
    editedBy: userId,
    editedAt: now,
  });

  return { id, versionNo: 1, createdAt: now, updatedAt: now };
}

export async function updateUserNote(
  userId: string,
  noteId: string,
  payload: { title?: string; bodyMarkdown?: string; visibility?: "private" | "team" }
) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(researchNotes)
    .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)))
    .limit(1);

  if (!existing) return null;

  const nextVersion = existing.versionNo + 1;
  const nextTitle = payload.title ?? existing.title;
  const nextBody = payload.bodyMarkdown ?? existing.bodyMarkdown;
  const nextVis = payload.visibility ?? existing.visibility;
  const now = new Date().toISOString();

  await db
    .update(researchNotes)
    .set({
      title: nextTitle,
      bodyMarkdown: nextBody,
      visibility: nextVis,
      versionNo: nextVersion,
      updatedAt: now,
    })
    .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)));

  await db.insert(researchNoteHistory).values({
    noteId,
    versionNo: nextVersion,
    title: nextTitle,
    bodyMarkdown: nextBody,
    editedBy: userId,
    editedAt: now,
  });

  return { id: noteId, versionNo: nextVersion, updatedAt: now };
}

export async function deleteUserNote(userId: string, noteId: string) {
  const db = getDb();
  const [existing] = await db
    .select({ id: researchNotes.id })
    .from(researchNotes)
    .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)))
    .limit(1);

  if (!existing) return false;
  await db
    .delete(researchNotes)
    .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)));
  return true;
}

export async function getUserNoteHistory(userId: string, noteId: string) {
  const db = getDb();
  const [existing] = await db
    .select({ id: researchNotes.id, title: researchNotes.title, versionNo: researchNotes.versionNo })
    .from(researchNotes)
    .where(and(eq(researchNotes.id, noteId), eq(researchNotes.userId, userId)))
    .limit(1);
  if (!existing) return null;

  const history = await db
    .select()
    .from(researchNoteHistory)
    .where(eq(researchNoteHistory.noteId, noteId))
    .orderBy(desc(researchNoteHistory.versionNo));

  return { note: existing, history };
}

// ============================================================================
// INVESTMENT THESES (STRICT OWNER ISOLATION)
// ============================================================================

export async function listUserTheses(userId: string) {
  const db = getDb();
  const rows = await db
    .select({
      id: investmentTheses.id,
      companyId: investmentTheses.companyId,
      primaryTicker: companies.primaryTicker,
      officialName: companies.officialName,
      visibility: investmentTheses.visibility,
      stance: investmentTheses.stance,
      targetPriceIdr: investmentTheses.targetPriceIdr,
      horizonMonths: investmentTheses.horizonMonths,
      invalidationConditions: investmentTheses.invalidationConditions,
      updatedAt: investmentTheses.updatedAt,
    })
    .from(investmentTheses)
    .innerJoin(companies, eq(investmentTheses.companyId, companies.id))
    .where(eq(investmentTheses.userId, userId))
    .orderBy(desc(investmentTheses.updatedAt));

  return rows;
}

export async function getUserThesisForTicker(userId: string, ticker: string) {
  const db = getDb();
  const [comp] = await db
    .select({ id: companies.id, primaryTicker: companies.primaryTicker, officialName: companies.officialName })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker.trim().toUpperCase()))
    .limit(1);
  if (!comp) return null;

  const [thesis] = await db
    .select()
    .from(investmentTheses)
    .where(and(eq(investmentTheses.companyId, comp.id), eq(investmentTheses.userId, userId)))
    .limit(1);

  return { company: comp, thesis: thesis ?? null };
}

export async function upsertUserThesis(
  userId: string,
  ticker: string,
  payload: {
    visibility: "private" | "team" | "published";
    stance?: string | null;
    businessQualityNote?: string | null;
    growthDriversNote?: string | null;
    competitiveAdvantagesNote?: string | null;
    valuationAttractivenessNote?: string | null;
    invalidationConditions?: string | null;
    targetPriceIdr?: number | null;
    horizonMonths?: number | null;
  }
) {
  const db = getDb();
  const [comp] = await db
    .select({ id: companies.id, primaryTicker: companies.primaryTicker })
    .from(companies)
    .where(eq(companies.primaryTicker, ticker.trim().toUpperCase()))
    .limit(1);
  if (!comp) return null;

  const now = new Date().toISOString();
  const [existing] = await db
    .select()
    .from(investmentTheses)
    .where(and(eq(investmentTheses.companyId, comp.id), eq(investmentTheses.userId, userId)))
    .limit(1);

  if (existing) {
    await db
      .update(investmentTheses)
      .set({
        visibility: payload.visibility,
        stance: payload.stance ?? null,
        businessQualityNote: payload.businessQualityNote ?? null,
        growthDriversNote: payload.growthDriversNote ?? null,
        competitiveAdvantagesNote: payload.competitiveAdvantagesNote ?? null,
        valuationAttractivenessNote: payload.valuationAttractivenessNote ?? null,
        invalidationConditions: payload.invalidationConditions ?? null,
        targetPriceIdr: payload.targetPriceIdr ?? null,
        horizonMonths: payload.horizonMonths ?? null,
        updatedAt: now,
      })
      .where(eq(investmentTheses.id, existing.id));
    return { id: existing.id, updatedAt: now };
  }

  const id = newId("th");
  await db.insert(investmentTheses).values({
    id,
    companyId: comp.id,
    userId,
    visibility: payload.visibility,
    stance: payload.stance ?? null,
    businessQualityNote: payload.businessQualityNote ?? null,
    growthDriversNote: payload.growthDriversNote ?? null,
    competitiveAdvantagesNote: payload.competitiveAdvantagesNote ?? null,
    valuationAttractivenessNote: payload.valuationAttractivenessNote ?? null,
    invalidationConditions: payload.invalidationConditions ?? null,
    targetPriceIdr: payload.targetPriceIdr ?? null,
    horizonMonths: payload.horizonMonths ?? null,
    updatedAt: now,
  });
  return { id, updatedAt: now };
}

// ============================================================================
// SAVED COMPARISONS & SUPPORT TICKETS
// ============================================================================

export async function listUserSavedComparisons(userId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(savedComparisons)
    .where(eq(savedComparisons.userId, userId))
    .orderBy(desc(savedComparisons.updatedAt))
    .limit(30);

  return rows.map((r) => ({
    ...r,
    entityIds: JSON.parse(r.entityIdsJson) as string[],
  }));
}

export async function createUserSavedComparison(
  userId: string,
  payload: {
    name: string;
    comparisonDimension: "sector" | "industry" | "company";
    entityIds: string[];
    metricCodes?: string[];
    periodConfig?: Record<string, unknown>;
  }
) {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId("cmp");
  await db.insert(savedComparisons).values({
    id,
    userId,
    name: payload.name,
    comparisonDimension: payload.comparisonDimension,
    entityIdsJson: JSON.stringify(payload.entityIds),
    metricCodesJson: payload.metricCodes ? JSON.stringify(payload.metricCodes) : null,
    periodConfigJson: payload.periodConfig ? JSON.stringify(payload.periodConfig) : null,
    createdAt: now,
    updatedAt: now,
  });
  return { id, createdAt: now };
}

export async function deleteUserSavedComparison(userId: string, id: string) {
  const db = getDb();
  await db
    .delete(savedComparisons)
    .where(and(eq(savedComparisons.id, id), eq(savedComparisons.userId, userId)));
  return true;
}

export async function createSupportTicket(
  userId: string,
  payload: {
    ticketType: string;
    entityType?: string | null;
    entityId?: string | null;
    subject: string;
    description: string;
  }
) {
  const db = getDb();
  const now = new Date().toISOString();
  const id = newId("tkt");
  await db.insert(supportTickets).values({
    id,
    userId,
    ticketType: payload.ticketType,
    entityType: payload.entityType ?? null,
    entityId: payload.entityId ?? null,
    subject: payload.subject,
    description: payload.description,
    status: "open",
    createdAt: now,
    updatedAt: now,
  });
  return { id, status: "open", createdAt: now };
}
