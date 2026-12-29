import { env } from "cloudflare:workers";
import {
  buildHospitalMarketShareView,
  type HospitalIssuerComputedView,
} from "@/lib/hospital-market-share";
import {
  computeMarketShareSlice,
  getSectorMarketTemplates,
  parseMarketShareCsv,
  type CompanyMarketObservationRecord,
  type ComputedMarketShareView,
  type MarketDefinitionRecord,
  type MarketMeasurementBasis,
  type MarketScopeType,
  type MarketTotalObservationRecord,
  type SectorMarketTemplate,
} from "@/lib/market-share";

let marketShareSchemaReady = false;

export async function ensureMarketShareSchema(): Promise<void> {
  if (marketShareSchemaReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS market_definitions (
        id TEXT PRIMARY KEY,
        sector_code TEXT,
        product_category TEXT NOT NULL,
        product_name TEXT NOT NULL,
        region TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        unit TEXT NOT NULL,
        market_scope TEXT NOT NULL DEFAULT 'full_market',
        market_definition_text TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS market_total_observations (
        id TEXT PRIMARY KEY,
        market_definition_id TEXT NOT NULL REFERENCES market_definitions(id) ON DELETE CASCADE,
        period_label TEXT NOT NULL,
        period_end TEXT NOT NULL,
        total_value REAL,
        unit TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        market_scope TEXT NOT NULL DEFAULT 'full_market',
        is_estimate INTEGER NOT NULL DEFAULT 0,
        estimate_basis TEXT,
        source_name TEXT NOT NULL,
        source_url TEXT,
        published_date TEXT,
        methodology_note TEXT,
        updated_at TEXT NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS company_market_observations (
        id TEXT PRIMARY KEY,
        company_id TEXT REFERENCES companies(id) ON DELETE CASCADE,
        ticker TEXT,
        entity_name TEXT NOT NULL,
        market_definition_id TEXT NOT NULL REFERENCES market_definitions(id) ON DELETE CASCADE,
        period_label TEXT NOT NULL,
        period_end TEXT NOT NULL,
        value REAL,
        reported_share_pct REAL,
        unit TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        is_estimate INTEGER NOT NULL DEFAULT 0,
        estimate_basis TEXT,
        exclude_from_peer_sum INTEGER NOT NULL DEFAULT 0,
        source_name TEXT NOT NULL,
        source_url TEXT,
        published_date TEXT,
        methodology_note TEXT,
        updated_at TEXT NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_cmo_company ON company_market_observations(company_id, market_definition_id)`
    ),
    env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_cmo_market_period ON company_market_observations(market_definition_id, period_label)`
    ),
    env.DB.prepare(
      `CREATE INDEX IF NOT EXISTS idx_mto_market_period ON market_total_observations(market_definition_id, period_label)`
    ),
  ]);
  marketShareSchemaReady = true;
}

export interface CompanyMarketSharePayload {
  companyId: string;
  ticker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
  definitions: MarketDefinitionRecord[];
  slices: ComputedMarketShareView[];
  sectorTemplates: SectorMarketTemplate;
  hospitalMarketShare: HospitalIssuerComputedView | null;
}

export async function getCompanyMarketSharePayload(params: {
  companyId: string;
  ticker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
}): Promise<CompanyMarketSharePayload> {
  await ensureMarketShareSchema();
  const sectorTemplates = getSectorMarketTemplates(params.sectorCode);
  const hospitalMarketShare = buildHospitalMarketShareView(params.ticker);

  // Find ONLY market definitions that have observations for THIS active company
  const defRes = await env.DB.prepare(
    `SELECT DISTINCT d.id, d.sector_code AS sectorCode, d.product_category AS productCategory,
            d.product_name AS productName, d.region, d.measurement_basis AS measurementBasis,
            d.unit, d.market_scope AS marketScope, d.market_definition_text AS marketDefinitionText
     FROM market_definitions d
     JOIN company_market_observations o ON o.market_definition_id = d.id
     WHERE o.company_id = ?
     ORDER BY d.product_name ASC, d.region ASC`
  )
    .bind(params.companyId)
    .all<{
      id: string;
      sectorCode: string | null;
      productCategory: string;
      productName: string;
      region: string;
      measurementBasis: string;
      unit: string;
      marketScope: string;
      marketDefinitionText: string;
    }>();

  const definitions: MarketDefinitionRecord[] = (defRes.results ?? []).map((r) => ({
    id: r.id,
    sectorCode: r.sectorCode,
    productCategory: r.productCategory,
    productName: r.productName,
    region: r.region,
    measurementBasis: r.measurementBasis as MarketMeasurementBasis,
    unit: r.unit,
    marketScope: (r.marketScope === "covered_peers_only"
      ? "covered_peers_only"
      : "full_market") as MarketScopeType,
    marketDefinitionText: r.marketDefinitionText,
  }));

  if (definitions.length === 0) {
    return {
      companyId: params.companyId,
      ticker: params.ticker,
      officialName: params.officialName,
      sectorCode: params.sectorCode,
      sectorName: params.sectorName,
      definitions: [],
      slices: [],
      sectorTemplates,
      hospitalMarketShare,
    };
  }

  const ids = definitions.map((d) => d.id);
  const placeholders = ids.map(() => "?").join(",");

  const [obsRes, totRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, company_id AS companyId, ticker, entity_name AS entityName,
              market_definition_id AS marketDefinitionId, period_label AS periodLabel,
              period_end AS periodEnd, value, reported_share_pct AS reportedSharePct,
              unit, measurement_basis AS measurementBasis, is_estimate AS isEstimate,
              estimate_basis AS estimateBasis, exclude_from_peer_sum AS excludeFromPeerSum,
              source_name AS sourceName, source_url AS sourceUrl,
              published_date AS publishedDate, methodology_note AS methodologyNote
       FROM company_market_observations
       WHERE market_definition_id IN (${placeholders})
       ORDER BY period_end DESC, value DESC`
    )
      .bind(...ids)
      .all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT id, market_definition_id AS marketDefinitionId, period_label AS periodLabel,
              period_end AS periodEnd, total_value AS totalValue, unit,
              measurement_basis AS measurementBasis, market_scope AS marketScope,
              is_estimate AS isEstimate, estimate_basis AS estimateBasis,
              source_name AS sourceName, source_url AS sourceUrl,
              published_date AS publishedDate, methodology_note AS methodologyNote
       FROM market_total_observations
       WHERE market_definition_id IN (${placeholders})
       ORDER BY period_end DESC`
    )
      .bind(...ids)
      .all<Record<string, unknown>>(),
  ]);

  const allObs: CompanyMarketObservationRecord[] = (obsRes.results ?? []).map((r) => ({
    id: String(r.id),
    companyId: r.companyId ? String(r.companyId) : null,
    ticker: r.ticker ? String(r.ticker) : null,
    entityName: String(r.entityName),
    marketDefinitionId: String(r.marketDefinitionId),
    periodLabel: String(r.periodLabel),
    periodEnd: String(r.periodEnd),
    value: typeof r.value === "number" ? r.value : null,
    reportedSharePct: typeof r.reportedSharePct === "number" ? r.reportedSharePct : null,
    unit: String(r.unit),
    measurementBasis: String(r.measurementBasis) as MarketMeasurementBasis,
    isEstimate: Boolean(r.isEstimate),
    estimateBasis: r.estimateBasis ? String(r.estimateBasis) : null,
    excludeFromPeerSum: Boolean(r.excludeFromPeerSum),
    sourceName: String(r.sourceName),
    sourceUrl: r.sourceUrl ? String(r.sourceUrl) : null,
    publishedDate: r.publishedDate ? String(r.publishedDate) : null,
    methodologyNote: r.methodologyNote ? String(r.methodologyNote) : null,
  }));

  const allTotals: MarketTotalObservationRecord[] = (totRes.results ?? []).map((r) => ({
    id: String(r.id),
    marketDefinitionId: String(r.marketDefinitionId),
    periodLabel: String(r.periodLabel),
    periodEnd: String(r.periodEnd),
    totalValue: typeof r.totalValue === "number" ? r.totalValue : null,
    unit: String(r.unit),
    measurementBasis: String(r.measurementBasis) as MarketMeasurementBasis,
    marketScope: (r.marketScope === "covered_peers_only"
      ? "covered_peers_only"
      : "full_market") as MarketScopeType,
    isEstimate: Boolean(r.isEstimate),
    estimateBasis: r.estimateBasis ? String(r.estimateBasis) : null,
    sourceName: String(r.sourceName),
    sourceUrl: r.sourceUrl ? String(r.sourceUrl) : null,
    publishedDate: r.publishedDate ? String(r.publishedDate) : null,
    methodologyNote: r.methodologyNote ? String(r.methodologyNote) : null,
  }));

  // Compute slices for every (definition, periodLabel) where this active company has an observation
  const slices: ComputedMarketShareView[] = [];
  for (const def of definitions) {
    const marketObs = allObs.filter((o) => o.marketDefinitionId === def.id);
    const marketTotals = allTotals.filter((t) => t.marketDefinitionId === def.id);
    const activePeriods = Array.from(
      new Set(marketObs.filter((o) => o.companyId === params.companyId).map((o) => o.periodLabel))
    );

    for (const pl of activePeriods) {
      slices.push(
        computeMarketShareSlice({
          activeCompanyId: params.companyId,
          definition: def,
          periodLabel: pl,
          allObservationsForMarket: marketObs,
          allTotalsForMarket: marketTotals,
        })
      );
    }
  }

  slices.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || a.definition.productName.localeCompare(b.definition.productName));

  return {
    companyId: params.companyId,
    ticker: params.ticker,
    officialName: params.officialName,
    sectorCode: params.sectorCode,
    sectorName: params.sectorName,
    definitions,
    slices,
    sectorTemplates,
    hospitalMarketShare,
  };
}

