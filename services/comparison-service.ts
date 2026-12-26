import { env } from "cloudflare:workers";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/database";
import {
  catalysts,
  companyLatestSnapshots,
  financialPeriods,
  financialRatios,
  gicsIndustries,
  gicsIndustryGroups,
  gicsSectors,
  gicsSubIndustries,
  industryDrivers,
  industryProfiles,
  metricDictionary,
  peerGroupMembers,
  peerGroups,
  risks,
  sectorDrivers,
} from "@/database/schema";
import { isMetricSuppressedForArchetype } from "@/lib/archetypes";
import {
  convertMonetaryAmount,
  resolveFxRate,
  type FxRateResolution,
} from "@/lib/fx-converter";
import { ensureDriverBlueprintSchema } from "@/services/driver-rebalance-service";
import { loadLatestFxQuotes } from "@/services/market-data-service";
import type { CompareRequestPayload } from "@/validations/valuation";

export interface ComparisonCell {
  entityId: string;
  value: number | string | null;
  status: "available" | "missing" | "suppressed";
  note?: string;
}

export interface ComparisonRow {
  rowKey: string;
  label: string;
  category: string;
  valueFormat: "currency" | "percent" | "ratio" | "multiple" | "integer" | "decimal" | "text";
  isHigherBetter?: number | null;
  cells: ComparisonCell[];
  peerMedian: number | null;
  peerMin: number | null;
  peerMax: number | null;
  validCount?: number;
  industryMedian?: number | null;
  industryValidCount?: number;
  industryTotalCount?: number;
  industryComparable?: boolean;
}

export interface ComparisonEntityHeader {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  sectorCode?: string | null;
  archetype?: string;
  classificationStatus?: string;
  confidenceLevel?: string;
  reportingCurrency?: string;
  latestPeriodLabel?: string | null;
  href: string;
}

export interface ComparisonResponse {
  dimension: "sector" | "industry" | "company";
  frequency: string;
  currency: string;
  entities: ComparisonEntityHeader[];
  rows: ComparisonRow[];
  warnings: string[];
  chartCandidates: {
    rowKey: string;
    label: string;
    valueFormat: string;
    data: { entity: string; value: number | null }[];
  }[];
  meta: {
    asOfDate: string;
    coverageStatus: string;
    suppressedCellCount: number;
    missingCellCount: number;
    fxMeta?: {
      displayCurrency: string;
      latestRateDate: string | null;
      ratesUsed: Array<{ pair: string; rate: number; rateDate: string | null; path: string }>;
      missingPairs: string[];
    };
    industryBenchmark?: {
      subIndustryCode: string | null;
      subIndustryName: string | null;
      totalPeers: number;
      comparable: boolean;
      note: string;
    };
  };
}

function computeStats(values: number[]): { median: number | null; min: number | null; max: number | null } {
  if (values.length === 0) return { median: null, min: null, max: null };
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return { median, min: sorted[0], max: sorted[sorted.length - 1] };
}

export async function getComparisonDirectory() {
  const db = getDb();

  const [sectors, subIndustries, companies, groups, groupMembers] = await Promise.all([
    db.select().from(gicsSectors).orderBy(asc(gicsSectors.code)),
    db
      .select({
        code: gicsSubIndustries.code,
        name: gicsSubIndustries.name,
        industryCode: gicsSubIndustries.industryCode,
        sectorCode: gicsIndustries.industryGroupCode,
      })
      .from(gicsSubIndustries)
      .leftJoin(gicsIndustries, eq(gicsSubIndustries.industryCode, gicsIndustries.code))
      .orderBy(asc(gicsSubIndustries.code)),
    db
      .select({
        companyId: companyLatestSnapshots.companyId,
        primaryTicker: companyLatestSnapshots.primaryTicker,
        officialName: companyLatestSnapshots.officialName,
        sectorCode: companyLatestSnapshots.sectorCode,
        sectorName: companyLatestSnapshots.sectorName,
        subIndustryCode: companyLatestSnapshots.subIndustryCode,
        subIndustryName: companyLatestSnapshots.subIndustryName,
        accountingArchetype: companyLatestSnapshots.accountingArchetype,
        classificationStatus: companyLatestSnapshots.classificationStatus,
        confidenceLevel: companyLatestSnapshots.confidenceLevel,
      })
      .from(companyLatestSnapshots)
      .orderBy(asc(companyLatestSnapshots.primaryTicker)),
    db.select().from(peerGroups).where(eq(peerGroups.isSystem, 1)).orderBy(asc(peerGroups.name)),
    db.select().from(peerGroupMembers).orderBy(asc(peerGroupMembers.sortOrder)),
  ]);

  const companyById = new Map(companies.map((c) => [c.companyId, c]));
  const subCountMap = new Map<string, number>();
  for (const c of companies) {
    if (c.subIndustryCode) {
      subCountMap.set(c.subIndustryCode, (subCountMap.get(c.subIndustryCode) ?? 0) + 1);
    }
  }

  const representedSubIndustries = subIndustries
    .filter((s) => (subCountMap.get(s.code) ?? 0) > 0)
    .map((s) => ({
      code: s.code,
      name: s.name,
      issuerCount: subCountMap.get(s.code) ?? 0,
    }));

  const presets = groups.map((g) => {
    const tickers = groupMembers
      .filter((m) => m.peerGroupId === g.id)
      .map((m) => companyById.get(m.companyId)?.primaryTicker)
      .filter((t): t is string => Boolean(t));
    return {
      id: g.id,
      name: g.name,
      description: g.description,
      tickers,
    };
  });

  return {
    sectors: sectors.map((s) => ({ code: s.code, name: s.name })),
    subIndustries: representedSubIndustries,
    companies,
    presets,
  };
}

const DEFAULT_COMPANY_RATIO_CODES = [
  "REV_GROWTH",
  "EBITDA_GROWTH",
  "NI_GROWTH",
  "GROSS_MARGIN",
  "EBITDA_MARGIN",
  "NET_MARGIN",
  "ROE",
  "ROA",
  "ROIC",
  "DER",
  "NET_DEBT_EBITDA",
  "EV_EBITDA",
  "PE",
  "PB",
  "DIVIDEND_YIELD",
  "FCF_YIELD",
  "BANK_NIM",
  "BANK_CASA",
  "BANK_NPL",
  "BANK_CAR",
];

