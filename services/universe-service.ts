import { env } from "cloudflare:workers";
import { and, asc, desc, eq, isNotNull, isNull, like, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/database";
import {
  companies,
  companyClassifications,
  companyLatestSnapshots,
  companyProfiles,
  dataQualityLogs,
  driverDefinitions,
  gicsIndustries,
  gicsIndustryGroups,
  gicsSectors,
  gicsSubIndustries,
  gicsTaxonomyVersions,
  industryProfiles,
  researchSources,
  universeControlSnapshots,
} from "@/database/schema";
import type { CompanyQueryInput } from "@/validations/universe";

export async function getMarketOverview() {
  const db = getDb();

  const [
    controlRows,
    taxonomyRows,
    companyCounts,
    gicsCounts,
    representedCounts,
    qaCounts,
  ] = await Promise.all([
    db.select().from(universeControlSnapshots).limit(1),
    db.select().from(gicsTaxonomyVersions).where(eq(gicsTaxonomyVersions.isActive, 1)).limit(1),
    db
      .select({
        totalIssuers: sql<number>`count(*)`,
        provisionalCount: sql<number>`sum(case when ${companyLatestSnapshots.classificationStatus} = 'provisional' then 1 else 0 end)`,
        verifiedCount: sql<number>`sum(case when ${companyLatestSnapshots.classificationStatus} = 'verified' then 1 else 0 end)`,
        pendingCount: sql<number>`sum(case when ${companyLatestSnapshots.classificationStatus} = 'pending' then 1 else 0 end)`,
        highConfidenceCount: sql<number>`sum(case when ${companyLatestSnapshots.confidenceLevel} = 'high' then 1 else 0 end)`,
        mediumConfidenceCount: sql<number>`sum(case when ${companyLatestSnapshots.confidenceLevel} = 'medium' then 1 else 0 end)`,
        lowConfidenceCount: sql<number>`sum(case when ${companyLatestSnapshots.confidenceLevel} = 'low' then 1 else 0 end)`,
        officialGicsCount: sql<number>`sum(case when ${companyLatestSnapshots.isOfficialGics} = 1 then 1 else 0 end)`,
        withFinancialsCount: sql<number>`sum(case when ${companyLatestSnapshots.hasFinancials} = 1 then 1 else 0 end)`,
        avgCompletenessPct: sql<number>`round(avg(${companyLatestSnapshots.dataCompletenessPct}), 1)`,
      })
      .from(companyLatestSnapshots),
    env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM gics_sectors) AS sectors,
        (SELECT COUNT(*) FROM gics_industry_groups) AS industryGroups,
        (SELECT COUNT(*) FROM gics_industries) AS industries,
        (SELECT COUNT(*) FROM gics_sub_industries) AS subIndustries,
        (SELECT COUNT(*) FROM industry_profiles) AS industryProfiles`
    ).first<{
      sectors: number;
      industryGroups: number;
      industries: number;
      subIndustries: number;
      industryProfiles: number;
    }>(),
    env.DB.prepare(
      `SELECT
        COUNT(DISTINCT sector_code) AS representedSectors,
        COUNT(DISTINCT industry_group_code) AS representedIndustryGroups,
        COUNT(DISTINCT industry_code) AS representedIndustries,
        COUNT(DISTINCT sub_industry_code) AS representedSubIndustries
       FROM company_latest_snapshots
       WHERE sub_industry_code IS NOT NULL`
    ).first<{
      representedSectors: number;
      representedIndustryGroups: number;
      representedIndustries: number;
      representedSubIndustries: number;
    }>(),
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalQa,
        SUM(CASE WHEN priority = 'critical' AND status NOT IN ('complete', 'resolved') THEN 1 ELSE 0 END) AS openCriticalQa
       FROM data_quality_logs`
    ).first<{ totalQa: number; openCriticalQa: number }>(),
  ]);

  const stats = companyCounts[0];
  const control = controlRows[0] ?? null;
  const taxonomy = taxonomyRows[0] ?? null;

  return {
    taxonomy: taxonomy
      ? {
          versionCode: taxonomy.versionCode,
          label: taxonomy.label,
          effectiveDate: taxonomy.effectiveDate,
          methodologyDate: taxonomy.methodologyDate,
          notes: taxonomy.notes,
        }
      : null,
    control,
    metrics: {
      identifiedIssuers: Number(stats?.totalIssuers ?? 0),
      classifiedIssuers: Number(stats?.provisionalCount ?? 0) + Number(stats?.verifiedCount ?? 0),
      provisionalIssuers: Number(stats?.provisionalCount ?? 0),
      verifiedIssuers: Number(stats?.verifiedCount ?? 0),
      pendingIssuers: Number(stats?.pendingCount ?? 0),
      highConfidenceIssuers: Number(stats?.highConfidenceCount ?? 0),
      mediumConfidenceIssuers: Number(stats?.mediumConfidenceCount ?? 0),
      lowConfidenceIssuers: Number(stats?.lowConfidenceCount ?? 0),
      officialGicsIssuers: Number(stats?.officialGicsCount ?? 0),
      issuersWithFinancials: Number(stats?.withFinancialsCount ?? 0),
      avgCompletenessPct: Number(stats?.avgCompletenessPct ?? 0),
      totalSectors: Number(gicsCounts?.sectors ?? 0),
      totalIndustryGroups: Number(gicsCounts?.industryGroups ?? 0),
      totalIndustries: Number(gicsCounts?.industries ?? 0),
      totalSubIndustries: Number(gicsCounts?.subIndustries ?? 0),
      industryProfilesCount: Number(gicsCounts?.industryProfiles ?? 0),
      representedSectors: Number(representedCounts?.representedSectors ?? 0),
      representedIndustryGroups: Number(representedCounts?.representedIndustryGroups ?? 0),
      representedIndustries: Number(representedCounts?.representedIndustries ?? 0),
      representedSubIndustries: Number(representedCounts?.representedSubIndustries ?? 0),
      totalQaExceptions: Number(qaCounts?.totalQa ?? 0),
      openCriticalQa: Number(qaCounts?.openCriticalQa ?? 0),
    },
  };
}

