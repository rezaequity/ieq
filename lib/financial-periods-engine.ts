/**
 * Unified Financial Period Derivation & Canonical Snapshot Engine.
 *
 * Pure, deterministic accounting transformations without overwriting official reported filings:
 * 1. YTD (3M/6M/9M/12M) -> Quarterly Standalone (Q1-Q4) via additive flow differencing
 * 2. Quarterly Standalone (Q1-Q4) -> Cumulative YTD (3M/6M/9M/12M)
 * 3. Complete 4Q Standalone (or Q4 YTD 12M) -> Annual Derived (FY) with Official Annual priority
 * 4. Every consecutive 4Q Standalone window -> Rolling TTM
 * 5. Canonical Snapshot Selector (TTM -> Latest FY -> Annualized fallback) shared by /companies, /compare, /sectors
 *
 * Strictly forbids summing Balance Sheet stocks, per-share ratios (EPS_BASIC), or non-additive items.
 */

export const ADDITIVE_FLOW_METRIC_CODES = new Set<string>([
  // Non-Financial & General Income Statement
  "REV_TOTAL",
  "REV_DEVELOPMENT",
  "REV_RECURRING",
  "COGS",
  "GROSS_PROFIT",
  "OPEX_TOTAL",
  "OPEX_SELLING",
  "OPEX_GA",
  "EBIT",
  "EBITDA",
  "OTHER_INC_EXP",
  "INTEREST_INCOME_NF",
  "FINANCE_COST",
  "EBT",
  "TAX_EXPENSE",
  "NET_INCOME",
  "NCI_INCOME",
  "NET_INCOME_PARENT",
  // Banking Income Statement
  "BANK_INT_INCOME",
  "BANK_INT_EXPENSE",
  "BANK_NII",
  "BANK_NON_INT_INCOME",
  "BANK_OPEX",
  "BANK_PPOP",
  "BANK_PROVISION",
  // Multifinance & Insurance Income Statement
  "MF_FINANCING_INCOME",
  "MF_FUNDING_COST",
  "INS_REVENUE",
  "INS_SERVICE_EXP",
  "INS_INVEST_RESULT",
  // Cash Flow Statement
  "OCF",
  "CAPEX",
  "ICF",
  "DIVIDENDS_PAID",
  "CFF",
  "FCF",
]);

/**
 * Per-share or ratio-like items that live on IS/CF statements and must NEVER be naively summed
 * across quarters or differenced from YTD when share counts or denominators may vary.
 */
export const NON_ADDITIVE_FLOW_METRIC_CODES = new Set<string>([
  "EPS_BASIC",
  "EPS_DILUTED",
  "DPS",
]);

export function isAdditiveFlowMetric(code: string): boolean {
  return ADDITIVE_FLOW_METRIC_CODES.has(code);
}

export function isNonAdditiveFlowMetric(code: string): boolean {
  return NON_ADDITIVE_FLOW_METRIC_CODES.has(code);
}

export type PeriodOriginType =
  | "reported"
  | "derived_from_ytd"
  | "derived_4q"
  | "derived_from_ytd_12m"
  | "derived_ttm"
  | "derived_ytd";

export interface RawReportedPeriodInput {
  id: string;
  label: string;
  reportingFrequency: string; // 'quarterly' | 'annual' | 'ytd' | 'ttm'
  periodBasis: string; // 'standalone' | 'ytd' | 'annual' | 'ttm'
  fiscalYear: number;
  fiscalQuarter: number | null;
  periodEnd: string;
  currencyCode: string;
  unitScale: string;
  isAudited: number;
  isRestated: number;
  versionNo: number;
  versionType: string;
  qualityStatus: string;
  sourceName: string | null;
  metrics: Record<string, number | null>;
}

export interface UnifiedPeriodRecord extends RawReportedPeriodInput {
  origin: PeriodOriginType;
  originBadge: string;
  derivationMethod: string | null;
  sourcePeriodIds: string[];
  sourceLabels: string[];
}

export interface CanonicalSnapshotSelection {
  period: UnifiedPeriodRecord | null;
  previousPeriod: UnifiedPeriodRecord | null;
  yoyPeriod: UnifiedPeriodRecord | null;
  basis: "ttm" | "annual" | "annualized" | "none";
  recommendedFlowMode: "ttm" | "annualized" | "raw";
  displayLabel: string | null;
  basisBadge: string;
  note: string;
}