export interface UpsertMarketShareInput {
  sectorCode?: string | null;
  productCategory: string;
  productName: string;
  region: string;
  measurementBasis: MarketMeasurementBasis;
  unit: string;
  marketScope: MarketScopeType;
  marketDefinitionText: string;
  periodLabel: string;
  periodEnd: string;
  companyId?: string | null;
  ticker?: string | null;
  entityName: string;
  companyValue?: number | null;
  reportedSharePct?: number | null;
  totalMarketValue?: number | null;
  isEstimate?: boolean;
  estimateBasis?: string | null;
  excludeFromPeerSum?: boolean;
  sourceName: string;
  sourceUrl?: string | null;
  publishedDate?: string | null;
  methodologyNote?: string | null;
}

export async function upsertMarketShareObservation(input: UpsertMarketShareInput): Promise<{
  marketDefinitionId: string;
  observationId: string;
}> {
  await ensureMarketShareSchema();
  const nowIso = new Date().toISOString();

  const slug = `${input.productName}_${input.region}_${input.measurementBasis}_${input.unit}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64);
  const marketDefinitionId = `mkt_${slug}`;

  const entitySlug = (input.ticker || input.entityName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 32);
  const periodSlug = input.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const observationId = `cmo_${marketDefinitionId}_${periodSlug}_${entitySlug}`;

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO market_definitions
        (id, sector_code, product_category, product_name, region, measurement_basis, unit, market_scope, market_definition_text, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         sector_code = COALESCE(excluded.sector_code, market_definitions.sector_code),
         product_category = excluded.product_category,
         market_scope = excluded.market_scope,
         market_definition_text = excluded.market_definition_text,
         updated_at = excluded.updated_at`
    ).bind(
      marketDefinitionId,
      input.sectorCode ?? null,
      input.productCategory.trim(),
      input.productName.trim(),
      input.region.trim(),
      input.measurementBasis,
      input.unit.trim(),
      input.marketScope,
      input.marketDefinitionText.trim(),
      nowIso
    ),
    env.DB.prepare(
      `INSERT INTO company_market_observations
        (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, source_url, published_date, methodology_note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         company_id = COALESCE(excluded.company_id, company_market_observations.company_id),
         entity_name = excluded.entity_name,
         period_end = excluded.period_end,
         value = excluded.value,
         reported_share_pct = excluded.reported_share_pct,
         is_estimate = excluded.is_estimate,
         estimate_basis = excluded.estimate_basis,
         exclude_from_peer_sum = excluded.exclude_from_peer_sum,
         source_name = excluded.source_name,
         source_url = excluded.source_url,
         published_date = excluded.published_date,
         methodology_note = excluded.methodology_note,
         updated_at = excluded.updated_at`
    ).bind(
      observationId,
      input.companyId ?? null,
      input.ticker ? input.ticker.trim().toUpperCase() : null,
      input.entityName.trim(),
      marketDefinitionId,
      input.periodLabel.trim(),
      input.periodEnd.trim(),
      input.companyValue ?? null,
      input.reportedSharePct ?? null,
      input.unit.trim(),
      input.measurementBasis,
      input.isEstimate ? 1 : 0,
      input.estimateBasis?.trim() || null,
      input.excludeFromPeerSum ? 1 : 0,
      input.sourceName.trim(),
      input.sourceUrl?.trim() || null,
      input.publishedDate?.trim() || null,
      input.methodologyNote?.trim() || null,
      nowIso
    ),
  ];

  if (typeof input.totalMarketValue === "number" && Number.isFinite(input.totalMarketValue) && input.totalMarketValue > 0) {
    const totalId = `mto_${marketDefinitionId}_${periodSlug}`;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO market_total_observations
          (id, market_definition_id, period_label, period_end, total_value, unit, measurement_basis, market_scope, is_estimate, estimate_basis, source_name, source_url, published_date, methodology_note, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           period_end = excluded.period_end,
           total_value = excluded.total_value,
           market_scope = excluded.market_scope,
           is_estimate = excluded.is_estimate,
           estimate_basis = excluded.estimate_basis,
           source_name = excluded.source_name,
           source_url = excluded.source_url,
           published_date = excluded.published_date,
           methodology_note = excluded.methodology_note,
           updated_at = excluded.updated_at`
      ).bind(
        totalId,
        marketDefinitionId,
        input.periodLabel.trim(),
        input.periodEnd.trim(),
        input.totalMarketValue,
        input.unit.trim(),
        input.measurementBasis,
        input.marketScope,
        input.isEstimate ? 1 : 0,
        input.estimateBasis?.trim() || null,
        input.sourceName.trim(),
        input.sourceUrl?.trim() || null,
        input.publishedDate?.trim() || null,
        input.methodologyNote?.trim() || null,
        nowIso
      )
    );
  }

  await env.DB.batch(stmts);
  return { marketDefinitionId, observationId };
}

export async function importMarketShareCsvText(csvText: string): Promise<{
  acceptedCount: number;
  rejectedCount: number;
  rejected: Array<{ rowNumber: number; reason: string }>;
}> {
  await ensureMarketShareSchema();
  const parsed = parseMarketShareCsv(csvText);

  const compRes = await env.DB.prepare(
    `SELECT id, UPPER(primary_ticker) AS primaryTicker FROM companies`
  ).all<{ id: string; primaryTicker: string }>();
  const tickerLookup = new Map<string, string>();
  for (const c of compRes.results ?? []) {
    tickerLookup.set(c.primaryTicker, c.id);
    if (c.primaryTicker.includes(":")) {
      const bare = c.primaryTicker.split(":").pop()!;
      if (!tickerLookup.has(bare)) tickerLookup.set(bare, c.id);
    }
  }

  let acceptedCount = 0;
  for (const r of parsed.rows) {
    const resolvedCompanyId = r.ticker ? (tickerLookup.get(r.ticker) ?? null) : null;
    await upsertMarketShareObservation({
      sectorCode: r.sectorCode,
      productCategory: r.productCategory,
      productName: r.productName,
      region: r.region,
      measurementBasis: r.measurementBasis,
      unit: r.unit,
      marketScope: r.marketScope,
      marketDefinitionText: r.marketDefinitionText,
      periodLabel: r.periodLabel,
      periodEnd: r.periodEnd,
      companyId: resolvedCompanyId,
      ticker: r.ticker,
      entityName: r.entityName,
      companyValue: r.companyValue,
      reportedSharePct: r.reportedSharePct,
      totalMarketValue: r.totalMarketValue,
      isEstimate: r.isEstimate,
      estimateBasis: r.estimateBasis,
      excludeFromPeerSum: r.excludeFromPeerSum,
      sourceName: r.sourceName,
      sourceUrl: r.sourceUrl,
      publishedDate: r.publishedDate,
      methodologyNote: r.methodologyNote,
    });
    acceptedCount++;
  }

  return {
    acceptedCount,
    rejectedCount: parsed.rejected.length,
    rejected: parsed.rejected.slice(0, 20),
  };
}
