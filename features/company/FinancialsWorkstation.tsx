"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownUp,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  LineChart as LineChartIcon,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeCommonSizePct,
  computeGrowthPct,
  formatAccountingValue,
  SCALE_CONFIGS,
  type DisplayScale,
} from "@/lib/financial-engine";
import {
  computeResponsiveAxisDomain,
  formatResponsiveAxisTick,
} from "@/lib/driver-analytics";
import {
  formatRatioDisplayValue,
  RATIO_SECTIONS,
  type FlowRatioMode,
  type RatioCalcBasis,
  type RatioSectionGroup,
  type RatioSourceSection,
} from "@/lib/ratio-registry";
import type {
  CompanyFinancialWorkstationPayload,
  WorkstationLineItem,
  WorkstationRatioRow,
} from "@/lib/financial-workstation-types";
import { FinancialUploadWizard } from "@/features/company/FinancialUploadWizard";
import { CitationBadge, useToast } from "@/components/ui/UiKit";

type StatementTab = "IS" | "BS" | "CF" | "RATIOS" | "DUPONT";
type DisplayMode = "nominal" | "common_size" | "yoy" | "qoq";

const PREFS_KEY = "ieq_financials_prefs_v1";

interface Props {
  initialData: CompanyFinancialWorkstationPayload;
  canEdit: boolean;
  onDataUpdated?: (next: CompanyFinancialWorkstationPayload) => void;
}

function qualityBadge(status: string): { label: string; cls: string } {
  switch (status) {
    case "complete":
      return { label: "Complete", cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]" };
    case "restated":
      return { label: "Restated", cls: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]" };
    case "needs_mapping":
      return { label: "Needs Mapping", cls: "border-[#FDE68A] bg-[#FFFBF0] text-[#92400E]" };
    case "needs_review":
      return { label: "Needs Review", cls: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]" };
    case "partial":
      return { label: "Partial", cls: "border-[#FDE68A] bg-[#FFFBF0] text-[#92400E]" };
    default:
      return { label: "Belum Ada Laporan", cls: "border-[#CBD5E1] bg-[#F8FAFD] text-[#64748B]" };
  }
}

function originBadgeStyle(badge?: string): string {
  if (!badge) return "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]";
  if (badge === "TTM") return "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]";
  if (badge.startsWith("Derived")) return "border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]";
  if (badge.startsWith("Annualized")) return "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
  return "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]";
}

function calcBasisLabel(basis: RatioCalcBasis): string {
  switch (basis) {
    case "flow_flow":
      return "Flow / Flow";
    case "stock_stock":
      return "Stock / Stock";
    case "flow_stock":
      return "Flow / Stock";
    case "stock_flow":
      return "Stock / Flow";
  }
}