async function runCompanyComparison(req: CompareRequestPayload): Promise<ComparisonResponse> {
  await ensureDriverBlueprintSchema();
  const db = getDb();
  const tickers = req.entityIds.map((id) => id.trim().toUpperCase());

  const snaps = await db
    .select()
    .from(companyLatestSnapshots)
    .where(inArray(companyLatestSnapshots.primaryTicker, tickers));

  // Preserve requested ordering
  const snapByTicker = new Map(snaps.map((s) => [s.primaryTicker, s]));
  const ordered = tickers
    .map((t) => snapByTicker.get(t))
    .filter((s): s is (typeof snaps)[number] => Boolean(s));

  const warnings: string[] = [];
  if (ordered.length < 2) {
    warnings.push("Fewer than 2 valid IDX tickers were found in the current database.");
  }

  const archetypes = new Set(ordered.map((c) => c.accountingArchetype));
  if (archetypes.has("bank") && archetypes.size > 1) {
    warnings.push(
      "Mixed Accounting Archetypes Detected: Comparing deposit-taking banks alongside non-financial corporates. Non-bank ratios (EV/EBITDA, Gross Margin, EBITDA Margin, ROIC, DER, Net Debt/EBITDA, FCF Yield) are structurally suppressed for banking issuers to prevent misleading comparisons."
    );
  }

  const currencies = new Set(ordered.map((c) => c.reportingCurrency));
  if (currencies.size > 1) {
    warnings.push(
      `Mixed Reporting Currencies (${Array.from(currencies).join(", ")}): Ratios use period-aligned ${req.currency} normalization when audited filings & FX rates are available.`
    );
  }

  const companyIds = ordered.map((c) => c.companyId);
  const metricCodes =
    req.metricCodes && req.metricCodes.length > 0 ? req.metricCodes : DEFAULT_COMPANY_RATIO_CODES;

  const [metricsMeta, periods, ratios, latestFxQuotes] =
    companyIds.length > 0
      ? await Promise.all([
          db.select().from(metricDictionary).where(inArray(metricDictionary.metricCode, metricCodes)),
          db
            .select()
            .from(financialPeriods)
            .where(inArray(financialPeriods.companyId, companyIds))
            .orderBy(
              desc(financialPeriods.fiscalYear),
              desc(financialPeriods.fiscalQuarter),
              desc(financialPeriods.isRestated)
            ),
          db
            .select()
            .from(financialRatios)
            .where(inArray(financialRatios.companyId, companyIds)),
          loadLatestFxQuotes(),
        ])
      : [[], [], [], new Map()];

  const displayCurrency = req.currency; // 'reported' | 'USD' | 'IDR'
  const usedRatesMap = new Map<string, { pair: string; rate: number; rateDate: string | null; path: string }>();
  const missingPairsSet = new Set<string>();
  let latestRateDate: string | null = null;
  for (const q of latestFxQuotes.values()) {
    if (q.rateDate && (!latestRateDate || q.rateDate > latestRateDate)) {
      latestRateDate = q.rateDate;
    }
  }

  const convertSnapMonetary = (
    idrBnVal: number | null | undefined,
    usdMnVal: number | null | undefined,
    sourceReportingCcy: string
  ): { val: number | null; note?: string } => {
    const srcCcy = (sourceReportingCcy || "IDR").toUpperCase();
    if (displayCurrency === "IDR") {
      if (idrBnVal !== null && idrBnVal !== undefined && Number.isFinite(idrBnVal)) {
        return { val: Number(idrBnVal.toFixed(2)) };
      }
      if (usdMnVal !== null && usdMnVal !== undefined && Number.isFinite(usdMnVal)) {
        const conv = convertMonetaryAmount(usdMnVal * 1_000_000, "USD", "IDR", latestFxQuotes);
        if (conv.value !== null && conv.resolution.rate !== null) {
          usedRatesMap.set("USD/IDR", {
            pair: "USD/IDR",
            rate: conv.resolution.rate,
            rateDate: conv.resolution.rateDate,
            path: conv.resolution.path,
          });
          return { val: Number((conv.value / 1_000_000_000).toFixed(2)), note: conv.resolution.note };
        }
        missingPairsSet.add("USD/IDR");
        return { val: null, note: conv.resolution.note };
      }
      return { val: null };
    }

    if (displayCurrency === "USD") {
      if (usdMnVal !== null && usdMnVal !== undefined && Number.isFinite(usdMnVal)) {
        return { val: Number(usdMnVal.toFixed(2)) };
      }
      if (idrBnVal !== null && idrBnVal !== undefined && Number.isFinite(idrBnVal)) {
        const conv = convertMonetaryAmount(idrBnVal * 1_000_000_000, "IDR", "USD", latestFxQuotes);
        if (conv.value !== null && conv.resolution.rate !== null) {
          usedRatesMap.set("IDR/USD", {
            pair: "IDR/USD",
            rate: conv.resolution.rate,
            rateDate: conv.resolution.rateDate,
            path: conv.resolution.path,
          });
          return { val: Number((conv.value / 1_000_000).toFixed(2)), note: conv.resolution.note };
        }
        missingPairsSet.add("USD/IDR");
        return { val: null, note: conv.resolution.note };
      }
      return { val: null };
    }

    // 'reported' (Original currency)
    if (srcCcy === "USD" && usdMnVal !== null && usdMnVal !== undefined && Number.isFinite(usdMnVal)) {
      return { val: Number(usdMnVal.toFixed(2)), note: "USD Mn (Original)" };
    }
    if (idrBnVal !== null && idrBnVal !== undefined && Number.isFinite(idrBnVal)) {
      if (srcCcy === "IDR") return { val: Number(idrBnVal.toFixed(2)), note: "IDR Bn (Original)" };
      const res: FxRateResolution = resolveFxRate("IDR", srcCcy, latestFxQuotes);
      if (res.rate !== null) {
        usedRatesMap.set(`IDR/${srcCcy}`, {
          pair: `IDR/${srcCcy}`,
          rate: res.rate,
          rateDate: res.rateDate,
          path: res.path,
        });
        return {
          val: Number(((idrBnVal * res.rate)).toFixed(2)),
          note: `${srcCcy} Bn (${res.rateDate ?? "FX"})`,
        };
      }
      missingPairsSet.add(`IDR/${srcCcy}`);
      return { val: Number(idrBnVal.toFixed(2)), note: `IDR Bn (kurs ${srcCcy} belum tersedia)` };
    }
    return { val: null };
  };

  const monetaryUnitSuffix =
    displayCurrency === "USD"
      ? "USD Juta"
      : displayCurrency === "IDR"
        ? "IDR Miliar"
        : "Original (Mata Uang Laporan)";

  // Pick latest period per company matching requested frequency (with canonical snapshot fallback if unavailable)
  const periodById = new Map(periods.map((p) => [p.id, p]));
  const latestPeriodByCompany = new Map<string, (typeof periods)[number]>();
  for (const p of periods) {
    if (p.reportingFrequency !== req.frequency) continue;
    if (!latestPeriodByCompany.has(p.companyId)) {
      latestPeriodByCompany.set(p.companyId, p);
    }
  }
  // Fallback to canonical snapshot period (TTM -> Latest FY -> Annualized) when exact frequency is missing
  for (const c of ordered) {
    if (!latestPeriodByCompany.has(c.companyId) && c.latestPeriodId) {
      const canonP = periodById.get(c.latestPeriodId);
      if (canonP) latestPeriodByCompany.set(c.companyId, canonP);
    }
  }

  // Map ratio lookup (companyId -> metricCode -> ratio row, preferring v2.0.0)
  const ratioMap = new Map<string, Map<string, (typeof ratios)[number]>>();
  for (const r of ratios) {
    const targetPeriod = latestPeriodByCompany.get(r.companyId);
    if (!targetPeriod || r.periodId !== targetPeriod.id) continue;
    if (!ratioMap.has(r.companyId)) ratioMap.set(r.companyId, new Map());
    const existing = ratioMap.get(r.companyId)!.get(r.metricCode);
    if (!existing || r.formulaVersion === "v2.0.0") {
      ratioMap.get(r.companyId)!.set(r.metricCode, r);
    }
  }

  const metaByCode = new Map(metricsMeta.map((m) => [m.metricCode, m]));

  const entityPeriodEnds = new Set<string>();
  const entityBases = new Set<string>();
  const entities: ComparisonEntityHeader[] = ordered.map((c) => {
    const p = latestPeriodByCompany.get(c.companyId);
    let pLabel: string | null = c.latestPeriodLabel;
    if (p) {
      const baseTag =
        p.reportingFrequency === "ttm"
          ? `TTM Q${p.fiscalQuarter ?? 4} ${p.fiscalYear}`
          : p.reportingFrequency === "annual"
            ? p.id.startsWith("fp_drv_")
              ? `FY ${p.fiscalYear} (Derived 4Q)`
              : `FY ${p.fiscalYear}`
            : p.reportingFrequency === "quarterly" && p.fiscalQuarter
              ? `Q${p.fiscalQuarter} ${p.fiscalYear}`
              : `FY ${p.fiscalYear}`;
      pLabel = `${baseTag} · ${p.periodEnd}`;
      entityPeriodEnds.add(p.periodEnd);
      entityBases.add(p.reportingFrequency);
    }
    return {
      id: c.primaryTicker,
      code: c.primaryTicker,
      name: c.officialName,
      subtitle: c.subIndustryName ?? c.sectorName ?? "Pending Classification",
      sectorCode: c.sectorCode,
      archetype: c.accountingArchetype,
      classificationStatus: c.classificationStatus,
      confidenceLevel: c.confidenceLevel,
      reportingCurrency: c.reportingCurrency,
      latestPeriodLabel: pLabel,
      href: `/companies/${c.primaryTicker}`,
    };
  });

  if (entityBases.size > 1) {
    warnings.push(
      `Perbedaan Basis Periode (${Array.from(entityBases).join(" vs ")}): Sebagian emiten memakai fallback periode kanonis karena basis ${req.frequency.toUpperCase()} belum tersedia.`
    );
  }
  if (entityPeriodEnds.size > 1) {
    warnings.push(
      `Perbedaan Tanggal Akhir Periode (${Array.from(entityPeriodEnds).join(" vs ")}): Perhatikan perbedaan tanggal cut-off laporan keuangan saat membandingkan rasio.`
    );
  }

  const distinctSubIndustries = new Set(
    ordered.map((c) => c.subIndustryCode).filter(Boolean)
  );
  if (distinctSubIndustries.size > 1) {
    warnings.push(
      "Perbandingan Lintas Sub-Industri: Emiten terpilih berasal dari beberapa sub-industri berbeda; perhatikan perbedaan struktur margin, model bisnis, dan basis aset saat membaca median benchmark."
    );
  }

  // Compute comparable sub-industry benchmark when all selected companies share 1 sub-industry
  const sharedSubCode =
    distinctSubIndustries.size === 1
      ? (Array.from(distinctSubIndustries)[0] as string)
      : null;
  const sharedSubName = sharedSubCode
    ? ordered.find((c) => c.subIndustryCode === sharedSubCode)?.subIndustryName ?? sharedSubCode
    : null;

  let industryPeerSnapshots: typeof ordered = [];
  const industryRatioMap = new Map<string, Map<string, number>>();
  if (sharedSubCode) {
    industryPeerSnapshots = await db
      .select()
      .from(companyLatestSnapshots)
      .where(eq(companyLatestSnapshots.subIndustryCode, sharedSubCode));

    const peerIds = industryPeerSnapshots.map((p) => p.companyId);
    if (peerIds.length > 0) {
      const chunks: string[][] = [];
      for (let i = 0; i < peerIds.length; i += 60) {
        chunks.push(peerIds.slice(i, i + 60));
      }
      const peerPeriods: Array<typeof financialPeriods.$inferSelect> = [];
      const peerRatios: Array<typeof financialRatios.$inferSelect> = [];
      for (const chunk of chunks) {
        const [pp, pr] = await Promise.all([
          db
            .select()
            .from(financialPeriods)
            .where(inArray(financialPeriods.companyId, chunk))
            .orderBy(
              desc(financialPeriods.fiscalYear),
              desc(financialPeriods.fiscalQuarter),
              desc(financialPeriods.isRestated)
            ),
          db
            .select()
            .from(financialRatios)
            .where(inArray(financialRatios.companyId, chunk)),
        ]);
        peerPeriods.push(...pp);
        peerRatios.push(...pr);
      }

      const peerPeriodById = new Map(peerPeriods.map((p) => [p.id, p]));
      const latestPeerPeriod = new Map<string, string>();
      for (const p of peerPeriods) {
        if (p.reportingFrequency !== req.frequency) continue;
        if (!latestPeerPeriod.has(p.companyId)) {
          latestPeerPeriod.set(p.companyId, p.id);
        }
      }
      for (const snap of industryPeerSnapshots) {
        if (!latestPeerPeriod.has(snap.companyId) && snap.latestPeriodId && peerPeriodById.has(snap.latestPeriodId)) {
          latestPeerPeriod.set(snap.companyId, snap.latestPeriodId);
        }
      }
      for (const r of peerRatios) {
        if (latestPeerPeriod.get(r.companyId) !== r.periodId) continue;
        if (r.value === null || r.value === undefined || !Number.isFinite(r.value)) continue;
        if (!industryRatioMap.has(r.companyId)) {
          industryRatioMap.set(r.companyId, new Map());
        }
        const curr = industryRatioMap.get(r.companyId)!.get(r.metricCode);
        if (curr === undefined || r.formulaVersion === "v2.0.0") {
          industryRatioMap.get(r.companyId)!.set(r.metricCode, r.value);
        }
      }
    }
  }

  const industryBenchmarkMeta = sharedSubCode
    ? {
        subIndustryCode: sharedSubCode,
        subIndustryName: sharedSubName,
        totalPeers: industryPeerSnapshots.length,
        comparable: true,
        note: `Acuan median Sub-Industri ${sharedSubName} (${industryPeerSnapshots.length} emiten).`,
      }
    : {
        subIndustryCode: null,
        subIndustryName: null,
        totalPeers: 0,
        comparable: false,
        note: "Lintas sub-industri — median industri tidak sebanding.",
      };

  const distinctPeriods = new Set(
    entities.map((e) => e.latestPeriodLabel).filter(Boolean)
  );
  if (distinctPeriods.size > 1) {
    warnings.push(
      `Perbedaan Periode Laporan Terakhir (${Array.from(distinctPeriods).join(", ")}): Perhatikan kesebandingan waktu antar emiten sebelum menarik kesimpulan.`
    );
  }

  let suppressedCellCount = 0;
  let missingCellCount = 0;

  const rows: ComparisonRow[] = [];

  // Structural Profile Rows
  rows.push({
    rowKey: "SECTOR",
    label: "GICS Sector",
    category: "Classification & Profile",
    valueFormat: "text",
    cells: ordered.map((c) => ({
      entityId: c.primaryTicker,
      value: c.sectorName ?? "Pending",
      status: c.sectorName ? "available" : "missing",
    })),
    peerMedian: null,
    peerMin: null,
    peerMax: null,
  });

  rows.push({
    rowKey: "ARCHETYPE",
    label: "Accounting Archetype",
    category: "Classification & Profile",
    valueFormat: "text",
    cells: ordered.map((c) => ({
      entityId: c.primaryTicker,
      value: c.accountingArchetype,
      status: "available",
    })),
    peerMedian: null,
    peerMin: null,
    peerMax: null,
  });

  // Primary Drivers exposure row (sub-industry KPIs + active sector primary drivers)
  const subCodes = Array.from(
    new Set(ordered.map((c) => c.subIndustryCode).filter((x): x is string => Boolean(x)))
  );
  const secCodes = Array.from(
    new Set(ordered.map((c) => c.sectorCode).filter((x): x is string => Boolean(x)))
  );
  const [subDriversRes, secDriversRes] = await Promise.all([
    subCodes.length > 0
      ? env.DB.prepare(
          `SELECT idr.sub_industry_code AS subCode, d.driver_name AS driverName
           FROM industry_drivers idr
           JOIN driver_definitions d ON d.driver_code = idr.driver_code
           WHERE idr.sub_industry_code IN (${subCodes.map(() => "?").join(",")})
             AND idr.importance = 'primary'
           ORDER BY d.layer DESC, d.driver_code ASC`
        )
          .bind(...subCodes)
          .all<{ subCode: string; driverName: string }>()
      : Promise.resolve({ results: [] as Array<{ subCode: string; driverName: string }> }),
    secCodes.length > 0
      ? env.DB.prepare(
          `SELECT sd.sector_code AS secCode, d.driver_name AS driverName
           FROM sector_drivers sd
           JOIN driver_definitions d ON d.driver_code = sd.driver_code
           WHERE sd.sector_code IN (${secCodes.map(() => "?").join(",")})
             AND sd.importance = 'primary'
             AND COALESCE(sd.is_active, 1) = 1
             AND COALESCE(d.is_archived, 0) = 0
           ORDER BY d.layer ASC, d.driver_code ASC`
        )
          .bind(...secCodes)
          .all<{ secCode: string; driverName: string }>()
      : Promise.resolve({ results: [] as Array<{ secCode: string; driverName: string }> }),
  ]);

  const driversBySubCode = new Map<string, string[]>();
  for (const r of subDriversRes.results ?? []) {
    const arr = driversBySubCode.get(r.subCode) ?? [];
    if (!arr.includes(r.driverName)) arr.push(r.driverName);
    driversBySubCode.set(r.subCode, arr);
  }
  const driversBySecCode = new Map<string, string[]>();
  for (const r of secDriversRes.results ?? []) {
    const arr = driversBySecCode.get(r.secCode) ?? [];
    if (!arr.includes(r.driverName)) arr.push(r.driverName);
    driversBySecCode.set(r.secCode, arr);
  }

  rows.push({
    rowKey: "PRIMARY_DRIVERS",
    label: "Driver Utama (Sub-Industri & Sektor)",
    category: "Classification & Profile",
    valueFormat: "text",
    cells: ordered.map((c) => {
      const subD = c.subIndustryCode ? driversBySubCode.get(c.subIndustryCode) ?? [] : [];
      const secD = c.sectorCode ? driversBySecCode.get(c.sectorCode) ?? [] : [];
      const combined = Array.from(new Set([...subD, ...secD])).slice(0, 3);
      return {
        entityId: c.primaryTicker,
        value: combined.length > 0 ? combined.join(" · ") : null,
        status: combined.length > 0 ? "available" : "missing",
      };
    }),
    peerMedian: null,
    peerMin: null,
    peerMax: null,
  });

  rows.push({
    rowKey: "LATEST_PERIOD",
    label: "Periode Laporan Terakhir",
    category: "Classification & Profile",
    valueFormat: "text",
    cells: entities.map((e) => ({
      entityId: e.id,
      value: e.latestPeriodLabel ?? null,
      status: e.latestPeriodLabel ? "available" : "missing",
    })),
    peerMedian: null,
    peerMin: null,
    peerMax: null,
  });

  // Revenue & Net Income rows from snapshot (FX-converted for IDR/USD; dimensionless ratios remain invariant!)
  const revNums: number[] = [];
  const revCells: ComparisonCell[] = ordered.map((c) => {
    const conv = convertSnapMonetary(c.revenueIdrBn, c.revenueUsdMn, c.reportingCurrency);
    if (conv.val !== null) {
      revNums.push(conv.val);
      return { entityId: c.primaryTicker, value: conv.val, status: "available", note: conv.note };
    }
    missingCellCount++;
    return { entityId: c.primaryTicker, value: null, status: "missing", note: conv.note };
  });
  const revStats = computeStats(revNums);
  rows.push({
    rowKey: "REVENUE_IDR_BN",
    label: `Pendapatan (${monetaryUnitSuffix})`,
    category: "Laporan Keuangan",
    valueFormat: "currency",
    isHigherBetter: 1,
    cells: revCells,
    peerMedian: displayCurrency === "reported" && currencies.size > 1 ? null : revStats.median,
    peerMin: displayCurrency === "reported" && currencies.size > 1 ? null : revStats.min,
    peerMax: displayCurrency === "reported" && currencies.size > 1 ? null : revStats.max,
    validCount: revNums.length,
    industryComparable: industryBenchmarkMeta.comparable,
    industryTotalCount: industryBenchmarkMeta.totalPeers,
    ...(() => {
      if (!industryBenchmarkMeta.comparable) return { industryMedian: null, industryValidCount: 0 };
      const vals = industryPeerSnapshots
        .map((p) => convertSnapMonetary(p.revenueIdrBn, p.revenueUsdMn, p.reportingCurrency).val)
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      return { industryMedian: computeStats(vals).median, industryValidCount: vals.length };
    })(),
  });

  const niNums: number[] = [];
  const niCells: ComparisonCell[] = ordered.map((c) => {
    const conv = convertSnapMonetary(c.netIncomeIdrBn, c.netIncomeUsdMn, c.reportingCurrency);
    if (conv.val !== null) {
      niNums.push(conv.val);
      return { entityId: c.primaryTicker, value: conv.val, status: "available", note: conv.note };
    }
    missingCellCount++;
    return { entityId: c.primaryTicker, value: null, status: "missing", note: conv.note };
  });
  const niStats = computeStats(niNums);
  rows.push({
    rowKey: "NET_INCOME_IDR_BN",
    label: `Laba Bersih (${monetaryUnitSuffix})`,
    category: "Laporan Keuangan",
    valueFormat: "currency",
    isHigherBetter: 1,
    cells: niCells,
    peerMedian: displayCurrency === "reported" && currencies.size > 1 ? null : niStats.median,
    peerMin: displayCurrency === "reported" && currencies.size > 1 ? null : niStats.min,
    peerMax: displayCurrency === "reported" && currencies.size > 1 ? null : niStats.max,
    validCount: niNums.length,
    industryComparable: industryBenchmarkMeta.comparable,
    industryTotalCount: industryBenchmarkMeta.totalPeers,
    ...(() => {
      if (!industryBenchmarkMeta.comparable) return { industryMedian: null, industryValidCount: 0 };
      const vals = industryPeerSnapshots
        .map((p) => convertSnapMonetary(p.netIncomeIdrBn, p.netIncomeUsdMn, p.reportingCurrency).val)
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      return { industryMedian: computeStats(vals).median, industryValidCount: vals.length };
    })(),
  });

  rows.push({
    rowKey: "DATA_COMPLETENESS",
    label: "Data Completeness (%)",
    category: "Classification & Profile",
    valueFormat: "percent",
    isHigherBetter: 1,
    cells: ordered.map((c) => ({
      entityId: c.primaryTicker,
      value: c.dataCompletenessPct / 100,
      status: "available",
    })),
    ...(() => {
      const s = computeStats(ordered.map((c) => c.dataCompletenessPct / 100));
      return {
        peerMedian: s.median,
        peerMin: s.min,
        peerMax: s.max,
        validCount: ordered.length,
        industryComparable: industryBenchmarkMeta.comparable,
        industryTotalCount: industryBenchmarkMeta.totalPeers,
        industryValidCount: industryBenchmarkMeta.comparable ? industryPeerSnapshots.length : 0,
        industryMedian: industryBenchmarkMeta.comparable
          ? computeStats(industryPeerSnapshots.map((p) => p.dataCompletenessPct / 100)).median
          : null,
      };
    })(),
  });

  // Market Cap row (from snapshot, converted consistently via fx_rates)
  const mcapNums: number[] = [];
  const mcapCells: ComparisonCell[] = ordered.map((c) => {
    const conv = convertSnapMonetary(c.marketCapIdrBn, c.marketCapUsdMn, c.reportingCurrency);
    if (conv.val !== null) {
      mcapNums.push(conv.val);
      return { entityId: c.primaryTicker, value: conv.val, status: "available", note: conv.note };
    }
    missingCellCount++;
    return { entityId: c.primaryTicker, value: null, status: "missing", note: conv.note };
  });
  const mcapStats = computeStats(mcapNums);
  rows.push({
    rowKey: "MARKET_CAP_IDR_BN",
    label: `Market Cap (${monetaryUnitSuffix})`,
    category: "Scale & Valuation",
    valueFormat: "currency",
    isHigherBetter: null,
    cells: mcapCells,
    peerMedian: displayCurrency === "reported" && currencies.size > 1 ? null : mcapStats.median,
    peerMin: displayCurrency === "reported" && currencies.size > 1 ? null : mcapStats.min,
    peerMax: displayCurrency === "reported" && currencies.size > 1 ? null : mcapStats.max,
    validCount: mcapNums.length,
    industryComparable: industryBenchmarkMeta.comparable,
    industryTotalCount: industryBenchmarkMeta.totalPeers,
    ...(() => {
      if (!industryBenchmarkMeta.comparable) return { industryMedian: null, industryValidCount: 0 };
      const vals = industryPeerSnapshots
        .map((p) => convertSnapMonetary(p.marketCapIdrBn, p.marketCapUsdMn, p.reportingCurrency).val)
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      return { industryMedian: computeStats(vals).median, industryValidCount: vals.length };
    })(),
  });

  // Financial Ratios from financial_ratios / snapshot fallback
  const snapshotFallback = (c: (typeof ordered)[number], code: string): number | null => {
    switch (code) {
      case "REV_GROWTH":
        return c.revGrowthPct !== null ? c.revGrowthPct / 100 : null;
      case "EBITDA_MARGIN":
        return c.ebitdaMarginPct !== null ? c.ebitdaMarginPct / 100 : null;
      case "ROE":
        return c.roePct !== null ? c.roePct / 100 : null;
      case "ROIC":
        return c.roicPct !== null ? c.roicPct / 100 : null;
      case "DER":
        return c.derX;
      case "PE":
        return c.peX;
      case "PB":
        return c.pbX;
      case "EV_EBITDA":
        return c.evEbitdaX;
      case "FCF_YIELD":
        return c.fcfYieldPct !== null ? c.fcfYieldPct / 100 : null;
      case "DIVIDEND_YIELD":
        return c.dividendYieldPct !== null && c.dividendYieldPct !== undefined
          ? c.dividendYieldPct / 100
          : null;
      default:
        return null;
    }
  };

  for (const code of metricCodes) {
    const isBankOnlyMetric = code.startsWith("BANK_");
    if (isBankOnlyMetric && !archetypes.has("bank")) {
      continue;
    }

    const mMeta = metaByCode.get(code);
    const nums: number[] = [];
    const cells: ComparisonCell[] = ordered.map((c) => {
      if (isMetricSuppressedForArchetype(c.accountingArchetype, code)) {
        suppressedCellCount++;
        return {
          entityId: c.primaryTicker,
          value: null,
          status: "suppressed",
          note: `Structurally N/A for ${c.accountingArchetype} archetype`,
        };
      }
      if (isBankOnlyMetric && c.accountingArchetype !== "bank") {
        suppressedCellCount++;
        return {
          entityId: c.primaryTicker,
          value: null,
          status: "suppressed",
          note: "Banking-specific KPI",
        };
      }

      const ratioRow = ratioMap.get(c.companyId)?.get(code);
      const val = ratioRow?.value ?? snapshotFallback(c, code);
      if (val !== null && val !== undefined && Number.isFinite(val)) {
        nums.push(val);
        return {
          entityId: c.primaryTicker,
          value: val,
          status: "available",
          note: ratioRow?.calcNote ?? undefined,
        };
      }
      missingCellCount++;
      return { entityId: c.primaryTicker, value: null, status: "missing" };
    });

    const stats = computeStats(nums);
    const indNums: number[] = [];
    if (industryBenchmarkMeta.comparable) {
      for (const p of industryPeerSnapshots) {
        if (isMetricSuppressedForArchetype(p.accountingArchetype, code)) continue;
        const rv = industryRatioMap.get(p.companyId)?.get(code) ?? snapshotFallback(p, code);
        if (rv !== null && rv !== undefined && Number.isFinite(rv)) {
          indNums.push(rv);
        }
      }
    }
    const indStats = computeStats(indNums);

    rows.push({
      rowKey: code,
      label: mMeta?.metricName ?? code.replace(/_/g, " "),
      category:
        code.startsWith("BANK_")
          ? "Banking KPIs"
          : ["PE", "PB", "EV_EBITDA", "FCF_YIELD", "DIVIDEND_YIELD"].includes(code)
            ? "Scale & Valuation"
            : ["REV_GROWTH", "EBITDA_GROWTH", "NI_GROWTH"].includes(code)
              ? "Growth"
              : ["DER", "NET_DEBT_EBITDA"].includes(code)
                ? "Leverage & Solvency"
                : "Profitability & Returns",
      valueFormat:
        (mMeta?.valueFormat as ComparisonRow["valueFormat"]) ??
        (code.includes("MARGIN") || code.includes("GROWTH") || code.includes("YIELD") || code === "ROE" || code === "ROA" || code === "ROIC"
          ? "percent"
          : code === "PE" || code === "PB" || code === "EV_EBITDA"
            ? "multiple"
            : "ratio"),
      isHigherBetter: mMeta?.isHigherBetter ?? null,
      cells,
      peerMedian: stats.median,
      peerMin: stats.min,
      peerMax: stats.max,
      validCount: nums.length,
      industryComparable: industryBenchmarkMeta.comparable,
      industryMedian: indStats.median,
      industryValidCount: indNums.length,
      industryTotalCount: industryBenchmarkMeta.totalPeers,
    });
  }

  const chartCandidates = rows
    .filter((r) => r.valueFormat !== "text" && r.cells.some((c) => typeof c.value === "number"))
    .slice(0, 6)
    .map((r) => ({
      rowKey: r.rowKey,
      label: r.label,
      valueFormat: r.valueFormat,
      data: r.cells.map((c) => ({
        entity: c.entityId,
        value: typeof c.value === "number" ? c.value : null,
      })),
    }));

  return {
    dimension: "company",
    frequency: req.frequency,
    currency: req.currency,
    entities,
    rows,
    warnings,
    chartCandidates,
    meta: {
      asOfDate: new Date().toISOString().slice(0, 10),
      coverageStatus: "PARTIAL / PROVISIONAL",
      suppressedCellCount,
      missingCellCount,
      industryBenchmark: industryBenchmarkMeta,
      fxMeta: {
        displayCurrency,
        latestRateDate,
        ratesUsed: Array.from(usedRatesMap.values()),
        missingPairs: Array.from(missingPairsSet),
      },
    },
  };
}