export async function listSectorsWithStats() {
  const [{ results }, ratioSnapRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
        s.code,
        s.name,
        s.definition,
        s.idx_market_notes AS idxMarketNotes,
        (SELECT COUNT(*) FROM gics_industry_groups ig WHERE ig.sector_code = s.code) AS totalIndustryGroups,
        (SELECT COUNT(*) FROM gics_industries i WHERE i.sector_code = s.code) AS totalIndustries,
        (SELECT COUNT(*) FROM gics_sub_industries sub WHERE sub.sector_code = s.code) AS totalSubIndustries,
        COUNT(DISTINCT cls.company_id) AS issuerCount,
        COUNT(DISTINCT cls.industry_code) AS representedIndustries,
        COUNT(DISTINCT cls.sub_industry_code) AS representedSubIndustries,
        SUM(CASE WHEN cls.confidence_level = 'medium' THEN 1 ELSE 0 END) AS mediumConfidenceCount,
        SUM(CASE WHEN cls.confidence_level = 'low' THEN 1 ELSE 0 END) AS lowConfidenceCount,
        SUM(CASE WHEN cls.has_financials = 1 THEN 1 ELSE 0 END) AS withFinancialsCount,
        SUM(CASE WHEN cls.classification_status = 'verified' THEN 1 ELSE 0 END) AS verifiedCount,
        SUM(CASE WHEN cls.classification_status = 'pending' THEN 1 ELSE 0 END) AS pendingCount
       FROM gics_sectors s
       LEFT JOIN company_latest_snapshots cls ON cls.sector_code = s.code
       GROUP BY s.code, s.name, s.definition, s.idx_market_notes
       ORDER BY s.code ASC`
    ).all<{
      code: string;
      name: string;
      definition: string | null;
      idxMarketNotes: string | null;
      totalIndustryGroups: number;
      totalIndustries: number;
      totalSubIndustries: number;
      issuerCount: number;
      representedIndustries: number;
      representedSubIndustries: number;
      mediumConfidenceCount: number;
      lowConfidenceCount: number;
      withFinancialsCount: number;
      verifiedCount: number;
      pendingCount: number;
    }>(),
    env.DB.prepare(
      `SELECT sector_code AS sectorCode, pe_x AS peX, pb_x AS pbX, roe_pct AS roePct, rev_growth_pct AS revGrowthPct
       FROM company_latest_snapshots
       WHERE sector_code IS NOT NULL AND (pe_x IS NOT NULL OR pb_x IS NOT NULL OR roe_pct IS NOT NULL OR rev_growth_pct IS NOT NULL)`
    ).all<{
      sectorCode: string;
      peX: number | null;
      pbX: number | null;
      roePct: number | null;
      revGrowthPct: number | null;
    }>(),
  ]);

  const medianOf = (arr: number[]): number | null => {
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const raw = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    return Number(raw.toFixed(2));
  };

  const buckets = new Map<
    string,
    { pe: number[]; pb: number[]; roe: number[]; revGrowth: number[] }
  >();
  for (const r of ratioSnapRes.results ?? []) {
    let b = buckets.get(r.sectorCode);
    if (!b) {
      b = { pe: [], pb: [], roe: [], revGrowth: [] };
      buckets.set(r.sectorCode, b);
    }
    if (r.peX !== null && Number.isFinite(r.peX) && r.peX > 0) b.pe.push(r.peX);
    if (r.pbX !== null && Number.isFinite(r.pbX) && r.pbX > 0) b.pb.push(r.pbX);
    if (r.roePct !== null && Number.isFinite(r.roePct)) b.roe.push(r.roePct);
    if (r.revGrowthPct !== null && Number.isFinite(r.revGrowthPct)) b.revGrowth.push(r.revGrowthPct);
  }

  return (results ?? []).map((sec) => {
    const b = buckets.get(sec.code);
    return {
      ...sec,
      medianPe: b ? medianOf(b.pe) : null,
      medianPb: b ? medianOf(b.pb) : null,
      medianRoe: b ? medianOf(b.roe) : null,
      medianRevGrowth: b ? medianOf(b.revGrowth) : null,
      peValidCount: b?.pe.length ?? 0,
      pbValidCount: b?.pb.length ?? 0,
      roeValidCount: b?.roe.length ?? 0,
    };
  });
}

export async function getVisualAssetCoverage() {
  const row = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM companies WHERE COALESCE(is_active, 1) = 1) AS totalCompanies,
      (SELECT COUNT(*) FROM companies WHERE COALESCE(is_active, 1) = 1 AND logo_url IS NOT NULL AND TRIM(logo_url) != '') AS companiesWithLogo,
      (SELECT COUNT(*) FROM gics_sectors) AS totalSectors,
      (SELECT COUNT(*) FROM sector_cover_photos) AS sectorsWithCover,
      (SELECT COUNT(*) FROM gics_industries) AS totalIndustries,
      (SELECT COUNT(*) FROM industry_cover_photos) AS industriesWithCover`
  )
    .first<{
      totalCompanies: number;
      companiesWithLogo: number;
      totalSectors: number;
      sectorsWithCover: number;
      totalIndustries: number;
      industriesWithCover: number;
    }>()
    .catch(() => null);

  return {
    totalCompanies: Number(row?.totalCompanies ?? 0),
    companiesWithLogo: Number(row?.companiesWithLogo ?? 0),
    totalSectors: Number(row?.totalSectors ?? 11),
    sectorsWithCover: Number(row?.sectorsWithCover ?? 0),
    totalIndustries: Number(row?.totalIndustries ?? 74),
    industriesWithCover: Number(row?.industriesWithCover ?? 0),
  };
}

