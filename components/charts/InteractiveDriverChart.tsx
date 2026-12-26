"use client";

import { useMemo, useState } from "react";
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
import { AlertCircle, Calendar, PlusCircle } from "lucide-react";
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
}

const CHART_LABELS: Record<DriverChartType, string> = {
  line: "Line",
  area: "Area",
  bar: "Bar",
  step: "Step",
  timeline: "Timeline",
};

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

  // Keep selected chart valid when switching drivers
  const activeChart: DriverChartType = compat.allowed.includes(selectedChart)
    ? selectedChart
    : compat.defaultType;

  const filteredObs = useMemo(
    () => filterObservationsByRange(observations, range, customFrom || undefined, customTo || undefined),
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
  const chartHeight = compact ? "h-56 sm:h-64" : "h-64 sm:h-72 lg:h-80";

  // Dynamic responsive Y-axis bounds strictly derived from visible data range
  const singleYDomain = useMemo(
    () =>
      computeResponsiveAxisDomain(
        validPoints.map((p) => p.value),
        { paddingRatio: 0.12, clampZeroFloor: !hasNegative }
      ),
    [validPoints, hasNegative]
  );

  const barYDomain = useMemo(
    () =>
      computeResponsiveAxisDomain(
        validPoints.map((p) => p.value),
        { paddingRatio: 0.12, clampZeroFloor: !hasNegative }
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
    return computeResponsiveAxisDomain(allVals, { paddingRatio: 0.12, clampZeroFloor: !neg });
  }, [multiLineData]);

  const scatterXDomain = useMemo(() => {
    if (!scatterData?.points?.length) return [0, 1] as [number, number];
    const xs = scatterData.points.map((p) => p.x);
    return computeResponsiveAxisDomain(xs, { paddingRatio: 0.12, clampZeroFloor: xs.every((v) => v >= 0) });
  }, [scatterData]);

  const scatterYDomain = useMemo(() => {
    if (!scatterData?.points?.length) return [0, 1] as [number, number];
    const ys = scatterData.points.map((p) => p.y);
    return computeResponsiveAxisDomain(ys, { paddingRatio: 0.12, clampZeroFloor: ys.every((v) => v >= 0) });
  }, [scatterData]);

  return (
    <div className="space-y-3">
      {/* Top Toolbar: Chart Switcher + Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Pilih tipe grafik">
          {(["line", "area", "bar", "step", "timeline"] as const).map((ct) => {
            const allowed = compat.allowed.includes(ct);
            const active = compareMode === "none" && activeChart === ct;
            return (
              <button
                key={ct}
                type="button"
                disabled={!allowed}
                title={allowed ? `Tampilkan grafik ${CHART_LABELS[ct]}` : compat.reasonByDisabled[ct]}
                onClick={() => {
                  setCompareMode("none");
                  setSelectedChart(ct);
                }}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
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

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Pilih rentang waktu">
          {(["1Y", "3Y", "5Y", "ALL", "CUSTOM"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRangeChange(r)}
              className={`rounded border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                range === r
                  ? "border-[#2563EB] bg-[#EBF2FA] text-[#0B1221]"
                  : "border-[#E6ECF5] bg-white text-[#64748B] hover:border-[#CBD5E1]"
              }`}
            >
              {r === "ALL" ? "Semua" : r === "CUSTOM" ? "Kustom" : r}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {range === "CUSTOM" && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px]">
          <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
          <label className="text-[#475569]">Dari:</label>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
          />
          <label className="text-[#475569]">Sampai:</label>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
          />
        </div>
      )}

      {/* Optional Series Comparison Bar (Multi-Line / Scatter) */}
      {comparableSeries.length > 0 && validPoints.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px]">
          <span className="font-semibold text-[#475569]">Bandingkan Seri:</span>
          <select
            aria-label="Pilih variabel pembanding"
            value={compareCode}
            onChange={(e) => {
              const next = e.target.value;
              setCompareCode(next);
              if (!next) setCompareMode("none");
              else if (compareMode === "none") setCompareMode("multiline");
            }}
            className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
          >
            <option value="">— Hanya seri tunggal —</option>
            {comparableSeries
              .filter((c) => c.driverCode !== driverCode)
              .map((c) => (
                <option key={c.driverCode} value={c.driverCode}>
                  {c.driverName} ({c.unit})
                </option>
              ))}
          </select>
          {compareCode && (
            <>
              <button
                type="button"
                onClick={() => setCompareMode("multiline")}
                className={`rounded border px-2 py-0.5 font-medium ${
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
                className={`rounded border px-2 py-0.5 font-medium ${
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
                  <label className="ml-auto inline-flex items-center gap-1 text-[#475569]">
                    <input
                      type="checkbox"
                      checked={useBase100}
                      onChange={(e) => setUseBase100(e.target.checked)}
                    />
                    Indeks Basis 100
                  </label>
                )}
            </>
          )}
        </div>
      )}

      {/* Empty State (Zero Fabrication) */}
      {validPoints.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center">
          <div className="text-[13px] font-semibold text-[#0B1221]">
            Belum Ada Observasi Historis Aktual ({driverCode})
          </div>
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-[#64748B]">
            Sesuai prinsip integritas data <em>Zero Fabrication</em>, grafik tidak menampilkan kurva buatan. Visual default seri ini adalah{" "}
            <strong className="text-[#0B1221]">{CHART_LABELS[compat.defaultType]}</strong> ({unit} · {frequency}).
          </p>
          {canEdit && onOpenInput ? (
            <button
              type="button"
              onClick={onOpenInput}
              className="mt-3 inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Input Observasi Aktual
            </button>
          ) : (
            <p className="mt-2 text-[10px] text-[#64748B]">
              Login sebagai Editor/Admin untuk memasukkan observasi atau mengimpor CSV/Excel.
            </p>
          )}
        </div>
      ) : compareMode === "scatter" && scatterData ? (
        !scatterData.eligible ? (
          <div className="flex items-start gap-2 rounded border border-[#D97706]/40 bg-[#FFFBF0] p-3 text-[11px] text-[#8F6412]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{scatterData.reason}</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className={`${chartHeight} w-full`}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    domain={scatterXDomain}
                    name={driverName}
                    unit={` ${unit}`}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    domain={scatterYDomain}
                    name={compareSeriesObj?.driverName}
                    unit={` ${compareSeriesObj?.unit ?? ""}`}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    width={54}
                  />
                  <ZAxis range={[45, 45]} />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    formatter={(val, name) => [String(val), String(name)]}
                    labelFormatter={(_l, payload) => {
                      const pt = payload?.[0]?.payload as { date?: string } | undefined;
                      return pt?.date ? `Tanggal: ${pt.date}` : "";
                    }}
                  />
                  <Scatter name={`${driverName} vs ${compareSeriesObj?.driverName}`} data={scatterData.points} fill="#2563EB" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[10px] text-[#64748B]">
              Menampilkan {scatterData.points.length} pasangan tanggal identik. Catatan analitis: hubungan statistik pada scatter tidak membuktikan sebab-akibat.
            </p>
          </div>
        )
      ) : compareMode === "multiline" && multiLineData ? (
        !multiLineData.eligible ? (
          <div className="flex items-start gap-2 rounded border border-[#D97706]/40 bg-[#FFFBF0] p-3 text-[11px] text-[#8F6412]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{multiLineData.reason}</span>
          </div>
        ) : (
          <div className="space-y-2">
            {multiLineData.normalized && (
              <div className="rounded border border-[#2563EB]/30 bg-[#EBF2FA] px-2.5 py-1 text-[10px] text-[#0B1221]">
                Satuan berbeda ({unit} vs {compareSeriesObj?.unit}) — dinormalisasi ke <strong>Indeks Basis 100</strong> pada tanggal dasar <strong>{multiLineData.baseDate}</strong>.
              </div>
            )}
            <div className={`${chartHeight} min-w-0 w-full`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={multiLineData.points} margin={{ top: 8, right: 14, left: 2, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                  <XAxis dataKey="observationDate" minTickGap={24} tick={{ fill: "#64748B", fontSize: 10 }} />
                  <YAxis
                    domain={multiYDomain}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    width={54}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line
                    type="monotone"
                    dataKey="valueA"
                    name={multiLineData.normalized ? `${driverName} (Idx 100)` : `${driverName} (${unit})`}
                    stroke="#0B1221"
                    strokeWidth={2}
                    connectNulls={false}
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
                    strokeWidth={2}
                    connectNulls={false}
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      ) : activeChart === "timeline" ? (
        <div className="max-h-64 space-y-2 overflow-y-auto rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
          {filteredObs.map((pt) => (
            <div
              key={`${pt.observationDate}-${pt.revisionNo ?? 1}`}
              className="flex items-start justify-between gap-3 rounded border border-[#E6ECF5] bg-white px-3 py-2 text-[11px]"
            >
              <div>
                <div className="font-mono font-semibold text-[#0B1221]">{pt.observationDate}</div>
                <div className="text-[#64748B]">
                  {pt.revisionReason || pt.sourceName || sourceLabel || "Peristiwa kebijakan tercatat"}
                </div>
              </div>
              <div className="text-right font-mono font-semibold text-[#2563EB] tabular-nums whitespace-nowrap">
                {pt.value !== null ? `${formatNullableNumber(pt.value, { decimals: 2 })} ${unit}` : "Event"}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {/* Latest Value & Period Change Strip */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px]">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-[16px] font-bold text-[#0B1221]">
                {formatNullableNumber(changeStats.latestValue, { decimals: 2 })} {unit}
              </span>
              <span className="text-[#64748B]">per {changeStats.latestDate}</span>
            </div>
            <div className="tabular-nums">
              {changeStats.absoluteChange !== null ? (
                <span
                  className={`font-semibold ${
                    changeStats.absoluteChange >= 0 ? "text-[#059669]" : "text-[#E11D48]"
                  }`}
                >
                  {changeStats.absoluteChange >= 0 ? "+" : ""}
                  {formatNullableNumber(changeStats.absoluteChange, { decimals: 2 })} {unit}
                  {changeStats.percentChange !== null && (
                    <> ({changeStats.percentChange >= 0 ? "+" : ""}{changeStats.percentChange}%)</>
                  )}
                </span>
              ) : (
                <span className="text-[#64748B]">1 titik observasi (perubahan belum dapat dihitung)</span>
              )}
            </div>
          </div>

          <div className={`${chartHeight} min-w-0 w-full`}>
            <ResponsiveContainer width="100%" height="100%">
              {activeChart === "bar" ? (
                <BarChart data={filteredObs} margin={{ top: 8, right: 14, left: 2, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                  <XAxis dataKey="observationDate" minTickGap={24} tick={{ fill: "#64748B", fontSize: 10 }} />
                  <YAxis
                    domain={barYDomain}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    width={54}
                  />
                  {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                  <Tooltip
                    formatter={(val) => [`${val} ${unit}`, driverName]}
                    contentStyle={{ fontSize: "11px", borderRadius: "6px" }}
                  />
                  <Bar dataKey="value" fill="#2563EB" radius={[3, 3, 0, 0]} />
                </BarChart>
              ) : activeChart === "area" ? (
                <AreaChart data={filteredObs} margin={{ top: 8, right: 14, left: 2, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                  <XAxis dataKey="observationDate" minTickGap={24} tick={{ fill: "#64748B", fontSize: 10 }} />
                  <YAxis
                    domain={singleYDomain}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    width={54}
                  />
                  {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                  <Tooltip
                    formatter={(val) => [`${val} ${unit}`, driverName]}
                    contentStyle={{ fontSize: "11px", borderRadius: "6px" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#0B1221"
                    fill="#2563EB"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    connectNulls={false}
                  />
                </AreaChart>
              ) : (
                <LineChart data={filteredObs} margin={{ top: 8, right: 14, left: 2, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                  <XAxis dataKey="observationDate" minTickGap={24} tick={{ fill: "#64748B", fontSize: 10 }} />
                  <YAxis
                    domain={singleYDomain}
                    tickFormatter={formatResponsiveAxisTick}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    width={54}
                  />
                  {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
                  <Tooltip
                    formatter={(val) => [`${val} ${unit}`, driverName]}
                    contentStyle={{ fontSize: "11px", borderRadius: "6px" }}
                  />
                  <Line
                    type={activeChart === "step" ? "stepAfter" : "monotone"}
                    dataKey="value"
                    stroke="#0B1221"
                    strokeWidth={2}
                    connectNulls={false}
                    dot={{ r: 2.5, fill: "#2563EB" }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
            <span>Sumber: {sourceLabel || "Terdaftar pada Master Variabel"}</span>
            <span>
              {validPoints.length} titik aktual · Celah nilai kosong ditampilkan apa adanya (tanpa interpolasi)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
