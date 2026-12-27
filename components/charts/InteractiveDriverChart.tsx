"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Download,
  Expand,
  FileImage,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  buildBase100ComparisonSeries,
  buildPairedScatterPoints,
  computePeriodChange,
  computeResponsiveAxisDomain,
  filterObservationsByRange,
  formatResponsiveAxisTick,
  getCompatibleChartTypes,
  normalizeDefaultChartType,
  type DriverChartType,
  type DriverRangePreset,
  type DriverSeriesPoint,
} from "@/lib/driver-analytics";
import type { FigureExportMode } from "@/lib/driver-figure-export";
import { DriverFigureExportModal } from "@/components/charts/DriverFigureExportModal";
import { formatNullableNumber } from "@/lib/utils";

export interface ComparableDriverSeries {
  driverCode: string;
  driverName: string;
  unit: string;
  frequency: string;
  observations: DriverSeriesPoint[];
}

interface InteractiveDriverChartProps {
  driverCode: string;
  driverName: string;
  unit: string;
  frequency: string;
  defaultChartType?: string | null;
  sourceLabel?: string | null;
  observations: DriverSeriesPoint[];
  range: DriverRangePreset;
  onRangeChange: (next: DriverRangePreset) => void;
  canEdit?: boolean;
  onOpenInput?: () => void;
  comparableSeries?: ComparableDriverSeries[];
  compact?: boolean;
  /** Optional viewport-aware plot height (px) for 100%-zoom fit-to-screen */
  fitHeightPx?: number;
  /** Compact toolbar & space-saving latest-value/legend bar */
  denseToolbar?: boolean;
  /** Inline Expand Chart (100% width hiding left Impact pane) */
  isChartExpanded?: boolean;
  onToggleChartExpand?: () => void;
  /** Reset split/expand/density layout callback */
  showResetLayout?: boolean;
  onResetLayout?: () => void;
}

const CHART_LABELS: Record<DriverChartType, string> = {
  line: "Line",
  area: "Area",
  bar: "Bar",
  step: "Step",
  timeline: "Timeline",
};

function computeYAxisWidth(domain: [number, number]): number {
  const sampleMax = Math.max(
    formatResponsiveAxisTick(domain[0]).length,
    formatResponsiveAxisTick(domain[1]).length,
    formatResponsiveAxisTick((domain[0] + domain[1]) / 2).length
  );
  return Math.min(82, Math.max(54, sampleMax * 7.5 + 16));
}