export async function getGicsExplorerTree() {
  const db = getDb();
  const [sectors, industryGroups, industries, subIndustries, snapshots] = await Promise.all([
    db.select().from(gicsSectors).orderBy(asc(gicsSectors.code)),
    db.select().from(gicsIndustryGroups).orderBy(asc(gicsIndustryGroups.code)),
    db.select().from(gicsIndustries).orderBy(asc(gicsIndustries.code)),
    db.select().from(gicsSubIndustries).orderBy(asc(gicsSubIndustries.code)),
    db
      .select({
        ticker: companyLatestSnapshots.primaryTicker,
        name: companyLatestSnapshots.officialName,
        subIndustryCode: companyLatestSnapshots.subIndustryCode,
        status: companyLatestSnapshots.classificationStatus,
        confidence: companyLatestSnapshots.confidenceLevel,
      })
      .from(companyLatestSnapshots)
      .orderBy(asc(companyLatestSnapshots.primaryTicker)),
  ]);

  const companiesBySub = new Map<string, typeof snapshots>();
  for (const c of snapshots) {
    if (!c.subIndustryCode) continue;
    const list = companiesBySub.get(c.subIndustryCode) ?? [];
    list.push(c);
    companiesBySub.set(c.subIndustryCode, list);
  }

  type SubNode = (typeof subIndustries)[number] & {
    companies: typeof snapshots;
    issuerCount: number;
  };
  type IndNode = (typeof industries)[number] & {
    subIndustries: SubNode[];
    issuerCount: number;
  };
  type IgNode = (typeof industryGroups)[number] & {
    industries: IndNode[];
    issuerCount: number;
  };

  const subsByInd = new Map<string, SubNode[]>();
  for (const sub of subIndustries) {
    const comps = companiesBySub.get(sub.code) ?? [];
    const list = subsByInd.get(sub.industryCode) ?? [];
    list.push({ ...sub, companies: comps, issuerCount: comps.length });
    subsByInd.set(sub.industryCode, list);
  }

  const indsByIg = new Map<string, IndNode[]>();
  for (const ind of industries) {
    const subs = subsByInd.get(ind.code) ?? [];
    const issuerCount = subs.reduce((acc, s) => acc + s.issuerCount, 0);
    const list = indsByIg.get(ind.industryGroupCode) ?? [];
    list.push({ ...ind, subIndustries: subs, issuerCount });
    indsByIg.set(ind.industryGroupCode, list);
  }

  const igsBySec = new Map<string, IgNode[]>();
  for (const ig of industryGroups) {
    const inds = indsByIg.get(ig.code) ?? [];
    const issuerCount = inds.reduce((acc, i) => acc + i.issuerCount, 0);
    const list = igsBySec.get(ig.sectorCode) ?? [];
    list.push({ ...ig, industries: inds, issuerCount });
    igsBySec.set(ig.sectorCode, list);
  }

  return sectors.map((sec) => {
    const igs = igsBySec.get(sec.code) ?? [];
    const issuerCount = igs.reduce((acc, ig) => acc + ig.issuerCount, 0);
    return {
      ...sec,
      issuerCount,
      industryGroups: igs,
    };
  });
}