export interface UnifiedFinancialPeriodsResult {
  quarterly: UnifiedPeriodRecord[];
  annual: UnifiedPeriodRecord[];
  ytd: UnifiedPeriodRecord[];
  ttm: UnifiedPeriodRecord[];
  rollingTtmByQuarterId: Map<string, UnifiedPeriodRecord>;
  ttmStatus: {
    available: boolean;
    includedLabels: string[];
    reason?: string;
  };
  canonicalSnapshot: CanonicalSnapshotSelection;
}

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function sortDesc(a: UnifiedPeriodRecord, b: UnifiedPeriodRecord): number {
  if (a.fiscalYear !== b.fiscalYear) return b.fiscalYear - a.fiscalYear;
  const qa = a.fiscalQuarter ?? 4;
  const qb = b.fiscalQuarter ?? 4;
  if (qa !== qb) return qb - qa;
  if (a.isRestated !== b.isRestated) return b.isRestated - a.isRestated;
  return b.periodEnd.localeCompare(a.periodEnd);
}

function makeOriginBadge(p: RawReportedPeriodInput, origin: PeriodOriginType): string {
  switch (origin) {
    case "reported":
      return p.isAudited === 1 ? "Reported · Audited" : "Reported";
    case "derived_from_ytd":
      return "Derived YTD";
    case "derived_4q":
      return "Derived 4Q";
    case "derived_from_ytd_12m":
      return "Derived 12M";
    case "derived_ttm":
      return "TTM";
    case "derived_ytd":
      return "Derived YTD";
  }
}

function wrapReported(p: RawReportedPeriodInput): UnifiedPeriodRecord {
  return {
    ...p,
    origin: "reported",
    originBadge: makeOriginBadge(p, "reported"),
    derivationMethod: null,
    sourcePeriodIds: [p.id],
    sourceLabels: [p.label],
  };
}

function sumPeriodsAdditive(
  periodsOldestToNewest: UnifiedPeriodRecord[]
): Record<string, number | null> {
  const latest = periodsOldestToNewest[periodsOldestToNewest.length - 1];
  const allCodes = new Set<string>();
  for (const p of periodsOldestToNewest) {
    for (const code of Object.keys(p.metrics)) {
      allCodes.add(code);
    }
  }

  const out: Record<string, number | null> = {};
  for (const code of allCodes) {
    if (isAdditiveFlowMetric(code)) {
      const vals = periodsOldestToNewest.map((p) => p.metrics[code]);
      if (vals.every((v) => isFiniteNum(v))) {
        out[code] = vals.reduce<number>((acc, v) => acc + (v as number), 0);
      } else {
        out[code] = null;
      }
    } else if (isNonAdditiveFlowMetric(code)) {
      // Strictly forbid summing non-additive per-share/ratio flow lines
      out[code] = null;
    } else {
      // Balance sheet / stock / share count -> ending position of the newest period
      out[code] = isFiniteNum(latest.metrics[code]) ? latest.metrics[code] : null;
    }
  }
  return out;
}

function diffYtdToStandalone(
  currYtd: UnifiedPeriodRecord,
  prevYtd: UnifiedPeriodRecord
): Record<string, number | null> {
  const allCodes = new Set<string>([
    ...Object.keys(currYtd.metrics),
    ...Object.keys(prevYtd.metrics),
  ]);
  const out: Record<string, number | null> = {};
  for (const code of allCodes) {
    if (isAdditiveFlowMetric(code)) {
      const currVal = currYtd.metrics[code];
      const prevVal = prevYtd.metrics[code];
      out[code] = isFiniteNum(currVal) && isFiniteNum(prevVal) ? currVal - prevVal : null;
    } else if (isNonAdditiveFlowMetric(code)) {
      out[code] = null;
    } else {
      // Balance sheet / stock items always reflect ending balance as of currYtd.periodEnd
      out[code] = isFiniteNum(currYtd.metrics[code]) ? currYtd.metrics[code] : null;
    }
  }
  return out;
}

/**
 * Builds the complete, consistent set of Quarterly, YTD, Annual, and Rolling TTM periods
 * from raw reported filings without mutating or overwriting any official filing.
 */
