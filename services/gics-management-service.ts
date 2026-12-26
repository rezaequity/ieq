import { env } from "cloudflare:workers";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/database";
import {
  companies,
  companyClassifications,
  companyLatestSnapshots,
  gicsIndustries,
  gicsIndustryGroups,
  gicsSectors,
  gicsSubIndustries,
  gicsUpdateRuns,
  platformSettings,
} from "@/database/schema";
import {
  buildStorageKeys,
  isValidMultiExchangeTicker,
  normalizeIsin,
  resolveExchangeConfig,
} from "@/lib/exchange-registry";
import {
  normalizeGicsMatrix,
  parseCsvMatrix,
} from "@/lib/gics-import-parser";
import {
  evaluateGicsBatchReview,
  type GicsBatchReviewDecision,
  type GicsConfidenceLevel,
} from "@/lib/gics-batch-review";
import {
  detectLogoMagicType,
  extensionForLogoMime,
  extractRasterDimensions,
  MAX_LOGO_BYTES,
  optimizeAndSanitizeSvg,
  type AllowedLogoMimeType,
} from "@/lib/logo-optimizer";
import { writeAuditLog } from "@/services/admin-service";

const GICS_SYNC_SETTING_KEY = "gics_sync_config";
const ACTIVE_GICS_VERSION = "GICS_2026_04";

export type GicsSyncSchedule = "manual" | "daily" | "weekly" | "monthly";

export interface GicsSyncConfig {
  schedule: GicsSyncSchedule;
  enabled: boolean;
  sourceName: string;
  sourceUrl: string;
  lastRunAt: string | null;
  lastRunStatus: "never" | "succeeded" | "partial" | "failed" | "skipped";
  nextRunAt: string | null;
}

export interface GicsTaxonomyLookup {
  sectors: Array<{ code: string; name: string }>;
  industryGroups: Array<{ code: string; sectorCode: string; name: string }>;
  industries: Array<{ code: string; industryGroupCode: string; sectorCode: string; name: string }>;
  subIndustries: Array<{
    code: string;
    industryCode: string;
    industryGroupCode: string;
    sectorCode: string;
    name: string;
    accountingArchetype: string;
  }>;
}

export interface GicsCompanyRecord {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  exchangeCode: string;
  countryName: string;
  sectorCode: string | null;
  sectorName: string | null;
  industryGroupCode: string | null;
  industryGroupName: string | null;
  industryCode: string | null;
  industryName: string | null;
  subIndustryCode: string | null;
  subIndustryName: string | null;
  classificationStatus: string;
  confidenceLevel: string;
  listingBoard: string | null;
  officialWebsite: string | null;
  logoUrl: string | null;
  logoMimeType: string | null;
  logoOriginalBytes: number | null;
  logoCompressedBytes: number | null;
  logoWidth: number | null;
  logoHeight: number | null;
  dataSourceLabel: string | null;
  isActive: boolean;
  updatedAt: string | null;
}

export interface GicsManagementSummary {
  totalCompanies: number;
  activeCompanies: number;
  inactiveCompanies: number;
  totalSectors: number;
  totalIndustries: number;
  totalSubIndustries: number;
  classifiedCompanies: number;
  verifiedCompanies: number;
  provisionalCompanies: number;
  pendingCompanies: number;
  withLogoCount: number;
  missingLogoCount: number;
  visualAssets: {
    sectorsWithCover: number;
    totalSectors: number;
    industriesWithCover: number;
    totalIndustries: number;
  };
  lastUpdatedAt: string | null;
  syncConfig: GicsSyncConfig;
  countries: string[];
  exchanges: string[];
}