async function runSectorComparison(req: CompareRequestPayload): Promise<ComparisonResponse> {
  const db = getDb();
  const codes = req.entityIds.map((c) => c.trim());

  const [sectors, snaps, allDrivers, allCats, allRisks, allGroups, allInds, allSubs] = await Promise.all([
    db.select().from(gicsSectors).where(inArray(gicsSectors.code, codes)),
    db.select().from(companyLatestSnapshots),
    db.select().from(sectorDrivers).where(inArray(sectorDrivers.sectorCode, codes)),
    db.select().from(catalysts).where(eq(catalysts.entityType, "sector")),
    db.select().from(risks).where(eq(risks.entityType, "sector")),
    db.select().from(gicsIndustryGroups).where(inArray(gicsIndustryGroups.sectorCode, codes)),
    db.select().from(gicsIndustries),
    db.select().from(gicsSubIndustries),
  ]);

  const sectorMap = new Map(sectors.map((s) => [s.code, s]));
  const ordered = codes
    .map((c) => sectorMap.get(c))
    .filter((s): s is (typeof sectors)[number] => Boolean(s));

  const entities: ComparisonEntityHeader[] = ordered.map((s) => ({
    id: s.code,
    code: s.code,
    name: s.name,
    subtitle: `GICS Sector ${s.code}`,
    href: `/sectors/${s.code}`,
  }));

  const statsPerSector = ordered.map((s) => {
    const members = snaps.filter((c) => c.sectorCode === s.code);
    const groups = allGroups.filter((g) => g.sectorCode === s.code);
    const groupCodes = new Set(groups.map((g) => g.code));
    const inds = allInds.filter((i) => groupCodes.has(i.industryGroupCode));
    const indCodes = new Set(inds.map((i) => i.code));
    const subs = allSubs.filter((sb) => indCodes.has(sb.industryCode));
    const repSubs = new Set(members.map((m) => m.subIndustryCode).filter(Boolean));
    const drv = allDrivers.filter((d) => d.sectorCode === s.code);
    const cats = allCats.filter((c) => c.entityId === s.code);
    const rsk = allRisks.filter((r) => r.entityId === s.code);
    const withFin = members.filter((m) => m.hasFinancials === 1).length;
    return {
      code: s.code,
      issuerCount: members.length,
      representedSubs: repSubs.size,
      totalSubs: subs.length,
      coveragePct: subs.length > 0 ? repSubs.size / subs.length : 0,
      driverCount: drv.length,
      catalystCount: cats.length,
      riskCount: rsk.length,
      financialCoverageCount: withFin,
      idxNote: s.idxMarketNotes ?? "—",
    };
  });

  const makeIntRow = (
    rowKey: string,
    label: string,
    category: string,
    getter: (s: (typeof statsPerSector)[number]) => number,
    valueFormat: ComparisonRow["valueFormat"] = "integer"
  ): ComparisonRow => {
    const vals = statsPerSector.map(getter);
    const st = computeStats(vals);
    return {
      rowKey,
      label,
      category,
      valueFormat,
      cells: statsPerSector.map((s, idx) => ({
        entityId: s.code,
        value: vals[idx],
        status: "available",
      })),
      peerMedian: st.median,
      peerMin: st.min,
      peerMax: st.max,
    };
  };

  const rows: ComparisonRow[] = [
    makeIntRow("ISSUER_COUNT", "Mapped IDX Issuers (Subset)", "Universe Coverage", (s) => s.issuerCount),
    makeIntRow("REPRESENTED_SUBS", "Represented Sub-Industries", "Universe Coverage", (s) => s.representedSubs),
    makeIntRow("TOTAL_GICS_SUBS", "Total Official GICS Sub-Industries", "Universe Coverage", (s) => s.totalSubs),
    makeIntRow("SUB_COVERAGE_PCT", "Sub-Industry Representation (%)", "Universe Coverage", (s) => s.coveragePct, "percent"),
    makeIntRow("FINANCIALS_POPULATED", "Issuers with Audited Financials", "Data Readiness", (s) => s.financialCoverageCount),
    makeIntRow("LINKED_DRIVERS", "Linked 5-Layer Drivers", "Driver Architecture", (s) => s.driverCount),
    makeIntRow("ACTIVE_CATALYSTS", "Tracked Sector Catalysts", "Research Intelligence", (s) => s.catalystCount),
    makeIntRow("TRACKED_RISKS", "Tracked Sector Risks", "Research Intelligence", (s) => s.riskCount),
    {
      rowKey: "IDX_MARKET_NOTE",
      label: "IDX Structural Context",
      category: "Research Intelligence",
      valueFormat: "text",
      cells: statsPerSector.map((s) => ({
        entityId: s.code,
        value: s.idxNote,
        status: s.idxNote !== "—" ? "available" : "missing",
      })),
      peerMedian: null,
      peerMin: null,
      peerMax: null,
    },
  ];

  return {
    dimension: "sector",
    frequency: req.frequency,
    currency: req.currency,
    entities,
    rows,
    warnings: [],
    chartCandidates: rows
      .filter((r) => r.valueFormat === "integer" || r.valueFormat === "percent")
      .slice(0, 5)
      .map((r) => ({
        rowKey: r.rowKey,
        label: r.label,
        valueFormat: r.valueFormat,
        data: r.cells.map((c) => ({
          entity: entities.find((e) => e.id === c.entityId)?.name ?? c.entityId,
          value: typeof c.value === "number" ? c.value : null,
        })),
      })),
    meta: {
      asOfDate: "2026-12-13",
      coverageStatus: "PARTIAL / PROVISIONAL",
      suppressedCellCount: 0,
      missingCellCount: 0,
    },
  };
}