export function buildUnifiedFinancialPeriods(params: {
  companyId: string;
  reportedPeriods: RawReportedPeriodInput[];
}): UnifiedFinancialPeriodsResult {
  const { companyId, reportedPeriods } = params;

  const reportedStandaloneMap = new Map<string, UnifiedPeriodRecord>(); // key: FY|Q
  const reportedYtdMap = new Map<string, UnifiedPeriodRecord>(); // key: FY|Q
  const reportedAnnualMap = new Map<number, UnifiedPeriodRecord>(); // key: FY
  const reportedTtmMap = new Map<string, UnifiedPeriodRecord>(); // key: FY|Q

  for (const raw of reportedPeriods) {
    const rec = wrapReported(raw);
    if (raw.reportingFrequency === "annual") {
      const prev = reportedAnnualMap.get(raw.fiscalYear);
      if (!prev || raw.isRestated > prev.isRestated || raw.isAudited > prev.isAudited) {
        reportedAnnualMap.set(raw.fiscalYear, rec);
      }
    } else if (raw.reportingFrequency === "ttm") {
      const key = `${raw.fiscalYear}|${raw.fiscalQuarter ?? 4}`;
      if (!reportedTtmMap.has(key)) reportedTtmMap.set(key, rec);
    } else if (
      raw.reportingFrequency === "ytd" ||
      (raw.reportingFrequency === "quarterly" && raw.periodBasis === "ytd")
    ) {
      if (raw.fiscalQuarter !== null) {
        const key = `${raw.fiscalYear}|${raw.fiscalQuarter}`;
        const prev = reportedYtdMap.get(key);
        if (!prev || raw.isRestated > prev.isRestated) {
          reportedYtdMap.set(key, {
            ...rec,
            reportingFrequency: "ytd",
            periodBasis: "ytd",
            label: `Q${raw.fiscalQuarter} ${raw.fiscalYear} (${raw.fiscalQuarter * 3}M YTD)`,
          });
        }
      }
    } else if (raw.reportingFrequency === "quarterly" && raw.fiscalQuarter !== null) {
      const key = `${raw.fiscalYear}|${raw.fiscalQuarter}`;
      const prev = reportedStandaloneMap.get(key);
      if (!prev || raw.isRestated > prev.isRestated) {
        reportedStandaloneMap.set(key, {
          ...rec,
          reportingFrequency: "quarterly",
          periodBasis: "standalone",
        });
      }
    }
  }

  // 1. QUARTERLY STANDALONE: Official standalone first, else derive from YTD (Q1 direct, Q2-Q4 via diff)
  const quarterlyMap = new Map<string, UnifiedPeriodRecord>(reportedStandaloneMap);
  for (const [key, ytdRec] of reportedYtdMap.entries()) {
    if (quarterlyMap.has(key)) continue; // Official standalone ALWAYS takes precedence!
    const fy = ytdRec.fiscalYear;
    const fq = ytdRec.fiscalQuarter;
    if (fq === null) continue;

    if (fq === 1) {
      quarterlyMap.set(key, {
        ...ytdRec,
        id: `fp_drv_${companyId}_q_${fy}Q1`,
        label: `Q1 ${fy}`,
        reportingFrequency: "quarterly",
        periodBasis: "standalone",
        origin: "derived_from_ytd",
        originBadge: "Derived YTD",
        derivationMethod: "Kuartal 1 standalone diturunkan langsung dari laporan Q1 YTD (3M).",
        sourcePeriodIds: [ytdRec.id],
        sourceLabels: [ytdRec.label],
      });
    } else {
      const prevYtd = reportedYtdMap.get(`${fy}|${fq - 1}`);
      if (
        prevYtd &&
        prevYtd.currencyCode.toUpperCase() === ytdRec.currencyCode.toUpperCase()
      ) {
        const derivedMetrics = diffYtdToStandalone(ytdRec, prevYtd);
        quarterlyMap.set(key, {
          ...ytdRec,
          id: `fp_drv_${companyId}_q_${fy}Q${fq}`,
          label: `Q${fq} ${fy}`,
          reportingFrequency: "quarterly",
          periodBasis: "standalone",
          origin: "derived_from_ytd",
          originBadge: "Derived YTD",
          derivationMethod: `Diturunkan dari selisih YTD (${ytdRec.label} − ${prevYtd.label}) untuk akun flow aditif; saldo neraca menggunakan posisi akhir ${ytdRec.periodEnd}.`,
          sourcePeriodIds: [ytdRec.id, prevYtd.id],
          sourceLabels: [ytdRec.label, prevYtd.label],
          metrics: derivedMetrics,
        });
      }
    }
  }

  const quarterly = Array.from(quarterlyMap.values()).sort(sortDesc);

  // 2. YTD CUMULATIVE: Official YTD first, else derive cumulative Q1..Qk from standalone quarters in same FY
  const ytdMap = new Map<string, UnifiedPeriodRecord>(reportedYtdMap);
  const quartersByFy = new Map<number, Map<number, UnifiedPeriodRecord>>();
  for (const q of quarterly) {
    if (q.fiscalQuarter === null) continue;
    if (!quartersByFy.has(q.fiscalYear)) quartersByFy.set(q.fiscalYear, new Map());
    quartersByFy.get(q.fiscalYear)!.set(q.fiscalQuarter, q);
  }

  for (const [fy, qByNum] of quartersByFy.entries()) {
    for (const fq of [1, 2, 3, 4] as const) {
      const key = `${fy}|${fq}`;
      if (ytdMap.has(key)) continue;
      const needed: UnifiedPeriodRecord[] = [];
      let allPresent = true;
      for (let k = 1; k <= fq; k++) {
        const hit = qByNum.get(k);
        if (!hit) {
          allPresent = false;
          break;
        }
        needed.push(hit);
      }
      if (!allPresent) continue;
      const currencies = new Set(needed.map((n) => n.currencyCode.toUpperCase()));
      if (currencies.size > 1) continue;

      const latest = needed[needed.length - 1];
      const metrics = fq === 1 ? { ...latest.metrics } : sumPeriodsAdditive(needed);
      ytdMap.set(key, {
        ...latest,
        id: `fp_drv_${companyId}_ytd_${fy}Q${fq}`,
        label: `Q${fq} ${fy} (${fq * 3}M YTD)`,
        reportingFrequency: "ytd",
        periodBasis: "ytd",
        origin: "derived_ytd",
        originBadge: "Derived YTD",
        derivationMethod:
          fq === 1
            ? `Akumulasi 3M dari Q1 ${fy} standalone.`
            : `Akumulasi ${fq * 3}M YTD dari ${needed.map((n) => n.label).join(" + ")} untuk akun flow aditif; neraca posisi akhir ${latest.periodEnd}.`,
        sourcePeriodIds: needed.map((n) => n.id),
        sourceLabels: needed.map((n) => n.label),
        metrics,
      });
    }
  }

  const ytd = Array.from(ytdMap.values()).sort(sortDesc);

  // 3. ANNUAL (FY): Official Annual ALWAYS wins, else Derived 4Q from complete Q1-Q4, else Derived 12M from Q4 YTD
  const annualMap = new Map<number, UnifiedPeriodRecord>(reportedAnnualMap);
  const candidateYears = new Set<number>([
    ...quartersByFy.keys(),
    ...Array.from(reportedYtdMap.values()).map((r) => r.fiscalYear),
  ]);

  for (const fy of candidateYears) {
    if (annualMap.has(fy)) continue; // Official Annual ALWAYS takes priority!

    const qByNum = quartersByFy.get(fy);
    const q1 = qByNum?.get(1);
    const q2 = qByNum?.get(2);
    const q3 = qByNum?.get(3);
    const q4 = qByNum?.get(4);

    if (q1 && q2 && q3 && q4) {
      const currencies = new Set([
        q1.currencyCode.toUpperCase(),
        q2.currencyCode.toUpperCase(),
        q3.currencyCode.toUpperCase(),
        q4.currencyCode.toUpperCase(),
      ]);
      if (currencies.size === 1) {
        const metrics = sumPeriodsAdditive([q1, q2, q3, q4]);
        annualMap.set(fy, {
          ...q4,
          id: `fp_drv_${companyId}_annual_${fy}`,
          label: `FY ${fy}`,
          reportingFrequency: "annual",
          periodBasis: "annual",
          fiscalYear: fy,
          fiscalQuarter: null,
          periodEnd: q4.periodEnd,
          origin: "derived_4q",
          originBadge: "Derived 4Q",
          derivationMethod: `Dibentuk otomatis dari penjumlahan 4 kuartal standalone lengkap (${q1.label}, ${q2.label}, ${q3.label}, ${q4.label}) untuk akun flow aditif; saldo neraca menggunakan posisi akhir ${q4.label} (${q4.periodEnd}).`,
          sourcePeriodIds: [q1.id, q2.id, q3.id, q4.id],
          sourceLabels: [q1.label, q2.label, q3.label, q4.label],
          metrics,
        });
        continue;
      }
    }

    // Fallback: Q4 YTD (12M) if reported directly without standalone quarters
    const q4Ytd = reportedYtdMap.get(`${fy}|4`);
    if (q4Ytd) {
      annualMap.set(fy, {
        ...q4Ytd,
        id: `fp_drv_${companyId}_annual_${fy}`,
        label: `FY ${fy}`,
        reportingFrequency: "annual",
        periodBasis: "annual",
        fiscalYear: fy,
        fiscalQuarter: null,
        periodEnd: q4Ytd.periodEnd,
        origin: "derived_from_ytd_12m",
        originBadge: "Derived 12M",
        derivationMethod: `Diturunkan langsung dari laporan kumulatif 12M (${q4Ytd.label}) karena laporan Annual resmi belum diunggah.`,
        sourcePeriodIds: [q4Ytd.id],
        sourceLabels: [q4Ytd.label],
      });
    }
  }

  const annual = Array.from(annualMap.values()).sort(sortDesc);

  // 4. ROLLING TTM: For EVERY consecutive 4-quarter standalone window (matching currency)
  const rollingTtmByQuarterId = new Map<string, UnifiedPeriodRecord>();
  const ttmList: UnifiedPeriodRecord[] = [];
  const ttmSeenKeys = new Set<string>();

  for (let i = 0; i <= quarterly.length - 4; i++) {
    const windowDesc = quarterly.slice(i, i + 4);
    let consecutive = true;
    for (let j = 0; j < 3; j++) {
      const a = windowDesc[j].fiscalYear * 4 + (windowDesc[j].fiscalQuarter ?? 0);
      const b = windowDesc[j + 1].fiscalYear * 4 + (windowDesc[j + 1].fiscalQuarter ?? 0);
      if (a - b !== 1) {
        consecutive = false;
        break;
      }
    }
    if (!consecutive) continue;

    const currencies = new Set(windowDesc.map((q) => q.currencyCode.toUpperCase()));
    if (currencies.size > 1) continue;

    const newest = windowDesc[0];
    const ttmKey = `${newest.fiscalYear}|${newest.fiscalQuarter ?? 4}`;
    const existingOfficial = reportedTtmMap.get(ttmKey);
    if (existingOfficial) {
      rollingTtmByQuarterId.set(newest.id, existingOfficial);
      if (!ttmSeenKeys.has(ttmKey)) {
        ttmSeenKeys.add(ttmKey);
        ttmList.push(existingOfficial);
      }
      continue;
    }

    const windowOldestToNewest = [...windowDesc].reverse();
    const metrics = sumPeriodsAdditive(windowOldestToNewest);
    const ttmRec: UnifiedPeriodRecord = {
      ...newest,
      id: `fp_drv_${companyId}_ttm_${newest.fiscalYear}Q${newest.fiscalQuarter}`,
      label: `TTM ${newest.label}`,
      reportingFrequency: "ttm",
      periodBasis: "ttm",
      fiscalYear: newest.fiscalYear,
      fiscalQuarter: newest.fiscalQuarter,
      periodEnd: newest.periodEnd,
      origin: "derived_ttm",
      originBadge: "TTM",
      derivationMethod: `Trailing 12 Months dari 4 kuartal standalone berurutan (${windowDesc.map((q) => q.label).join(" + ")}) untuk akun flow aditif; saldo neraca posisi akhir ${newest.label} (${newest.periodEnd}).`,
      sourcePeriodIds: windowDesc.map((q) => q.id),
      sourceLabels: windowDesc.map((q) => q.label),
      metrics,
    };

    rollingTtmByQuarterId.set(newest.id, ttmRec);
    if (!ttmSeenKeys.has(ttmKey)) {
      ttmSeenKeys.add(ttmKey);
      ttmList.push(ttmRec);
    }
  }

  // Include any official reported TTM not already in ttmList
  for (const [k, rec] of reportedTtmMap.entries()) {
    if (!ttmSeenKeys.has(k)) {
      ttmSeenKeys.add(k);
      ttmList.push(rec);
    }
  }
  ttmList.sort(sortDesc);

  const latestTtm = ttmList[0] ?? null;
  const ttmStatus = latestTtm
    ? {
        available: true,
        includedLabels: latestTtm.sourceLabels,
      }
    : {
        available: false,
        includedLabels: quarterly.slice(0, 4).map((q) => q.label),
        reason:
          quarterly.length < 4
            ? `TTM membutuhkan minimal 4 kuartal standalone berurutan (saat ini tersedia ${quarterly.length} kuartal).`
            : `4 kuartal terakhir (${quarterly
                .slice(0, 4)
                .map((q) => q.label)
                .join(", ")}) tidak berurutan atau berbeda mata uang; TTM tidak dihitung.`,
      };

  // 5. CANONICAL SNAPSHOT SELECTION (Single Source of Truth for /companies, /compare, /sectors)
  // Priority: Complete TTM (when >= latest Annual periodEnd) -> Latest Annual (Reported or Derived 4Q) -> Annualized fallback
  const latestAnnual = annual[0] ?? null;
  const latestYtd = ytd[0] ?? null;
  const latestQuarter = quarterly[0] ?? null;

  let canonicalSnapshot: CanonicalSnapshotSelection;

  if (latestTtm && (!latestAnnual || latestTtm.periodEnd >= latestAnnual.periodEnd)) {
    const prevTtm =
      ttmList.find(
        (t) =>
          t.fiscalYear === latestTtm.fiscalYear - 1 &&
          (t.fiscalQuarter ?? 4) === (latestTtm.fiscalQuarter ?? 4)
      ) ??
      ttmList[1] ??
      null;
    const yoyTtm =
      ttmList.find(
        (t) =>
          t.fiscalYear === latestTtm.fiscalYear - 1 &&
          (t.fiscalQuarter ?? 4) === (latestTtm.fiscalQuarter ?? 4)
      ) ?? null;

    canonicalSnapshot = {
      period: latestTtm,
      previousPeriod: prevTtm,
      yoyPeriod: yoyTtm,
      basis: "ttm",
      recommendedFlowMode: "ttm",
      displayLabel: latestTtm.label,
      basisBadge: "TTM",
      note: `Menggunakan TTM penuh 4 kuartal berurutan per ${latestTtm.periodEnd}.`,
    };
  } else if (latestAnnual) {
    const prevAnnual =
      annual.find((a) => a.fiscalYear === latestAnnual.fiscalYear - 1) ?? null;

    canonicalSnapshot = {
      period: latestAnnual,
      previousPeriod: prevAnnual,
      yoyPeriod: prevAnnual,
      basis: "annual",
      recommendedFlowMode: "raw",
      displayLabel: latestAnnual.label,
      basisBadge: latestAnnual.originBadge,
      note: `Menggunakan laporan tahunan penuh ${latestAnnual.label} (${latestAnnual.originBadge}) per ${latestAnnual.periodEnd}.`,
    };
  } else if (latestYtd || latestQuarter) {
    // Prefer YTD over standalone quarter if same or newer periodEnd (more cumulative months = less seasonal bias)
    const chosen =
      latestYtd && (!latestQuarter || latestYtd.periodEnd >= latestQuarter.periodEnd)
        ? latestYtd
        : latestQuarter!;
    const pool = chosen.reportingFrequency === "ytd" ? ytd : quarterly;
    const prevSame = pool[1] ?? null;
    const yoySame =
      pool.find(
        (p) =>
          p.fiscalYear === chosen.fiscalYear - 1 &&
          (p.fiscalQuarter ?? 0) === (chosen.fiscalQuarter ?? 0)
      ) ?? null;

    canonicalSnapshot = {
      period: chosen,
      previousPeriod: prevSame,
      yoyPeriod: yoySame,
      basis: "annualized",
      recommendedFlowMode: "annualized",
      displayLabel: `${chosen.label} (Annualized)`,
      basisBadge: "Annualized",
      note: `Fallback berlabel Annualized dari ${chosen.label} (${chosen.periodEnd}) karena TTM 4 kuartal dan FY penuh belum tersedia.`,
    };
  } else {
    canonicalSnapshot = {
      period: null,
      previousPeriod: null,
      yoyPeriod: null,
      basis: "none",
      recommendedFlowMode: "ttm",
      displayLabel: null,
      basisBadge: "N/A",
      note: "Belum ada laporan keuangan tersedia.",
    };
  }

  return {
    quarterly,
    annual,
    ytd,
    ttm: ttmList,
    rollingTtmByQuarterId,
    ttmStatus,
    canonicalSnapshot,
  };
}