export interface GicsCompanyListQuery {
  q?: string;
  sector?: string;
  industry?: string;
  country?: string;
  exchange?: string;
  status?: "all" | "active" | "inactive";
  classificationStatus?: "all" | "verified" | "provisional" | "pending";
  logo?: "all" | "missing" | "present";
  sort?: "ticker" | "name" | "sector" | "industry" | "updatedAt" | "status";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface GicsCompanyUpsertInput {
  primaryTicker: string;
  officialName: string;
  exchangeCode: string;
  countryName: string;
  subIndustryCode: string | null;
  officialWebsite: string | null;
  listingBoard: string | null;
  dataSourceLabel: string | null;
  isActive: boolean;
  rationale?: string | null;
}

export interface GicsBulkImportInputRow {
  rowNumber: number;
  ticker: string;
  officialName: string;
  exchangeCode: string;
  countryName: string;
  isin?: string | null;
  indexCode?: string | null;
  localIndustryName?: string | null;
  subIndustryCode?: string | null;
  officialWebsite?: string | null;
  listingBoard?: string | null;
  dataSourceLabel?: string | null;
  isActive: boolean;
}

export interface GicsBulkPreviewRow {
  rowNumber: number;
  ticker: string;
  officialName: string;
  exchangeCode: string;
  countryName: string;
  isin: string | null;
  indexCode: string | null;
  subIndustryCode: string | null;
  sectorLabel: string | null;
  industryLabel: string | null;
  action: "create" | "update" | "error" | "duplicate_in_file";
  changes: string[];
  errors: string[];
}

const DEFAULT_SYNC_CONFIG: GicsSyncConfig = {
  schedule: "manual",
  enabled: false,
  sourceName: "IDX Official Registry + MSCI GICS Methodology Apr-2026 (Manual / Internal Sync)",
  sourceUrl: "",
  lastRunAt: null,
  lastRunStatus: "never",
  nextRunAt: null,
};

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function normalizeListingBoard(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const v = raw.trim().toLowerCase();
  if (v === "main" || v === "utama" || v === "papan utama") return "Main";
  if (v === "development" || v === "pengembangan" || v === "papan pengembangan") return "Development";
  if (v === "acceleration" || v === "akselerasi" || v === "papan akselerasi") return "Acceleration";
  if (v === "new economy" || v === "ekonomi baru" || v === "papan ekonomi baru") return "New Economy";
  if (v === "watchlist" || v.includes("pemantauan khusus") || v === "fca") return "Watchlist";
  return "Other";
}

export function computeNextRunAt(
  schedule: GicsSyncSchedule,
  enabled: boolean,
  fromIso: string
): string | null {
  if (!enabled || schedule === "manual") return null;
  const base = new Date(fromIso);
  if (Number.isNaN(base.getTime())) return null;
  if (schedule === "daily") base.setUTCDate(base.getUTCDate() + 1);
  else if (schedule === "weekly") base.setUTCDate(base.getUTCDate() + 7);
  else if (schedule === "monthly") base.setUTCDate(base.getUTCDate() + 30);
  return base.toISOString();
}

export async function getGicsTaxonomyLookup(): Promise<GicsTaxonomyLookup> {
  const db = getDb();
  const [sectors, industryGroups, industries, subIndustries] = await Promise.all([
    db
      .select({ code: gicsSectors.code, name: gicsSectors.name })
      .from(gicsSectors)
      .orderBy(asc(gicsSectors.code)),
    db
      .select({
        code: gicsIndustryGroups.code,
        sectorCode: gicsIndustryGroups.sectorCode,
        name: gicsIndustryGroups.name,
      })
      .from(gicsIndustryGroups)
      .orderBy(asc(gicsIndustryGroups.code)),
    db
      .select({
        code: gicsIndustries.code,
        industryGroupCode: gicsIndustries.industryGroupCode,
        sectorCode: gicsIndustries.sectorCode,
        name: gicsIndustries.name,
      })
      .from(gicsIndustries)
      .orderBy(asc(gicsIndustries.code)),
    db
      .select({
        code: gicsSubIndustries.code,
        industryCode: gicsSubIndustries.industryCode,
        industryGroupCode: gicsSubIndustries.industryGroupCode,
        sectorCode: gicsSubIndustries.sectorCode,
        name: gicsSubIndustries.name,
        accountingArchetype: gicsSubIndustries.accountingArchetype,
      })
      .from(gicsSubIndustries)
      .orderBy(asc(gicsSubIndustries.code)),
  ]);

  return { sectors, industryGroups, industries, subIndustries };
}

export async function getGicsSyncConfig(): Promise<GicsSyncConfig> {
  try {
    const db = getDb();
    const [row] = await db
      .select({ valueJson: platformSettings.valueJson })
      .from(platformSettings)
      .where(eq(platformSettings.key, GICS_SYNC_SETTING_KEY))
      .limit(1);

    if (!row?.valueJson) return { ...DEFAULT_SYNC_CONFIG };
    const parsed = JSON.parse(row.valueJson) as Partial<GicsSyncConfig>;
    return {
      schedule:
        parsed.schedule && ["manual", "daily", "weekly", "monthly"].includes(parsed.schedule)
          ? parsed.schedule
          : "manual",
      enabled: Boolean(parsed.enabled),
      sourceName: parsed.sourceName || DEFAULT_SYNC_CONFIG.sourceName,
      sourceUrl: parsed.sourceUrl || "",
      lastRunAt: parsed.lastRunAt ?? null,
      lastRunStatus: parsed.lastRunStatus ?? "never",
      nextRunAt: parsed.nextRunAt ?? null,
    };
  } catch {
    return { ...DEFAULT_SYNC_CONFIG };
  }
}

export async function saveGicsSyncConfig(
  input: {
    schedule: GicsSyncSchedule;
    enabled: boolean;
    sourceName: string;
    sourceUrl: string;
  },
  actorUserId: string,
  ipAddress?: string | null
): Promise<GicsSyncConfig> {
  const prev = await getGicsSyncConfig();
  const now = new Date().toISOString();
  const effectiveEnabled = input.schedule === "manual" ? false : input.enabled;
  const next: GicsSyncConfig = {
    schedule: input.schedule,
    enabled: effectiveEnabled,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl.trim(),
    lastRunAt: prev.lastRunAt,
    lastRunStatus: prev.lastRunStatus,
    nextRunAt: computeNextRunAt(input.schedule, effectiveEnabled, now),
  };

  await env.DB.prepare(
    `INSERT INTO platform_settings (key, value_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`
  )
    .bind(GICS_SYNC_SETTING_KEY, JSON.stringify(next), actorUserId, now)
    .run();

  await writeAuditLog({
    actorUserId,
    action: "GICS_SYNC_CONFIG_UPDATED",
    entityType: "platform_settings",
    entityId: GICS_SYNC_SETTING_KEY,
    before: prev,
    after: next,
    ipAddress,
  });

  return next;
}

export async function listGicsUpdateRuns(limit = 25) {
  const db = getDb();
  return db
    .select()
    .from(gicsUpdateRuns)
    .orderBy(desc(gicsUpdateRuns.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
}

async function recordGicsUpdateRun(params: {
  runMode: "manual_crud" | "bulk_import" | "update_now" | "scheduled_sync" | "logo_update";
  sourceName: string;
  status: "succeeded" | "partial" | "failed" | "skipped";
  recordsScanned: number;
  recordsInserted: number;
  recordsUpdated: number;
  recordsDeleted: number;
  recordsFailed: number;
  errorMessage?: string | null;
  details?: unknown;
  actorUserId: string | null;
}) {
  const db = getDb();
  const id = newId("grun");
  const now = new Date().toISOString();
  await db.insert(gicsUpdateRuns).values({
    id,
    runMode: params.runMode,
    sourceName: params.sourceName,
    status: params.status,
    recordsScanned: params.recordsScanned,
    recordsInserted: params.recordsInserted,
    recordsUpdated: params.recordsUpdated,
    recordsDeleted: params.recordsDeleted,
    recordsFailed: params.recordsFailed,
    errorMessage: params.errorMessage ?? null,
    detailsJson: params.details !== undefined ? JSON.stringify(params.details) : null,
    actorUserId: params.actorUserId,
    createdAt: now,
  });
  return { id, createdAt: now };
}

export async function getGicsManagementSummary(): Promise<GicsManagementSummary> {
  const [countsRow, taxRow, assetRow, countriesRes, exchangesRes, syncConfig] = await Promise.all([
    env.DB.prepare(
      `SELECT
         COUNT(*) AS totalCompanies,
         SUM(CASE WHEN c.is_active = 1 THEN 1 ELSE 0 END) AS activeCompanies,
         SUM(CASE WHEN c.is_active = 0 THEN 1 ELSE 0 END) AS inactiveCompanies,
         SUM(CASE WHEN s.sub_industry_code IS NOT NULL THEN 1 ELSE 0 END) AS classifiedCompanies,
         SUM(CASE WHEN LOWER(COALESCE(s.classification_status, '')) = 'verified' THEN 1 ELSE 0 END) AS verifiedCompanies,
         SUM(CASE WHEN LOWER(COALESCE(s.classification_status, '')) = 'provisional' THEN 1 ELSE 0 END) AS provisionalCompanies,
         SUM(CASE WHEN s.sub_industry_code IS NULL OR LOWER(COALESCE(s.classification_status, 'pending')) = 'pending' THEN 1 ELSE 0 END) AS pendingCompanies,
         SUM(CASE WHEN c.logo_url IS NOT NULL AND TRIM(c.logo_url) != '' THEN 1 ELSE 0 END) AS withLogoCount,
         SUM(CASE WHEN c.logo_url IS NULL OR TRIM(c.logo_url) = '' THEN 1 ELSE 0 END) AS missingLogoCount,
         MAX(COALESCE(c.updated_at, s.updated_at, s.refreshed_at)) AS lastUpdatedAt
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id`
    ).first<{
      totalCompanies: number;
      activeCompanies: number;
      inactiveCompanies: number;
      classifiedCompanies: number;
      verifiedCompanies: number;
      provisionalCompanies: number;
      pendingCompanies: number;
      withLogoCount: number;
      missingLogoCount: number;
      lastUpdatedAt: string | null;
    }>(),
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM gics_sectors) AS totalSectors,
         (SELECT COUNT(*) FROM gics_industries) AS totalIndustries,
         (SELECT COUNT(*) FROM gics_sub_industries) AS totalSubIndustries`
    ).first<{
      totalSectors: number;
      totalIndustries: number;
      totalSubIndustries: number;
    }>(),
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM sector_cover_photos) AS sectorsWithCover,
         (SELECT COUNT(*) FROM industry_cover_photos) AS industriesWithCover`
    )
      .first<{ sectorsWithCover: number; industriesWithCover: number }>()
      .catch(() => ({ sectorsWithCover: 0, industriesWithCover: 0 })),
    env.DB.prepare(
      `SELECT DISTINCT country_name AS countryName FROM companies WHERE country_name IS NOT NULL ORDER BY country_name ASC`
    ).all<{ countryName: string }>(),
    env.DB.prepare(
      `SELECT DISTINCT exchange_code AS exchangeCode FROM (
         SELECT exchange_code FROM companies WHERE exchange_code IS NOT NULL
         UNION
         SELECT exchange_code FROM company_listings WHERE exchange_code IS NOT NULL
       ) ORDER BY exchangeCode ASC`
    ).all<{ exchangeCode: string }>(),
    getGicsSyncConfig(),
  ]);

  const totalSectors = Number(taxRow?.totalSectors ?? 11);
  const totalIndustries = Number(taxRow?.totalIndustries ?? 74);

  return {
    totalCompanies: Number(countsRow?.totalCompanies ?? 0),
    activeCompanies: Number(countsRow?.activeCompanies ?? 0),
    inactiveCompanies: Number(countsRow?.inactiveCompanies ?? 0),
    totalSectors,
    totalIndustries,
    totalSubIndustries: Number(taxRow?.totalSubIndustries ?? 163),
    classifiedCompanies: Number(countsRow?.classifiedCompanies ?? 0),
    verifiedCompanies: Number(countsRow?.verifiedCompanies ?? 0),
    provisionalCompanies: Number(countsRow?.provisionalCompanies ?? 0),
    pendingCompanies: Number(countsRow?.pendingCompanies ?? 0),
    withLogoCount: Number(countsRow?.withLogoCount ?? 0),
    missingLogoCount: Number(countsRow?.missingLogoCount ?? 0),
    visualAssets: {
      sectorsWithCover: Number(assetRow?.sectorsWithCover ?? 0),
      totalSectors,
      industriesWithCover: Number(assetRow?.industriesWithCover ?? 0),
      totalIndustries,
    },
    lastUpdatedAt: countsRow?.lastUpdatedAt ?? null,
    syncConfig,
    countries: (countriesRes.results ?? []).map((r) => r.countryName),
    exchanges: (exchangesRes.results ?? []).map((r) => r.exchangeCode),
  };
}

export async function listGicsDatabaseCompanies(query: GicsCompanyListQuery) {
  const page = Math.max(1, Number(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Number(query.pageSize ?? 25)));
  const offset = (page - 1) * pageSize;

  const whereClauses: string[] = [];
  const bindings: unknown[] = [];

  if (query.q && query.q.trim().length > 0) {
    const pattern = `%${query.q.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(c.primary_ticker) LIKE ? OR LOWER(c.official_name) LIKE ? OR LOWER(COALESCE(s.sub_industry_name, '')) LIKE ?)`
    );
    bindings.push(pattern, pattern, pattern);
  }
  if (query.sector && query.sector !== "ALL") {
    if (query.sector === "PENDING") {
      whereClauses.push(`s.sector_code IS NULL`);
    } else {
      whereClauses.push(`s.sector_code = ?`);
      bindings.push(query.sector);
    }
  }
  if (query.industry && query.industry !== "ALL") {
    whereClauses.push(`s.industry_code = ?`);
    bindings.push(query.industry);
  }
  if (query.country && query.country !== "ALL") {
    whereClauses.push(`c.country_name = ?`);
    bindings.push(query.country);
  }
  if (query.exchange && query.exchange !== "ALL") {
    whereClauses.push(
      `(c.exchange_code = ? OR EXISTS (SELECT 1 FROM company_listings cl WHERE cl.company_id = c.id AND cl.exchange_code = ?))`
    );
    bindings.push(query.exchange, query.exchange);
  }
  if (query.status === "active") {
    whereClauses.push(`c.is_active = 1`);
  } else if (query.status === "inactive") {
    whereClauses.push(`c.is_active = 0`);
  }
  if (query.classificationStatus && query.classificationStatus !== "all") {
    if (query.classificationStatus === "pending") {
      whereClauses.push(
        `(s.sub_industry_code IS NULL OR LOWER(COALESCE(s.classification_status, 'pending')) = 'pending')`
      );
    } else {
      whereClauses.push(`LOWER(COALESCE(s.classification_status, 'pending')) = ?`);
      bindings.push(query.classificationStatus);
    }
  }
  if (query.logo === "missing") {
    whereClauses.push(`(c.logo_url IS NULL OR TRIM(c.logo_url) = '')`);
  } else if (query.logo === "present") {
    whereClauses.push(`(c.logo_url IS NOT NULL AND TRIM(c.logo_url) != '')`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const sortDir = query.dir === "desc" ? "DESC" : "ASC";
  let orderBySql = `c.primary_ticker ${sortDir}`;
  switch (query.sort) {
    case "name":
      orderBySql = `c.official_name ${sortDir}`;
      break;
    case "sector":
      orderBySql = `COALESCE(s.sector_code, '99') ${sortDir}, c.primary_ticker ASC`;
      break;
    case "industry":
      orderBySql = `COALESCE(gi.name, 'ZZZ') ${sortDir}, c.primary_ticker ASC`;
      break;
    case "updatedAt":
      orderBySql = `COALESCE(c.updated_at, s.updated_at, s.refreshed_at) ${sortDir}, c.primary_ticker ASC`;
      break;
    case "status":
      orderBySql = `c.is_active ${sortDir}, c.primary_ticker ASC`;
      break;
    default:
      orderBySql = `c.primary_ticker ${sortDir}`;
  }

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS total
     FROM companies c
     LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
     ${whereSql}`
  )
    .bind(...bindings)
    .first<{ total: number }>();

  const rowsRes = await env.DB.prepare(
    `SELECT
       c.id AS companyId,
       c.primary_ticker AS primaryTicker,
       c.official_name AS officialName,
       c.exchange_code AS exchangeCode,
       c.country_name AS countryName,
       s.sector_code AS sectorCode,
       COALESCE(gs.name, s.sector_name) AS sectorName,
       s.industry_group_code AS industryGroupCode,
       gig.name AS industryGroupName,
       s.industry_code AS industryCode,
       gi.name AS industryName,
       s.sub_industry_code AS subIndustryCode,
       COALESCE(gsub.name, s.sub_industry_name) AS subIndustryName,
       COALESCE(s.classification_status, 'pending') AS classificationStatus,
       COALESCE(s.confidence_level, 'low') AS confidenceLevel,
       c.listing_board AS listingBoard,
       c.official_website AS officialWebsite,
       c.logo_url AS logoUrl,
       c.logo_mime_type AS logoMimeType,
       c.logo_original_bytes AS logoOriginalBytes,
       c.logo_compressed_bytes AS logoCompressedBytes,
       c.logo_width AS logoWidth,
       c.logo_height AS logoHeight,
       c.data_source_label AS dataSourceLabel,
       c.is_active AS isActiveInt,
       COALESCE(c.updated_at, s.updated_at, s.refreshed_at) AS updatedAt
     FROM companies c
     LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
     LEFT JOIN gics_sectors gs ON gs.code = s.sector_code
     LEFT JOIN gics_industry_groups gig ON gig.code = s.industry_group_code
     LEFT JOIN gics_industries gi ON gi.code = s.industry_code
     LEFT JOIN gics_sub_industries gsub ON gsub.code = s.sub_industry_code
     ${whereSql}
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`
  )
    .bind(...bindings, pageSize, offset)
    .all<Omit<GicsCompanyRecord, "isActive"> & { isActiveInt: number }>();

  const total = Number(countRow?.total ?? 0);
  const items: GicsCompanyRecord[] = (rowsRes.results ?? []).map((r) => ({
    companyId: r.companyId,
    primaryTicker: r.primaryTicker,
    officialName: r.officialName,
    exchangeCode: r.exchangeCode || "IDX",
    countryName: r.countryName || "Indonesia",
    sectorCode: r.sectorCode ?? null,
    sectorName: r.sectorName ?? null,
    industryGroupCode: r.industryGroupCode ?? null,
    industryGroupName: r.industryGroupName ?? null,
    industryCode: r.industryCode ?? null,
    industryName: r.industryName ?? null,
    subIndustryCode: r.subIndustryCode ?? null,
    subIndustryName: r.subIndustryName ?? null,
    classificationStatus: r.classificationStatus || "pending",
    confidenceLevel: r.confidenceLevel || "low",
    listingBoard: r.listingBoard ?? null,
    officialWebsite: r.officialWebsite ?? null,
    logoUrl: r.logoUrl ?? null,
    logoMimeType: r.logoMimeType ?? null,
    logoOriginalBytes: r.logoOriginalBytes ?? null,
    logoCompressedBytes: r.logoCompressedBytes ?? null,
    logoWidth: r.logoWidth ?? null,
    logoHeight: r.logoHeight ?? null,
    dataSourceLabel: r.dataSourceLabel ?? null,
    isActive: Number(r.isActiveInt ?? 1) === 1,
    updatedAt: r.updatedAt ?? null,
  }));

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

async function resolveSubIndustryHierarchy(subIndustryCode: string | null) {
  if (!subIndustryCode) {
    return {
      sectorCode: null as string | null,
      sectorName: null as string | null,
      industryGroupCode: null as string | null,
      industryCode: null as string | null,
      subIndustryCode: null as string | null,
      subIndustryName: null as string | null,
      accountingArchetype: "non_financial",
    };
  }

  const row = await env.DB.prepare(
    `SELECT
       sub.code AS subIndustryCode,
       sub.name AS subIndustryName,
       sub.industry_code AS industryCode,
       sub.industry_group_code AS industryGroupCode,
       sub.sector_code AS sectorCode,
       sub.accounting_archetype AS accountingArchetype,
       sec.name AS sectorName
     FROM gics_sub_industries sub
     JOIN gics_sectors sec ON sec.code = sub.sector_code
     WHERE sub.code = ?`
  )
    .bind(subIndustryCode)
    .first<{
      subIndustryCode: string;
      subIndustryName: string;
      industryCode: string;
      industryGroupCode: string;
      sectorCode: string;
      accountingArchetype: string;
      sectorName: string;
    }>();

  if (!row) {
    throw new Error(`Kode GICS Sub-Industry '${subIndustryCode}' tidak ditemukan pada taksonomi resmi.`);
  }

  return row;
}

export async function createGicsCompany(
  input: GicsCompanyUpsertInput,
  actorUserId: string,
  ipAddress?: string | null
) {
  const ticker = input.primaryTicker.trim().toUpperCase();
  const exchange = (input.exchangeCode || "IDX").trim().toUpperCase();
  const country = (input.countryName || "Indonesia").trim();
  const board = normalizeListingBoard(input.listingBoard);

  // Duplicate detection by ticker + exchange (and primary_ticker unique constraint)
  const existing = await env.DB.prepare(
    `SELECT id, primary_ticker AS primaryTicker, exchange_code AS exchangeCode
     FROM companies
     WHERE UPPER(primary_ticker) = ? OR (UPPER(primary_ticker) = ? AND UPPER(exchange_code) = ?)
     LIMIT 1`
  )
    .bind(ticker, ticker, exchange)
    .first<{ id: string; primaryTicker: string; exchangeCode: string }>();

  if (existing) {
    throw new Error(
      `Duplikasi terdeteksi: Perusahaan dengan ticker '${ticker}' (${existing.exchangeCode}) sudah terdaftar di database.`
    );
  }

  const hierarchy = await resolveSubIndustryHierarchy(input.subIndustryCode);
  const companyId = newId("cmp");
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const listingStatus = input.isActive ? "active" : "delisted";
  const classificationStatus = hierarchy.subIndustryCode ? "provisional" : "pending";
  const confidenceLevel = hierarchy.subIndustryCode ? "medium" : "low";
  const sourceLabel = input.dataSourceLabel || "Manual GICS Management Entry";

  await env.DB.prepare(
    `INSERT INTO companies (
       id, primary_ticker, official_name, listing_board, listing_status,
       official_website, reporting_currency, is_operating_equity, is_synthetic,
       exchange_code, country_name, data_source_label, is_active, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, 'IDR', 1, 0, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      companyId,
      ticker,
      input.officialName.trim(),
      board,
      listingStatus,
      input.officialWebsite,
      exchange,
      country,
      sourceLabel,
      input.isActive ? 1 : 0,
      now,
      now
    )
    .run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO company_tickers (id, company_id, exchange_code, ticker, share_class, is_primary, effective_from)
     VALUES (?, ?, ?, ?, 'common', 1, ?)`
  )
    .bind(newId("tkr"), companyId, exchange, ticker, today)
    .run();

  await env.DB.prepare(
    `INSERT INTO company_classifications (
       id, company_id, version_code, sub_industry_code, is_primary,
       classification_status, confidence_level, is_official_gics, official_gics_note,
       rationale, review_status, source_name, effective_from, effective_to
     ) VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?, ?, NULL)`
  )
    .bind(
      newId("cc"),
      companyId,
      ACTIVE_GICS_VERSION,
      hierarchy.subIndustryCode,
      classificationStatus,
      confidenceLevel,
      "Entered via GICS Database Management (non-official MSCI/S&P feed unless licensed).",
      input.rationale ?? "Added manually via GICS Database Management console.",
      hierarchy.subIndustryCode ? "GICS Admin Assigned" : "Pending Review",
      sourceLabel,
      today
    )
    .run();

  await env.DB.prepare(
    `INSERT INTO company_latest_snapshots (
       company_id, primary_ticker, official_name,
       sector_code, sector_name, industry_group_code, industry_code,
       sub_industry_code, sub_industry_name, accounting_archetype,
       classification_status, confidence_level, is_official_gics, special_case_flag,
       review_status, listing_board, listing_status, reporting_currency,
       has_financials, has_segments, has_operating_kpis, data_completeness_pct,
       refreshed_at, exchange_code, country_name, official_website, logo_url,
       data_source_label, is_active, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 'IDR', 0, 0, 0, 0, ?, ?, ?, ?, NULL, ?, ?, ?)`
  )
    .bind(
      companyId,
      ticker,
      input.officialName.trim(),
      hierarchy.sectorCode,
      hierarchy.sectorName,
      hierarchy.industryGroupCode,
      hierarchy.industryCode,
      hierarchy.subIndustryCode,
      hierarchy.subIndustryName,
      hierarchy.accountingArchetype,
      classificationStatus,
      confidenceLevel,
      hierarchy.subIndustryCode ? "GICS Admin Assigned" : "Pending Review",
      board,
      listingStatus,
      now,
      exchange,
      country,
      input.officialWebsite,
      sourceLabel,
      input.isActive ? 1 : 0,
      now
    )
    .run();

  await recordGicsUpdateRun({
    runMode: "manual_crud",
    sourceName: `Manual Add (${ticker})`,
    status: "succeeded",
    recordsScanned: 1,
    recordsInserted: 1,
    recordsUpdated: 0,
    recordsDeleted: 0,
    recordsFailed: 0,
    details: { companyId, ticker, exchange, subIndustryCode: hierarchy.subIndustryCode },
    actorUserId,
  });

  await writeAuditLog({
    actorUserId,
    action: "GICS_COMPANY_CREATED",
    entityType: "company",
    entityId: companyId,
    after: { ...input, companyId, primaryTicker: ticker, exchangeCode: exchange },
    ipAddress,
  });

  return { companyId, primaryTicker: ticker, updatedAt: now };
}

export async function updateGicsCompany(
  companyId: string,
  input: GicsCompanyUpsertInput,
  actorUserId: string,
  ipAddress?: string | null
) {
  const db = getDb();
  const [prevCompany] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  if (!prevCompany) {
    return null;
  }

  const [prevSnap] = await db
    .select()
    .from(companyLatestSnapshots)
    .where(eq(companyLatestSnapshots.companyId, companyId))
    .limit(1);

  const ticker = input.primaryTicker.trim().toUpperCase();
  const exchange = (input.exchangeCode || prevCompany.exchangeCode || "IDX").trim().toUpperCase();
  const country = (input.countryName || prevCompany.countryName || "Indonesia").trim();
  const board = normalizeListingBoard(input.listingBoard ?? prevCompany.listingBoard);

  if (ticker !== prevCompany.primaryTicker) {
    const conflict = await env.DB.prepare(
      `SELECT id FROM companies WHERE UPPER(primary_ticker) = ? AND id != ? LIMIT 1`
    )
      .bind(ticker, companyId)
      .first<{ id: string }>();
    if (conflict) {
      throw new Error(`Ticker '${ticker}' sudah digunakan oleh perusahaan lain.`);
    }
  }

  const hierarchy = await resolveSubIndustryHierarchy(input.subIndustryCode);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const listingStatus = input.isActive ? "active" : "delisted";
  const sourceLabel = input.dataSourceLabel || prevCompany.dataSourceLabel || "Manual GICS Management Edit";

  await env.DB.prepare(
    `UPDATE companies
     SET primary_ticker = ?,
         official_name = ?,
         exchange_code = ?,
         country_name = ?,
         listing_board = ?,
         listing_status = ?,
         official_website = ?,
         data_source_label = ?,
         is_active = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      ticker,
      input.officialName.trim(),
      exchange,
      country,
      board,
      listingStatus,
      input.officialWebsite,
      sourceLabel,
      input.isActive ? 1 : 0,
      now,
      companyId
    )
    .run();