export function InteractiveDriverChart({
  driverCode,
  driverName,
  unit,
  frequency,
  defaultChartType,
  sourceLabel,
  observations,
  range,
  onRangeChange,
  canEdit = false,
  onOpenInput,
  comparableSeries = [],
  compact = false,
  fitHeightPx,
  denseToolbar = false,
  isChartExpanded = false,
  onToggleChartExpand,
  showResetLayout = false,
  onResetLayout,
}: InteractiveDriverChartProps) {
  const canonicalDefault = normalizeDefaultChartType(defaultChartType, frequency);
  const compat = useMemo(
    () => getCompatibleChartTypes(canonicalDefault, frequency),
    [canonicalDefault, frequency]
  );

  const [selectedChart, setSelectedChart] = useState<DriverChartType>(compat.defaultType);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [compareMode, setCompareMode] = useState<"none" | "multiline" | "scatter">("none");
  const [compareCode, setCompareCode] = useState<string>("");
  const [useBase100, setUseBase100] = useState(false);

  // Fullscreen interactive modal + manual resize state (closing restores inline layout untouched)
  const [fullscreen, setFullscreen] = useState(false);
  const [expandedWidthPct, setExpandedWidthPct] = useState(100);
  const [expandedHeightPx, setExpandedHeightPx] = useState(460);

  // Export Figure dropdown menu + preview modal state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportInitialMode, setExportInitialMode] = useState<FigureExportMode>("annotated");
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Dynamic container width observer for smart X-axis tick spacing without dropping points
  const inlinePlotWrapRef = useRef<HTMLDivElement | null>(null);
  const [plotWidthPx, setPlotWidthPx] = useState(720);

  useEffect(() => {
    const el = inlinePlotWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 0) setPlotWidthPx(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const adaptiveTickGap =
    plotWidthPx < 380 ? 74 : plotWidthPx < 540 ? 56 : plotWidthPx < 760 ? 42 : 32;

  // Close export dropdown on outside click or Escape
  useEffect(() => {
    if (!exportMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setExportMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);

  // Close fullscreen preview on Escape (when export modal isn't open on top)
  useEffect(() => {
    if (!fullscreen || exportModalOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, exportModalOpen]);

  // Keep selected chart valid when switching drivers
  const activeChart: DriverChartType = compat.allowed.includes(selectedChart)
    ? selectedChart
    : compat.defaultType;

  const filteredObs = useMemo(
    () =>
      filterObservationsByRange(
        observations,
        range,
        customFrom || undefined,
        customTo || undefined
      ),
    [observations, range, customFrom, customTo]
  );

  const validPoints = useMemo(
    () => filteredObs.filter((o) => o.value !== null && Number.isFinite(o.value)),
    [filteredObs]
  );

  const changeStats = useMemo(() => computePeriodChange(filteredObs), [filteredObs]);

  const compareSeriesObj = useMemo(
    () => comparableSeries.find((s) => s.driverCode === compareCode) ?? null,
    [comparableSeries, compareCode]
  );

  const scatterData = useMemo(() => {
    if (compareMode !== "scatter" || !compareSeriesObj) return null;
    return buildPairedScatterPoints(filteredObs, compareSeriesObj.observations);
  }, [compareMode, compareSeriesObj, filteredObs]);

  const multiLineData = useMemo(() => {
    if (compareMode !== "multiline" || !compareSeriesObj) return null;
    const sameUnit = compareSeriesObj.unit.toLowerCase() === unit.toLowerCase();
    if (!sameUnit || useBase100) {
      const norm = buildBase100ComparisonSeries(filteredObs, compareSeriesObj.observations);
      return {
        normalized: true,
        baseDate: norm.baseDate,
        eligible: norm.eligible,
        reason: norm.reason,
        points: norm.points,
      };
    }
    const mapB = new Map(
      compareSeriesObj.observations.map((p) => [p.observationDate.slice(0, 10), p.value])
    );
    const mapA = new Map(filteredObs.map((p) => [p.observationDate.slice(0, 10), p.value]));
    const dates = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).sort();
    return {
      normalized: false,
      baseDate: null,
      eligible: dates.length > 0,
      reason: undefined,
      points: dates.map((d) => ({
        observationDate: d,
        valueA: mapA.get(d) ?? null,
        valueB: mapB.get(d) ?? null,
      })),
    };
  }, [compareMode, compareSeriesObj, filteredObs, unit, useBase100]);

  const hasNegative = validPoints.some((p) => (p.value ?? 0) < 0);

  // Dynamic responsive Y-axis bounds strictly derived from visible data range
  const singleYDomain = useMemo(
    () =>
      computeResponsiveAxisDomain(
        validPoints.map((p) => p.value),
        { paddingRatio: 0.14, clampZeroFloor: !hasNegative }
      ),
    [validPoints, hasNegative]
  );

  const barYDomain = useMemo(
    () =>
      computeResponsiveAxisDomain(
        validPoints.map((p) => p.value),
        { paddingRatio: 0.14, clampZeroFloor: !hasNegative }
      ),
    [validPoints, hasNegative]
  );

  const multiYDomain = useMemo(() => {
    if (!multiLineData?.points?.length) return [0, 1] as [number, number];
    const allVals: Array<number | null> = [];
    for (const p of multiLineData.points) {
      allVals.push(p.valueA, p.valueB);
    }
    const neg = allVals.some((v) => v !== null && v < 0);
    return computeResponsiveAxisDomain(allVals, { paddingRatio: 0.14, clampZeroFloor: !neg });
  }, [multiLineData]);

  const scatterXDomain = useMemo(() => {
    if (!scatterData?.points?.length) return [0, 1] as [number, number];
    const xs = scatterData.points.map((p) => p.x);
    return computeResponsiveAxisDomain(xs, {
      paddingRatio: 0.14,
      clampZeroFloor: xs.every((v) => v >= 0),
    });
  }, [scatterData]);

  const scatterYDomain = useMemo(() => {
    if (!scatterData?.points?.length) return [0, 1] as [number, number];
    const ys = scatterData.points.map((p) => p.y);
    return computeResponsiveAxisDomain(ys, {
      paddingRatio: 0.14,
      clampZeroFloor: ys.every((v) => v >= 0),
    });
  }, [scatterData]);

  const singleYWidth = useMemo(() => computeYAxisWidth(singleYDomain), [singleYDomain]);
  const barYWidth = useMemo(() => computeYAxisWidth(barYDomain), [barYDomain]);
  const multiYWidth = useMemo(() => computeYAxisWidth(multiYDomain), [multiYDomain]);
  const scatterYWidth = useMemo(() => computeYAxisWidth(scatterYDomain), [scatterYDomain]);

  // Determine whether current active view has exportable actual data
  const exportDisabledReason = useMemo(() => {
    if (validPoints.length === 0) {
      return `Data historis aktual untuk ${driverCode} belum tersedia sehingga figure belum dapat diunduh.`;
    }
    if (compareMode === "scatter" && scatterData && !scatterData.eligible) {
      return scatterData.reason || "Pasangan observasi scatter tidak mencukupi untuk diekspor.";
    }
    if (compareMode === "multiline" && multiLineData && !multiLineData.eligible) {
      return multiLineData.reason || "Data perbandingan seri tidak mencukupi untuk diekspor.";
    }
    return null;
  }, [validPoints.length, driverCode, compareMode, scatterData, multiLineData]);

  const canExport = exportDisabledReason === null;

  function openExportModal(selectedMode: FigureExportMode) {
    setExportMenuOpen(false);
    setExportInitialMode(selectedMode);
    setExportModalOpen(true);
  }

  const figureBasePayload = useMemo(
    () => ({
      driverCode,
      driverName,
      unit,
      frequency,
      sourceLabel,
      chartType: activeChart,
      compareMode,
      observations: filteredObs,
      multiLine:
        compareMode === "multiline" && multiLineData && compareSeriesObj
          ? {
              normalized: multiLineData.normalized,
              baseDate: multiLineData.baseDate,
              compareCode: compareSeriesObj.driverCode,
              compareName: compareSeriesObj.driverName,
              compareUnit: compareSeriesObj.unit,
              points: multiLineData.points,
            }
          : null,
      scatter:
        compareMode === "scatter" && scatterData && compareSeriesObj
          ? {
              compareCode: compareSeriesObj.driverCode,
              compareName: compareSeriesObj.driverName,
              compareUnit: compareSeriesObj.unit,
              points: scatterData.points,
            }
          : null,
    }),
    [
      driverCode,
      driverName,
      unit,
      frequency,
      sourceLabel,
      activeChart,
      compareMode,
      filteredObs,
      multiLineData,
      scatterData,
      compareSeriesObj,
    ]
  );

  // Shared inner chart & controls renderer (used both inline and in Fullscreen mode)
  function renderChartWorkspace(isModalView: boolean) {
    const inlineHeightClass = compact
      ? "min-h-[240px] h-[260px] sm:h-[290px]"
      : "min-h-[240px] h-[270px] sm:h-[320px] lg:h-[360px]";

    const plotBoxStyle = isModalView
      ? { height: `${expandedHeightPx}px`, minHeight: "280px" }
      : fitHeightPx
        ? { height: `${fitHeightPx}px`, minHeight: "220px" }
        : undefined;

    const tickGap = isModalView ? 32 : adaptiveTickGap;
    const chartMargin = denseToolbar && !isModalView
      ? { top: 12, right: 22, left: 6, bottom: 8 }
      : { top: 16, right: 26, left: 10, bottom: 12 };

    const tooltipCommonProps = {
      allowEscapeViewBox: { x: false, y: false },
      wrapperStyle: { zIndex: 30, pointerEvents: "none" as const, maxWidth: "240px" },
      contentStyle: {
        fontSize: "11.5px",
        borderRadius: "8px",
        border: "1px solid #E5E7EB",
        boxShadow: "0 8px 20px -8px rgba(15,23,42,0.18)",
        backgroundColor: "#FFFFFF",
      },
    };

    const btnPad = denseToolbar && !isModalView ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-[11.5px]";

    return (
      <div className={denseToolbar && !isModalView ? "min-w-0 space-y-2" : "min-w-0 space-y-3"}>
        {/* Compact Controls Bar: Chart Types, Ranges, Inline Compare, Download Figure, Expand Chart, Fullscreen, Reset */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* Left: Chart Types + Ranges + Compact Compare Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Pilih tipe grafik"
            >
              {(["line", "area", "bar", "step", "timeline"] as const).map((ct) => {
                const allowed = compat.allowed.includes(ct);
                const active = compareMode === "none" && activeChart === ct;
                return (
                  <button
                    key={ct}
                    type="button"
                    disabled={!allowed}
                    title={
                      allowed
                        ? `Tampilkan grafik ${CHART_LABELS[ct]}`
                        : compat.reasonByDisabled[ct]
                    }
                    onClick={() => {
                      setCompareMode("none");
                      setSelectedChart(ct);
                    }}
                    className={`rounded-md border font-medium transition-colors ${btnPad} ${
                      active
                        ? "border-[#0B1221] bg-[#0B1221] text-white"
                        : allowed
                          ? "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#0B1221]"
                          : "cursor-not-allowed border-[#E6ECF5] bg-[#F8FAFD] text-[#94A3B8]"
                    }`}
                  >
                    {CHART_LABELS[ct]}
                  </button>
                );
              })}
            </div>

            <span className="hidden h-4 w-px bg-[#E5E7EB] sm:inline-block" aria-hidden="true" />

            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Pilih rentang waktu"
            >
              {(["1Y", "3Y", "5Y", "ALL", "CUSTOM"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onRangeChange(r)}
                  className={`rounded-md border font-medium tabular-nums transition-colors ${btnPad} ${
                    range === r
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E6ECF5] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0B1221]"
                  }`}
                >
                  {r === "ALL" ? "Semua" : r === "CUSTOM" ? "Kustom" : r}
                </button>
              ))}
            </div>

            {/* Inline Compact Series Comparison Dropdown */}
            {comparableSeries.length > 0 && validPoints.length > 0 && (
              <>
                <span className="hidden h-4 w-px bg-[#E5E7EB] xl:inline-block" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-1">
                  <select
                    aria-label="Pilih variabel pembanding"
                    value={compareCode}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCompareCode(next);
                      if (!next) setCompareMode("none");
                      else if (compareMode === "none") setCompareMode("multiline");
                    }}
                    className={`max-w-[148px] rounded-md border border-[#CBD5E1] bg-white font-medium text-[#0B1221] ${btnPad}`}
                  >
                    <option value="">Bandingkan seri...</option>
                    {comparableSeries
                      .filter((c) => c.driverCode !== driverCode)
                      .map((c) => (
                        <option key={c.driverCode} value={c.driverCode}>
                          vs {c.driverName} ({c.unit})
                        </option>
                      ))}
                  </select>
                  {compareCode && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCompareMode("multiline")}
                        className={`rounded-md border font-medium ${btnPad} ${
                          compareMode === "multiline"
                            ? "border-[#0B1221] bg-[#0B1221] text-white"
                            : "border-[#CBD5E1] bg-white text-[#475569]"
                        }`}
                      >
                        Multi-Line
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompareMode("scatter")}
                        className={`rounded-md border font-medium ${btnPad} ${
                          compareMode === "scatter"
                            ? "border-[#0B1221] bg-[#0B1221] text-white"
                            : "border-[#CBD5E1] bg-white text-[#475569]"
                        }`}
                      >
                        Scatter
                      </button>
                      {compareMode === "multiline" &&
                        compareSeriesObj &&
                        compareSeriesObj.unit.toLowerCase() === unit.toLowerCase() && (
                          <label className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                            <input
                              type="checkbox"
                              checked={useBase100}
                              onChange={(e) => setUseBase100(e.target.checked)}
                              className="accent-[#2563EB]"
                            />
                            Idx 100
                          </label>
                        )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right: Download Figure, Expand Chart (inline), Fullscreen, Reset Layout */}
          <div className="flex flex-wrap items-center gap-1">
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                disabled={!canExport}
                title={
                  exportDisabledReason ??
                  "Ekspor grafik sebagai gambar PNG resolusi tinggi (dengan keterangan atau polos)"
                }
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((prev) => !prev)}
                className={`ieq-press inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white font-semibold text-[#0B1221] shadow-2xs transition-colors hover:border-[#2563EB] hover:text-[#2563EB] disabled:cursor-not-allowed disabled:border-[#E6ECF5] disabled:bg-[#F8FAFD] disabled:text-[#94A3B8] ${btnPad}`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Figure</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              {exportMenuOpen && canExport && (
                <div
                  role="menu"
                  aria-label="Pilihan format ekspor figure"
                  className="absolute left-0 z-40 mt-1.5 w-64 max-w-[calc(100vw-48px)] rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl sm:left-auto sm:right-0"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openExportModal("annotated")}
                    className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#EFF6FF]"
                  >
                    <FileImage className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#0B1221]">
                        A. Figure dengan Keterangan
                      </div>
                      <div className="mt-0.5 text-[10.5px] leading-snug text-[#64748B]">
                        Judul, ID, satuan, sumber, legend &amp; caption siap laporan.
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openExportModal("plain")}
                    className="mt-0.5 flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#EFF6FF]"
                  >
                    <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#475569]" />
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#0B1221]">
                        B. Figure Polos
                      </div>
                      <div className="mt-0.5 text-[10.5px] leading-snug text-[#64748B]">
                        Grafik, sumbu &amp; legend saja (latar putih atau transparan).
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Inline Expand Chart (Desktop 100% width toggle hiding Impact panel) */}
            {!isModalView && onToggleChartExpand && (
              <button
                type="button"
                onClick={onToggleChartExpand}
                title={
                  isChartExpanded
                    ? "Tampilkan kembali panel Impact di sebelah kiri"
                    : "Perluas chart memenuhi 100% lebar panel"
                }
                className={`ieq-press hidden items-center gap-1 rounded-md border font-semibold transition-colors lg:inline-flex ${btnPad} ${
                  isChartExpanded
                    ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                    : "border-[#E6ECF5] bg-[#F8FAFD] text-[#475569] hover:border-[#2563EB] hover:bg-white hover:text-[#2563EB]"
                }`}
              >
                {isChartExpanded ? (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                )}
                <span>{isChartExpanded ? "Tampilkan Impact" : "Expand Chart"}</span>
              </button>
            )}

            {/* Fullscreen Modal Toggle */}
            {!isModalView ? (
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                title="Buka preview grafik layar penuh dengan pengaturan ukuran manual"
                className={`ieq-press inline-flex items-center gap-1 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] font-semibold text-[#475569] transition-colors hover:border-[#2563EB] hover:bg-white hover:text-[#2563EB] ${btnPad}`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fullscreen</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className={`ieq-press inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white font-semibold text-[#0B1221] hover:bg-[#F8FAFD] ${btnPad}`}
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Keluar Fullscreen</span>
              </button>
            )}

            {/* Reset Layout Button */}
            {!isModalView && showResetLayout && onResetLayout && (
              <button
                type="button"
                onClick={onResetLayout}
                title="Kembalikan proporsi 30/70 dan tata letak default"
                className={`ieq-press inline-flex items-center gap-1 rounded-md border border-[#E6ECF5] bg-white font-semibold text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0B1221] ${btnPad}`}
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden xl:inline">Reset Layout</span>
              </button>
            )}
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {range === "CUSTOM" && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-1.5 text-[11px]">
            <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
            <label className="text-[#475569]">Dari:</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
            />
            <label className="text-[#475569]">Sampai:</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
            />
          </div>
        )}

        {/* Empty State (Zero Fabrication + Clear Download Disabled Notice) */}
        {validPoints.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center">
            <div className="text-[13px] font-semibold text-[#0B1221]">
              Belum Ada Observasi Historis Aktual ({driverCode})
            </div>
            <p className="mx-auto mt-1.5 max-w-lg text-[11.5px] leading-relaxed text-[#64748B]">
              Sesuai prinsip <em>Zero Fabrication</em>, grafik dan ekspor figure tidak membuat kurva
              buatan. Visual default: <strong className="text-[#0B1221]">{CHART_LABELS[compat.defaultType]}</strong> (
              {unit} · {frequency}). Tombol <strong>Download Figure</strong> aktif otomatis saat data
              observasi tersedia.
            </p>
            {canEdit && onOpenInput ? (
              <button
                type="button"
                onClick={onOpenInput}
                className="ieq-press mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0B1221] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1E293B]"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Input Observasi Aktual
              </button>
            ) : (
              <p className="mt-2 text-[11px] text-[#64748B]">
                Login sebagai Editor/Admin untuk memasukkan observasi atau mengimpor CSV/Excel.
              </p>
            )}
          </div>
        ) : compareMode === "scatter" && scatterData ? (
          !scatterData.eligible ? (
            <div className="flex items-start gap-2 rounded-lg border border-[#D97706]/40 bg-[#FFFBF0] p-3 text-[11.5px] text-[#8F6412]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{scatterData.reason}</span>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-2.5 sm:p-3.5 space-y-2">
              <div
                ref={!isModalView ? inlinePlotWrapRef : undefined}
                className={`${isModalView || fitHeightPx ? "w-full" : inlineHeightClass} min-w-0 w-full`}
                style={plotBoxStyle}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 14, right: 24, left: 10, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      domain={scatterXDomain}
                      name={driverName}
                      unit={` ${unit}`}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      domain={scatterYDomain}
                      name={compareSeriesObj?.driverName}
                      unit={` ${compareSeriesObj?.unit ?? ""}`}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                      width={scatterYWidth}
                    />
                    <ZAxis range={[45, 45]} />
                    <Tooltip
                      {...tooltipCommonProps}
                      cursor={{ strokeDasharray: "3 3" }}
                      formatter={(val, name) => [String(val), String(name)]}
                      labelFormatter={(_l, payload) => {
                        const pt = payload?.[0]?.payload as { date?: string } | undefined;
                        return pt?.date ? `Tanggal: ${pt.date}` : "";
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "4px" }} />
                    <Scatter
                      name={`${driverName} (${unit}) vs ${compareSeriesObj?.driverName} (${compareSeriesObj?.unit})`}
                      data={scatterData.points}
                      fill="#2563EB"
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[10.5px] text-[#64748B]">
                Menampilkan {scatterData.points.length} pasangan tanggal identik. Hubungan statistik
                pada scatter tidak membuktikan sebab-akibat.
              </p>
            </div>
          )
        ) : compareMode === "multiline" && multiLineData ? (
          !multiLineData.eligible ? (
            <div className="flex items-start gap-2 rounded-lg border border-[#D97706]/40 bg-[#FFFBF0] p-3 text-[11.5px] text-[#8F6412]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{multiLineData.reason}</span>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-2.5 sm:p-3.5 space-y-2">
              {multiLineData.normalized && (
                <div className="rounded-md border border-[#2563EB]/30 bg-[#EFF6FF] px-2.5 py-1 text-[10.5px] text-[#0B1221]">
                  Satuan berbeda ({unit} vs {compareSeriesObj?.unit}) — dinormalisasi ke{" "}
                  <strong>Indeks Basis 100</strong> per <strong>{multiLineData.baseDate}</strong>.
                </div>
              )}
              <div
                ref={!isModalView ? inlinePlotWrapRef : undefined}
                className={`${isModalView || fitHeightPx ? "w-full" : inlineHeightClass} min-w-0 w-full`}
                style={plotBoxStyle}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={multiLineData.points} margin={chartMargin}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                    <XAxis
                      dataKey="observationDate"
                      interval="preserveStartEnd"
                      minTickGap={tickGap}
                      padding={{ left: 10, right: 14 }}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                    />
                    <YAxis
                      domain={multiYDomain}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                      width={multiYWidth}
                    />
                    <Tooltip {...tooltipCommonProps} />
                    <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "4px" }} />
                    <Line
                      type="monotone"
                      dataKey="valueA"
                      name={
                        multiLineData.normalized
                          ? `${driverName} (Idx 100)`
                          : `${driverName} (${unit})`
                      }
                      stroke="#0B1221"
                      strokeWidth={2.2}
                      connectNulls={false}
                      isAnimationActive={false}
                      dot={{ r: 2.5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="valueB"
                      name={
                        multiLineData.normalized
                          ? `${compareSeriesObj?.driverName} (Idx 100)`
                          : `${compareSeriesObj?.driverName} (${compareSeriesObj?.unit})`
                      }
                      stroke="#059669"
                      strokeWidth={2.2}
                      connectNulls={false}
                      isAnimationActive={false}
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )
        ) : activeChart === "timeline" ? (
          <div
            className="space-y-2 overflow-y-auto rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3"
            style={{
              maxHeight: isModalView
                ? `${expandedHeightPx}px`
                : fitHeightPx
                  ? `${fitHeightPx + 40}px`
                  : "320px",
            }}
          >
            {filteredObs.map((pt) => (
              <div
                key={`${pt.observationDate}-${pt.revisionNo ?? 1}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-[#E6ECF5] bg-white px-3 py-2 text-[11.5px]"
              >
                <div>
                  <div className="font-mono font-semibold text-[#0B1221]">
                    {pt.observationDate}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {pt.revisionReason || pt.sourceName || sourceLabel || "Peristiwa kebijakan tercatat"}
                  </div>
                </div>
                <div className="text-right font-mono font-semibold text-[#2563EB] tabular-nums whitespace-nowrap">
                  {pt.value !== null
                    ? `${formatNullableNumber(pt.value, { decimals: 2 })} ${unit}`
                    : "Event"}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-2.5 sm:p-3.5 space-y-2">
            {/* Compact Top Strip: Latest Value + Change + Inline Series Legend */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-1.5 text-[11px]">
              <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
                <span className="font-mono text-[15px] font-bold text-[#0B1221]">
                  {formatNullableNumber(changeStats.latestValue, { decimals: 2 })} {unit}
                </span>
                <span className="font-mono text-[10.5px] text-[#64748B]">
                  per {changeStats.latestDate}
                </span>
                {changeStats.absoluteChange !== null ? (
                  <span
                    className={`font-mono font-semibold ${
                      changeStats.absoluteChange >= 0 ? "text-[#059669]" : "text-[#E11D48]"
                    }`}
                  >
                    {changeStats.absoluteChange >= 0 ? "+" : ""}
                    {formatNullableNumber(changeStats.absoluteChange, { decimals: 2 })} {unit}
                    {changeStats.percentChange !== null && (
                      <>
                        {" "}
                        ({changeStats.percentChange >= 0 ? "+" : ""}
                        {changeStats.percentChange}%)
                      </>
                    )}
                  </span>
                ) : (
                  <span className="text-[#64748B]">1 titik observasi</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#475569]">
                <span
                  className="inline-block h-2 w-3.5 rounded-full"
                  style={{
                    backgroundColor: activeChart === "bar" ? "#2563EB" : "#0B1221",
                  }}
                />
                <span className="max-w-[240px] truncate">
                  {driverName} ({unit})
                </span>
              </div>
            </div>

            {/* Padded Full-Width Unclipped Plot Area */}
            <div
              ref={!isModalView ? inlinePlotWrapRef : undefined}
              className={`${isModalView || fitHeightPx ? "w-full" : inlineHeightClass} min-w-0 w-full`}
              style={plotBoxStyle}
            >
              <ResponsiveContainer width="100%" height="100%">
                {activeChart === "bar" ? (
                  <BarChart data={filteredObs} margin={chartMargin}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                    <XAxis
                      dataKey="observationDate"
                      interval="preserveStartEnd"
                      minTickGap={tickGap}
                      padding={{ left: 10, right: 14 }}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                    />
                    <YAxis
                      domain={barYDomain}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                      width={barYWidth}
                    />
                    {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                    <Tooltip
                      {...tooltipCommonProps}
                      formatter={(val) => [`${val} ${unit}`, driverName]}
                    />
                    <Bar
                      dataKey="value"
                      name={`${driverName} (${unit})`}
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                ) : activeChart === "area" ? (
                  <AreaChart data={filteredObs} margin={chartMargin}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                    <XAxis
                      dataKey="observationDate"
                      interval="preserveStartEnd"
                      minTickGap={tickGap}
                      padding={{ left: 10, right: 14 }}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                    />
                    <YAxis
                      domain={singleYDomain}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                      width={singleYWidth}
                    />
                    {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                    <Tooltip
                      {...tooltipCommonProps}
                      formatter={(val) => [`${val} ${unit}`, driverName]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      name={`${driverName} (${unit})`}
                      stroke="#0B1221"
                      fill="#2563EB"
                      fillOpacity={0.14}
                      strokeWidth={2.2}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                ) : (
                  <LineChart data={filteredObs} margin={chartMargin}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                    <XAxis
                      dataKey="observationDate"
                      interval="preserveStartEnd"
                      minTickGap={tickGap}
                      padding={{ left: 10, right: 14 }}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                    />
                    <YAxis
                      domain={singleYDomain}
                      tickFormatter={formatResponsiveAxisTick}
                      tick={{ fill: "#64748B", fontSize: 10.5 }}
                      tickMargin={6}
                      width={singleYWidth}
                    />
                    {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                    <Tooltip
                      {...tooltipCommonProps}
                      formatter={(val) => [`${val} ${unit}`, driverName]}
                    />
                    <Line
                      type={activeChart === "step" ? "stepAfter" : "monotone"}
                      dataKey="value"
                      name={`${driverName} (${unit})`}
                      stroke="#0B1221"
                      strokeWidth={2.2}
                      connectNulls={false}
                      isAnimationActive={false}
                      dot={{ r: 2.6, fill: "#2563EB" }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Compact Single-Line Source & Point Integrity Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-1.5 text-[10.5px] text-[#64748B]">
              <span>Sumber: {sourceLabel || "Master Variabel IEQ"}</span>
              <span className="font-mono text-[10px]">
                {validPoints.length} titik aktual · Celah kosong tanpa interpolasi
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {renderChartWorkspace(false)}

      {/* FULLSCREEN RESIZABLE CHART MODAL (Portaled to document.body; closing restores previous inline layout) */}
      {fullscreen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Fullscreen Grafik — ${driverName}`}
            onClick={() => setFullscreen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1221]/60 p-2 backdrop-blur-[2px] sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[95vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F7F8FA] shadow-2xl"
            >
              {/* Fullscreen Modal Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Expand className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span className="ieq-mono-pill font-semibold text-[#2563EB]">
                      {driverCode}
                    </span>
                    <h2 className="truncate font-display text-[15px] font-extrabold text-[#0B1221] sm:text-[17px]">
                      {driverName}
                    </h2>
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#64748B]">
                    Satuan: <strong className="text-[#0B1221]">{unit}</strong> · Frekuensi:{" "}
                    <strong className="text-[#0B1221]">{frequency}</strong> · Sumber:{" "}
                    {sourceLabel || "Master Variabel"}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  aria-label="Tutup mode fullscreen grafik"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0B1221]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Manual Preview Size Adjustment Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#FAFAFB] px-4 py-2 text-[11.5px] sm:px-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Ukuran Preview Manual:</span>
                  </span>

                  {/* Width Presets & Slider (Desktop/Tablet) */}
                  <div className="hidden items-center gap-2 sm:flex">
                    <label htmlFor="chart-exp-width" className="text-[#64748B]">
                      Lebar
                    </label>
                    <input
                      id="chart-exp-width"
                      type="range"
                      min={55}
                      max={100}
                      step={5}
                      value={expandedWidthPct}
                      onChange={(e) => setExpandedWidthPct(Number(e.target.value))}
                      className="w-24 accent-[#2563EB]"
                    />
                    <span className="w-9 font-mono text-[11px] font-semibold text-[#0B1221] tabular-nums">
                      {expandedWidthPct}%
                    </span>
                    <div className="flex items-center gap-1">
                      {[75, 90, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setExpandedWidthPct(pct)}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            expandedWidthPct === pct
                              ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                              : "border-[#E5E7EB] bg-white text-[#64748B]"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Height Slider (All Viewports) */}
                  <div className="flex items-center gap-2">
                    <label htmlFor="chart-exp-height" className="text-[#64748B]">
                      Tinggi
                    </label>
                    <input
                      id="chart-exp-height"
                      type="range"
                      min={300}
                      max={680}
                      step={20}
                      value={expandedHeightPx}
                      onChange={(e) => setExpandedHeightPx(Number(e.target.value))}
                      className="w-24 accent-[#2563EB]"
                    />
                    <span className="w-12 font-mono text-[11px] font-semibold text-[#0B1221] tabular-nums">
                      {expandedHeightPx}px
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setExpandedWidthPct(100);
                    setExpandedHeightPx(460);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Ukuran</span>
                </button>
              </div>

              {/* Resizable Fullscreen Canvas Area */}
              <div className="flex-1 overflow-auto p-3.5 sm:p-5">
                <div
                  className="mx-auto transition-[width] duration-150 ease-out"
                  style={{ width: `${expandedWidthPct}%`, minWidth: "280px" }}
                >
                  {renderChartWorkspace(true)}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* EXPORT FIGURE PREVIEW & DOWNLOAD MODAL */}
      <DriverFigureExportModal
        open={exportModalOpen}
        initialMode={exportInitialMode}
        onClose={() => setExportModalOpen(false)}
        figureBase={figureBasePayload}
      />
    </>
  );
}