export async function listCompanies(input: CompanyQueryInput) {
  const db = getDb();
  const conditions: SQL[] = [];

  if (input.q) {
    const pattern = `%${input.q}%`;
    const cond = or(
      like(companyLatestSnapshots.primaryTicker, pattern),
      like(companyLatestSnapshots.officialName, pattern),
      like(companyLatestSnapshots.subIndustryName, pattern),
      like(companyLatestSnapshots.sectorName, pattern)
    );
    if (cond) conditions.push(cond);
  }
  if (input.exchange) {
    conditions.push(
      sql`(${companyLatestSnapshots.exchangeCode} = ${input.exchange} OR EXISTS (SELECT 1 FROM company_listings cl WHERE cl.company_id = ${companyLatestSnapshots.companyId} AND cl.exchange_code = ${input.exchange}))`
    );
  }
  if (input.sector) conditions.push(eq(companyLatestSnapshots.sectorCode, input.sector));
  if (input.industryGroup) conditions.push(eq(companyLatestSnapshots.industryGroupCode, input.industryGroup));
  if (input.industry) conditions.push(eq(companyLatestSnapshots.industryCode, input.industry));
  if (input.subIndustry) conditions.push(eq(companyLatestSnapshots.subIndustryCode, input.subIndustry));
  if (input.board) conditions.push(eq(companyLatestSnapshots.listingBoard, input.board));
  if (input.mappedOnly === "true") conditions.push(isNotNull(companyLatestSnapshots.subIndustryCode));
  if (input.mappedOnly === "false") conditions.push(isNull(companyLatestSnapshots.subIndustryCode));
  if (input.status) conditions.push(eq(companyLatestSnapshots.classificationStatus, input.status));
  if (input.confidence) conditions.push(eq(companyLatestSnapshots.confidenceLevel, input.confidence));
  if (input.specialCase) {
    conditions.push(eq(companyLatestSnapshots.specialCaseFlag, input.specialCase === "true" ? 1 : 0));
  }
  if (input.hasFinancials) {
    conditions.push(eq(companyLatestSnapshots.hasFinancials, input.hasFinancials === "true" ? 1 : 0));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const sortColMap = {
    ticker: companyLatestSnapshots.primaryTicker,
    name: companyLatestSnapshots.officialName,
    sector: companyLatestSnapshots.sectorCode,
    status: companyLatestSnapshots.classificationStatus,
    confidence: companyLatestSnapshots.confidenceLevel,
    completeness: companyLatestSnapshots.dataCompletenessPct,
  } as const;
  const sortCol = sortColMap[input.sort];
  const orderExpr = input.order === "desc" ? desc(sortCol) : asc(sortCol);
  const offset = (input.page - 1) * input.limit;

  const [rows, totalRows, coverageRes] = await Promise.all([
    db
      .select()
      .from(companyLatestSnapshots)
      .where(whereClause)
      .orderBy(
        ...(input.sort === "completeness"
          ? [desc(companyLatestSnapshots.hasFinancials), orderExpr]
          : [orderExpr]),
        asc(companyLatestSnapshots.primaryTicker)
      )
      .limit(input.limit)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)` })
      .from(companyLatestSnapshots)
      .where(whereClause),
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalUniverse,
        SUM(CASE WHEN sub_industry_code IS NOT NULL THEN 1 ELSE 0 END) AS mappedCount,
        SUM(CASE WHEN has_financials = 1 THEN 1 ELSE 0 END) AS withFinancialsCount,
        SUM(CASE WHEN listing_board = 'Main' THEN 1 ELSE 0 END) AS mainBoardCount,
        SUM(CASE WHEN classification_status = 'pending' THEN 1 ELSE 0 END) AS pendingCount
       FROM company_latest_snapshots`
    ).first<{
      totalUniverse: number;
      mappedCount: number;
      withFinancialsCount: number;
      mainBoardCount: number;
      pendingCount: number;
    }>(),
  ]);

  const total = Number(totalRows[0]?.total ?? 0);
  const totalUniverse = Number(coverageRes?.totalUniverse ?? total);
  const withFinancialsCount = Number(coverageRes?.withFinancialsCount ?? 0);
  return {
    data: rows,
    meta: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / input.limit)),
      coverageStatus: `${withFinancialsCount} BER-LK · ${totalUniverse} UNIVERSE`,
      asOfDate: new Date().toISOString().slice(0, 10),
      coverage: {
        totalUniverse,
        mappedCount: Number(coverageRes?.mappedCount ?? 0),
        withFinancialsCount,
        mainBoardCount: Number(coverageRes?.mainBoardCount ?? 0),
        pendingCount: Number(coverageRes?.pendingCount ?? 0),
      },
    },
  };
}