  // Only create a new classification history row when subIndustryCode changed
  const prevSubCode = prevSnap?.subIndustryCode ?? null;
  const subChanged = prevSubCode !== hierarchy.subIndustryCode;
  const nextStatus = hierarchy.subIndustryCode
    ? prevSnap?.classificationStatus && prevSnap.classificationStatus !== "pending"
      ? prevSnap.classificationStatus
      : "provisional"
    : "pending";
  const nextConfidence = hierarchy.subIndustryCode
    ? prevSnap?.confidenceLevel && prevSnap.confidenceLevel !== "low"
      ? prevSnap.confidenceLevel
      : "medium"
    : "low";

  if (subChanged) {
    await db
      .update(companyClassifications)
      .set({ effectiveTo: today, classificationStatus: "historical" })
      .where(
        and(
          eq(companyClassifications.companyId, companyId),
          eq(companyClassifications.isPrimary, 1),
          isNull(companyClassifications.effectiveTo)
        )
      );

    await env.DB.prepare(
      `INSERT INTO company_classifications (
         id, company_id, version_code, sub_industry_code, is_primary,
         classification_status, confidence_level, is_official_gics, official_gics_note,
         rationale, review_status, source_name, effective_from, effective_to
       ) VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?, ?, NULL)`
    )
      .bind(
        newId("cc"),
        companyId,
        ACTIVE_GICS_VERSION,
        hierarchy.subIndustryCode,
        nextStatus,
        nextConfidence,
        "Updated via GICS Database Management console.",
        input.rationale ?? "Classification updated via GICS Database Management.",
        hierarchy.subIndustryCode ? "GICS Admin Updated" : "Pending Review",
        sourceLabel,
        today
      )
      .run();
  }

  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET primary_ticker = ?,
         official_name = ?,
         sector_code = ?,
         sector_name = ?,
         industry_group_code = ?,
         industry_code = ?,
         sub_industry_code = ?,
         sub_industry_name = ?,
         accounting_archetype = ?,
         classification_status = ?,
         confidence_level = ?,
         listing_board = ?,
         listing_status = ?,
         exchange_code = ?,
         country_name = ?,
         official_website = ?,
         data_source_label = ?,
         is_active = ?,
         updated_at = ?,
         refreshed_at = ?
     WHERE company_id = ?`
  )
    .bind(
      ticker,
      input.officialName.trim(),
      hierarchy.sectorCode,
      hierarchy.sectorName,
      hierarchy.industryGroupCode,
      hierarchy.industryCode,
      hierarchy.subIndustryCode,
      hierarchy.subIndustryName,
      hierarchy.accountingArchetype,
      nextStatus,
      nextConfidence,
      board,
      listingStatus,
      exchange,
      country,
      input.officialWebsite,
      sourceLabel,
      input.isActive ? 1 : 0,
      now,
      now,
      companyId
    )
    .run();

  await recordGicsUpdateRun({
    runMode: "manual_crud",
    sourceName: `Manual Edit (${ticker})`,
    status: "succeeded",
    recordsScanned: 1,
    recordsInserted: 0,
    recordsUpdated: 1,
    recordsDeleted: 0,
    recordsFailed: 0,
    details: { companyId, ticker, subChanged, subIndustryCode: hierarchy.subIndustryCode },
    actorUserId,
  });

  await writeAuditLog({
    actorUserId,
    action: "GICS_COMPANY_UPDATED",
    entityType: "company",
    entityId: companyId,
    before: {
      primaryTicker: prevCompany.primaryTicker,
      officialName: prevCompany.officialName,
      subIndustryCode: prevSubCode,
      isActive: prevCompany.isActive,
    },
    after: {
      primaryTicker: ticker,
      officialName: input.officialName.trim(),
      subIndustryCode: hierarchy.subIndustryCode,
      isActive: input.isActive ? 1 : 0,
    },
    ipAddress,
  });

  return { companyId, primaryTicker: ticker, updatedAt: now };
}

export async function deleteGicsCompany(
  companyId: string,
  actorUserId: string,
  ipAddress?: string | null
) {
  const db = getDb();
  const [prevCompany] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  if (!prevCompany) return null;

  // Delete persisted logo in R2 if present
  if (prevCompany.logoR2Key) {
    try {
      await env.RAW_BUCKET.delete(prevCompany.logoR2Key);
    } catch (err) {
      console.warn("[deleteGicsCompany] failed to delete R2 logo:", err);
    }
  }

  // Delete snapshot + company (cascades child records safely)
  await env.DB.prepare(`DELETE FROM company_latest_snapshots WHERE company_id = ?`)
    .bind(companyId)
    .run();
  await env.DB.prepare(`DELETE FROM companies WHERE id = ?`).bind(companyId).run();

  await recordGicsUpdateRun({
    runMode: "manual_crud",
    sourceName: `Manual Delete (${prevCompany.primaryTicker})`,
    status: "succeeded",
    recordsScanned: 1,
    recordsInserted: 0,
    recordsUpdated: 0,
    recordsDeleted: 1,
    recordsFailed: 0,
    details: { companyId, ticker: prevCompany.primaryTicker, officialName: prevCompany.officialName },
    actorUserId,
  });

  await writeAuditLog({
    actorUserId,
    action: "GICS_COMPANY_DELETED",
    entityType: "company",
    entityId: companyId,
    before: {
      primaryTicker: prevCompany.primaryTicker,
      officialName: prevCompany.officialName,
      exchangeCode: prevCompany.exchangeCode,
      logoR2Key: prevCompany.logoR2Key,
    },
    ipAddress,
  });

  return { companyId, primaryTicker: prevCompany.primaryTicker };
}

let multiExchangeSchemaEnsured = false;

async function safeAlterAddColumn(sql: string) {
  try {
    await env.DB.prepare(sql).run();
  } catch {
    // Ignore "duplicate column name" if already applied
  }
}

async function ensureMultiExchangeSchema() {
  if (multiExchangeSchemaEnsured) return;

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS exchanges (
      code TEXT PRIMARY KEY,
      mic_code TEXT NOT NULL,
      name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      region TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      timezone TEXT NOT NULL,
      default_accounting_standard TEXT NOT NULL,
      default_fy_end_month INTEGER NOT NULL DEFAULT 12,
      yahoo_suffix TEXT NOT NULL DEFAULT '',
      priority_order INTEGER NOT NULL DEFAULT 50,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO exchanges (
      code, mic_code, name, country_code, country_name, region, currency_code,
      timezone, default_accounting_standard, default_fy_end_month, yahoo_suffix, priority_order, is_active, created_at
    ) VALUES
      ('IDX',    'XIDX', 'Indonesia Stock Exchange',           'ID', 'Indonesia',     'ASEAN',         'IDR', 'Asia/Jakarta',      'PSAK',    12, '.JK', 1, 1, '2026-12-25T00:00:00Z'),
      ('NSE',    'XNSE', 'National Stock Exchange of India',   'IN', 'India',         'SOUTH_ASIA',    'INR', 'Asia/Kolkata',      'IND_AS',   3, '.NS', 2, 1, '2026-12-25T00:00:00Z'),
      ('NASDAQ', 'XNAS', 'Nasdaq Stock Market',                'US', 'United States', 'NORTH_AMERICA', 'USD', 'America/New_York',  'US_GAAP', 12, '',    3, 1, '2026-12-25T00:00:00Z'),
      ('NYSE',   'XNYS', 'New York Stock Exchange',            'US', 'United States', 'NORTH_AMERICA', 'USD', 'America/New_York',  'US_GAAP', 12, '',    4, 1, '2026-12-25T00:00:00Z'),
      ('BSE',    'XBOM', 'BSE India (Bombay Stock Exchange)',  'IN', 'India',         'SOUTH_ASIA',    'INR', 'Asia/Kolkata',      'IND_AS',   3, '.BO', 5, 1, '2026-12-25T00:00:00Z'),
      ('SET',    'XBKK', 'Stock Exchange of Thailand',         'TH', 'Thailand',      'ASEAN',         'THB', 'Asia/Bangkok',      'TFRS',    12, '.BK', 6, 1, '2026-12-25T00:00:00Z'),
      ('MYX',    'XKLS', 'Bursa Malaysia',                     'MY', 'Malaysia',      'ASEAN',         'MYR', 'Asia/Kuala_Lumpur', 'MFRS',    12, '.KL', 7, 1, '2026-12-25T00:00:00Z')`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS market_indices (
      code TEXT PRIMARY KEY,
      exchange_code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      target_constituents INTEGER,
      priority_order INTEGER NOT NULL DEFAULT 50,
      is_active INTEGER NOT NULL DEFAULT 1
    )`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO market_indices (code, exchange_code, name, description, target_constituents, priority_order, is_active) VALUES
      ('LQ45',     'IDX',    'IDX LQ45',          '45 saham utama BEI',                45,  1, 1),
      ('IDX80',    'IDX',    'IDX80',             '80 emiten utama BEI',               80,  2, 1),
      ('NIFTY50',  'NSE',    'NIFTY 50',          '50 emiten unggulan NSE India',      50,  3, 1),
      ('NIFTY500', 'NSE',    'NIFTY 500',         '500 emiten luas NSE India',        500,  4, 1),
      ('NDX100',   'NASDAQ', 'NASDAQ-100',        '100 emiten utama Nasdaq',          100,  5, 1),
      ('SP500',    'NYSE',   'S&P 500',           '500 emiten utama pasar ekuitas AS',500,  6, 1),
      ('SENSEX',   'BSE',    'BSE SENSEX 30',     '30 emiten utama BSE India',         30,  7, 1),
      ('SET50',    'SET',    'SET50',             '50 saham utama Thailand',           50,  8, 1),
      ('SET100',   'SET',    'SET100',            '100 saham likuid Thailand',        100,  9, 1),
      ('KLCI',     'MYX',    'FTSE Bursa KLCI',   '30 emiten utama Bursa Malaysia',    30, 10, 1)`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS company_listings (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      exchange_code TEXT NOT NULL,
      ticker TEXT NOT NULL,
      security_type TEXT NOT NULL DEFAULT 'common_equity',
      listing_board TEXT,
      listing_status TEXT NOT NULL DEFAULT 'active',
      currency_code TEXT NOT NULL DEFAULT 'IDR',
      is_primary_listing INTEGER NOT NULL DEFAULT 1,
      isin TEXT,
      external_symbol TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(exchange_code, ticker)
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS index_constituents (
      index_code TEXT NOT NULL,
      company_id TEXT NOT NULL,
      weight_pct REAL,
      as_of_date TEXT,
      source_name TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (index_code, company_id)
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS exchange_taxonomy_crosswalk (
      id TEXT PRIMARY KEY,
      exchange_code TEXT NOT NULL,
      local_sector_name TEXT,
      local_industry_name TEXT NOT NULL,
      target_sub_industry_code TEXT NOT NULL,
      mapping_confidence TEXT NOT NULL DEFAULT 'medium',
      mapping_notes TEXT,
      source_name TEXT,
      updated_at TEXT NOT NULL
    )`
  ).run();

  await Promise.all([
    safeAlterAddColumn("ALTER TABLE companies ADD COLUMN canonical_symbol TEXT"),
    safeAlterAddColumn("ALTER TABLE companies ADD COLUMN isin TEXT"),
    safeAlterAddColumn("ALTER TABLE companies ADD COLUMN country_code TEXT NOT NULL DEFAULT 'ID'"),
    safeAlterAddColumn("ALTER TABLE companies ADD COLUMN accounting_standard TEXT NOT NULL DEFAULT 'PSAK'"),
    safeAlterAddColumn("ALTER TABLE companies ADD COLUMN fiscal_year_end_month INTEGER NOT NULL DEFAULT 12"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN canonical_symbol TEXT"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN isin TEXT"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN country_code TEXT NOT NULL DEFAULT 'ID'"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN accounting_standard TEXT NOT NULL DEFAULT 'PSAK'"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN fiscal_year_end_month INTEGER NOT NULL DEFAULT 12"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN index_memberships_csv TEXT"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN revenue_usd_mn REAL"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN net_income_usd_mn REAL"),
    safeAlterAddColumn("ALTER TABLE company_latest_snapshots ADD COLUMN market_cap_usd_mn REAL"),
  ]);

  await env.DB.prepare(
    `UPDATE companies
     SET canonical_symbol = COALESCE(canonical_symbol, UPPER(COALESCE(exchange_code, 'IDX')) || ':' || UPPER(primary_ticker))
     WHERE canonical_symbol IS NULL`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO company_listings (
       id, company_id, exchange_code, ticker, security_type, listing_board,
       listing_status, currency_code, is_primary_listing, isin, created_at, updated_at
     )
     SELECT
       'lst_' || lower(COALESCE(exchange_code, 'idx')) || '_' || lower(primary_ticker),
       id,
       UPPER(COALESCE(exchange_code, 'IDX')),
       UPPER(primary_ticker),
       'common_equity',
       listing_board,
       COALESCE(listing_status, 'active'),
       COALESCE(reporting_currency, 'IDR'),
       1,
       isin,
       COALESCE(created_at, '2026-12-25T00:00:00Z'),
       COALESCE(updated_at, '2026-12-25T00:00:00Z')
     FROM companies`
  ).run();

  multiExchangeSchemaEnsured = true;
}

export async function previewOrCommitBulkImport(params: {
  mode: "preview" | "commit";
  sourceName: string;
  defaultExchangeCode?: string;
  defaultIndexCode?: string | null;
  rows: GicsBulkImportInputRow[];
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await ensureMultiExchangeSchema();
  // Load existing companies, listings, crosswalks, and official GICS sub-industries for fast O(1) validation & ISIN deduplication
  const [existingRes, subRes, listingsRes, crosswalkRes] = await Promise.all([
    env.DB.prepare(
      `SELECT
         c.id AS companyId,
         c.primary_ticker AS primaryTicker,
         c.canonical_symbol AS canonicalSymbol,
         c.isin AS isin,
         c.official_name AS officialName,
         c.exchange_code AS exchangeCode,
         c.country_name AS countryName,
         c.official_website AS officialWebsite,
         c.listing_board AS listingBoard,
         c.is_active AS isActiveInt,
         s.sub_industry_code AS subIndustryCode,
         s.index_memberships_csv AS indexMembershipsCsv
       FROM companies c
       LEFT JOIN company_latest_snapshots s ON s.company_id = c.id`
    )
      .all<{
        companyId: string;
        primaryTicker: string;
        canonicalSymbol: string | null;
        isin: string | null;
        officialName: string;
        exchangeCode: string;
        countryName: string;
        officialWebsite: string | null;
        listingBoard: string | null;
        isActiveInt: number;
        subIndustryCode: string | null;
        indexMembershipsCsv: string | null;
      }>()
      .catch(async () => {
        // Fallback if migration 0010 columns are not present yet
        const fb = await env.DB.prepare(
          `SELECT
             c.id AS companyId,
             c.primary_ticker AS primaryTicker,
             NULL AS canonicalSymbol,
             NULL AS isin,
             c.official_name AS officialName,
             c.exchange_code AS exchangeCode,
             c.country_name AS countryName,
             c.official_website AS officialWebsite,
             c.listing_board AS listingBoard,
             c.is_active AS isActiveInt,
             s.sub_industry_code AS subIndustryCode,
             NULL AS indexMembershipsCsv
           FROM companies c
           LEFT JOIN company_latest_snapshots s ON s.company_id = c.id`
        ).all();
        return fb as { results: Array<any> };
      }),
    env.DB.prepare(
      `SELECT
         sub.code AS subCode,
         sub.name AS subName,
         sub.industry_code AS indCode,
         ind.name AS indName,
         sub.industry_group_code AS igCode,
         sub.sector_code AS secCode,
         sec.name AS secName,
         sub.accounting_archetype AS archetype
       FROM gics_sub_industries sub
       JOIN gics_industries ind ON ind.code = sub.industry_code
       JOIN gics_sectors sec ON sec.code = sub.sector_code`
    ).all<{
      subCode: string;
      subName: string;
      indCode: string;
      indName: string;
      igCode: string;
      secCode: string;
      secName: string;
      archetype: string;
    }>(),
    env.DB.prepare(
      `SELECT company_id AS companyId, exchange_code AS exchangeCode, ticker, isin
       FROM company_listings`
    )
      .all<{ companyId: string; exchangeCode: string; ticker: string; isin: string | null }>()
      .catch(() => ({ results: [] })),
    env.DB.prepare(
      `SELECT exchange_code AS exchangeCode, LOWER(TRIM(local_industry_name)) AS localKey, target_sub_industry_code AS subCode
       FROM exchange_taxonomy_crosswalk`
    )
      .all<{ exchangeCode: string; localKey: string; subCode: string }>()
      .catch(() => ({ results: [] })),
  ]);

  type ExistingCompanyRec = {
    companyId: string;
    primaryTicker: string;
    canonicalSymbol: string | null;
    isin: string | null;
    officialName: string;
    exchangeCode: string;
    countryName: string;
    officialWebsite: string | null;
    listingBoard: string | null;
    isActive: boolean;
    subIndustryCode: string | null;
    indexMembershipsCsv: string | null;
  };

  const byCompanyId = new Map<string, ExistingCompanyRec>();
  const byPrimaryKey = new Map<string, ExistingCompanyRec>();
  const byIsin = new Map<string, ExistingCompanyRec>();
  const byListingKey = new Map<string, ExistingCompanyRec>();

  for (const r of existingRes.results ?? []) {
    const rec: ExistingCompanyRec = {
      companyId: r.companyId,
      primaryTicker: String(r.primaryTicker).toUpperCase(),
      canonicalSymbol: r.canonicalSymbol ? String(r.canonicalSymbol).toUpperCase() : null,
      isin: normalizeIsin(r.isin),
      officialName: r.officialName,
      exchangeCode: (r.exchangeCode || "IDX").toUpperCase(),
      countryName: r.countryName || "Indonesia",
      officialWebsite: r.officialWebsite ?? null,
      listingBoard: r.listingBoard ?? null,
      isActive: Number(r.isActiveInt ?? 1) === 1,
      subIndustryCode: r.subIndustryCode ?? null,
      indexMembershipsCsv: r.indexMembershipsCsv ?? null,
    };
    byCompanyId.set(rec.companyId, rec);
    byPrimaryKey.set(rec.primaryTicker, rec);
    if (rec.canonicalSymbol) byPrimaryKey.set(rec.canonicalSymbol, rec);
    if (rec.isin) byIsin.set(rec.isin, rec);
  }

  for (const l of listingsRes.results ?? []) {
    const rec = byCompanyId.get(l.companyId);
    if (!rec) continue;
    byListingKey.set(`${String(l.exchangeCode).toUpperCase()}::${String(l.ticker).toUpperCase()}`, rec);
    const normLIsin = normalizeIsin(l.isin);
    if (normLIsin && !byIsin.has(normLIsin)) byIsin.set(normLIsin, rec);
  }

  const crosswalkMap = new Map<string, string>();
  for (const x of crosswalkRes.results ?? []) {
    crosswalkMap.set(`${String(x.exchangeCode).toUpperCase()}::${x.localKey}`, x.subCode);
  }

  const subMap = new Map(
    (subRes.results ?? []).map((s) => [s.subCode, s])
  );

  const seenInFile = new Set<string>();
  const previewRows: GicsBulkPreviewRow[] = [];
  let newCount = 0;
  let updateCount = 0;
  let duplicateInFileCount = 0;
  let errorCount = 0;

  let inserted = 0;
  let updated = 0;
  let failed = 0;
  const commitErrors: string[] = [];

  for (const row of params.rows) {
    const exCfg = resolveExchangeConfig(row.exchangeCode || params.defaultExchangeCode || "IDX");
    const keys = buildStorageKeys(exCfg.code, row.ticker);
    const ticker = keys.bareTicker;
    const exchange = keys.exchangeCode;
    const country = (row.countryName || exCfg.countryName).trim();
    const isin = normalizeIsin(row.isin);
    const indexCode = (row.indexCode || params.defaultIndexCode || "").trim().toUpperCase() || null;

    let subCode = row.subIndustryCode?.trim() || null;
    let crosswalkApplied = false;
    if (!subCode && row.localIndustryName) {
      const matchedSub = crosswalkMap.get(
        `${exchange}::${row.localIndustryName.trim().toLowerCase()}`
      );
      if (matchedSub && subMap.has(matchedSub)) {
        subCode = matchedSub;
        crosswalkApplied = true;
      }
    }

    const errors: string[] = [];

    if (!ticker || !isValidMultiExchangeTicker(ticker)) {
      errors.push("Ticker tidak valid (wajib 1–16 karakter alfanumerik/simbol bursa).");
    }
    if (!row.officialName || row.officialName.trim().length < 2) {
      errors.push("Nama perusahaan wajib diisi.");
    }
    if (row.isin && !isin) {
      errors.push(`Format ISIN '${row.isin}' tidak valid (harus 12 karakter ISO 6166).`);
    }
    if (subCode && !subMap.has(subCode)) {
      errors.push(`Kode GICS Sub-Industry '${subCode}' tidak terdaftar di taksonomi.`);
    }
    if (row.officialWebsite) {
      try {
        const u = new URL(
          /^https?:\/\//i.test(row.officialWebsite)
            ? row.officialWebsite
            : `https://${row.officialWebsite}`
        );
        if (!u.hostname.includes(".")) errors.push("URL website tidak valid.");
      } catch {
        errors.push("URL website tidak valid.");
      }
    }

    const compositeKey = `${ticker}::${exchange}`;
    if (ticker && seenInFile.has(compositeKey)) {
      duplicateInFileCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        ticker,
        officialName: row.officialName,
        exchangeCode: exchange,
        countryName: country,
        isin,
        indexCode,
        subIndustryCode: subCode,
        sectorLabel: subCode && subMap.get(subCode) ? `${subMap.get(subCode)!.secCode} ${subMap.get(subCode)!.secName}` : null,
        industryLabel: subCode && subMap.get(subCode) ? `${subMap.get(subCode)!.indCode} ${subMap.get(subCode)!.indName}` : null,
        action: "duplicate_in_file",
        changes: [],
        errors: [`Duplikat dalam file untuk (${ticker}, ${exchange}) — dilewati agar aman.`],
      });
      continue;
    }
    if (ticker) seenInFile.add(compositeKey);

    const tax = subCode ? subMap.get(subCode) : undefined;
    const sectorLabel = tax ? `${tax.secCode} ${tax.secName}` : null;
    const industryLabel = tax ? `${tax.indCode} ${tax.indName}` : null;

    if (errors.length > 0) {
      errorCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        ticker,
        officialName: row.officialName,
        exchangeCode: exchange,
        countryName: country,
        isin,
        indexCode,
        subIndustryCode: subCode,
        sectorLabel,
        industryLabel,
        action: "error",
        changes: [],
        errors,
      });
      continue;
    }

    // 3-tier deduplication: (exchange, ticker) -> ISIN (merges NSE+BSE!) -> primaryTicker/canonical
    const matchedByListing = byListingKey.get(`${exchange}::${ticker}`);
    const matchedByIsin = !matchedByListing && isin ? byIsin.get(isin) : undefined;
    const existing =
      matchedByListing ??
      matchedByIsin ??
      byPrimaryKey.get(keys.primaryTickerKey) ??
      byPrimaryKey.get(keys.canonicalSymbol);

    if (!existing) {
      newCount++;
      const createNotes = [`Emiten baru (${keys.canonicalSymbol}, ${exCfg.currencyCode})`];
      if (crosswalkApplied && subCode) createNotes.push(`Auto-Crosswalk GICS: ${subCode}`);
      if (indexCode) createNotes.push(`Indeks: ${indexCode}`);

      previewRows.push({
        rowNumber: row.rowNumber,
        ticker: keys.primaryTickerKey,
        officialName: row.officialName.trim(),
        exchangeCode: exchange,
        countryName: country,
        isin,
        indexCode,
        subIndustryCode: subCode,
        sectorLabel,
        industryLabel,
        action: "create",
        changes: createNotes,
        errors: [],
      });

      if (params.mode === "commit") {
        try {
          const createdId = await createGicsCompanyWithoutRunLog(
            {
              primaryTicker: keys.primaryTickerKey,
              bareTicker: ticker,
              canonicalSymbol: keys.canonicalSymbol,
              officialName: row.officialName.trim(),
              exchangeCode: exchange,
              countryCode: exCfg.countryCode,
              countryName: country,
              currencyCode: exCfg.currencyCode,
              accountingStandard: exCfg.accountingStandard,
              fiscalYearEndMonth: exCfg.fiscalYearEndMonth,
              isin,
              indexCode,
              subIndustryCode: subCode,
              officialWebsite: row.officialWebsite
                ? /^https?:\/\//i.test(row.officialWebsite)
                  ? row.officialWebsite
                  : `https://${row.officialWebsite}`
                : null,
              listingBoard: row.listingBoard ?? null,
              dataSourceLabel: row.dataSourceLabel || params.sourceName,
              isActive: row.isActive,
            },
            tax ?? null
          );
          // Register newly created record in memory maps so same-batch BSE row merges via ISIN!
          const createdRec: ExistingCompanyRec = {
            companyId: createdId,
            primaryTicker: keys.primaryTickerKey,
            canonicalSymbol: keys.canonicalSymbol,
            isin,
            officialName: row.officialName.trim(),
            exchangeCode: exchange,
            countryName: country,
            officialWebsite: row.officialWebsite ?? null,
            listingBoard: row.listingBoard ?? null,
            isActive: row.isActive,
            subIndustryCode: subCode,
            indexMembershipsCsv: indexCode,
          };
          byCompanyId.set(createdId, createdRec);
          byPrimaryKey.set(keys.primaryTickerKey, createdRec);
          byListingKey.set(`${exchange}::${ticker}`, createdRec);
          if (isin) byIsin.set(isin, createdRec);
          inserted++;
        } catch (err) {
          failed++;
          commitErrors.push(`Baris ${row.rowNumber} (${ticker}): ${err instanceof Error ? err.message : "Gagal insert"}`);
        }
      }
    } else {
      const changes: string[] = [];
      const isDualListingMerge = Boolean(matchedByIsin && existing.exchangeCode !== exchange);
      if (isDualListingMerge) {
        changes.push(`Gabung dual-listing via ISIN (${isin}) ke ${existing.primaryTicker}`);
      }
      if (row.officialName.trim() !== existing.officialName && !isDualListingMerge) {
        changes.push(`Nama: ${existing.officialName} -> ${row.officialName.trim()}`);
      }
      if (subCode && subCode !== existing.subIndustryCode) {
        changes.push(
          `${crosswalkApplied ? "Auto-Crosswalk " : ""}Sub-Industry: ${existing.subIndustryCode ?? "Pending"} -> ${subCode}`
        );
      }
      if (indexCode) {
        changes.push(`Tautkan indeks: ${indexCode}`);
      }
      if (row.officialWebsite && row.officialWebsite !== existing.officialWebsite) {
        changes.push(`Website diperbarui`);
      }
      if (row.isActive !== existing.isActive) {
        changes.push(`Status: ${existing.isActive ? "Aktif" : "Nonaktif"} -> ${row.isActive ? "Aktif" : "Nonaktif"}`);
      }
      if (changes.length === 0) {
        changes.push("Sinkronisasi metadata (non-destruktif)");
      }

      updateCount++;
      previewRows.push({
        rowNumber: row.rowNumber,
        ticker: isDualListingMerge ? `${exchange}:${ticker} → ${existing.primaryTicker}` : existing.primaryTicker,
        officialName: row.officialName.trim(),
        exchangeCode: exchange,
        countryName: country,
        isin: isin ?? existing.isin,
        indexCode,
        subIndustryCode: subCode ?? existing.subIndustryCode,
        sectorLabel,
        industryLabel,
        action: "update",
        changes,
        errors: [],
      });

      if (params.mode === "commit") {
        try {
          const effectiveSubCode = subCode ?? existing.subIndustryCode;
          const effectiveTax = effectiveSubCode ? subMap.get(effectiveSubCode) ?? null : null;
          await updateGicsCompanyNonDestructive(
            existing.companyId,
            {
              officialName: isDualListingMerge ? existing.officialName : row.officialName.trim(),
              exchangeCode: isDualListingMerge ? existing.exchangeCode : exchange,
              listingExchangeCode: exchange,
              listingBareTicker: ticker,
              listingCurrencyCode: exCfg.currencyCode,
              isDualListingMerge,
              isin: isin ?? existing.isin,
              indexCode,
              prevIndexMembershipsCsv: existing.indexMembershipsCsv,
              countryName: isDualListingMerge ? existing.countryName : country,
              subIndustryCode: effectiveSubCode,
              prevSubIndustryCode: existing.subIndustryCode,
              officialWebsite: row.officialWebsite
                ? /^https?:\/\//i.test(row.officialWebsite)
                  ? row.officialWebsite
                  : `https://${row.officialWebsite}`
                : existing.officialWebsite,
              listingBoard: normalizeListingBoard(row.listingBoard) ?? existing.listingBoard,
              dataSourceLabel: row.dataSourceLabel || params.sourceName,
              isActive: row.isActive,
            },
            effectiveTax
          );
          updated++;
        } catch (err) {
          failed++;
          commitErrors.push(`Baris ${row.rowNumber} (${ticker}): ${err instanceof Error ? err.message : "Gagal update"}`);
        }
      }
    }
  }

  let runId: string | null = null;
  if (params.mode === "commit") {
    const totalFailed = errorCount + failed;
    const status =
      totalFailed === 0
        ? "succeeded"
        : inserted + updated > 0
          ? "partial"
          : "failed";
    const run = await recordGicsUpdateRun({
      runMode: "bulk_import",
      sourceName: params.sourceName,
      status,
      recordsScanned: params.rows.length,
      recordsInserted: inserted,
      recordsUpdated: updated,
      recordsDeleted: 0,
      recordsFailed: totalFailed,
      errorMessage: commitErrors.length > 0 ? commitErrors.slice(0, 5).join(" | ") : null,
      details: { newCount, updateCount, duplicateInFileCount, errorCount, commitErrors: commitErrors.slice(0, 10) },
      actorUserId: params.actorUserId,
    });
    runId = run.id;

    await writeAuditLog({
      actorUserId: params.actorUserId,
      action: "GICS_BULK_IMPORT_COMMITTED",
      entityType: "gics_update_run",
      entityId: run.id,
      after: {
        sourceName: params.sourceName,
        scanned: params.rows.length,
        inserted,
        updated,
        failed: totalFailed,
      },
      ipAddress: params.ipAddress,
    });
  }

  return {
    mode: params.mode,
    runId,
    summary: {
      totalRows: params.rows.length,
      newCount,
      updateCount,
      duplicateInFileCount,
      errorCount,
      inserted,
      updated,
      failed: errorCount + failed,
    },
    previewRows: previewRows.slice(0, 200),
    truncated: previewRows.length > 200,
    commitErrors: commitErrors.slice(0, 10),
  };
}

