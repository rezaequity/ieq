import { env } from "cloudflare:workers";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/database";
import {
  catalysts,
  financialPeriods,
  financialRatios,
  gicsSectors,
  risks,
} from "@/database/schema";
import {
  computeSectorFundamentalSummaries,
  type SectorWorkstationData,
  type WorkstationDriverItem,
  type WorkstationIndustryItem,
  type WorkstationIssuerItem,
  type WorkstationTransmissionItem,
} from "@/lib/sector-workstation";
import { getSectorIntelligence } from "@/services/driver-service";
import { listIndustryCoverPhotos } from "@/services/industry-cover-service";
import { listSectorCoverPhotos } from "@/services/sector-cover-service";
import { ensureDriverBlueprintSchema } from "@/services/driver-rebalance-service";
import { listSectorsWithStats } from "@/services/universe-service";

function formatPeriodLabel(p: {
  reportingFrequency: string;
  fiscalYear: number;
  fiscalQuarter: number | null;
}): string {
  if (p.reportingFrequency === "quarterly" && p.fiscalQuarter) {
    return `Q${p.fiscalQuarter} FY${p.fiscalYear}`;
  }
  if (p.reportingFrequency === "ttm") {
    return `TTM ${p.fiscalYear}`;
  }
  return `FY${p.fiscalYear}`;
}