export async function getCompanyDetail(tickerRaw: string) {
  let decoded = tickerRaw;
  try {
    decoded = decodeURIComponent(tickerRaw);
  } catch {
    // Keep raw if malformed encoding
  }
  const ticker = decoded.trim().toUpperCase();
  const db = getDb();

  let [companyRow] = await db
    .select()
    .from(companies)
    .where(eq(companies.primaryTicker, ticker))
    .limit(1);

  if (!companyRow) {
    // Fallback lookup by canonical_symbol or company_listings bare ticker (e.g. /companies/AAPL or /companies/RELIANCE)
    const fallbackMatch = await env.DB.prepare(
      `SELECT c.id AS companyId
       FROM companies c
       WHERE UPPER(c.canonical_symbol) = ?
          OR c.id IN (
            SELECT l.company_id FROM company_listings l
            WHERE UPPER(l.ticker) = ?
            ORDER BY l.is_primary_listing DESC
            LIMIT 1
          )
       LIMIT 1`
    )
      .bind(ticker, ticker)
      .first<{ companyId: string }>()
      .catch(() => null);

    if (fallbackMatch?.companyId) {
      const [found] = await db
        .select()
        .from(companies)
        .where(eq(companies.id, fallbackMatch.companyId))
        .limit(1);
      companyRow = found;
    }
  }

  if (!companyRow) return null;

  const [profileRows, snapshotRows, classificationRows] = await Promise.all([
    db.select().from(companyProfiles).where(eq(companyProfiles.companyId, companyRow.id)).limit(1),
    db
      .select()
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.companyId, companyRow.id))
      .limit(1),
    db
      .select()
      .from(companyClassifications)
      .where(eq(companyClassifications.companyId, companyRow.id))
      .orderBy(desc(companyClassifications.effectiveFrom)),
  ]);

  const snapshot = snapshotRows[0] ?? null;
  const activeClassification =
    classificationRows.find(
      (c) => c.isPrimary === 1 && !c.effectiveTo && c.classificationStatus !== "historical"
    ) ?? classificationRows[0] ?? null;

  const [industryProfileRows, peerRows] = await Promise.all([
    snapshot?.subIndustryCode
      ? db
          .select()
          .from(industryProfiles)
          .where(eq(industryProfiles.subIndustryCode, snapshot.subIndustryCode))
          .limit(1)
      : Promise.resolve([]),
    snapshot?.subIndustryCode
      ? db
          .select()
          .from(companyLatestSnapshots)
          .where(eq(companyLatestSnapshots.subIndustryCode, snapshot.subIndustryCode))
          .orderBy(asc(companyLatestSnapshots.primaryTicker))
      : Promise.resolve([]),
  ]);

  return {
    company: companyRow,
    profile: profileRows[0] ?? null,
    snapshot,
    classification: activeClassification,
    classificationHistory: classificationRows,
    industryProfile: industryProfileRows[0] ?? null,
    peers: peerRows.filter((p) => p.primaryTicker !== companyRow.primaryTicker),
  };
}