function mergeIndexCsv(existingCsv: string | null | undefined, nextCode: string | null | undefined): string | null {
  const parts = new Set<string>();
  for (const raw of String(existingCsv ?? "").split(",")) {
    const clean = raw.trim().toUpperCase();
    if (clean) parts.add(clean);
  }
  for (const raw of String(nextCode ?? "").split(/[,;]/)) {
    const clean = raw.trim().toUpperCase();
    if (clean) parts.add(clean);
  }
  return parts.size > 0 ? Array.from(parts).join(",") : null;
}

async function linkCompanyIndices(
  companyId: string,
  indexCodeRaw: string | null | undefined,
  sourceName: string,
  now: string
) {
  if (!indexCodeRaw) return;
  const codes = indexCodeRaw
    .split(/[,;]/)
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  for (const idxCode of codes) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO index_constituents (index_code, company_id, as_of_date, source_name, created_at)
       SELECT code, ?, ?, ?, ? FROM market_indices WHERE code = ?`
    )
      .bind(companyId, now.slice(0, 10), sourceName, now, idxCode)
      .run()
      .catch(() => {});
  }
}

async function createGicsCompanyWithoutRunLog(
  input: {
    primaryTicker: string;
    bareTicker: string;
    canonicalSymbol: string;
    officialName: string;
    exchangeCode: string;
    countryCode: string;
    countryName: string;
    currencyCode: string;
    accountingStandard: string;
    fiscalYearEndMonth: number;
    isin: string | null;
    indexCode: string | null;
    subIndustryCode: string | null;
    officialWebsite: string | null;
    listingBoard: string | null;
    dataSourceLabel: string;
    isActive: boolean;
  },
  tax: {
    subCode: string;
    subName: string;
    indCode: string;
    igCode: string;
    secCode: string;
    secName: string;
    archetype: string;
  } | null
): Promise<string> {
  const companyId = newId("cmp");
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const board = normalizeListingBoard(input.listingBoard);
  const listingStatus = input.isActive ? "active" : "delisted";
  const classificationStatus = tax ? "provisional" : "pending";
  const confidenceLevel = tax ? "medium" : "low";
  const indexCsv = mergeIndexCsv(null, input.indexCode);

  await env.DB.prepare(
    `INSERT INTO companies (
       id, primary_ticker, canonical_symbol, isin, official_name, listing_board, listing_status,
       official_website, reporting_currency, country_code, accounting_standard, fiscal_year_end_month,
       is_operating_equity, is_synthetic, exchange_code, country_name, data_source_label, is_active, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      companyId,
      input.primaryTicker,
      input.canonicalSymbol,
      input.isin,
      input.officialName,
      board,
      listingStatus,
      input.officialWebsite,
      input.currencyCode,
      input.countryCode,
      input.accountingStandard,
      input.fiscalYearEndMonth,
      input.exchangeCode,
      input.countryName,
      input.dataSourceLabel,
      input.isActive ? 1 : 0,
      now,
      now
    )
    .run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO company_listings (
       id, company_id, exchange_code, ticker, security_type, listing_board,
       listing_status, currency_code, is_primary_listing, isin, created_at, updated_at
     ) VALUES (?, ?, ?, ?, 'common_equity', ?, ?, ?, 1, ?, ?, ?)`
  )
    .bind(
      newId("lst"),
      companyId,
      input.exchangeCode,
      input.bareTicker,
      board,
      listingStatus,
      input.currencyCode,
      input.isin,
      now,
      now
    )
    .run()
    .catch(() => {});

  await env.DB.prepare(
    `INSERT OR IGNORE INTO company_tickers (id, company_id, exchange_code, ticker, share_class, is_primary, effective_from)
     VALUES (?, ?, ?, ?, 'common', 1, ?)`
  )
    .bind(newId("tkr"), companyId, input.exchangeCode, input.bareTicker, today)
    .run();

  await env.DB.prepare(
    `INSERT INTO company_classifications (
       id, company_id, version_code, sub_industry_code, is_primary,
       classification_status, confidence_level, is_official_gics, official_gics_note,
       rationale, review_status, source_name, effective_from, effective_to
     ) VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?, ?, NULL)`
  )
    .bind(
      newId("cc"),
      companyId,
      ACTIVE_GICS_VERSION,
      tax?.subCode ?? null,
      classificationStatus,
      confidenceLevel,
      "Imported via Bulk CSV/Excel GICS Management.",
      "Bulk import record.",
      tax ? "Bulk Imported" : "Pending Review",
      input.dataSourceLabel,
      today
    )
    .run();

  await env.DB.prepare(
    `INSERT INTO company_latest_snapshots (
       company_id, primary_ticker, canonical_symbol, isin, official_name,
       sector_code, sector_name, industry_group_code, industry_code,
       sub_industry_code, sub_industry_name, accounting_archetype,
       classification_status, confidence_level, is_official_gics, special_case_flag,
       review_status, listing_board, listing_status, reporting_currency,
       country_code, accounting_standard, fiscal_year_end_month, index_memberships_csv,
       has_financials, has_segments, has_operating_kpis, data_completeness_pct,
       refreshed_at, exchange_code, country_name, official_website, logo_url,
       data_source_label, is_active, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, ?, ?, NULL, ?, ?, ?)`
  )
    .bind(
      companyId,
      input.primaryTicker,
      input.canonicalSymbol,
      input.isin,
      input.officialName,
      tax?.secCode ?? null,
      tax?.secName ?? null,
      tax?.igCode ?? null,
      tax?.indCode ?? null,
      tax?.subCode ?? null,
      tax?.subName ?? null,
      tax?.archetype ?? "non_financial",
      classificationStatus,
      confidenceLevel,
      tax ? "Bulk Imported" : "Pending Review",
      board,
      listingStatus,
      input.currencyCode,
      input.countryCode,
      input.accountingStandard,
      input.fiscalYearEndMonth,
      indexCsv,
      now,
      input.exchangeCode,
      input.countryName,
      input.officialWebsite,
      input.dataSourceLabel,
      input.isActive ? 1 : 0,
      now
    )
    .run();

  await linkCompanyIndices(companyId, input.indexCode, input.dataSourceLabel, now);
  return companyId;
}

async function updateGicsCompanyNonDestructive(
  companyId: string,
  input: {
    officialName: string;
    exchangeCode: string;
    listingExchangeCode: string;
    listingBareTicker: string;
    listingCurrencyCode: string;
    isDualListingMerge: boolean;
    isin: string | null;
    indexCode: string | null;
    prevIndexMembershipsCsv: string | null;
    countryName: string;
    subIndustryCode: string | null;
    prevSubIndustryCode: string | null;
    officialWebsite: string | null;
    listingBoard: string | null;
    dataSourceLabel: string;
    isActive: boolean;
  },
  tax: {
    subCode: string;
    subName: string;
    indCode: string;
    igCode: string;
    secCode: string;
    secName: string;
    archetype: string;
  } | null
) {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const listingStatus = input.isActive ? "active" : "delisted";
  const mergedIndexCsv = mergeIndexCsv(input.prevIndexMembershipsCsv, input.indexCode);

  await env.DB.prepare(
    `UPDATE companies
     SET official_name = ?,
         exchange_code = ?,
         country_name = ?,
         isin = COALESCE(?, isin),
         listing_board = ?,
         listing_status = ?,
         official_website = ?,
         data_source_label = ?,
         is_active = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      input.officialName,
      input.exchangeCode,
      input.countryName,
      input.isin,
      input.listingBoard,
      listingStatus,
      input.officialWebsite,
      input.dataSourceLabel,
      input.isActive ? 1 : 0,
      now,
      companyId
    )
    .run();

  // Upsert listing in company_listings (supports dual-listing e.g. BSE merged onto NSE company via ISIN!)
  await env.DB.prepare(
    `INSERT OR IGNORE INTO company_listings (
       id, company_id, exchange_code, ticker, security_type, listing_board,
       listing_status, currency_code, is_primary_listing, isin, created_at, updated_at
     ) VALUES (?, ?, ?, ?, 'common_equity', ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      newId("lst"),
      companyId,
      input.listingExchangeCode,
      input.listingBareTicker,
      input.listingBoard,
      listingStatus,
      input.listingCurrencyCode,
      input.isDualListingMerge ? 0 : 1,
      input.isin,
      now,
      now
    )
    .run()
    .catch(() => {});

  if (input.subIndustryCode && input.subIndustryCode !== input.prevSubIndustryCode && tax) {
    await env.DB.prepare(
      `UPDATE company_classifications
       SET effective_to = ?, classification_status = 'historical'
       WHERE company_id = ? AND is_primary = 1 AND effective_to IS NULL`
    )
      .bind(today, companyId)
      .run();

    await env.DB.prepare(
      `INSERT INTO company_classifications (
         id, company_id, version_code, sub_industry_code, is_primary,
         classification_status, confidence_level, is_official_gics, official_gics_note,
         rationale, review_status, source_name, effective_from, effective_to
       ) VALUES (?, ?, ?, ?, 1, 'provisional', 'medium', 0, ?, ?, 'Bulk Updated', ?, ?, NULL)`
    )
      .bind(
        newId("cc"),
        companyId,
        ACTIVE_GICS_VERSION,
        tax.subCode,
        "Updated via Bulk CSV/Excel Import.",
        "Bulk import non-destructive classification update.",
        input.dataSourceLabel,
        today
      )
      .run();
  }

  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET official_name = ?,
         isin = COALESCE(?, isin),
         index_memberships_csv = ?,
         sector_code = COALESCE(?, sector_code),
         sector_name = COALESCE(?, sector_name),
         industry_group_code = COALESCE(?, industry_group_code),
         industry_code = COALESCE(?, industry_code),
         sub_industry_code = COALESCE(?, sub_industry_code),
         sub_industry_name = COALESCE(?, sub_industry_name),
         accounting_archetype = COALESCE(?, accounting_archetype),
         classification_status = CASE WHEN ? IS NOT NULL AND classification_status = 'pending' THEN 'provisional' ELSE classification_status END,
         listing_board = ?,
         listing_status = ?,
         exchange_code = ?,
         country_name = ?,
         official_website = ?,
         data_source_label = ?,
         is_active = ?,
         updated_at = ?,
         refreshed_at = ?
     WHERE company_id = ?`
  )
    .bind(
      input.officialName,
      input.isin,
      mergedIndexCsv,
      tax?.secCode ?? null,
      tax?.secName ?? null,
      tax?.igCode ?? null,
      tax?.indCode ?? null,
      tax?.subCode ?? null,
      tax?.subName ?? null,
      tax?.archetype ?? null,
      tax?.subCode ?? null,
      input.listingBoard,
      listingStatus,
      input.exchangeCode,
      input.countryName,
      input.officialWebsite,
      input.dataSourceLabel,
      input.isActive ? 1 : 0,
      now,
      now,
      companyId
    )
    .run();

  await linkCompanyIndices(companyId, input.indexCode, input.dataSourceLabel, now);
}