export function FinancialsWorkstation({ initialData, canEdit, onDataUpdated }: Props) {
  const router = useRouter();
  const { pushToast } = useToast();
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<CompanyFinancialWorkstationPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // User-controlled workstation state (ID default!)
  const [statement, setStatement] = useState<StatementTab>("IS");
  const [frequency, setFrequency] = useState<"quarterly" | "annual" | "ttm" | "ytd">(initialData.requestedFrequency);
  const [view, setView] = useState<"standardized" | "reported">(initialData.requestedView);
  const [currency, setCurrency] = useState<"reported" | "IDR" | "USD">(initialData.requestedCurrency);
  const [flowMode, setFlowMode] = useState<FlowRatioMode>(initialData.requestedFlowMode ?? "ttm");
  const [scale, setScale] = useState<DisplayScale>("B");
  const [lang, setLang] = useState<"id" | "en">("id");
  const [mode, setMode] = useState<DisplayMode>("nominal");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [compact, setCompact] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [symbolInput, setSymbolInput] = useState(initialData.company.primaryTicker);
  const [expandedCodes, setExpandedCodes] = useState<Record<string, boolean>>({
    OPEX_TOTAL: true,
    OTHER_INC_EXP: false,
    CURRENT_ASSETS: true,
  });

  // Chart & Overlay state
  const [activeChartCode, setActiveChartCode] = useState<string | null>(null);
  const [compareChartCode, setCompareChartCode] = useState<string>("");
  const [chartType, setChartType] = useState<"bar" | "line">("bar");
  const [fullscreen, setFullscreen] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showUploadWizard, setShowUploadWizard] = useState(false);
  const [openFormulaCode, setOpenFormulaCode] = useState<string | null>(null);
  const [recomputing, setRecomputing] = useState(false);
  const [ratioSectionFilter, setRatioSectionFilter] = useState<"all" | RatioSectionGroup>("all");
  const [expandedRatioSections, setExpandedRatioSections] = useState<Record<string, boolean>>({
    income_profitability: true,
    balance_liquidity_leverage: true,
    efficiency_returns: true,
    cash_flow_quality: true,
    market_valuation: true,
    banking_kpis: true,
  });

  // Restore saved user preferences safely on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<{
        scale: DisplayScale;
        lang: "id" | "en";
        order: "desc" | "asc";
        compact: boolean;
      }>;
      if (p.scale && p.scale in SCALE_CONFIGS) setScale(p.scale);
      if (p.lang === "id" || p.lang === "en") setLang(p.lang);
      if (p.order === "desc" || p.order === "asc") setOrder(p.order);
      if (typeof p.compact === "boolean") setCompact(p.compact);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ scale, lang, order, compact }));
    } catch {
      // ignore
    }
  }, [scale, lang, order, compact]);

  // Escape key closes Fullscreen cleanly
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const reloadWorkstation = async (opts?: {
    freq?: "quarterly" | "annual" | "ttm" | "ytd";
    vw?: "standardized" | "reported";
    curr?: "reported" | "IDR" | "USD";
    fm?: FlowRatioMode;
  }) => {
    const nextFreq = opts?.freq ?? frequency;
    const nextView = opts?.vw ?? view;
    const nextCurr = opts?.curr ?? currency;
    const nextFlowMode =
      opts?.fm ??
      (opts?.freq && opts.freq !== frequency
        ? opts.freq === "quarterly" || opts.freq === "ytd"
          ? "ttm"
          : "raw"
        : flowMode);
    setFrequency(nextFreq);
    setView(nextView);
    setCurrency(nextCurr);
    setFlowMode(nextFlowMode);
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(data.company.primaryTicker)}/financials/workstation?frequency=${nextFreq}&view=${nextView}&currency=${nextCurr}&flowMode=${nextFlowMode}`
      );
      if (!res.ok) throw new Error("Gagal memuat laporan keuangan.");
      const json = (await res.json()) as { data: CompanyFinancialWorkstationPayload };
      setData(json.data);
      onDataUpdated?.(json.data);
    } catch (err) {
      // Preserve currently displayed data when refresh fails
      setFetchError(err instanceof Error ? err.message : "Gagal memuat ulang data.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecomputeRatios = async () => {
    setRecomputing(true);
    setFetchError(null);
    try {
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(data.company.primaryTicker)}/financials/recompute`,
        { method: "POST" }
      );
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(errJson?.error?.message ?? "Gagal menghitung ulang rasio.");
      }
      const json = (await res.json()) as {
        data: { periodsProcessed: number; ratiosComputed: number; latestPeriodLabel: string | null };
      };
      await reloadWorkstation();
      pushToast({
        tone: "success",
        title: "Rasio otomatis diperbarui",
        description: `${json.data.ratiosComputed} nilai valid di ${json.data.periodsProcessed} periode (${json.data.latestPeriodLabel ?? "—"}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menghitung ulang rasio.";
      setFetchError(msg);
      pushToast({ tone: "error", title: "Gagal menghitung ulang rasio", description: msg });
    } finally {
      setRecomputing(false);
    }
  };

  const orderedPeriods = useMemo(() => {
    const arr = [...data.periods];
    if (order === "asc") arr.reverse();
    return arr;
  }, [data.periods, order]);

  const activeStatementKey: "IS" | "BS" | "CF" =
    statement === "BS" ? "BS" : statement === "CF" ? "CF" : "IS";

  const rawRows: WorkstationLineItem[] = useMemo(() => {
    if (view === "reported" && data.reportedStatements[activeStatementKey].length > 0) {
      return data.reportedStatements[activeStatementKey];
    }
    return data.statements[activeStatementKey];
  }, [data, view, activeStatementKey]);

  // Organize expandable parent/child hierarchy cleanly
  const visibleRows = useMemo(() => {
    const childMap = new Map<string, WorkstationLineItem[]>();
    const topRows: WorkstationLineItem[] = [];
    for (const r of rawRows) {
      if (r.parentCode && rawRows.some((p) => p.code === r.parentCode)) {
        const list = childMap.get(r.parentCode) ?? [];
        list.push(r);
        childMap.set(r.parentCode, list);
      } else {
        topRows.push(r);
      }
    }

    const flat: Array<WorkstationLineItem & { isChild: boolean; hasChildren: boolean }> = [];
    for (const r of topRows) {
      const kids = childMap.get(r.code) ?? [];
      flat.push({ ...r, isChild: false, hasChildren: kids.length > 0 });
      if (kids.length > 0 && expandedCodes[r.code]) {
        for (const k of kids) {
          flat.push({ ...k, isChild: true, hasChildren: false });
        }
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return flat.filter((r) => {
      if (q && !(r.labelId.toLowerCase().includes(q) || r.labelEn.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))) {
        return false;
      }
      if (hideEmpty && orderedPeriods.every((p) => r.valuesByPeriod[p.id] === null || r.valuesByPeriod[p.id] === undefined)) {
        return false;
      }
      return true;
    });
  }, [rawRows, expandedCodes, searchQuery, hideEmpty, orderedPeriods]);

  // Denominator row for Common-Size % mode
  const commonSizeBaseRow = useMemo(() => {
    if (activeStatementKey === "BS") {
      return rawRows.find((r) => r.code === "TOTAL_ASSETS") ?? rawRows[0] ?? null;
    }
    return (
      rawRows.find((r) => r.code === "REV_TOTAL") ??
      rawRows.find((r) => r.code === "BANK_NII") ??
      rawRows.find((r) => r.code === "MF_FINANCING_INCOME") ??
      rawRows.find((r) => r.code === "INS_REVENUE") ??
      rawRows[0] ??
      null
    );
  }, [rawRows, activeStatementKey]);

  const formatCell = (row: WorkstationLineItem, periodIndex: number): { text: string; isNegative: boolean } => {
    const period = orderedPeriods[periodIndex];
    const currVal = row.valuesByPeriod[period.id];

    if (mode === "common_size") {
      const denom = commonSizeBaseRow ? commonSizeBaseRow.valuesByPeriod[period.id] : null;
      const pct = computeCommonSizePct(currVal, denom);
      if (pct.value === null) return { text: "—", isNegative: false };
      return {
        text: formatAccountingValue(pct.value, { valueFormat: "percent" }),
        isNegative: pct.value < 0,
      };
    }

    if (mode === "yoy" || mode === "qoq") {
      // Find matching comparison period in chronological data.periods (always desc!)
      const descIdx = data.periods.findIndex((p) => p.id === period.id);
      const offset = mode === "yoy" && frequency === "quarterly" ? 4 : 1;
      const prevPeriod = descIdx >= 0 ? data.periods[descIdx + offset] : undefined;
      const prevVal = prevPeriod ? row.valuesByPeriod[prevPeriod.id] : null;
      const g = computeGrowthPct(currVal, prevVal);
      if (g.value === null) return { text: "—", isNegative: false };
      return {
        text: `${g.value > 0 ? "+" : ""}${g.value.toFixed(1)}%`,
        isNegative: g.value < 0,
      };
    }

    const txt = formatAccountingValue(currVal, { scale, valueFormat: row.valueFormat });
    return { text: txt, isNegative: currVal !== null && currVal !== undefined && currVal < 0 };
  };

  // Build Sector-Adaptive Summary KPI Cards (strictly displaying N/A when ratio unavailable)
  const summaryCards = useMemo(() => {
    const isBank = data.company.archetype === "bank";
    const ratioByCode = new Map(data.latestRatios.map((r) => [r.metricCode, r]));
    const latestP = data.periods[0];
    const findIsVal = (code: string) =>
      latestP ? data.statements.IS.find((r) => r.code === code)?.valuesByPeriod[latestP.id] ?? null : null;
    const fmtRatioKpi = (code: string, fallbackFmt: "percent" | "ratio" | "multiple" = "percent") => {
      const item = ratioByCode.get(code);
      return formatRatioDisplayValue(
        item?.value ?? null,
        item?.valueFormat ?? fallbackFmt,
        item?.status ?? "unavailable_missing_input"
      );
    };

    if (isBank) {
      return [
        { label: lang === "id" ? "Pendapatan Bunga Bersih" : "Net Interest Income", val: formatAccountingValue(findIsVal("BANK_NII"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
        { label: "NIM", val: fmtRatioKpi("BANK_NIM", "percent"), sub: ratioByCode.get("BANK_NIM")?.balanceBasis ?? "N/A", tag: "Terhitung" },
        { label: "LDR", val: fmtRatioKpi("BANK_LDR", "percent"), sub: "Kredit / DPK", tag: "Terhitung" },
        { label: "CASA Ratio", val: fmtRatioKpi("BANK_CASA_RATIO", "percent"), sub: "Dana Murah / DPK", tag: "Terhitung" },
        { label: "CIR / Efisiensi", val: fmtRatioKpi("BANK_CIR", "percent"), sub: "Opex / Op. Income", tag: "Terhitung" },
        { label: "ROE", val: fmtRatioKpi("ROE", "percent"), sub: data.dupont.basis, tag: "Terhitung" },
      ];
    }

    return [
      { label: lang === "id" ? "Total Pendapatan" : "Total Revenue", val: formatAccountingValue(findIsVal("REV_TOTAL"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
      { label: lang === "id" ? "Laba Bersih" : "Net Income", val: formatAccountingValue(findIsVal("NET_INCOME_PARENT") ?? findIsVal("NET_INCOME"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
      { label: "Gross Margin", val: fmtRatioKpi("GROSS_MARGIN", "percent"), sub: "Laba Kotor / Pendapatan", tag: "Terhitung" },
      { label: "Net Margin", val: fmtRatioKpi("NET_MARGIN", "percent"), sub: "Laba Bersih / Pendapatan", tag: "Terhitung" },
      { label: "ROE", val: fmtRatioKpi("ROE", "percent"), sub: data.dupont.basis, tag: "Terhitung" },
      { label: "Debt to Equity", val: fmtRatioKpi("DER", "ratio"), sub: "Total Utang / Ekuitas", tag: "Terhitung" },
    ];
  }, [data, lang, scale]);

  // Grouped LK-aligned ratio sections obeying searchQuery, hideEmpty, and section filter
  const visibleRatioSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matrix = data.ratioMatrix ?? [];
    const isBank = data.company.archetype === "bank";

    return RATIO_SECTIONS.filter((sec) => {
      if (sec.id === "banking_kpis" && !isBank) return false;
      if (ratioSectionFilter !== "all" && sec.id !== ratioSectionFilter) return false;
      return true;
    })
      .map((sec) => {
        const rows = matrix.filter((r) => {
          if (r.sectionGroup !== sec.id) return false;
          if (
            q &&
            !(
              r.labelId.toLowerCase().includes(q) ||
              r.labelEn.toLowerCase().includes(q) ||
              r.code.toLowerCase().includes(q) ||
              r.formulaId.toLowerCase().includes(q)
            )
          ) {
            return false;
          }
          if (
            hideEmpty &&
            orderedPeriods.length > 0 &&
            orderedPeriods.every((p) => {
              const cell = r.cellsByPeriod[p.id];
              return !cell || cell.status !== "available" || cell.value === null;
            })
          ) {
            return false;
          }
          return true;
        });

        const latestPeriodId = data.periods[0]?.id;
        const availableLatestCount = latestPeriodId
          ? rows.filter((r) => r.cellsByPeriod[latestPeriodId]?.status === "available").length
          : 0;

        return {
          section: sec,
          rows,
          availableLatestCount,
        };
      })
      .filter((entry) => entry.rows.length > 0);
  }, [data.ratioMatrix, data.company.archetype, data.periods, ratioSectionFilter, searchQuery, hideEmpty, orderedPeriods]);

  const flatRatioRows: WorkstationRatioRow[] = useMemo(
    () => visibleRatioSections.flatMap((s) => s.rows),
    [visibleRatioSections]
  );

  // Unified active chart row (works identically for both LK rows and Ratio rows!)
  const activeChartRow = useMemo(() => {
    if (!activeChartCode) return null;
    if (statement === "RATIOS") {
      const r = (data.ratioMatrix ?? []).find((x) => x.code === activeChartCode);
      if (!r) return null;
      return {
        code: r.code,
        labelId: r.labelId,
        labelEn: r.labelEn,
        description: `${lang === "id" ? r.formulaId : r.formulaEn} (${r.sourceStatements.join(" × ")})`,
        valueFormat: r.valueFormat,
        valuesByPeriod: r.valuesByPeriod,
      };
    }
    return rawRows.find((r) => r.code === activeChartCode) ?? null;
  }, [activeChartCode, statement, data.ratioMatrix, rawRows, lang]);

  const compareChartRow = useMemo(() => {
    if (!compareChartCode) return null;
    if (statement === "RATIOS") {
      const r = (data.ratioMatrix ?? []).find((x) => x.code === compareChartCode);
      if (!r) return null;
      return {
        code: r.code,
        labelId: r.labelId,
        labelEn: r.labelEn,
        valueFormat: r.valueFormat,
        valuesByPeriod: r.valuesByPeriod,
      };
    }
    return rawRows.find((r) => r.code === compareChartCode) ?? null;
  }, [compareChartCode, statement, data.ratioMatrix, rawRows]);

  const chartCompareOptions = useMemo(() => {
    if (statement === "RATIOS") {
      return flatRatioRows
        .filter((r) => r.code !== activeChartRow?.code)
        .map((r) => ({ code: r.code, labelId: r.labelId, labelEn: r.labelEn }));
    }
    return rawRows
      .filter((r) => r.code !== activeChartRow?.code)
      .map((r) => ({ code: r.code, labelId: r.labelId, labelEn: r.labelEn }));
  }, [statement, flatRatioRows, rawRows, activeChartRow]);

  const chartSeries = useMemo(() => {
    if (!activeChartRow) return [];
    const chrono = [...data.periods].reverse();
    const div = SCALE_CONFIGS[scale].divisor;
    return chrono.map((p) => ({
      label: p.label,
      primary:
        activeChartRow.valuesByPeriod[p.id] !== null && activeChartRow.valuesByPeriod[p.id] !== undefined
          ? Number(((activeChartRow.valuesByPeriod[p.id] as number) / (activeChartRow.valueFormat === "currency" ? div : 1)).toFixed(2))
          : null,
      compare:
        compareChartRow && compareChartRow.valuesByPeriod[p.id] !== null && compareChartRow.valuesByPeriod[p.id] !== undefined
          ? Number(((compareChartRow.valuesByPeriod[p.id] as number) / (compareChartRow.valueFormat === "currency" ? div : 1)).toFixed(2))
          : null,
    }));
  }, [activeChartRow, compareChartRow, data.periods, scale]);

  const chartYDomain = useMemo(() => {
    const vals = chartSeries
      .flatMap((pt) => [pt.primary, pt.compare])
      .filter((v): v is number => v !== null && Number.isFinite(v));
    return computeResponsiveAxisDomain(vals, { paddingRatio: 0.14 });
  }, [chartSeries]);

  const qBadge = qualityBadge(data.latestQualityStatus);

  const toggleExpandAll = () => {
    if (statement === "RATIOS") {
      const anyCollapsed = RATIO_SECTIONS.some((s) => !expandedRatioSections[s.id]);
      const next: Record<string, boolean> = {};
      for (const s of RATIO_SECTIONS) next[s.id] = anyCollapsed;
      setExpandedRatioSections(next);
      return;
    }
    const expandable = rawRows.filter((r) => rawRows.some((c) => c.parentCode === r.code));
    const anyCollapsed = expandable.some((r) => !expandedCodes[r.code]);
    const next: Record<string, boolean> = {};
    for (const r of expandable) next[r.code] = anyCollapsed;
    setExpandedCodes(next);
  };

  const handleSymbolJump = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = symbolInput.trim().toUpperCase();
    if (clean && clean !== data.company.primaryTicker) {
      router.push(`/companies/${encodeURIComponent(clean)}`);
    }
  };

  const scrollTable = (dx: number) => {
    tableScrollRef.current?.scrollBy({ left: dx, behavior: "smooth" });
  };

  const workstationContent = (
    <div className={fullscreen ? "flex h-full flex-col bg-white" : "space-y-4"}>
      {/* Header Status & Action Bar */}
      {!fullscreen && (
        <section className="ieq-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-[15px] font-extrabold tracking-[-0.02em] text-[#0B1221]">
                Financials &amp; Ratios Workstation
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${qBadge.cls}`}>
                {qBadge.label}
              </span>
              <span className="rounded-full border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-0.5 text-[10px] font-medium text-[#475569]">
                {data.company.archetypeLabel}
              </span>
              <CitationBadge
                source={`D1 · ${data.company.reportingCurrency}`}
                asOf={data.lastUpdatedAt ? data.lastUpdatedAt.slice(0, 10) : data.periods[0]?.periodEnd ?? null}
                status={data.periods.length > 0 ? "verified" : "manual"}
              />
            </div>
            <div className="text-[11.5px] text-[#64748B]">
              Periode aktif: <strong className="text-[#0B1221]">{data.periods[0]?.label ?? "—"}</strong>
              {data.periods[0]?.periodEnd && (
                <> (<span className="font-mono tabular-nums">{data.periods[0].periodEnd}</span>)</>
              )}
              {data.canonicalSnapshotInfo?.displayLabel && (
                <>
                  {" "}· Snapshot Lintas Halaman:{" "}
                  <span
                    title={data.canonicalSnapshotInfo.note}
                    className={`inline-flex items-center rounded-full border px-2 py-0 text-[10px] font-semibold ${originBadgeStyle(data.canonicalSnapshotInfo.basisBadge)}`}
                  >
                    {data.canonicalSnapshotInfo.displayLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setShowUploadWizard(true)}
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xs hover:bg-[#047857]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Unggah Laporan
                </button>
                <button
                  type="button"
                  disabled={recomputing}
                  onClick={handleRecomputeRatios}
                  title="Hitung ulang seluruh rasio dari raw data LK terbaru di semua periode"
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#2563EB] ${recomputing ? "animate-spin" : ""}`} />
                  {recomputing ? "Menghitung..." : "Hitung Ulang Rasio"}
                </button>
              </>
            )}
            <Link
              href="/financial-database"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              <Database className="h-3.5 w-3.5 text-[#2563EB]" />
              Central Database
              <ExternalLink className="h-3 w-3 text-[#94A3B8]" />
            </Link>
          </div>
        </section>
      )}

      {fetchError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-[12px] text-[#BE123C]">
          <span>{fetchError} (Data sebelumnya tetap dipertahankan.)</span>
          <button
            type="button"
            onClick={() => reloadWorkstation()}
            className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFF1F2]"
          >
            <RefreshCw className="h-3 w-3" /> Coba Lagi
          </button>
        </div>
      )}

      {/* Sector-Adaptive Summary KPI Cards */}
      {!fullscreen && (
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {summaryCards.map((c) => (
            <div key={c.label} className="ieq-card p-3.5">
              <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-[#64748B]">
                <span className="truncate">{c.label}</span>
                <span className="shrink-0 rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-semibold text-[#475569]">
                  {c.tag}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[17px] font-bold tracking-[-0.02em] text-[#0B1221] tabular-nums">
                {c.val}
              </div>
              <div className="mt-0.5 truncate text-[10.5px] text-[#64748B]">{c.sub}</div>
            </div>
          ))}
        </section>
      )}

      {/* Fullscreen Top Strip */}
      {fullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1221] px-4 py-2.5 text-white">
          <div className="font-display text-[13.5px] font-bold">
            IDX:{data.company.primaryTicker} · {data.company.officialName} — Financials &amp; Ratios (Mode Fullscreen)
          </div>
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-[11.5px] font-semibold hover:bg-white/20"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Tutup Fullscreen (Esc)
          </button>
        </div>
      )}

      {/* Main Card: Institutional Toolbar + Table + Inline Chart Panel */}
      <section className={fullscreen ? "flex flex-1 flex-col overflow-hidden" : "ieq-card overflow-hidden"}>
        {/* Institutional Toolbar */}
        <div className="border-b border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-3 space-y-2.5">
          {/* Row 1: Primary Statement Segmented Rail + Frequency Segmented Rail + Quick Symbol */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Segmented Statement Tabs */}
              <div
                role="tablist"
                aria-label="Pilih jenis laporan keuangan"
                className="ieq-seg max-w-full overflow-x-auto no-scrollbar"
              >
                {(
                  [
                    ["IS", lang === "id" ? "Laba Rugi" : "Income"],
                    ["BS", lang === "id" ? "Neraca" : "Balance"],
                    ["CF", lang === "id" ? "Arus Kas" : "Cash Flow"],
                    ["RATIOS", lang === "id" ? "Rasio" : "Ratios"],
                    ["DUPONT", "DuPont"],
                  ] as Array<[StatementTab, string]>
                ).map(([tab, lbl]) => {
                  const active = statement === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setStatement(tab);
                        setActiveChartCode(null);
                        setCompareChartCode("");
                      }}
                      className={`whitespace-nowrap rounded-[7px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        active
                          ? "bg-white text-[#0B1221] shadow-2xs"
                          : "text-[#64748B] hover:text-[#0B1221]"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>

              {/* Segmented Frequency Switcher */}
              <div
                role="group"
                aria-label="Pilih frekuensi periode"
                className="ieq-seg"
              >
                {(
                  [
                    ["quarterly", "Quarterly"],
                    ["annual", "Annual"],
                    ["ttm", "TTM"],
                    ["ytd", "YTD"],
                  ] as Array<["quarterly" | "annual" | "ttm" | "ytd", string]>
                ).map(([fq, lbl]) => {
                  const active = frequency === fq;
                  return (
                    <button
                      key={fq}
                      type="button"
                      onClick={() => reloadWorkstation({ freq: fq })}
                      className={`whitespace-nowrap rounded-[7px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        active
                          ? "bg-white text-[#2563EB] shadow-2xs"
                          : "text-[#64748B] hover:text-[#0B1221]"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Quick Symbol Switcher */}
              <form onSubmit={handleSymbolJump} className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  value={symbolInput}
                  onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
                  aria-label="Cari simbol emiten"
                  placeholder="Symbol"
                  className="w-24 rounded-lg border border-[#E6ECF5] bg-white py-1 pl-7 pr-2 font-mono text-[16px] sm:text-[11.5px] font-semibold uppercase text-[#0B1221]"
                />
              </form>

              {/* Mobile Filter Sheet Trigger */}
              <button
                type="button"
                aria-expanded={showMobileFilters}
                onClick={() => setShowMobileFilters((v) => !v)}
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0B1221] md:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> Filter
              </button>
            </div>
          </div>

          {/* Row 2: Secondary Precision Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop/Tablet Secondary Controls */}
            <div className={`${showMobileFilters ? "flex" : "hidden"} md:flex flex-wrap items-center gap-2 w-full`}>
              <select
                aria-label="Pilih basis laporan"
                value={view}
                onChange={(e) => reloadWorkstation({ vw: e.target.value as "standardized" | "reported" })}
                className="rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221]"
              >
                <option value="standardized">Standardized</option>
                <option value="reported">As Reported</option>
              </select>

              <select
                aria-label="Pilih mata uang"
                value={currency}
                onChange={(e) => reloadWorkstation({ curr: e.target.value as "reported" | "IDR" | "USD" })}
                className="rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221]"
              >
                <option value="reported">{data.company.reportingCurrency} (Sumber)</option>
                <option value="IDR">IDR</option>
                <option value="USD">USD</option>
              </select>

              <select
                aria-label="Pilih skala satuan"
                value={scale}
                onChange={(e) => setScale(e.target.value as DisplayScale)}
                className="rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221]"
              >
                <option value="B">Miliar (B)</option>
                <option value="T">Triliun (T)</option>
                <option value="M">Juta (M)</option>
                <option value="full">Penuh</option>
              </select>

              {/* ID / EN Toggle */}
              <div className="ieq-seg text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setLang("id")}
                  className={`rounded-[7px] px-2 py-0.5 transition-colors ${lang === "id" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"}`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded-[7px] px-2 py-0.5 transition-colors ${lang === "en" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"}`}
                >
                  EN
                </button>
              </div>

              {/* Nominal / % / YoY / QoQ Toggle */}
              <div className="ieq-seg text-[11px] font-semibold">
                {(
                  [
                    ["nominal", "$"],
                    ["common_size", "%"],
                    ["yoy", "YoY"],
                    ["qoq", "QoQ"],
                  ] as Array<[DisplayMode, string]>
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-[7px] px-2 py-0.5 transition-colors ${mode === m ? "bg-white text-[#059669] shadow-2xs" : "text-[#64748B] hover:text-[#0B1221]"}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOrder((o) => (o === "desc" ? "asc" : "desc"))}
                title="Urutan periode"
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45"
              >
                <ArrowDownUp className="h-3 w-3 text-[#64748B]" />
                {order === "desc" ? "Terbaru" : "Terlama"}
              </button>

              <button
                type="button"
                onClick={toggleExpandAll}
                className="ieq-press rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:border-[#2563EB]/45"
              >
                Expand/Collapse
              </button>

              <button
                type="button"
                onClick={() => setCompact((c) => !c)}
                className="ieq-press rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:border-[#2563EB]/45"
              >
                {compact ? "Compact" : "Comfortable"}
              </button>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                <input
                  type="checkbox"
                  checked={hideEmpty}
                  onChange={(e) => setHideEmpty(e.target.checked)}
                  className="rounded border-[#CBD5E1] accent-[#2563EB]"
                />
                Sembunyikan kosong
              </label>

              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari akun..."
                aria-label="Cari akun laporan"
                className="w-36 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[16px] sm:text-[11.5px] text-[#0B1221]"
              />

              <a
                href={`/api/v1/companies/${encodeURIComponent(data.company.primaryTicker)}/financials/export?frequency=${frequency}&view=${view}&currency=${currency}&statement=${statement === "RATIOS" ? "RATIOS" : activeStatementKey}&scale=${scale}&lang=${lang}&flowMode=${flowMode}`}
                onClick={() =>
                  pushToast({
                    tone: "info",
                    title: "Mengunduh CSV",
                    description: `${data.company.primaryTicker} · ${statement} (${frequency.toUpperCase()})`,
                  })
                }
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
              >
                <Download className="h-3 w-3 text-[#2563EB]" /> CSV
              </a>

              <button
                type="button"
                onClick={() => setFullscreen((f) => !f)}
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
              >
                {fullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                {fullscreen ? "Keluar" : "Fullscreen"}
              </button>
            </div>
          </div>

          {/* Transparent Basis & Currency Conversion Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <div>
              {statement === "RATIOS" ? (
                <span>
                  Otomatis dari LK ({data.company.reportingCurrency}) ·{" "}
                  <strong className="text-[#0B1221]">Ratio Registry Terpusat</strong> · Data kosong / pembagi nol / beda periode ditampilkan sebagai{" "}
                  <strong className="font-mono text-[#0B1221]">N/A</strong>
                </span>
              ) : (
                <>
                  <span>
                    Satuan: <strong className="text-[#0B1221]">{SCALE_CONFIGS[scale].labelId} {data.company.reportingCurrency}</strong>
                  </span>
                  {mode === "common_size" && (
                    <span>
                      {" "}· Basis Persentase:{" "}
                      <strong className="text-[#059669]">
                        % terhadap {commonSizeBaseRow ? (lang === "id" ? commonSizeBaseRow.labelId : commonSizeBaseRow.labelEn) : "Basis Utama"}
                      </strong>
                    </span>
                  )}
                </>
              )}
              {data.currencyConversionNote && (
                <span className="ml-2 text-[#92400E]">· {data.currencyConversionNote}</span>
              )}
            </div>
            {statement !== "DUPONT" && orderedPeriods.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollTable(-220)}
                  aria-label="Geser tabel ke kiri"
                  className="ieq-press rounded-lg border border-[#E6ECF5] bg-white p-1 text-[#475569] hover:border-[#2563EB]/45 hover:text-[#0B1221]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTable(220)}
                  aria-label="Geser tabel ke kanan"
                  className="ieq-press rounded-lg border border-[#E6ECF5] bg-white p-1 text-[#475569] hover:border-[#2563EB]/45 hover:text-[#0B1221]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* BODY AREA */}
        <div className={fullscreen ? "flex-1 overflow-auto p-3" : ""}>
          {loading ? (
            <div className="space-y-2 p-5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-7 animate-pulse rounded bg-[#F1F5F9]" />
              ))}
            </div>
          ) : statement === "RATIOS" ? (
            /* LK-ALIGNED MULTI-PERIOD FINANCIAL RATIOS WORKSTATION TABLE */
            orderedPeriods.length === 0 ? (
              <div className="p-5 space-y-4">
                <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-6 text-center space-y-3">
                  <div className="text-[15px] font-semibold text-[#0B1221]">
                    Rasio Keuangan ({frequency.toUpperCase()}) untuk {data.company.primaryTicker} Belum Dapat Dihitung
                  </div>
                  <p className="mx-auto max-w-xl text-[12px] leading-relaxed text-[#64748B]">
                    Rasio dihitung otomatis dari raw data Laporan Keuangan (IS, BS, CF) dan Data Pasar. Unggah laporan keuangan terlebih dahulu agar seluruh kategori rasio terhitung otomatis; nilai yang tidak tersedia selalu ditampilkan sebagai <strong>N/A</strong>.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setShowUploadWizard(true)}
                        className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857]"
                      >
                        <Upload className="h-3.5 w-3.5" /> Unggah Laporan Excel / CSV
                      </button>
                    )}
                    <a
                      href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(data.company.archetype)}`}
                      className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-4 py-2 text-[12px] font-semibold text-[#0B1221] hover:bg-[#F1F5F9]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#2563EB]" /> Unduh Template ({data.company.archetype})
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                {/* LK Section Filter Pills + Flow Basis Mode Selector (TTM / Annualized / Periode Asli) */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] bg-[#FAFBFD] px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRatioSectionFilter("all")}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                        ratioSectionFilter === "all"
                          ? "bg-[#0B1221] text-white"
                          : "border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB]"
                      }`}
                    >
                      {lang === "id" ? "Semua Bagian LK" : "All LK Sections"} ({(data.ratioMatrix ?? []).filter((r) => data.company.archetype === "bank" || r.sectionGroup !== "banking_kpis").length})
                    </button>
                    {RATIO_SECTIONS.filter(
                      (s) => data.company.archetype === "bank" || s.id !== "banking_kpis"
                    ).map((sec) => {
                      const active = ratioSectionFilter === sec.id;
                      const shortLbl: Record<RatioSectionGroup, string> = {
                        income_profitability: lang === "id" ? "Laba Rugi (IS)" : "Income (IS)",
                        balance_liquidity_leverage: lang === "id" ? "Neraca (BS)" : "Balance (BS)",
                        efficiency_returns: lang === "id" ? "Efisiensi (IS×BS)" : "Returns (IS×BS)",
                        cash_flow_quality: lang === "id" ? "Arus Kas (CF)" : "Cash Flow (CF)",
                        market_valuation: lang === "id" ? "Valuasi Pasar" : "Market Valuation",
                        banking_kpis: lang === "id" ? "KPI Perbankan" : "Banking KPIs",
                      };
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setRatioSectionFilter(sec.id)}
                          className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                            active
                              ? "bg-[#0B1221] text-white"
                              : "border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB]"
                          }`}
                        >
                          {shortLbl[sec.id]}
                        </button>
                      );
                    })}
                  </div>

                  {(frequency === "quarterly" || frequency === "ytd") && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-medium text-[#64748B]">
                        {lang === "id" ? "Basis Flow Tahunan:" : "Annual Flow Basis:"}
                      </span>
                      <div
                        role="group"
                        aria-label="Pilih basis flow rasio"
                        className="ieq-seg text-[10.5px] font-semibold"
                      >
                        {(
                          [
                            ["ttm", "TTM"],
                            ["annualized", "Annualized"],
                            ["raw", lang === "id" ? "Periode Asli" : "Raw Period"],
                          ] as Array<[FlowRatioMode, string]>
                        ).map(([fm, lbl]) => (
                          <button
                            key={fm}
                            type="button"
                            onClick={() => reloadWorkstation({ fm })}
                            className={`rounded-[7px] px-2 py-0.5 transition-colors ${
                              flowMode === fm
                                ? "bg-white text-[#0B1221] shadow-2xs"
                                : "text-[#64748B] hover:text-[#0B1221]"
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Multi-Period Ratio Table + Unified Inline Chart Panel (1:1 identical structure to LK tables!) */}
                <div className={`grid grid-cols-1 ${activeChartRow ? "lg:grid-cols-12" : ""}`}>
                  <div
                    ref={tableScrollRef}
                    className={`overflow-x-auto ${activeChartRow ? "lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E6ECF5]" : ""}`}
                  >
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold text-[#64748B]">
                          <th className="ieq-sticky-col z-20 min-w-[168px] max-w-[195px] sm:min-w-[245px] sm:max-w-[330px] bg-[#F8FAFD] px-3 py-2.5 text-[#0B1221]">
                            {lang === "id"
                              ? "Rasio Keuangan (Struktur LK)"
                              : "Financial Ratios (LK-Aligned)"}
                          </th>
                          {orderedPeriods.map((p) => (
                            <th
                              key={p.id}
                              title={p.derivationMethod ?? `${p.label} (${p.periodEnd})`}
                              className="min-w-[116px] px-3 py-2 text-right font-mono font-bold text-[#0B1221] tabular-nums align-top"
                            >
                              <div>{p.label}</div>
                              <div className="text-[9.5px] font-normal text-[#64748B]">{p.periodEnd}</div>
                              <div className="mt-0.5 flex flex-wrap justify-end gap-1">
                                {p.originBadge && (
                                  <span
                                    className={`inline-block rounded border px-1 py-0 font-sans text-[9px] font-semibold ${originBadgeStyle(p.originBadge)}`}
                                  >
                                    {p.originBadge}
                                  </span>
                                )}
                                {p.isRestated === 1 && (
                                  <span className="inline-block rounded border border-[#BFDBFE] bg-[#EFF6FF] px-1 py-0 font-sans text-[9px] font-semibold text-[#1E40AF]">
                                    Restated v{p.versionNo}
                                  </span>
                                )}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECF5]">
                        {visibleRatioSections.length === 0 ? (
                          <tr>
                            <td colSpan={orderedPeriods.length + 1} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                              Tidak ada rasio yang cocok dengan filter pencarian saat ini.
                            </td>
                          </tr>
                        ) : (
                          visibleRatioSections.map(({ section, rows, availableLatestCount }) => {
                            const isExpanded = expandedRatioSections[section.id] !== false;
                            const badgeColor = (src: RatioSourceSection) => {
                              switch (src) {
                                case "IS":
                                  return "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]";
                                case "BS":
                                  return "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]";
                                case "CF":
                                  return "border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]";
                                case "MARKET":
                                  return "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
                              }
                            };

                            return [
                              /* Section Group Header Row */
                              <tr key={`sec_${section.id}`} className="bg-[#F1F5F9]/85">
                                <td
                                  colSpan={orderedPeriods.length + 1}
                                  className="px-3 py-2 text-[11.5px] font-bold text-[#0B1221]"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedRatioSections((prev) => ({
                                        ...prev,
                                        [section.id]: prev[section.id] === false,
                                      }))
                                    }
                                    className="flex w-full items-center justify-between gap-2 text-left"
                                  >
                                    <span className="inline-flex flex-wrap items-center gap-1.5">
                                      {isExpanded ? (
                                        <ChevronDown className="h-3.5 w-3.5 text-[#475569]" />
                                      ) : (
                                        <ChevronRight className="h-3.5 w-3.5 text-[#475569]" />
                                      )}
                                      <span>{lang === "id" ? section.labelId : section.labelEn}</span>
                                      <span className="inline-flex items-center gap-1">
                                        {section.sourceBadges.map((src) => (
                                          <span
                                            key={src}
                                            className={`rounded border px-1.5 py-0 text-[9.5px] font-mono font-semibold ${badgeColor(src)}`}
                                          >
                                            {src}
                                          </span>
                                        ))}
                                      </span>
                                    </span>
                                    <span className="font-mono text-[10px] font-medium text-[#64748B]">
                                      {availableLatestCount}/{rows.length} valid ({data.periods[0]?.label ?? "—"})
                                    </span>
                                  </button>
                                </td>
                              </tr>,

                              /* Ratio Rows within Section */
                              ...(isExpanded
                                ? rows.map((row) => {
                                    const label = lang === "id" ? row.labelId : row.labelEn;
                                    const isActiveChart = activeChartCode === row.code;
                                    const isFormulaOpen = openFormulaCode === row.code;
                                    const latestCell = data.periods[0]
                                      ? row.cellsByPeriod[data.periods[0].id]
                                      : undefined;
                                    const isSuppressedRow = latestCell?.status === "suppressed";
                                    const padCls = compact ? "py-1.5 text-[11.5px]" : "py-2.5 text-[12px]";

                                    return (
                                      <tr
                                        key={row.code}
                                        className={`group transition-colors ${
                                          isActiveChart
                                            ? "bg-[#EFF6FF]"
                                            : isSuppressedRow
                                              ? "bg-[#F8FAFD] opacity-65"
                                              : "bg-white hover:bg-[#F8FAFD]"
                                        }`}
                                      >
                                        <td
                                          title={row.descriptionId}
                                          className={`ieq-sticky-col px-3 ${padCls} ${
                                            isActiveChart
                                              ? "bg-[#EFF6FF]"
                                              : isSuppressedRow
                                                ? "bg-[#F8FAFD]"
                                                : "bg-white group-hover:bg-[#F8FAFD]"
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5">
                                                <span className="truncate font-medium text-[#0B1221]">
                                                  {label}
                                                </span>
                                                {isSuppressedRow && (
                                                  <span className="shrink-0 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0 text-[9px] font-semibold text-[#64748B]">
                                                    Suppressed
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                              <button
                                                type="button"
                                                aria-label={`Lihat rumus ${label}`}
                                                title={lang === "id" ? "Lihat rumus & input aktual" : "Inspect formula & inputs"}
                                                onClick={() =>
                                                  setOpenFormulaCode((prev) =>
                                                    prev === row.code ? null : row.code
                                                  )
                                                }
                                                className={`ieq-press rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                                                  isFormulaOpen
                                                    ? "border-[#2563EB] bg-[#2563EB] text-white"
                                                    : "border-[#E6ECF5] bg-white text-[#64748B] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
                                                }`}
                                              >
                                                fx
                                              </button>
                                              <button
                                                type="button"
                                                aria-label={`Lihat grafik tren ${label}`}
                                                onClick={() =>
                                                  setActiveChartCode((prev) =>
                                                    prev === row.code ? null : row.code
                                                  )
                                                }
                                                className={`ieq-press rounded-md border p-1 transition-colors ${
                                                  isActiveChart
                                                    ? "border-[#2563EB] bg-[#2563EB] text-white"
                                                    : "border-[#E6ECF5] bg-white text-[#94A3B8] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
                                                }`}
                                              >
                                                <LineChartIcon className="h-3 w-3" />
                                              </button>
                                            </div>
                                          </div>

                                          {/* Inline Formula & Actual Inputs Inspector */}
                                          {isFormulaOpen && (
                                            <div className="mt-2 rounded-xl border border-[#BFDBFE] bg-[#F8FAFD] p-2.5 font-mono text-[10.5px] leading-relaxed text-[#334155] shadow-2xs">
                                              <div className="font-semibold text-[#0B1221]">
                                                {lang === "id" ? "Rumus:" : "Formula:"}{" "}
                                                {lang === "id" ? row.formulaId : row.formulaEn}
                                              </div>
                                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[#64748B]">
                                                <span>Tipe: <strong className="text-[#0B1221]">{calcBasisLabel(row.calcBasis)}</strong></span>
                                                <span>· Sumber LK: {row.sourceStatements.join(" + ")}</span>
                                                <span>· Saldo: {latestCell?.balanceBasis ?? "na"}</span>
                                                {latestCell?.appliedFlowBasis && (
                                                  <span className="rounded border border-[#CBD5E1] bg-white px-1 py-0 text-[9.5px] font-semibold text-[#0B1221]">
                                                    {latestCell.appliedFlowBasis === "annualized" && latestCell.annualizationFactor
                                                      ? `Annualized ×${Number(latestCell.annualizationFactor.toFixed(2))}`
                                                      : latestCell.appliedFlowBasis.toUpperCase()}
                                                  </span>
                                                )}
                                              </div>
                                              {data.periods[0]?.derivationMethod && (
                                                <div className="mt-0.5 text-[#5B21B6]">
                                                  Periode ({data.periods[0].originBadge}): {data.periods[0].derivationMethod}
                                                </div>
                                              )}
                                              {latestCell && Object.keys(latestCell.inputs).length > 0 && (
                                                <div className="mt-0.5 break-words text-[#475569]">
                                                  Input ({data.periods[0]?.label}):{" "}
                                                  {Object.entries(latestCell.inputs)
                                                    .map(
                                                      ([k, v]) =>
                                                        `${k}=${v !== null ? formatAccountingValue(v, { scale }) : "N/A"}`
                                                    )
                                                    .join(" · ")}
                                                </div>
                                              )}
                                              {latestCell?.reason && (
                                                <div className="mt-0.5 text-[#92400E]">
                                                  Catatan: {latestCell.reason}
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </td>

                                        {orderedPeriods.map((p) => {
                                          const cell = row.cellsByPeriod[p.id];
                                          const status = cell?.status ?? "unavailable_missing_input";
                                          const displayVal = formatRatioDisplayValue(
                                            cell?.value ?? null,
                                            row.valueFormat,
                                            {
                                              status,
                                              currencyFormatter: (v) =>
                                                formatAccountingValue(v, { scale }),
                                            }
                                          );
                                          const isNa = displayVal === "N/A";
                                          const isNeg =
                                            !isNa && cell?.value !== null && cell?.value !== undefined && cell.value < 0;
                                          const cellTitle =
                                            status === "available"
                                              ? `${label} (${p.label}): ${displayVal} · Tipe: ${calcBasisLabel(row.calcBasis)} · Flow: ${cell?.appliedFlowBasis ?? "raw"}${cell?.annualizationFactor && cell.appliedFlowBasis === "annualized" ? ` (×${Number(cell.annualizationFactor.toFixed(2))})` : ""} · Saldo: ${cell?.balanceBasis ?? "na"}`
                                              : cell?.reason ?? "Data tidak mencukupi untuk menghitung rasio.";

                                          return (
                                            <td
                                              key={p.id}
                                              title={cellTitle}
                                              className={`px-3 text-right font-mono tabular-nums ${padCls} ${
                                                isNa
                                                  ? "text-[#94A3B8] italic"
                                                  : isNeg
                                                    ? "text-[#E11D48] font-semibold"
                                                    : "text-[#0B1221] font-medium"
                                              }`}
                                            >
                                              <div>{displayVal}</div>
                                              {!isNa &&
                                                (row.calcBasis === "flow_stock" || row.calcBasis === "stock_flow") &&
                                                (frequency === "quarterly" || frequency === "ytd") &&
                                                (cell?.appliedFlowBasis === "ttm" || cell?.appliedFlowBasis === "annualized") && (
                                                  <div className="font-sans text-[9px] font-medium text-[#64748B]">
                                                    {cell.appliedFlowBasis === "ttm"
                                                      ? "TTM"
                                                      : `Ann. ×${Number((cell.annualizationFactor ?? 1).toFixed(2))}`}
                                                  </div>
                                                )}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    );
                                  })
                                : []),
                            ];
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Unified Inline Interactive Trend Chart Panel for Ratios */}
                  {activeChartRow && (
                    <aside className="p-4 lg:col-span-5 lg:sticky lg:top-28 lg:self-start space-y-3 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-semibold text-[#0B1221]">
                            {lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {activeChartRow.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveChartCode(null)}
                          aria-label="Tutup panel grafik"
                          className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFD] p-0.5 font-semibold">
                          <button
                            type="button"
                            onClick={() => setChartType("bar")}
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                              chartType === "bar" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                            }`}
                          >
                            <BarChart3 className="h-3 w-3" /> Batang
                          </button>
                          <button
                            type="button"
                            onClick={() => setChartType("line")}
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                              chartType === "line" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                            }`}
                          >
                            <LineChartIcon className="h-3 w-3" /> Garis
                          </button>
                        </div>

                        <select
                          aria-label="Bandingkan dengan rasio lain"
                          value={compareChartCode}
                          onChange={(e) => setCompareChartCode(e.target.value)}
                          className="max-w-[190px] rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="">+ Bandingkan Rasio...</option>
                          {chartCompareOptions.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {lang === "id" ? opt.labelId : opt.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="h-[240px] w-full rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2">
                        <ResponsiveContainer width="100%" height="100%">
                          {chartType === "bar" ? (
                            <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                              <YAxis
                                domain={chartYDomain}
                                tick={{ fontSize: 10, fill: "#64748B" }}
                                tickFormatter={(v: number) =>
                                  activeChartRow.valueFormat === "percent"
                                    ? `${formatResponsiveAxisTick(v)}%`
                                    : `${formatResponsiveAxisTick(v)}x`
                                }
                                width={54}
                              />
                              <Tooltip />
                              <Bar
                                dataKey="primary"
                                name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn}
                                fill="#2563EB"
                                radius={[3, 3, 0, 0]}
                              />
                              {compareChartRow && (
                                <Bar
                                  dataKey="compare"
                                  name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn}
                                  fill="#059669"
                                  radius={[3, 3, 0, 0]}
                                />
                              )}
                            </BarChart>
                          ) : (
                            <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                              <YAxis
                                domain={chartYDomain}
                                tick={{ fontSize: 10, fill: "#64748B" }}
                                tickFormatter={(v: number) =>
                                  activeChartRow.valueFormat === "percent"
                                    ? `${formatResponsiveAxisTick(v)}%`
                                    : `${formatResponsiveAxisTick(v)}x`
                                }
                                width={54}
                              />
                              <Tooltip />
                              <Line
                                type="monotone"
                                dataKey="primary"
                                name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn}
                                stroke="#0B1221"
                                strokeWidth={2.2}
                                dot={{ r: 3.5 }}
                                connectNulls={false}
                              />
                              {compareChartRow && (
                                <Line
                                  type="monotone"
                                  dataKey="compare"
                                  name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn}
                                  stroke="#059669"
                                  strokeWidth={2}
                                  dot={{ r: 3.5 }}
                                  connectNulls={false}
                                />
                              )}
                            </LineChart>
                          )}
                        </ResponsiveContainer>
                      </div>
                    </aside>
                  )}
                </div>
              </div>
            )
          ) : statement === "DUPONT" ? (
            /* DUPONT & QUALITY OF EARNINGS VIEW */
            <div className="p-4 space-y-4">
              <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[14px] text-[#0B1221]">Dekomposisi DuPont (ROE)</strong>
                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                    Basis: {data.dupont.basis}
                  </span>
                </div>
                {data.dupont.available ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div className="rounded border border-[#A7F3D0] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">ROE</div>
                      <div className="mt-1 font-mono text-[20px] font-bold text-[#059669]">
                        {formatAccountingValue(data.dupont.roe, { valueFormat: "percent" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Net Profit Margin</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#0B1221]">
                        {formatAccountingValue(data.dupont.netMarginPct, { valueFormat: "percent" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Asset Turnover</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#0B1221]">
                        {formatAccountingValue(data.dupont.assetTurnover, { valueFormat: "ratio" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Equity Multiplier</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#0B1221]">
                        {formatAccountingValue(data.dupont.equityMultiplier, { valueFormat: "ratio" })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] text-[#92400E]">{data.dupont.reason}</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-2">
                <strong className="text-[14px] text-[#0B1221]">Quality of Earnings (Kualitas Kas Laba)</strong>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[12px]">
                  <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
                    <div className="text-[11px] text-[#64748B]">OCF / Net Income</div>
                    <div className="mt-1 font-mono text-[16px] font-bold text-[#0B1221]">
                      {formatAccountingValue(data.qualityOfEarnings.ocfToNetIncome, { valueFormat: "ratio" })}
                    </div>
                  </div>
                  <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
                    <div className="text-[11px] text-[#64748B]">FCF / Net Income</div>
                    <div className="mt-1 font-mono text-[16px] font-bold text-[#0B1221]">
                      {formatAccountingValue(data.qualityOfEarnings.fcfToNetIncome, { valueFormat: "ratio" })}
                    </div>
                  </div>
                </div>
                {data.qualityOfEarnings.flags.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {data.qualityOfEarnings.flags.map((f, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded border border-[#FDE68A] bg-[#FFFBF0] p-2.5 text-[11.5px] text-[#92400E]"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{lang === "id" ? f.messageId : f.messageEn}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-[#64748B]">
                    Tidak ada red flag konversi kas terdeteksi (atau data arus kas operasi belum diunggah).
                  </p>
                )}
              </div>
            </div>
          ) : orderedPeriods.length === 0 ? (
            /* ZERO-FABRICATION EMPTY STATE & TTM TRANSPARENCY */
            <div className="p-5 space-y-4">
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-6 text-center space-y-3">
                <div className="text-[15px] font-semibold text-[#0B1221]">
                  Laporan Keuangan ({frequency.toUpperCase()}) untuk IDX:{data.company.primaryTicker} Belum Tersedia
                </div>
                <p className="mx-auto max-w-xl text-[12px] leading-relaxed text-[#64748B]">
                  {frequency === "ttm" && data.ttmStatus.reason
                    ? data.ttmStatus.reason
                    : "Sesuai prinsip Zero Fabrication, angka kosong selalu ditampilkan jujur sebagai '—' dan tidak pernah diisi estimasi atau 0 palsu."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowUploadWizard(true)}
                      className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857]"
                    >
                      <Upload className="h-3.5 w-3.5" /> Unggah Laporan Excel / CSV
                    </button>
                  )}
                  <a
                    href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(data.company.archetype)}`}
                    className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-4 py-2 text-[12px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45"
                  >
                    <Download className="h-3.5 w-3.5 text-[#2563EB]" /> Unduh Template ({data.company.archetype})
                  </a>
                </div>
              </div>
            </div>
          ) : (
            /* HIERARCHICAL FINANCIAL TABLE + OPTIONAL INLINE TREND CHART PANEL */
            <div className={`grid grid-cols-1 ${activeChartRow ? "lg:grid-cols-12" : ""}`}>
              <div
                ref={tableScrollRef}
                className={`overflow-x-auto ${activeChartRow ? "lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E6ECF5]" : ""}`}
              >
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold text-[#64748B]">
                      <th className="ieq-sticky-col z-20 min-w-[168px] max-w-[200px] sm:min-w-[235px] sm:max-w-[300px] bg-[#F8FAFD] px-3 py-2.5 text-[#0B1221]">
                        {lang === "id"
                          ? `${SCALE_CONFIGS[scale].labelId} ${data.company.reportingCurrency}`
                          : `${SCALE_CONFIGS[scale].labelEn} ${data.company.reportingCurrency}`}
                      </th>
                      {orderedPeriods.map((p) => (
                        <th
                          key={p.id}
                          title={p.derivationMethod ?? `${p.label} (${p.periodEnd})`}
                          className="min-w-[116px] px-3 py-2 text-right font-mono font-bold text-[#0B1221] tabular-nums align-top"
                        >
                          <div>{p.label}</div>
                          <div className="text-[9.5px] font-normal text-[#64748B]">{p.periodEnd}</div>
                          <div className="mt-0.5 flex flex-wrap justify-end gap-1">
                            {p.originBadge && (
                              <span
                                className={`inline-block rounded border px-1 py-0 font-sans text-[9px] font-semibold ${originBadgeStyle(p.originBadge)}`}
                              >
                                {p.originBadge}
                              </span>
                            )}
                            {p.isRestated === 1 && (
                              <span className="inline-block rounded border border-[#BFDBFE] bg-[#EFF6FF] px-1 py-0 font-sans text-[9px] font-semibold text-[#1E40AF]">
                                Restated v{p.versionNo}
                              </span>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    {visibleRows.map((row) => {
                      const label = lang === "id" ? row.labelId : row.labelEn;
                      const isActiveChart = activeChartCode === row.code;
                      const padCls = compact ? "py-1.5 text-[11.5px]" : "py-2.5 text-[12px]";
                      return (
                        <tr
                          key={row.code}
                          className={`group transition-colors ${
                            isActiveChart
                              ? "bg-[#EFF6FF]"
                              : row.isSubtotal
                                ? "bg-[#FAFBFD] font-semibold text-[#0B1221]"
                                : "bg-white hover:bg-[#F8FAFD]"
                          }`}
                        >
                          <td
                            title={row.description ?? label}
                            className={`ieq-sticky-col px-3 ${padCls} ${
                              isActiveChart
                                ? "bg-[#EFF6FF]"
                                : row.isSubtotal
                                  ? "bg-[#FAFBFD]"
                                  : "bg-white group-hover:bg-[#F8FAFD]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className={`flex items-center gap-1 min-w-0 ${row.isChild ? "pl-4 text-[#475569]" : ""}`}>
                                {row.hasChildren && (
                                  <button
                                    type="button"
                                    aria-label={`Toggle ${label}`}
                                    onClick={() =>
                                      setExpandedCodes((prev) => ({ ...prev, [row.code]: !prev[row.code] }))
                                    }
                                    className="rounded p-0.5 text-[#475569] hover:bg-[#E6ECF5]"
                                  >
                                    {expandedCodes[row.code] ? (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                                <span className="truncate">{label}</span>
                              </div>
                              <button
                                type="button"
                                aria-label={`Lihat grafik tren ${label}`}
                                onClick={() => setActiveChartCode((prev) => (prev === row.code ? null : row.code))}
                                className={`shrink-0 rounded border p-1 transition-colors ${
                                  isActiveChart
                                    ? "border-[#2563EB] bg-[#2563EB] text-white"
                                    : "border-[#E6ECF5] bg-white text-[#94A3B8] hover:border-[#2563EB] hover:text-[#2563EB]"
                                }`}
                              >
                                <LineChartIcon className="h-3 w-3" />
                              </button>
                            </div>
                          </td>

                          {orderedPeriods.map((p, idx) => {
                            const cell = formatCell(row, idx);
                            return (
                              <td
                                key={p.id}
                                className={`px-3 text-right font-mono tabular-nums ${padCls} ${
                                  cell.isNegative && (mode === "yoy" || mode === "qoq")
                                    ? "text-[#E11D48]"
                                    : ""
                                }`}
                              >
                                {cell.text}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Inline Interactive Trend Chart Panel */}
              {activeChartRow && (
                <aside className="p-4 lg:col-span-5 lg:sticky lg:top-28 lg:self-start space-y-3 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-[#0B1221]">
                        {lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {activeChartRow.description ?? `Tren historis (${SCALE_CONFIGS[scale].labelId} ${data.company.reportingCurrency})`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveChartCode(null)}
                      aria-label="Tutup panel grafik"
                      className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFD] p-0.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => setChartType("bar")}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                          chartType === "bar" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                        }`}
                      >
                        <BarChart3 className="h-3 w-3" /> Batang
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartType("line")}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                          chartType === "line" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                        }`}
                      >
                        <LineChartIcon className="h-3 w-3" /> Garis
                      </button>
                    </div>

                    <select
                      aria-label="Bandingkan dengan akun lain"
                      value={compareChartCode}
                      onChange={(e) => setCompareChartCode(e.target.value)}
                      className="max-w-[190px] rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="">+ Bandingkan Akun...</option>
                      {rawRows
                        .filter((r) => r.code !== activeChartRow.code)
                        .map((r) => (
                          <option key={r.code} value={r.code}>
                            {lang === "id" ? r.labelId : r.labelEn}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="h-[240px] w-full rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === "bar" ? (
                        <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                          <YAxis
                            domain={chartYDomain}
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            tickFormatter={(v: number) => formatResponsiveAxisTick(v)}
                            width={52}
                          />
                          <Tooltip />
                          <Bar dataKey="primary" name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn} fill="#2563EB" radius={[3, 3, 0, 0]} />
                          {compareChartRow && (
                            <Bar dataKey="compare" name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn} fill="#059669" radius={[3, 3, 0, 0]} />
                          )}
                        </BarChart>
                      ) : (
                        <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                          <YAxis
                            domain={chartYDomain}
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            tickFormatter={(v: number) => formatResponsiveAxisTick(v)}
                            width={52}
                          />
                          <Tooltip />
                          <Line type="monotone" dataKey="primary" name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn} stroke="#0B1221" strokeWidth={2.2} dot={{ r: 3.5 }} />
                          {compareChartRow && (
                            <Line type="monotone" dataKey="compare" name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn} stroke="#059669" strokeWidth={2} dot={{ r: 3.5 }} />
                          )}
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </aside>
              )}
            </div>
          )}
        </div>
      </section>

      {showUploadWizard && (
        <FinancialUploadWizard
          defaultTicker={data.company.primaryTicker}
          defaultArchetype={data.company.archetype}
          onClose={() => setShowUploadWizard(false)}
          onCommitted={() => {
            pushToast({
              tone: "success",
              title: `Laporan IDX:${data.company.primaryTicker} tersimpan`,
              description: "Data keuangan & rasio otomatis telah diperbarui.",
            });
            reloadWorkstation();
          }}
        />
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Fullscreen Financials Workstation"
        className="fixed inset-0 z-50 bg-white"
      >
        {workstationContent}
      </div>
    );
  }

  return workstationContent;
}