export async function getSectorDetail(sectorCode: string) {
  const db = getDb();
  const [sector] = await db.select().from(gicsSectors).where(eq(gicsSectors.code, sectorCode)).limit(1);
  if (!sector) return null;

  const [industryGroups, industries, subIndustries, issuers, profiles] = await Promise.all([
    db.select().from(gicsIndustryGroups).where(eq(gicsIndustryGroups.sectorCode, sectorCode)).orderBy(asc(gicsIndustryGroups.code)),
    db.select().from(gicsIndustries).where(eq(gicsIndustries.sectorCode, sectorCode)).orderBy(asc(gicsIndustries.code)),
    db.select().from(gicsSubIndustries).where(eq(gicsSubIndustries.sectorCode, sectorCode)).orderBy(asc(gicsSubIndustries.code)),
    db
      .select()
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.sectorCode, sectorCode))
      .orderBy(asc(companyLatestSnapshots.primaryTicker)),
    env.DB.prepare(
      `SELECT ip.*, sub.name AS subIndustryName
       FROM industry_profiles ip
       JOIN gics_sub_industries sub ON sub.code = ip.sub_industry_code
       WHERE sub.sector_code = ?
       ORDER BY ip.sub_industry_code ASC`
    )
      .bind(sectorCode)
      .all(),
  ]);

  return {
    sector,
    industryGroups,
    industries,
    subIndustries,
    issuers,
    profiles: profiles.results ?? [],
  };
}