export async function getSectorWorkstationData(
  sectorCodeRaw: string
): Promise<SectorWorkstationData | null> {
  const sectorCode = sectorCodeRaw.trim();
  const base = await getSectorIntelligence(sectorCode);
  if (!base) return null;

  await ensureDriverBlueprintSchema();
  const db = getDb();

  const [
    allSectorsStats,
    allCovers,
    allIndustryCovers,
    richDriversRes,
    industryDriversRes,
    subCatalystsRisks,
  ] = await Promise.all([
    listSectorsWithStats(),
    listSectorCoverPhotos(),
    listIndustryCoverPhotos(),
    env.DB.prepare(
      `SELECT
        d.driver_code AS driverCode,
        d.driver_name AS driverName,
        d.layer,
        d.category,
        d.unit,
        d.frequency,
        COALESCE(d.data_status, 'unavailable') AS dataStatus,
        COALESCE(d.ingestion_mode, 'manual') AS ingestionMode,
        sd.importance,
        sd.impact_direction AS impactDirection,
        sd.analytical_note AS analyticalNote,
        sd.scenario_text AS scenarioText,
        sd.target_metric_text AS targetMetricText,
        sd.lag_text AS lagText,
        sd.evidence_note AS evidenceNote,
        sd.sub_industry_scope AS subIndustryScope,
        sd.impact_channels_json AS impactChannelsJson,
        COALESCE(d.source_name, rs.source_name) AS sourceName,
        (SELECT COUNT(*) FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL) AS observationCount,
        (SELECT o.value FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestValue,
        (SELECT o.observation_date FROM driver_observations o WHERE o.driver_code = d.driver_code AND o.value IS NOT NULL ORDER BY o.observation_date DESC LIMIT 1) AS latestDate
       FROM sector_drivers sd
       JOIN driver_definitions d ON d.driver_code = sd.driver_code
       LEFT JOIN research_sources rs ON rs.source_id = d.source_id
       WHERE sd.sector_code = ?
         AND COALESCE(sd.is_active, 1) = 1
         AND COALESCE(d.is_archived, 0) = 0
       ORDER BY CASE sd.importance WHEN 'primary' THEN 1 WHEN 'secondary' THEN 2 ELSE 3 END ASC,
                d.layer ASC,
                d.driver_code ASC`
    )
      .bind(sectorCode)
      .all<Record<string, string | number | null>>(),
    env.DB.prepare(
      `SELECT
        idr.sub_industry_code AS subIndustryCode,
        d.driver_name AS driverName
       FROM industry_drivers idr
       JOIN driver_definitions d ON d.driver_code = idr.driver_code
       JOIN gics_sub_industries sub ON sub.code = idr.sub_industry_code
       WHERE sub.sector_code = ?
       ORDER BY idr.importance ASC, d.layer ASC`
    )
      .bind(sectorCode)
      .all<{ subIndustryCode: string; driverName: string }>(),
    Promise.all([
      db.select().from(catalysts).where(eq(catalysts.entityType, "sub_industry")),
      db.select().from(risks).where(eq(risks.entityType, "sub_industry")),
    ]),
  ]);

  const driverRows = richDriversRes.results ?? [];
  const driverCodes = driverRows
    .map((r) => String(r.driverCode ?? ""))
    .filter(Boolean);

  // Batch fetch sparkline observations for all drivers in this sector (zero N+1)
  const sparklineByDriver = new Map<string, { date: string; value: number }[]>();
  if (driverCodes.length > 0) {
    const placeholders = driverCodes.map(() => "?").join(",");
    const obsRes = await env.DB.prepare(
      `SELECT driver_code AS driverCode, observation_date AS observationDate, value
       FROM driver_observations
       WHERE driver_code IN (${placeholders}) AND value IS NOT NULL
       ORDER BY observation_date ASC`
    )
      .bind(...driverCodes)
      .all<{ driverCode: string; observationDate: string; value: number }>();

    for (const row of obsRes.results ?? []) {
      const arr = sparklineByDriver.get(row.driverCode) ?? [];
      arr.push({ date: row.observationDate, value: Number(row.value) });
      sparklineByDriver.set(row.driverCode, arr);
    }
    // Keep last 24 points for clean sparkline rendering
    for (const [k, arr] of sparklineByDriver.entries()) {
      if (arr.length > 24) {
        sparklineByDriver.set(k, arr.slice(-24));
      }
    }
  }

  // Batch fetch latest financial periods & ratios for all issuers in this sector (zero N+1)
  const companyIds = base.issuers.map((i) => i.companyId);
  const latestPeriodByCompany = new Map<
    string,
    { id: string; label: string; periodEnd: string }
  >();
  const ratiosByCompany = new Map<string, Map<string, number>>();

  if (companyIds.length > 0) {
    // SQLite IN-clause chunking (safety for > 80 issuers like Financials 89)
    const chunks: string[][] = [];
    for (let i = 0; i < companyIds.length; i += 60) {
      chunks.push(companyIds.slice(i, i + 60));
    }

    const allPeriods: Array<typeof financialPeriods.$inferSelect> = [];
    const allRatios: Array<typeof financialRatios.$inferSelect> = [];

    for (const chunk of chunks) {
      const [pRows, rRows] = await Promise.all([
        db
          .select()
          .from(financialPeriods)
          .where(inArray(financialPeriods.companyId, chunk))
          .orderBy(
            desc(financialPeriods.fiscalYear),
            desc(financialPeriods.fiscalQuarter),
            desc(financialPeriods.periodEnd)
          ),
        db
          .select()
          .from(financialRatios)
          .where(inArray(financialRatios.companyId, chunk)),
      ]);
      allPeriods.push(...pRows);
      allRatios.push(...rRows);
    }

    // Prioritize canonical snapshot period (TTM -> Latest FY -> Annualized) so /sectors matches /companies & /compare identically
    const periodById = new Map(allPeriods.map((p) => [p.id, p]));
    for (const iss of base.issuers) {
      if (iss.latestPeriodId && periodById.has(iss.latestPeriodId)) {
        const cp = periodById.get(iss.latestPeriodId)!;
        latestPeriodByCompany.set(iss.companyId, {
          id: cp.id,
          label: iss.latestPeriodLabel ?? formatPeriodLabel(cp),
          periodEnd: cp.periodEnd,
        });
      }
    }
    for (const p of allPeriods) {
      if (!latestPeriodByCompany.has(p.companyId)) {
        latestPeriodByCompany.set(p.companyId, {
          id: p.id,
          label: formatPeriodLabel(p),
          periodEnd: p.periodEnd,
        });
      }
    }

    for (const r of allRatios) {
      const target = latestPeriodByCompany.get(r.companyId);
      if (!target || r.periodId !== target.id) continue;
      if (r.value === null || r.value === undefined || !Number.isFinite(r.value)) continue;
      if (!ratiosByCompany.has(r.companyId)) {
        ratiosByCompany.set(r.companyId, new Map());
      }
      const existing = ratiosByCompany.get(r.companyId)!.get(r.metricCode);
      if (existing === undefined || r.formulaVersion === "v2.0.0") {
        ratiosByCompany.get(r.companyId)!.set(r.metricCode, r.value);
      }
    }
  }

  // Lookup maps for GICS names
  const igNameByCode = new Map(base.industryGroups.map((ig) => [ig.code, ig.name]));
  const indNameByCode = new Map(base.industries.map((ind) => [ind.code, ind.name]));
  const profileBySub = new Map(
    base.profiles.map((p) => {
      const rec = p as Record<string, string | null>;
      return [String(rec.sub_industry_code ?? ""), rec];
    })
  );

  // Group industry drivers, catalysts, risks by sub_industry_code
  const driversBySub = new Map<string, string[]>();
  for (const row of industryDriversRes.results ?? []) {
    const arr = driversBySub.get(row.subIndustryCode) ?? [];
    if (!arr.includes(row.driverName)) arr.push(row.driverName);
    driversBySub.set(row.subIndustryCode, arr);
  }
  const [subCats, subRisks] = subCatalystsRisks;
  const catsBySub = new Map<string, string[]>();
  for (const c of subCats) {
    const arr = catsBySub.get(c.entityId) ?? [];
    arr.push(c.title);
    catsBySub.set(c.entityId, arr);
  }
  const risksBySub = new Map<string, string[]>();
  for (const r of subRisks) {
    const arr = risksBySub.get(r.entityId) ?? [];
    arr.push(r.title);
    risksBySub.set(r.entityId, arr);
  }

  // Map issuers cleanly (deduplicated by companyId)
  const seenCompanyIds = new Set<string>();
  const issuers: WorkstationIssuerItem[] = [];
  for (const row of base.issuers) {
    if (seenCompanyIds.has(row.companyId)) continue;
    seenCompanyIds.add(row.companyId);
    const periodInfo = latestPeriodByCompany.get(row.companyId);
    const hasFin = Boolean(row.hasFinancials === 1 || periodInfo);
    issuers.push({
      companyId: row.companyId,
      primaryTicker: row.primaryTicker,
      officialName: row.officialName,
      logoUrl: row.logoUrl ?? null,
      sectorCode: row.sectorCode ?? null,
      industryGroupCode: row.industryGroupCode ?? null,
      industryCode: row.industryCode ?? null,
      industryName: row.industryCode ? indNameByCode.get(row.industryCode) ?? null : null,
      subIndustryCode: row.subIndustryCode ?? null,
      subIndustryName: row.subIndustryName ?? null,
      accountingArchetype: row.accountingArchetype,
      classificationStatus: row.classificationStatus,
      confidenceLevel: row.confidenceLevel,
      hasFinancials: hasFin,
      latestPeriodLabel: periodInfo?.label ?? row.latestPeriodLabel ?? null,
      revenueIdrBn: row.revenueIdrBn ?? null,
      netIncomeIdrBn: row.netIncomeIdrBn ?? null,
      roePct: row.roePct ?? null,
      derX: row.derX ?? null,
      ebitdaMarginPct: row.ebitdaMarginPct ?? null,
      dataCompletenessPct: Number(row.dataCompletenessPct ?? 0),
    });
  }

  // Helper to collect ratio values across a group of issuers (consistent latest period)
  function aggregateRatiosForGroup(
    groupIssuers: WorkstationIssuerItem[],
    archetype?: string
  ) {
    const periodCounts = new Map<string, number>();
    for (const iss of groupIssuers) {
      if (iss.latestPeriodLabel) {
        periodCounts.set(
          iss.latestPeriodLabel,
          (periodCounts.get(iss.latestPeriodLabel) ?? 0) + 1
        );
      }
    }
    let dominantPeriodLabel: string | null = null;
    let bestCount = 0;
    for (const [label, cnt] of periodCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        dominantPeriodLabel = label;
      }
    }

    const valuesByMetric: Record<string, number[]> = {};
    const pushVal = (code: string, v: number | null | undefined) => {
      if (typeof v !== "number" || !Number.isFinite(v)) return;
      if (!valuesByMetric[code]) valuesByMetric[code] = [];
      valuesByMetric[code].push(v);
    };

    for (const iss of groupIssuers) {
      // If a dominant period exists, keep ratios comparable when multiple periods exist
      const compRatios = ratiosByCompany.get(iss.companyId);
      if (compRatios && compRatios.size > 0) {
        for (const [mCode, val] of compRatios.entries()) {
          pushVal(mCode, val);
        }
      } else {
        if (iss.roePct !== null) pushVal("ROE", iss.roePct / 100);
        if (iss.ebitdaMarginPct !== null) pushVal("EBITDA_MARGIN", iss.ebitdaMarginPct / 100);
        if (iss.derX !== null) pushVal("DER", iss.derX);
      }
    }

    return {
      dominantPeriodLabel,
      ratios: computeSectorFundamentalSummaries({
        sectorCode,
        archetype,
        totalIssuers: groupIssuers.length,
        periodLabel: dominantPeriodLabel,
        valuesByMetric,
      }),
    };
  }

  // Build Sub-Industries Gallery (8-digit GICS, represented first)
  const issuersBySub = new Map<string, WorkstationIssuerItem[]>();
  const issuersByInd = new Map<string, WorkstationIssuerItem[]>();
  for (const iss of issuers) {
    if (iss.subIndustryCode) {
      const arr = issuersBySub.get(iss.subIndustryCode) ?? [];
      arr.push(iss);
      issuersBySub.set(iss.subIndustryCode, arr);
    }
    if (iss.industryCode) {
      const arr = issuersByInd.get(iss.industryCode) ?? [];
      arr.push(iss);
      issuersByInd.set(iss.industryCode, arr);
    }
  }

  const sectorFallbackDriverNames = driverRows
    .slice(0, 4)
    .map((r) => String(r.driverName ?? ""))
    .filter(Boolean);

  const subIndustriesGallery: WorkstationIndustryItem[] = base.subIndustries
    .map((sub) => {
      const groupIssuers = issuersBySub.get(sub.code) ?? [];
      const withFin = groupIssuers.filter((i) => i.hasFinancials).length;
      const prof = profileBySub.get(sub.code);
      const agg = aggregateRatiosForGroup(groupIssuers, sub.accountingArchetype);
      const subDrivers = driversBySub.get(sub.code) ?? [];

      return {
        code: sub.code,
        name: sub.name,
        taxonomyLevel: "sub_industry" as const,
        parentIndustryCode: sub.industryCode,
        parentIndustryName: indNameByCode.get(sub.industryCode) ?? sub.industryCode,
        industryGroupCode: sub.industryGroupCode,
        industryGroupName: igNameByCode.get(sub.industryGroupCode) ?? sub.industryGroupCode,
        accountingArchetype: sub.accountingArchetype,
        issuerCount: groupIssuers.length,
        issuersWithFinancials: withFin,
        financialCoveragePct:
          groupIssuers.length > 0 ? (withFin / groupIssuers.length) * 100 : null,
        hasLocalProfile: Boolean(prof),
        principalActivities: prof?.indonesian_principal_activities ?? null,
        keyIndustryDrivers: prof?.key_industry_drivers ?? null,
        relevantOperatingKpis: prof?.relevant_operating_kpis ?? null,
        typicalFinancialMetrics: prof?.typical_financial_metrics ?? null,
        peerDifferentiationNotes: prof?.peer_differentiation_notes ?? null,
        coverageLimitation: prof?.coverage_limitation ?? null,
        coverUrl: allIndustryCovers[sub.code]?.coverUrl ?? null,
        coverFocalPoint: allIndustryCovers[sub.code]?.focalPoint ?? "center",
        coverAltText: allIndustryCovers[sub.code]?.altText ?? null,
        driverNames:
          subDrivers.length > 0 ? subDrivers : sectorFallbackDriverNames.slice(0, 3),
        catalysts: catsBySub.get(sub.code) ?? [],
        risks: risksBySub.get(sub.code) ?? [],
        fundamentalPeriodLabel: agg.dominantPeriodLabel,
        ratios: agg.ratios,
      };
    })
    .filter((item) => item.issuerCount > 0 || item.hasLocalProfile)
    .sort((a, b) => b.issuerCount - a.issuerCount || a.code.localeCompare(b.code));

  // Build Industries Gallery (6-digit GICS, distinct from Sub-Industries)
  const industriesGallery: WorkstationIndustryItem[] = base.industries
    .map((ind) => {
      const groupIssuers = issuersByInd.get(ind.code) ?? [];
      const withFin = groupIssuers.filter((i) => i.hasFinancials).length;
      const childSubs = subIndustriesGallery.filter((s) => s.parentIndustryCode === ind.code);
      const primaryArchetype = childSubs[0]?.accountingArchetype ?? (sectorCode === "40" ? "bank" : "non_financial");
      const agg = aggregateRatiosForGroup(groupIssuers, primaryArchetype);
      const combinedDrivers = Array.from(
        new Set(childSubs.flatMap((s) => s.driverNames))
      ).slice(0, 4);

      return {
        code: ind.code,
        name: ind.name,
        taxonomyLevel: "industry" as const,
        parentIndustryCode: ind.code,
        parentIndustryName: ind.name,
        industryGroupCode: ind.industryGroupCode,
        industryGroupName: igNameByCode.get(ind.industryGroupCode) ?? ind.industryGroupCode,
        accountingArchetype: primaryArchetype,
        issuerCount: groupIssuers.length,
        issuersWithFinancials: withFin,
        financialCoveragePct:
          groupIssuers.length > 0 ? (withFin / groupIssuers.length) * 100 : null,
        hasLocalProfile: childSubs.some((s) => s.hasLocalProfile),
        principalActivities:
          childSubs.find((s) => s.principalActivities)?.principalActivities ??
          `${childSubs.length} sub-industri terwakili dalam industri ${ind.name}.`,
        keyIndustryDrivers:
          childSubs.find((s) => s.keyIndustryDrivers)?.keyIndustryDrivers ?? null,
        relevantOperatingKpis:
          childSubs.find((s) => s.relevantOperatingKpis)?.relevantOperatingKpis ?? null,
        typicalFinancialMetrics:
          childSubs.find((s) => s.typicalFinancialMetrics)?.typicalFinancialMetrics ?? null,
        peerDifferentiationNotes: null,
        coverageLimitation: null,
        coverUrl: allIndustryCovers[ind.code]?.coverUrl ?? null,
        coverFocalPoint: allIndustryCovers[ind.code]?.focalPoint ?? "center",
        coverAltText: allIndustryCovers[ind.code]?.altText ?? null,
        driverNames:
          combinedDrivers.length > 0 ? combinedDrivers : sectorFallbackDriverNames.slice(0, 3),
        catalysts: Array.from(new Set(childSubs.flatMap((s) => s.catalysts))).slice(0, 3),
        risks: Array.from(new Set(childSubs.flatMap((s) => s.risks))).slice(0, 3),
        fundamentalPeriodLabel: agg.dominantPeriodLabel,
        ratios: agg.ratios,
      };
    })
    .filter((item) => item.issuerCount > 0)
    .sort((a, b) => b.issuerCount - a.issuerCount || a.code.localeCompare(b.code));

  // Sector-level KPIs & fundamentals
  const totalMappedIdxIssuers = allSectorsStats.reduce(
    (sum, s) => sum + Number(s.issuerCount ?? 0),
    0
  );
  const issuersWithFinancials = issuers.filter((i) => i.hasFinancials).length;
  const representedIndustries = new Set(
    issuers.map((i) => i.industryCode).filter(Boolean)
  ).size;
  const representedSubIndustries = new Set(
    issuers.map((i) => i.subIndustryCode).filter(Boolean)
  ).size;

  const sectorFundamentals = aggregateRatiosForGroup(issuers);

  const drivers: WorkstationDriverItem[] = driverRows.map((row) => {
    const code = String(row.driverCode ?? "");
    let impactChannels: WorkstationDriverItem["impactChannels"] = null;
    if (row.impactChannelsJson) {
      try {
        impactChannels = JSON.parse(String(row.impactChannelsJson)) as WorkstationDriverItem["impactChannels"];
      } catch {
        impactChannels = null;
      }
    }
    const obsCnt = Number(row.observationCount ?? 0);
    return {
      driverCode: code,
      driverName: String(row.driverName ?? code),
      layer: Number(row.layer ?? 1),
      category: String(row.category ?? "Macro"),
      unit: String(row.unit ?? ""),
      frequency: String(row.frequency ?? ""),
      importance: String(row.importance ?? "secondary"),
      impactDirection: String(row.impactDirection ?? "mixed"),
      analyticalNote: row.analyticalNote ? String(row.analyticalNote) : null,
      scenarioText: row.scenarioText ? String(row.scenarioText) : null,
      targetMetricText: row.targetMetricText ? String(row.targetMetricText) : null,
      lagText: row.lagText ? String(row.lagText) : null,
      evidenceNote: row.evidenceNote ? String(row.evidenceNote) : null,
      sourceName: row.sourceName ? String(row.sourceName) : null,
      dataStatus: obsCnt > 0 ? "actual" : row.dataStatus ? String(row.dataStatus) : "unavailable",
      ingestionMode: row.ingestionMode ? String(row.ingestionMode) : null,
      subIndustryScope: row.subIndustryScope ? String(row.subIndustryScope) : null,
      impactChannels,
      observationCount: obsCnt,
      latestValue:
        row.latestValue !== null && row.latestValue !== undefined
          ? Number(row.latestValue)
          : null,
      latestDate: row.latestDate ? String(row.latestDate) : null,
      sparkline: sparklineByDriver.get(code) ?? [],
    };
  });

  const transmissions: WorkstationTransmissionItem[] = base.transmissions.map((row) => {
    const t = row as Record<string, string | number | null>;
    return {
      id: t.id ?? `${t.sourceDriverCode}-${t.targetMetricCode ?? t.targetDriverCode}`,
      sourceDriverCode: String(t.sourceDriverCode ?? ""),
      sourceDriverName: String(t.sourceDriverName ?? ""),
      sourceLayer: Number(t.sourceLayer ?? 1),
      targetDriverCode: t.targetDriverCode ? String(t.targetDriverCode) : null,
      targetDriverName: t.targetDriverName ? String(t.targetDriverName) : null,
      targetMetricCode: t.targetMetricCode ? String(t.targetMetricCode) : null,
      targetMetricName: t.targetMetricName ? String(t.targetMetricName) : null,
      direction: String(t.direction ?? "mixed"),
      typicalLagQuarters:
        t.typicalLagQuarters !== null && t.typicalLagQuarters !== undefined
          ? Number(t.typicalLagQuarters)
          : null,
      mechanismDescription: t.mechanismDescription ? String(t.mechanismDescription) : null,
      confidenceLevel: t.confidenceLevel ? String(t.confidenceLevel) : null,
    };
  });

  // Check if any market cap or close price exists in this sector
  const hasMarketCapFeed = base.issuers.some((i) => i.marketCapIdrBn !== null);
  const hasPriceFeed = base.issuers.some((i) => i.closePriceIdr !== null);

  return {
    sector: {
      code: base.sector.code,
      name: base.sector.name,
      definition: base.sector.definition ?? null,
      idxMarketNotes: base.sector.idxMarketNotes ?? null,
    },
    cover: allCovers[base.sector.code] ?? null,
    allSectors: allSectorsStats.map((s) => ({
      code: s.code,
      name: s.name,
      issuerCount: Number(s.issuerCount ?? 0),
    })),
    kpis: {
      uniqueIssuers: issuers.length,
      totalMappedIdxIssuers,
      issuerSharePct:
        totalMappedIdxIssuers > 0 ? (issuers.length / totalMappedIdxIssuers) * 100 : null,
      totalIndustryGroups: base.industryGroups.length,
      representedIndustries,
      totalIndustries: base.industries.length,
      industryCoveragePct:
        base.industries.length > 0
          ? (representedIndustries / base.industries.length) * 100
          : null,
      representedSubIndustries,
      totalSubIndustries: base.subIndustries.length,
      localProfilesCount: base.profiles.length,
      issuersWithFinancials,
      financialCoveragePct:
        issuers.length > 0 ? (issuersWithFinancials / issuers.length) * 100 : null,
    },
    subIndustriesGallery,
    industriesGallery,
    issuerDistribution: base.issuerDistribution,
    issuers,
    drivers,
    transmissions,
    catalysts: base.catalysts.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description ?? null,
    })),
    risks: base.risks.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description ?? null,
      severity: r.severity,
      mitigantNote: r.mitigantNote ?? null,
    })),
    fundamentals: {
      dominantPeriodLabel: sectorFundamentals.dominantPeriodLabel,
      issuersWithFinancials,
      totalIssuers: issuers.length,
      financialCoveragePct:
        issuers.length > 0 ? (issuersWithFinancials / issuers.length) * 100 : null,
      isFinancialSector: sectorCode === "40",
      ratios: sectorFundamentals.ratios,
    },
    marketDataReadiness: {
      hasPriceFeed,
      hasMarketCapFeed,
      hasBenchmarkIndex: false,
    },
  };
}