export async function uploadCompanyLogoToR2(params: {
  tickerOrCompanyId: string;
  fileBytes: Uint8Array;
  originalBytes?: number | null;
  width?: number | null;
  height?: number | null;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  if (params.fileBytes.byteLength <= 0 || params.fileBytes.byteLength > MAX_LOGO_BYTES) {
    throw new Error("Ukuran file logo harus antara 1 byte hingga 5 MB.");
  }

  const detectedMime = detectLogoMagicType(params.fileBytes);
  if (!detectedMime) {
    throw new Error("Format file logo tidak valid. Hanya PNG, JPG/JPEG, WebP, dan SVG yang diizinkan.");
  }

  const lookup = params.tickerOrCompanyId.trim();
  const comp = await env.DB.prepare(
    `SELECT id, primary_ticker AS primaryTicker, logo_r2_key AS logoR2Key
     FROM companies
     WHERE id = ? OR UPPER(primary_ticker) = ?
     LIMIT 1`
  )
    .bind(lookup, lookup.toUpperCase())
    .first<{ id: string; primaryTicker: string; logoR2Key: string | null }>();

  if (!comp) {
    throw new Error(`Perusahaan '${lookup}' tidak ditemukan di database.`);
  }

  let finalBytes: Uint8Array = params.fileBytes;
  let finalMime: AllowedLogoMimeType = detectedMime;
  let origBytes = params.originalBytes && params.originalBytes > 0 ? params.originalBytes : params.fileBytes.byteLength;
  let width = params.width ?? null;
  let height = params.height ?? null;

  // Always sanitize & optimize SVG server-side as defense-in-depth
  if (finalMime === "image/svg+xml") {
    const rawSvg = new TextDecoder("utf-8").decode(params.fileBytes);
    const opt = optimizeAndSanitizeSvg(rawSvg);
    finalBytes = new TextEncoder().encode(opt.optimizedSvg);
    if (!params.originalBytes) origBytes = opt.originalBytes;
    width = width ?? opt.width;
    height = height ?? opt.height;
  } else if (width == null || height == null) {
    const dims = extractRasterDimensions(finalBytes, finalMime);
    width = width ?? dims.width;
    height = height ?? dims.height;
  }

  const ext = extensionForLogoMime(finalMime);
  const r2Key = `logos/${comp.primaryTicker}.${ext}`;
  const now = new Date().toISOString();
  const versionStamp = Date.now();
  const logoUrl = `/api/v1/logos/${encodeURIComponent(comp.primaryTicker)}?v=${versionStamp}`;

  // Upload persistently to Cloudflare R2
  await env.RAW_BUCKET.put(r2Key, finalBytes, {
    httpMetadata: {
      contentType: finalMime,
      cacheControl: "public, max-age=31536000, immutable",
    },
    customMetadata: {
      ticker: comp.primaryTicker,
      companyId: comp.id,
      originalBytes: String(origBytes),
      compressedBytes: String(finalBytes.byteLength),
      uploadedBy: params.actorUserId,
      uploadedAt: now,
    },
  });

  // Clean up previous R2 object if file extension changed
  if (comp.logoR2Key && comp.logoR2Key !== r2Key) {
    try {
      await env.RAW_BUCKET.delete(comp.logoR2Key);
    } catch {
      // ignore non-fatal cleanup error
    }
  }

  await env.DB.prepare(
    `UPDATE companies
     SET logo_r2_key = ?,
         logo_url = ?,
         logo_mime_type = ?,
         logo_original_bytes = ?,
         logo_compressed_bytes = ?,
         logo_width = ?,
         logo_height = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      r2Key,
      logoUrl,
      finalMime,
      origBytes,
      finalBytes.byteLength,
      width,
      height,
      now,
      comp.id
    )
    .run();

  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET logo_url = ?, updated_at = ?, refreshed_at = ?
     WHERE company_id = ?`
  )
    .bind(logoUrl, now, now, comp.id)
    .run();

  await recordGicsUpdateRun({
    runMode: "logo_update",
    sourceName: `Logo Upload (${comp.primaryTicker})`,
    status: "succeeded",
    recordsScanned: 1,
    recordsInserted: 0,
    recordsUpdated: 1,
    recordsDeleted: 0,
    recordsFailed: 0,
    details: {
      ticker: comp.primaryTicker,
      mimeType: finalMime,
      originalBytes: origBytes,
      compressedBytes: finalBytes.byteLength,
      width,
      height,
    },
    actorUserId: params.actorUserId,
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "COMPANY_LOGO_UPLOADED",
    entityType: "company",
    entityId: comp.id,
    after: {
      ticker: comp.primaryTicker,
      r2Key,
      logoUrl,
      mimeType: finalMime,
      originalBytes: origBytes,
      compressedBytes: finalBytes.byteLength,
    },
    ipAddress: params.ipAddress,
  });

  return {
    companyId: comp.id,
    ticker: comp.primaryTicker,
    logoUrl,
    r2Key,
    mimeType: finalMime,
    originalBytes: origBytes,
    compressedBytes: finalBytes.byteLength,
    width,
    height,
    updatedAt: now,
  };
}

export async function deleteCompanyLogoFromR2(
  tickerOrCompanyId: string,
  actorUserId: string,
  ipAddress?: string | null
) {
  const lookup = tickerOrCompanyId.trim();
  const comp = await env.DB.prepare(
    `SELECT id, primary_ticker AS primaryTicker, logo_r2_key AS logoR2Key, logo_url AS logoUrl
     FROM companies
     WHERE id = ? OR UPPER(primary_ticker) = ?
     LIMIT 1`
  )
    .bind(lookup, lookup.toUpperCase())
    .first<{ id: string; primaryTicker: string; logoR2Key: string | null; logoUrl: string | null }>();

  if (!comp) return null;

  if (comp.logoR2Key) {
    try {
      await env.RAW_BUCKET.delete(comp.logoR2Key);
    } catch (err) {
      console.warn("[deleteCompanyLogoFromR2] R2 delete warning:", err);
    }
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE companies
     SET logo_r2_key = NULL,
         logo_url = NULL,
         logo_mime_type = NULL,
         logo_original_bytes = NULL,
         logo_compressed_bytes = NULL,
         logo_width = NULL,
         logo_height = NULL,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(now, comp.id)
    .run();

  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET logo_url = NULL, updated_at = ?, refreshed_at = ?
     WHERE company_id = ?`
  )
    .bind(now, now, comp.id)
    .run();

  await recordGicsUpdateRun({
    runMode: "logo_update",
    sourceName: `Logo Removed (${comp.primaryTicker})`,
    status: "succeeded",
    recordsScanned: 1,
    recordsInserted: 0,
    recordsUpdated: 1,
    recordsDeleted: 0,
    recordsFailed: 0,
    details: { ticker: comp.primaryTicker, removedKey: comp.logoR2Key },
    actorUserId,
  });

  await writeAuditLog({
    actorUserId,
    action: "COMPANY_LOGO_DELETED",
    entityType: "company",
    entityId: comp.id,
    before: { ticker: comp.primaryTicker, logoR2Key: comp.logoR2Key, logoUrl: comp.logoUrl },
    ipAddress,
  });

  return { companyId: comp.id, ticker: comp.primaryTicker };
}

export async function getCompanyLogoObjectFromR2(ticker: string) {
  const cleanTicker = ticker.trim().toUpperCase();
  const comp = await env.DB.prepare(
    `SELECT logo_r2_key AS logoR2Key, logo_mime_type AS logoMimeType
     FROM companies
     WHERE UPPER(primary_ticker) = ?
     LIMIT 1`
  )
    .bind(cleanTicker)
    .first<{ logoR2Key: string | null; logoMimeType: string | null }>();

  if (!comp?.logoR2Key) return null;

  const obj = await env.RAW_BUCKET.get(comp.logoR2Key);
  if (!obj) return null;

  return {
    body: obj.body,
    contentType: comp.logoMimeType || obj.httpMetadata?.contentType || "application/octet-stream",
    etag: obj.httpEtag,
  };
}

export async function runGicsUpdateNow(
  actorUserId: string,
  ipAddress?: string | null
) {
  const config = await getGicsSyncConfig();
  const now = new Date().toISOString();

  // Case A: User configured an external HTTPS licensed JSON or CSV feed URL
  if (config.sourceUrl && config.sourceUrl.trim().length > 0) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(config.sourceUrl.trim(), {
        method: "GET",
        headers: { Accept: "application/json, text/csv, text/plain" },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} saat menghubungi ${config.sourceUrl}`);
      }

      const contentType = res.headers.get("content-type") || "";
      const bodyText = await res.text();
      let importRows: GicsBulkImportInputRow[] = [];

      if (contentType.includes("json") || bodyText.trim().startsWith("[") || bodyText.trim().startsWith("{")) {
        const parsed = JSON.parse(bodyText) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : Array.isArray((parsed as { data?: unknown[] })?.data)
            ? (parsed as { data: unknown[] }).data
            : [];
        importRows = arr.map((item, idx) => {
          const rec = item as Record<string, unknown>;
          return {
            rowNumber: idx + 1,
            ticker: String(rec.ticker ?? rec.primaryTicker ?? rec.symbol ?? "").trim().toUpperCase(),
            officialName: String(rec.officialName ?? rec.companyName ?? rec.name ?? "").trim(),
            exchangeCode: String(rec.exchangeCode ?? rec.exchange ?? "IDX").trim().toUpperCase(),
            countryName: String(rec.countryName ?? rec.country ?? "Indonesia").trim(),
            subIndustryCode: rec.subIndustryCode ? String(rec.subIndustryCode) : null,
            officialWebsite: rec.officialWebsite ? String(rec.officialWebsite) : null,
            listingBoard: rec.listingBoard ? String(rec.listingBoard) : null,
            dataSourceLabel: config.sourceName,
            isActive: rec.isActive !== false && rec.isActive !== 0,
          };
        });
      } else {
        const matrix = parseCsvMatrix(bodyText);
        const normalized = normalizeGicsMatrix(matrix, "csv");
        importRows = normalized.rows.map((r) => ({
          rowNumber: r.rowNumber,
          ticker: r.ticker,
          officialName: r.officialName,
          exchangeCode: r.exchangeCode,
          countryName: r.countryName,
          subIndustryCode: r.subIndustryCode,
          officialWebsite: r.officialWebsite,
          listingBoard: r.listingBoard,
          dataSourceLabel: r.dataSourceLabel || config.sourceName,
          isActive: r.isActive,
        }));
      }

      if (importRows.length === 0) {
        throw new Error("Feed sumber eksternal merespons 0 baris data valid.");
      }

      const result = await previewOrCommitBulkImport({
        mode: "commit",
        sourceName: `Update Now: ${config.sourceName}`,
        rows: importRows,
        actorUserId,
        ipAddress,
      });

      const finalStatus = result.summary.failed === 0 ? "succeeded" : "partial";
      const updatedConfig: GicsSyncConfig = {
        ...config,
        lastRunAt: now,
        lastRunStatus: finalStatus,
        nextRunAt: computeNextRunAt(config.schedule, config.enabled, now),
      };
      await persistSyncConfigInternal(updatedConfig, actorUserId, now);

      return {
        status: finalStatus,
        mode: "external_feed",
        message: `Sinkronisasi eksternal selesai: ${result.summary.inserted} baru, ${result.summary.updated} diperbarui, ${result.summary.failed} gagal.`,
        summary: result.summary,
        syncConfig: updatedConfig,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menghubungi sumber eksternal.";
      await recordGicsUpdateRun({
        runMode: "update_now",
        sourceName: config.sourceName,
        status: "failed",
        recordsScanned: 0,
        recordsInserted: 0,
        recordsUpdated: 0,
        recordsDeleted: 0,
        recordsFailed: 0,
        errorMessage: msg,
        details: { sourceUrl: config.sourceUrl },
        actorUserId,
      });
      const updatedConfig: GicsSyncConfig = {
        ...config,
        lastRunAt: now,
        lastRunStatus: "failed",
        nextRunAt: computeNextRunAt(config.schedule, config.enabled, now),
      };
      await persistSyncConfigInternal(updatedConfig, actorUserId, now);

      return {
        status: "failed",
        mode: "external_feed",
        message: `Gagal menarik data dari sumber eksternal: ${msg}`,
        summary: { totalRows: 0, inserted: 0, updated: 0, failed: 0 },
        syncConfig: updatedConfig,
      };
    }
  }

  // Case B: Internal non-destructive reconciliation sync (when no licensed external feed URL is configured)
  const scannedRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM companies`).first<{ cnt: number }>();
  const scanned = Number(scannedRow?.cnt ?? 0);

  // Re-sync company_latest_snapshots metadata & taxonomy labels directly from normalized companies + GICS tables
  const syncRes = await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET official_name = (SELECT c.official_name FROM companies c WHERE c.id = company_latest_snapshots.company_id),
         exchange_code = COALESCE((SELECT c.exchange_code FROM companies c WHERE c.id = company_latest_snapshots.company_id), 'IDX'),
         country_name = COALESCE((SELECT c.country_name FROM companies c WHERE c.id = company_latest_snapshots.company_id), 'Indonesia'),
         official_website = (SELECT c.official_website FROM companies c WHERE c.id = company_latest_snapshots.company_id),
         logo_url = (SELECT c.logo_url FROM companies c WHERE c.id = company_latest_snapshots.company_id),
         data_source_label = (SELECT c.data_source_label FROM companies c WHERE c.id = company_latest_snapshots.company_id),
         is_active = COALESCE((SELECT c.is_active FROM companies c WHERE c.id = company_latest_snapshots.company_id), 1),
         sector_name = COALESCE((SELECT gs.name FROM gics_sectors gs WHERE gs.code = company_latest_snapshots.sector_code), sector_name),
         sub_industry_name = COALESCE((SELECT gsub.name FROM gics_sub_industries gsub WHERE gsub.code = company_latest_snapshots.sub_industry_code), sub_industry_name),
         refreshed_at = ?
     WHERE EXISTS (SELECT 1 FROM companies c WHERE c.id = company_latest_snapshots.company_id)`
  )
    .bind(now)
    .run();

  const updatedCount = Number(syncRes.meta?.changes ?? scanned);

  const run = await recordGicsUpdateRun({
    runMode: "update_now",
    sourceName: `${config.sourceName} (Internal Snapshot & Taxonomy Sync)`,
    status: "succeeded",
    recordsScanned: scanned,
    recordsInserted: 0,
    recordsUpdated: updatedCount,
    recordsDeleted: 0,
    recordsFailed: 0,
    details: {
      note: "Internal non-destructive snapshot & GICS taxonomy verification completed. Configure a licensed HTTPS source URL for automated external feed pulls.",
    },
    actorUserId,
  });

  const updatedConfig: GicsSyncConfig = {
    ...config,
    lastRunAt: now,
    lastRunStatus: "succeeded",
    nextRunAt: computeNextRunAt(config.schedule, config.enabled, now),
  };
  await persistSyncConfigInternal(updatedConfig, actorUserId, now);

  await writeAuditLog({
    actorUserId,
    action: "GICS_UPDATE_NOW_EXECUTED",
    entityType: "gics_update_run",
    entityId: run.id,
    after: { mode: "internal_reconciliation", scanned, updated: updatedCount },
    ipAddress,
  });

  return {
    status: "succeeded",
    mode: "internal_reconciliation",
    message: `Sinkronisasi & verifikasi internal berhasil pada ${scanned} perusahaan (${updatedCount} snapshot tersinkron). Untuk penarikan feed otomatis eksternal, masukkan URL sumber berlisensi HTTPS di panel jadwal.`,
    summary: { totalRows: scanned, inserted: 0, updated: updatedCount, failed: 0 },
    syncConfig: updatedConfig,
  };
}

