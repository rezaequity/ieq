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
import type {
  CompanyFinancialWorkstationPayload,
  WorkstationLineItem,
} from "@/lib/financial-workstation-types";
import { FinancialUploadWizard } from "@/features/company/FinancialUploadWizard";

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
      return { label: "Belum Ada Laporan", cls: "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]" };
  }
}

export function FinancialsWorkstation({ initialData, canEdit, onDataUpdated }: Props) {
  const router = useRouter();
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<CompanyFinancialWorkstationPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // User-controlled workstation state (ID default!)
  const [statement, setStatement] = useState<StatementTab>("IS");
  const [frequency, setFrequency] = useState<"quarterly" | "annual" | "ttm" | "ytd">(initialData.requestedFrequency);
  const [view, setView] = useState<"standardized" | "reported">(initialData.requestedView);
  const [currency, setCurrency] = useState<"reported" | "IDR" | "USD">(initialData.requestedCurrency);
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
  }) => {
    const nextFreq = opts?.freq ?? frequency;
    const nextView = opts?.vw ?? view;
    const nextCurr = opts?.curr ?? currency;
    setFrequency(nextFreq);
    setView(nextView);
    setCurrency(nextCurr);
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(data.company.primaryTicker)}/financials/workstation?frequency=${nextFreq}&view=${nextView}&currency=${nextCurr}`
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

  // Build Sector-Adaptive Summary KPI Cards
  const summaryCards = useMemo(() => {
    const isBank = data.company.archetype === "bank";
    const ratioByCode = new Map(data.latestRatios.map((r) => [r.metricCode, r]));
    const latestP = data.periods[0];
    const findIsVal = (code: string) =>
      latestP ? data.statements.IS.find((r) => r.code === code)?.valuesByPeriod[latestP.id] ?? null : null;

    if (isBank) {
      return [
        { label: lang === "id" ? "Pendapatan Bunga Bersih" : "Net Interest Income", val: formatAccountingValue(findIsVal("BANK_NII"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
        { label: "NIM", val: formatAccountingValue(ratioByCode.get("BANK_NIM")?.value, { valueFormat: "percent" }), sub: ratioByCode.get("BANK_NIM")?.balanceBasis ?? "—", tag: "Terhitung" },
        { label: "LDR", val: formatAccountingValue(ratioByCode.get("BANK_LDR")?.value, { valueFormat: "percent" }), sub: "Kredit / DPK", tag: "Terhitung" },
        { label: "CASA Ratio", val: formatAccountingValue(ratioByCode.get("BANK_CASA_RATIO")?.value, { valueFormat: "percent" }), sub: "Dana Murah / DPK", tag: "Terhitung" },
        { label: "CIR / Efisiensi", val: formatAccountingValue(ratioByCode.get("BANK_CIR")?.value, { valueFormat: "percent" }), sub: "Opex / Op. Income", tag: "Terhitung" },
        { label: "ROE", val: formatAccountingValue(ratioByCode.get("ROE")?.value, { valueFormat: "percent" }), sub: data.dupont.basis, tag: "Terhitung" },
      ];
    }

    return [
      { label: lang === "id" ? "Total Pendapatan" : "Total Revenue", val: formatAccountingValue(findIsVal("REV_TOTAL"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
      { label: lang === "id" ? "Laba Bersih" : "Net Income", val: formatAccountingValue(findIsVal("NET_INCOME_PARENT") ?? findIsVal("NET_INCOME"), { scale }), sub: latestP?.label ?? "Belum tersedia", tag: "Dilaporkan" },
      { label: "Gross Margin", val: formatAccountingValue(ratioByCode.get("GROSS_MARGIN")?.value, { valueFormat: "percent" }), sub: "Laba Kotor / Pendapatan", tag: "Terhitung" },
      { label: "Net Margin", val: formatAccountingValue(ratioByCode.get("NET_MARGIN")?.value, { valueFormat: "percent" }), sub: "Laba Bersih / Pendapatan", tag: "Terhitung" },
      { label: "ROE", val: formatAccountingValue(ratioByCode.get("ROE")?.value, { valueFormat: "percent" }), sub: data.dupont.basis, tag: "Terhitung" },
      { label: "Debt to Equity", val: formatAccountingValue(ratioByCode.get("DER")?.value, { valueFormat: "ratio" }), sub: "Total Utang / Ekuitas", tag: "Terhitung" },
    ];
  }, [data, lang, scale]);

  // Active chart series (always chronological left-to-right for visual intuition!)
  const activeChartRow = rawRows.find((r) => r.code === activeChartCode) ?? null;
  const compareChartRow = rawRows.find((r) => r.code === compareChartCode) ?? null;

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
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-white px-4 py-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[#172B4D]">
                Financials &amp; Ratios Workstation
              </span>
              <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${qBadge.cls}`}>
                {qBadge.label}
              </span>
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569]">
                {data.company.archetypeLabel}
              </span>
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] text-[#475569]">
                {data.company.reportingCurrency}
              </span>
            </div>
            <div className="text-[11px] text-[#64748B]">
              Periode terakhir: <strong className="text-[#172B4D]">{data.periods[0]?.label ?? "—"}</strong>
              {data.lastUpdatedAt && <> · Diperbarui: <span className="font-mono">{data.lastUpdatedAt.slice(0, 10)}</span></>}
              {data.archetypePolicy.suppressedMetricCodes.length > 0 && (
                <> · Non-applicable metrics suppressed ({data.company.archetypeLabel})</>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowUploadWizard(true)}
                className="inline-flex items-center gap-1.5 rounded bg-[#23856D] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1B6B57]"
              >
                <Upload className="h-3.5 w-3.5" />
                Unggah Laporan
              </button>
            )}
            <Link
              href="/financial-database"
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#172B4D] hover:bg-[#F8FAFC]"
            >
              <Database className="h-3.5 w-3.5 text-[#3973B9]" />
              Central Database
              <ExternalLink className="h-3 w-3 text-[#64748B]" />
            </Link>
          </div>
        </section>
      )}

      {toast && (
        <div className="flex items-center justify-between rounded border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-[12px] text-[#065F46]">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Tutup notifikasi">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {fetchError && (
        <div className="flex items-center justify-between rounded border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-[12px] text-[#991B1B]">
          <span>{fetchError} (Data sebelumnya tetap dipertahankan.)</span>
          <button
            type="button"
            onClick={() => reloadWorkstation()}
            className="inline-flex items-center gap-1 rounded border border-[#991B1B]/30 bg-white px-2.5 py-1 text-[11px] font-semibold"
          >
            <RefreshCw className="h-3 w-3" /> Coba Lagi
          </button>
        </div>
      )}

      {/* Sector-Adaptive Summary KPI Cards */}
      {!fullscreen && (
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {summaryCards.map((c) => (
            <div key={c.label} className="rounded-md border border-[#E2E8F0] bg-white p-3">
              <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-[#64748B]">
                <span className="truncate">{c.label}</span>
                <span className="rounded bg-[#F1F5F9] px-1 py-0.5 text-[9px] text-[#475569]">{c.tag}</span>
              </div>
              <div className="mt-1 font-mono text-[16px] font-bold text-[#172B4D] tabular-nums">{c.val}</div>
              <div className="mt-0.5 truncate text-[10px] text-[#64748B]">{c.sub}</div>
            </div>
          ))}
        </section>
      )}

      {/* Fullscreen Top Strip */}
      {fullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#172B4D] px-4 py-2.5 text-white">
          <div className="text-[13px] font-semibold">
            IDX:{data.company.primaryTicker} · {data.company.officialName} — Financials &amp; Ratios (Mode Fullscreen)
          </div>
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="inline-flex items-center gap-1.5 rounded border border-white/25 bg-white/10 px-3 py-1 text-[11.5px] font-semibold hover:bg-white/20"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Tutup Fullscreen (Esc)
          </button>
        </div>
      )}

      {/* Main Card: Institutional Toolbar + Table + Inline Chart Panel */}
      <section className={fullscreen ? "flex flex-1 flex-col overflow-hidden" : "rounded-md border border-[#E2E8F0] bg-white overflow-hidden"}>
        {/* Institutional Toolbar */}
        <div className="border-b border-[#E2E8F0] bg-[#FAFCFF] px-3 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Symbol Switcher */}
            <form onSubmit={handleSymbolJump} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#64748B]" />
              <input
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
                aria-label="Cari simbol emiten"
                placeholder="Symbol"
                className="w-24 rounded border border-[#CBD5E1] bg-white py-1 pl-7 pr-2 font-mono text-[11.5px] font-semibold uppercase text-[#172B4D]"
              />
            </form>

            {/* Statement Selector */}
            <select
              aria-label="Pilih jenis laporan"
              value={statement}
              onChange={(e) => setStatement(e.target.value as StatementTab)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#172B4D]"
            >
              <option value="IS">{lang === "id" ? "Laba Rugi (Income Statement)" : "Income Statement"}</option>
              <option value="BS">{lang === "id" ? "Neraca (Balance Sheet)" : "Balance Sheet"}</option>
              <option value="CF">{lang === "id" ? "Arus Kas (Cash Flow)" : "Cash Flow"}</option>
              <option value="RATIOS">{lang === "id" ? "Rasio Keuangan" : "Financial Ratios"}</option>
              <option value="DUPONT">{lang === "id" ? "Analisis DuPont & Kualitas Laba" : "DuPont & Earnings Quality"}</option>
            </select>

            {/* Frequency Selector */}
            <select
              aria-label="Pilih frekuensi periode"
              value={frequency}
              onChange={(e) => reloadWorkstation({ freq: e.target.value as "quarterly" | "annual" | "ttm" | "ytd" })}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#172B4D]"
            >
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
              <option value="ttm">TTM</option>
              <option value="ytd">YTD</option>
            </select>

            {/* Mobile Filter Sheet Trigger */}
            <button
              type="button"
              aria-expanded={showMobileFilters}
              onClick={() => setShowMobileFilters((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#172B4D] md:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filter
            </button>

            {/* Desktop/Tablet Secondary Controls */}
            <div className={`${showMobileFilters ? "flex" : "hidden"} md:flex flex-wrap items-center gap-2 w-full md:w-auto`}>
              <select
                aria-label="Pilih basis laporan"
                value={view}
                onChange={(e) => reloadWorkstation({ vw: e.target.value as "standardized" | "reported" })}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] text-[#172B4D]"
              >
                <option value="standardized">Standardized</option>
                <option value="reported">As Reported</option>
              </select>

              <select
                aria-label="Pilih mata uang"
                value={currency}
                onChange={(e) => reloadWorkstation({ curr: e.target.value as "reported" | "IDR" | "USD" })}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] text-[#172B4D]"
              >
                <option value="reported">{data.company.reportingCurrency} (Sumber)</option>
                <option value="IDR">IDR</option>
                <option value="USD">USD</option>
              </select>

              <select
                aria-label="Pilih skala satuan"
                value={scale}
                onChange={(e) => setScale(e.target.value as DisplayScale)}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] text-[#172B4D]"
              >
                <option value="B">Miliar (B)</option>
                <option value="T">Triliun (T)</option>
                <option value="M">Juta (M)</option>
                <option value="full">Penuh</option>
              </select>

              {/* ID / EN Toggle */}
              <div className="inline-flex rounded border border-[#CBD5E1] bg-white p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setLang("id")}
                  className={`rounded px-2 py-0.5 ${lang === "id" ? "bg-[#172B4D] text-white" : "text-[#64748B]"}`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded px-2 py-0.5 ${lang === "en" ? "bg-[#172B4D] text-white" : "text-[#64748B]"}`}
                >
                  EN
                </button>
              </div>

              {/* Nominal / % / YoY / QoQ Toggle */}
              <div className="inline-flex rounded border border-[#CBD5E1] bg-white p-0.5 text-[11px] font-semibold">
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
                    className={`rounded px-2 py-0.5 ${mode === m ? "bg-[#23856D] text-white" : "text-[#64748B]"}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOrder((o) => (o === "desc" ? "asc" : "desc"))}
                title="Urutan periode"
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#172B4D] hover:bg-[#F1F5F9]"
              >
                <ArrowDownUp className="h-3 w-3" />
                {order === "desc" ? "Terbaru" : "Terlama"}
              </button>

              <button
                type="button"
                onClick={toggleExpandAll}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#172B4D] hover:bg-[#F1F5F9]"
              >
                Expand/Collapse
              </button>

              <button
                type="button"
                onClick={() => setCompact((c) => !c)}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#172B4D] hover:bg-[#F1F5F9]"
              >
                {compact ? "Compact" : "Comfortable"}
              </button>

              <label className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />
                Sembunyikan kosong
              </label>

              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari akun..."
                aria-label="Cari akun laporan"
                className="w-32 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
              />

              <a
                href={`/api/v1/companies/${encodeURIComponent(data.company.primaryTicker)}/financials/export?frequency=${frequency}&view=${view}&currency=${currency}&statement=${activeStatementKey}&scale=${scale}&lang=${lang}`}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#172B4D] hover:bg-[#F1F5F9]"
              >
                <Download className="h-3 w-3 text-[#3973B9]" /> CSV
              </a>

              <button
                type="button"
                onClick={() => setFullscreen((f) => !f)}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#172B4D] hover:bg-[#F1F5F9]"
              >
                {fullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                {fullscreen ? "Keluar" : "Fullscreen"}
              </button>
            </div>
          </div>

          {/* Transparent Basis & Currency Conversion Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <div>
              <span>
                Satuan: <strong className="text-[#172B4D]">{SCALE_CONFIGS[scale].labelId} {data.company.reportingCurrency}</strong>
              </span>
              {mode === "common_size" && (
                <span>
                  {" "}· Basis Persentase:{" "}
                  <strong className="text-[#23856D]">
                    % terhadap {commonSizeBaseRow ? (lang === "id" ? commonSizeBaseRow.labelId : commonSizeBaseRow.labelEn) : "Basis Utama"}
                  </strong>
                </span>
              )}
              {data.currencyConversionNote && (
                <span className="ml-2 text-[#92400E]">· {data.currencyConversionNote}</span>
              )}
            </div>
            {statement !== "RATIOS" && statement !== "DUPONT" && orderedPeriods.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollTable(-220)}
                  aria-label="Geser tabel ke kiri"
                  className="rounded border border-[#CBD5E1] bg-white p-0.5 text-[#475569] hover:text-[#172B4D]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTable(220)}
                  aria-label="Geser tabel ke kanan"
                  className="rounded border border-[#CBD5E1] bg-white p-0.5 text-[#475569] hover:text-[#172B4D]"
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
            /* FINANCIAL RATIOS VIEW WITH FORMULA TRANSPARENCY */
            <div className="p-4 space-y-3">
              <div className="text-[12px] text-[#64748B]">
                Rasio dihitung otomatis dari laporan keuangan terstandardisasi pada periode{" "}
                <strong className="text-[#172B4D]">{data.periods[0]?.label ?? "—"}</strong>. Klik{" "}
                <strong>Lihat Rumus</strong> untuk memeriksa formula dan input aktual.
              </div>
              <div className="overflow-x-auto rounded border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead className="bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Rasio</th>
                      <th className="px-3 py-2">Kategori</th>
                      <th className="px-3 py-2 text-right">Nilai</th>
                      <th className="px-3 py-2">Status &amp; Basis</th>
                      <th className="px-3 py-2 text-right">Transparansi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {data.latestRatios.map((r) => (
                      <tr key={r.metricCode} className={r.status === "suppressed" ? "bg-[#F8FAFC] opacity-60" : ""}>
                        <td className="px-3 py-2 font-medium text-[#172B4D]">
                          <div>{lang === "id" ? r.labelId : r.labelEn}</div>
                          {openFormulaCode === r.metricCode && (
                            <div className="mt-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[10.5px] text-[#334155]">
                              <div>Rumus: {r.formula}</div>
                              <div className="mt-0.5 text-[#64748B]">
                                Input:{" "}
                                {Object.entries(r.inputs)
                                  .map(([k, v]) => `${k}=${v !== null ? formatAccountingValue(v, { scale }) : "—"}`)
                                  .join(" · ")}
                              </div>
                              {r.reason && <div className="mt-0.5 text-[#92400E]">Catatan: {r.reason}</div>}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 capitalize text-[#64748B]">{r.group.replace("_", " ")}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-[#172B4D] tabular-nums">
                          {formatAccountingValue(r.value, { scale, valueFormat: r.valueFormat })}
                        </td>
                        <td className="px-3 py-2 text-[11px]">
                          {r.status === "available" ? (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]">
                              Terhitung · {r.balanceBasis}
                            </span>
                          ) : r.status === "suppressed" ? (
                            <span className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                              Suppressed ({data.company.archetype})
                            </span>
                          ) : (
                            <span className="rounded border border-[#FDE68A] bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                              {r.reason ?? "Belum tersedia"}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenFormulaCode((prev) => (prev === r.metricCode ? null : r.metricCode))
                            }
                            className="text-[11px] font-semibold text-[#3973B9] hover:underline"
                          >
                            {openFormulaCode === r.metricCode ? "Tutup" : "Lihat Rumus"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : statement === "DUPONT" ? (
            /* DUPONT & QUALITY OF EARNINGS VIEW */
            <div className="p-4 space-y-4">
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[14px] text-[#172B4D]">Dekomposisi DuPont (ROE)</strong>
                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                    Basis: {data.dupont.basis}
                  </span>
                </div>
                {data.dupont.available ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div className="rounded border border-[#A7F3D0] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">ROE</div>
                      <div className="mt-1 font-mono text-[20px] font-bold text-[#23856D]">
                        {formatAccountingValue(data.dupont.roe, { valueFormat: "percent" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Net Profit Margin</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#172B4D]">
                        {formatAccountingValue(data.dupont.netMarginPct, { valueFormat: "percent" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Asset Turnover</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#172B4D]">
                        {formatAccountingValue(data.dupont.assetTurnover, { valueFormat: "ratio" })}
                      </div>
                    </div>
                    <div className="rounded border border-[#CBD5E1] bg-white p-3">
                      <div className="text-[11px] text-[#64748B]">Equity Multiplier</div>
                      <div className="mt-1 font-mono text-[18px] font-bold text-[#172B4D]">
                        {formatAccountingValue(data.dupont.equityMultiplier, { valueFormat: "ratio" })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] text-[#92400E]">{data.dupont.reason}</p>
                )}
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2">
                <strong className="text-[14px] text-[#172B4D]">Quality of Earnings (Kualitas Kas Laba)</strong>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[12px]">
                  <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="text-[11px] text-[#64748B]">OCF / Net Income</div>
                    <div className="mt-1 font-mono text-[16px] font-bold text-[#172B4D]">
                      {formatAccountingValue(data.qualityOfEarnings.ocfToNetIncome, { valueFormat: "ratio" })}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="text-[11px] text-[#64748B]">FCF / Net Income</div>
                    <div className="mt-1 font-mono text-[16px] font-bold text-[#172B4D]">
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
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-3">
                <div className="text-[15px] font-semibold text-[#172B4D]">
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
                      className="inline-flex items-center gap-1.5 rounded bg-[#23856D] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#1B6B57]"
                    >
                      <Upload className="h-3.5 w-3.5" /> Unggah Laporan Excel / CSV
                    </button>
                  )}
                  <a
                    href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(data.company.archetype)}`}
                    className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-4 py-2 text-[12px] font-semibold text-[#172B4D] hover:bg-[#F1F5F9]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#3973B9]" /> Unduh Template ({data.company.archetype})
                  </a>
                </div>
              </div>
            </div>
          ) : (
            /* HIERARCHICAL FINANCIAL TABLE + OPTIONAL INLINE TREND CHART PANEL */
            <div className={`grid grid-cols-1 ${activeChartRow ? "lg:grid-cols-12" : ""}`}>
              <div
                ref={tableScrollRef}
                className={`overflow-x-auto ${activeChartRow ? "lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E2E8F0]" : ""}`}
              >
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
                      <th className="sticky left-0 z-20 min-w-[230px] max-w-[300px] border-r border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[#172B4D]">
                        {lang === "id"
                          ? `${SCALE_CONFIGS[scale].labelId} ${data.company.reportingCurrency}`
                          : `${SCALE_CONFIGS[scale].labelEn} ${data.company.reportingCurrency}`}
                      </th>
                      {orderedPeriods.map((p) => (
                        <th
                          key={p.id}
                          className="min-w-[104px] px-3 py-2.5 text-right font-mono font-bold text-[#172B4D] tabular-nums"
                        >
                          <div>{p.label}</div>
                          {p.isRestated === 1 && (
                            <span className="text-[9px] font-semibold text-[#3973B9]">Restated v{p.versionNo}</span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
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
                                ? "bg-[#FAFBFD] font-semibold text-[#172B4D]"
                                : "bg-white hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <td
                            title={row.description ?? label}
                            className={`sticky left-0 z-10 border-r border-[#E2E8F0] px-3 ${padCls} ${
                              isActiveChart
                                ? "bg-[#EFF6FF]"
                                : row.isSubtotal
                                  ? "bg-[#FAFBFD]"
                                  : "bg-white group-hover:bg-[#F8FAFC]"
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
                                    className="rounded p-0.5 text-[#475569] hover:bg-[#E2E8F0]"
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
                                    ? "border-[#3973B9] bg-[#3973B9] text-white"
                                    : "border-[#E2E8F0] bg-white text-[#94A3B8] hover:border-[#3973B9] hover:text-[#3973B9]"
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
                                    ? "text-[#C65353]"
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
                <aside className="p-4 lg:col-span-5 space-y-3 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-[#172B4D]">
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
                      className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172B4D]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => setChartType("bar")}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                          chartType === "bar" ? "bg-[#172B4D] text-white" : "text-[#64748B]"
                        }`}
                      >
                        <BarChart3 className="h-3 w-3" /> Batang
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartType("line")}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                          chartType === "line" ? "bg-[#172B4D] text-white" : "text-[#64748B]"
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

                  <div className="h-[240px] w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === "bar" ? (
                        <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                          <YAxis
                            domain={chartYDomain}
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            tickFormatter={(v: number) => formatResponsiveAxisTick(v)}
                            width={52}
                          />
                          <Tooltip />
                          <Bar dataKey="primary" name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn} fill="#3973B9" radius={[3, 3, 0, 0]} />
                          {compareChartRow && (
                            <Bar dataKey="compare" name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn} fill="#23856D" radius={[3, 3, 0, 0]} />
                          )}
                        </BarChart>
                      ) : (
                        <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748B" }} />
                          <YAxis
                            domain={chartYDomain}
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            tickFormatter={(v: number) => formatResponsiveAxisTick(v)}
                            width={52}
                          />
                          <Tooltip />
                          <Line type="monotone" dataKey="primary" name={lang === "id" ? activeChartRow.labelId : activeChartRow.labelEn} stroke="#172B4D" strokeWidth={2.2} dot={{ r: 3.5 }} />
                          {compareChartRow && (
                            <Line type="monotone" dataKey="compare" name={lang === "id" ? compareChartRow.labelId : compareChartRow.labelEn} stroke="#23856D" strokeWidth={2} dot={{ r: 3.5 }} />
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
            setToast(`Laporan keuangan IDX:${data.company.primaryTicker} berhasil disimpan & rasio diperbarui.`);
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