export async function listSubIndustries(filters: {
  sector?: string;
  representedOnly?: boolean;
  q?: string;
}) {
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (filters.sector) {
    clauses.push("sub.sector_code = ?");
    binds.push(filters.sector);
  }
  if (filters.q) {
    clauses.push("(sub.name LIKE ? OR ind.name LIKE ? OR sub.code LIKE ?)");
    const pat = `%${filters.q}%`;
    binds.push(pat, pat, pat);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const havingSql = filters.representedOnly ? "HAVING COUNT(cls.company_id) > 0" : "";

  const stmt = env.DB.prepare(
    `SELECT
      sub.code,
      sub.name,
      sub.sector_code AS sectorCode,
      sec.name AS sectorName,
      sub.industry_group_code AS industryGroupCode,
      ig.name AS industryGroupName,
      sub.industry_code AS industryCode,
      ind.name AS industryName,
      sub.accounting_archetype AS accountingArchetype,
      CASE WHEN ip.id IS NOT NULL THEN 1 ELSE 0 END AS hasProfile,
      ip.indonesian_principal_activities AS indonesianActivities,
      COUNT(cls.company_id) AS issuerCount
     FROM gics_sub_industries sub
     JOIN gics_industries ind ON ind.code = sub.industry_code
     JOIN gics_industry_groups ig ON ig.code = sub.industry_group_code
     JOIN gics_sectors sec ON sec.code = sub.sector_code
     LEFT JOIN industry_profiles ip ON ip.sub_industry_code = sub.code
     LEFT JOIN company_latest_snapshots cls ON cls.sub_industry_code = sub.code
     ${whereSql}
     GROUP BY sub.code
     ${havingSql}
     ORDER BY issuerCount DESC, sub.code ASC`
  );

  const { results } = binds.length > 0 ? await stmt.bind(...binds).all() : await stmt.all();
  return (results ?? []) as Array<{
    code: string;
    name: string;
    sectorCode: string;
    sectorName: string;
    industryGroupCode: string;
    industryGroupName: string;
    industryCode: string;
    industryName: string;
    accountingArchetype: string;
    hasProfile: number;
    indonesianActivities: string | null;
    issuerCount: number;
  }>;
}

export async function getIndustryDetail(code: string) {
  const db = getDb();
  if (code.length === 8) {
    const [sub] = await db.select().from(gicsSubIndustries).where(eq(gicsSubIndustries.code, code)).limit(1);
    if (!sub) return null;
    const [sectorRows, igRows, indRows, profileRows, issuers] = await Promise.all([
      db.select().from(gicsSectors).where(eq(gicsSectors.code, sub.sectorCode)).limit(1),
      db.select().from(gicsIndustryGroups).where(eq(gicsIndustryGroups.code, sub.industryGroupCode)).limit(1),
      db.select().from(gicsIndustries).where(eq(gicsIndustries.code, sub.industryCode)).limit(1),
      db.select().from(industryProfiles).where(eq(industryProfiles.subIndustryCode, code)).limit(1),
      db
        .select()
        .from(companyLatestSnapshots)
        .where(eq(companyLatestSnapshots.subIndustryCode, code))
        .orderBy(asc(companyLatestSnapshots.primaryTicker)),
    ]);
    return {
      level: "sub_industry" as const,
      node: sub,
      sector: sectorRows[0] ?? null,
      industryGroup: igRows[0] ?? null,
      industry: indRows[0] ?? null,
      profile: profileRows[0] ?? null,
      issuers,
    };
  }

  if (code.length === 6) {
    const [ind] = await db.select().from(gicsIndustries).where(eq(gicsIndustries.code, code)).limit(1);
    if (!ind) return null;
    const [sectorRows, igRows, subIndustries, issuers] = await Promise.all([
      db.select().from(gicsSectors).where(eq(gicsSectors.code, ind.sectorCode)).limit(1),
      db.select().from(gicsIndustryGroups).where(eq(gicsIndustryGroups.code, ind.industryGroupCode)).limit(1),
      db.select().from(gicsSubIndustries).where(eq(gicsSubIndustries.industryCode, code)).orderBy(asc(gicsSubIndustries.code)),
      db
        .select()
        .from(companyLatestSnapshots)
        .where(eq(companyLatestSnapshots.industryCode, code))
        .orderBy(asc(companyLatestSnapshots.primaryTicker)),
    ]);
    return {
      level: "industry" as const,
      node: ind,
      sector: sectorRows[0] ?? null,
      industryGroup: igRows[0] ?? null,
      industry: ind,
      subIndustries,
      profile: null,
      issuers,
    };
  }

  return null;
}

export async function globalSearch(q: string, limit = 8) {
  const db = getDb();
  const pattern = `%${q}%`;

  const [matchedCompanies, matchedSectors, matchedIndustries, matchedSubIndustries, matchedDrivers] =
    await Promise.all([
      db
        .select({
          ticker: companyLatestSnapshots.primaryTicker,
          name: companyLatestSnapshots.officialName,
          sectorCode: companyLatestSnapshots.sectorCode,
          sectorName: companyLatestSnapshots.sectorName,
          subIndustryName: companyLatestSnapshots.subIndustryName,
          status: companyLatestSnapshots.classificationStatus,
        })
        .from(companyLatestSnapshots)
        .where(
          or(
            like(companyLatestSnapshots.primaryTicker, pattern),
            like(companyLatestSnapshots.officialName, pattern)
          )
        )
        .orderBy(asc(companyLatestSnapshots.primaryTicker))
        .limit(limit),
      db
        .select({ code: gicsSectors.code, name: gicsSectors.name })
        .from(gicsSectors)
        .where(or(like(gicsSectors.code, pattern), like(gicsSectors.name, pattern)))
        .limit(4),
      db
        .select({ code: gicsIndustries.code, name: gicsIndustries.name, sectorCode: gicsIndustries.sectorCode })
        .from(gicsIndustries)
        .where(or(like(gicsIndustries.code, pattern), like(gicsIndustries.name, pattern)))
        .limit(4),
      db
        .select({
          code: gicsSubIndustries.code,
          name: gicsSubIndustries.name,
          sectorCode: gicsSubIndustries.sectorCode,
        })
        .from(gicsSubIndustries)
        .where(or(like(gicsSubIndustries.code, pattern), like(gicsSubIndustries.name, pattern)))
        .limit(5),
      db
        .select({
          code: driverDefinitions.driverCode,
          name: driverDefinitions.driverName,
          layer: driverDefinitions.layer,
          category: driverDefinitions.category,
        })
        .from(driverDefinitions)
        .where(
          or(
            like(driverDefinitions.driverCode, pattern),
            like(driverDefinitions.driverName, pattern),
            like(driverDefinitions.category, pattern)
          )
        )
        .orderBy(asc(driverDefinitions.layer), asc(driverDefinitions.driverCode))
        .limit(6),
    ]);

  return {
    query: q,
    companies: matchedCompanies,
    sectors: matchedSectors,
    industries: matchedIndustries,
    subIndustries: matchedSubIndustries,
    drivers: matchedDrivers,
  };
}

export async function getDataQualityDashboard() {
  const db = getDb();
  const [overview, qaLogs, sources, pendingCompanies] = await Promise.all([
    getMarketOverview(),
    db.select().from(dataQualityLogs).orderBy(asc(dataQualityLogs.qaCode)),
    db.select().from(researchSources).orderBy(asc(researchSources.sourceId)),
    db
      .select()
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.classificationStatus, "pending"))
      .orderBy(asc(companyLatestSnapshots.primaryTicker)),
  ]);

  return {
    overview,
    qaLogs,
    sources,
    pendingCompanies,
  };
}