async function persistSyncConfigInternal(
  config: GicsSyncConfig,
  actorUserId: string,
  now: string
) {
  await env.DB.prepare(
    `INSERT INTO platform_settings (key, value_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`
  )
    .bind(GICS_SYNC_SETTING_KEY, JSON.stringify(config), actorUserId, now)
    .run();
}

export async function batchReviewGicsClassifications(params: {
  companyIds: string[];
  decision: GicsBatchReviewDecision;
  confidenceLevel: GicsConfidenceLevel;
  sourceReference: string;
  reviewerNotes?: string | null;
  actorUserId: string;
  ipAddress?: string | null;
}): Promise<{
  updatedCount: number;
  skippedCount: number;
  updatedTickers: string[];
  skipped: Array<{ companyId: string; primaryTicker: string; reason: string }>;
}> {
  const uniqueIds = Array.from(
    new Set(params.companyIds.map((id) => id.trim()).filter(Boolean))
  ).slice(0, 100);

  if (uniqueIds.length === 0) {
    throw new Error("Pilih minimal satu perusahaan untuk batch review.");
  }

  const placeholders = uniqueIds.map(() => "?").join(", ");
  const rowsRes = await env.DB.prepare(
    `SELECT
       c.id AS companyId,
       c.primary_ticker AS primaryTicker,
       c.official_name AS officialName,
       s.sub_industry_code AS subIndustryCode,
       COALESCE(s.classification_status, 'pending') AS classificationStatus
     FROM companies c
     LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
     WHERE c.id IN (${placeholders})`
  )
    .bind(...uniqueIds)
    .all<{
      companyId: string;
      primaryTicker: string;
      officialName: string;
      subIndustryCode: string | null;
      classificationStatus: string;
    }>();

  const candidates = rowsRes.results ?? [];
  const check = evaluateGicsBatchReview({
    candidates,
    decision: params.decision,
    confidenceLevel: params.confidenceLevel,
    sourceReference: params.sourceReference,
  });

  if (!check.ok || !check.evaluation) {
    throw new Error(check.error ?? "Validasi batch review GICS gagal.");
  }

  const now = new Date().toISOString();
  const cleanRef = params.sourceReference.trim();
  const cleanNotes = params.reviewerNotes?.trim() || null;
  const noteCombined = cleanNotes
    ? `[Batch Review ${now.slice(0, 10)}] Ref: ${cleanRef} — ${cleanNotes}`
    : `[Batch Review ${now.slice(0, 10)}] Ref: ${cleanRef}`;

  const updatedTickers: string[] = [];

  for (const item of check.evaluation.eligible) {
    // Update current active company_classifications row if present
    await env.DB.prepare(
      `UPDATE company_classifications
       SET classification_status = ?,
           confidence_level = ?,
           review_status = ?,
           analyst_notes = CASE
             WHEN analyst_notes IS NULL OR TRIM(analyst_notes) = '' THEN ?
             ELSE analyst_notes || char(10) || ?
           END,
           updated_at = ?
       WHERE company_id = ? AND is_current = 1`
    )
      .bind(
        item.nextStatus,
        item.nextConfidence,
        item.nextStatus === "verified" ? "approved" : "provisional_reviewed",
        noteCombined,
        noteCombined,
        now,
        item.companyId
      )
      .run();

    // Sync snapshot & company source label
    await env.DB.prepare(
      `UPDATE company_latest_snapshots
       SET classification_status = ?,
           confidence_level = ?,
           data_source_label = ?,
           updated_at = ?,
           refreshed_at = ?
       WHERE company_id = ?`
    )
      .bind(item.nextStatus, item.nextConfidence, cleanRef, now, now, item.companyId)
      .run();

    await env.DB.prepare(
      `UPDATE companies
       SET data_source_label = ?,
           updated_at = ?
       WHERE id = ?`
    )
      .bind(cleanRef, now, item.companyId)
      .run();

    updatedTickers.push(item.primaryTicker);
  }

  await recordGicsUpdateRun({
    runMode: "manual_crud",
    sourceName: `GICS Batch Review (${params.decision.toUpperCase()}) · ${cleanRef}`,
    status: check.evaluation.skipped.length > 0 && updatedTickers.length > 0 ? "partial" : updatedTickers.length > 0 ? "succeeded" : "skipped",
    recordsScanned: candidates.length,
    recordsInserted: 0,
    recordsUpdated: updatedTickers.length,
    recordsDeleted: 0,
    recordsFailed: check.evaluation.skipped.length,
    details: {
      decision: params.decision,
      confidenceLevel: params.confidenceLevel,
      sourceReference: cleanRef,
      updatedTickers,
      skipped: check.evaluation.skipped,
    },
    actorUserId: params.actorUserId,
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    action: "GICS_BATCH_CLASSIFICATION_REVIEW",
    entityType: "company_classifications",
    entityId: updatedTickers.slice(0, 10).join(",") || "none",
    after: {
      decision: params.decision,
      confidenceLevel: params.confidenceLevel,
      sourceReference: cleanRef,
      updatedCount: updatedTickers.length,
      skippedCount: check.evaluation.skipped.length,
    },
    ipAddress: params.ipAddress,
  });

  return {
    updatedCount: updatedTickers.length,
    skippedCount: check.evaluation.skipped.length,
    updatedTickers,
    skipped: check.evaluation.skipped,
  };
}