async function runIndustryComparison(req: CompareRequestPayload): Promise<ComparisonResponse> {
  const db = getDb();
  const codes = req.entityIds.map((c) => c.trim());

  const [subs, profiles, snaps, drvLinks] = await Promise.all([
    db.select().from(gicsSubIndustries).where(inArray(gicsSubIndustries.code, codes)),
    db.select().from(industryProfiles).where(inArray(industryProfiles.subIndustryCode, codes)),
    db.select().from(companyLatestSnapshots).where(inArray(companyLatestSnapshots.subIndustryCode, codes)),
    db.select().from(industryDrivers).where(inArray(industryDrivers.subIndustryCode, codes)),
  ]);

  const subMap = new Map(subs.map((s) => [s.code, s]));
  const profileMap = new Map(profiles.map((p) => [p.subIndustryCode, p]));
  const ordered = codes
    .map((c) => subMap.get(c))
    .filter((s): s is (typeof subs)[number] => Boolean(s));

  const entities: ComparisonEntityHeader[] = ordered.map((s) => ({
    id: s.code,
    code: s.code,
    name: s.name,
    subtitle: `GICS Sub-Industry ${s.code}`,
    href: `/industries/${s.code}`,
  }));

  const issuerCounts = ordered.map((s) => snaps.filter((c) => c.subIndustryCode === s.code).length);
  const driverCounts = ordered.map((s) => drvLinks.filter((d) => d.subIndustryCode === s.code).length);
  const icStats = computeStats(issuerCounts);
  const dcStats = computeStats(driverCounts);

  const rows: ComparisonRow[] = [
    {
      rowKey: "ISSUER_COUNT",
      label: "Mapped IDX Peers",
      category: "Coverage",
      valueFormat: "integer",
      cells: ordered.map((s, idx) => ({
        entityId: s.code,
        value: issuerCounts[idx],
        status: "available",
      })),
      peerMedian: icStats.median,
      peerMin: icStats.min,
      peerMax: icStats.max,
    },
    {
      rowKey: "LINKED_DRIVERS",
      label: "Linked Sub-Industry Drivers",
      category: "Driver Architecture",
      valueFormat: "integer",
      cells: ordered.map((s, idx) => ({
        entityId: s.code,
        value: driverCounts[idx],
        status: "available",
      })),
      peerMedian: dcStats.median,
      peerMin: dcStats.min,
      peerMax: dcStats.max,
    },
    {
      rowKey: "KEY_DRIVERS",
      label: "Key Industry Drivers",
      category: "Industry Economics",
      valueFormat: "text",
      cells: ordered.map((s) => {
        const val = profileMap.get(s.code)?.keyIndustryDrivers ?? null;
        return { entityId: s.code, value: val, status: val ? "available" : "missing" };
      }),
      peerMedian: null,
      peerMin: null,
      peerMax: null,
    },
    {
      rowKey: "OPERATING_KPIS",
      label: "Relevant Operating KPIs",
      category: "Industry Economics",
      valueFormat: "text",
      cells: ordered.map((s) => {
        const val = profileMap.get(s.code)?.relevantOperatingKpis ?? null;
        return { entityId: s.code, value: val, status: val ? "available" : "missing" };
      }),
      peerMedian: null,
      peerMin: null,
      peerMax: null,
    },
    {
      rowKey: "TYPICAL_VALUATION",
      label: "Typical Financial & Valuation Metrics",
      category: "Valuation Framework",
      valueFormat: "text",
      cells: ordered.map((s) => {
        const val = profileMap.get(s.code)?.typicalFinancialMetrics ?? null;
        return { entityId: s.code, value: val, status: val ? "available" : "missing" };
      }),
      peerMedian: null,
      peerMin: null,
      peerMax: null,
    },
    {
      rowKey: "PEER_DIFFERENTIATION",
      label: "Peer Differentiation Notes",
      category: "Competitive Structure",
      valueFormat: "text",
      cells: ordered.map((s) => {
        const val = profileMap.get(s.code)?.peerDifferentiationNotes ?? null;
        return { entityId: s.code, value: val, status: val ? "available" : "missing" };
      }),
      peerMedian: null,
      peerMin: null,
      peerMax: null,
    },
  ];

  return {
    dimension: "industry",
    frequency: req.frequency,
    currency: req.currency,
    entities,
    rows,
    warnings: [],
    chartCandidates: [
      {
        rowKey: "ISSUER_COUNT",
        label: "Mapped IDX Peers",
        valueFormat: "integer",
        data: ordered.map((s, idx) => ({ entity: s.name, value: issuerCounts[idx] })),
      },
      {
        rowKey: "LINKED_DRIVERS",
        label: "Linked Sub-Industry Drivers",
        valueFormat: "integer",
        data: ordered.map((s, idx) => ({ entity: s.name, value: driverCounts[idx] })),
      },
    ],
    meta: {
      asOfDate: "2026-12-13",
      coverageStatus: "PARTIAL / PROVISIONAL",
      suppressedCellCount: 0,
      missingCellCount: rows.reduce(
        (acc, r) => acc + r.cells.filter((c) => c.status === "missing").length,
        0
      ),
    },
  };
}

export async function executeComparison(req: CompareRequestPayload): Promise<ComparisonResponse> {
  if (req.dimension === "sector") return runSectorComparison(req);
  if (req.dimension === "industry") return runIndustryComparison(req);
  return runCompanyComparison(req);
}
