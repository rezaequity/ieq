"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  BedDouble,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  ShieldAlert,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import {
  CLASSIFICATION_META,
  PRIORITY_SPECIALTIES,
  type DataValidationStatus,
  type HospitalBenchmarkRow,
  type HospitalIssuerComputedView,
  type HospitalSpecialtyCategory,
  type MarketShareClassification,
} from "@/lib/hospital-market-share";
import { buildHospitalMarketShareExportSvg } from "@/lib/market-share-export";
import { MarketShareExportButtons } from "@/components/company/MarketShareExportButtons";

type HospitalSubView = "overview" | "revenue" | "patients" | "capacity" | "specialties";
type CapacityMetricMode = "units" | "operating_beds" | "max_capacity" | "private_units";
type OperationalMetricMode =
  | "outpatient_visits"
  | "inpatient_admissions"
  | "inpatient_days"
  | "surgery_cases"
  | "emergency_visits"
  | "mcu"
  | "bor"
  | "alos";

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "N/A";
  return `${val.toFixed(2).replace(".", ",")}%`;
}

function fmtPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2).replace(".", ",")} pp`;
}

function fmtBn(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "N/A";
  return `Rp${val.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M`;
}

function ClassificationBadge({ type }: { type: MarketShareClassification }) {
  const meta = CLASSIFICATION_META[type];
  const toneClass =
    meta.tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : meta.tone === "blue"
      ? "border-blue-200 bg-blue-50 text-blue-700"
      : meta.tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : meta.tone === "violet"
      ? "border-violet-200 bg-violet-50 text-violet-700"
      : "border-slate-200 bg-slate-100 text-slate-600";

  return (
    <span
      title={meta.definition}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${toneClass}`}
    >
      {meta.shortLabel}
    </span>
  );
}

function ValidationBadge({ status }: { status: DataValidationStatus }) {
  const map: Record<DataValidationStatus, { label: string; cls: string }> = {
    verified_research: {
      label: "Data Riset Awal",
      cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    needs_verification: {
      label: "Perlu Verifikasi LK/Kemenkes",
      cls: "border-amber-200 bg-amber-50 text-amber-800",
    },
    rounded_estimate: {
      label: "Angka Pembulatan*",
      cls: "border-amber-200 bg-amber-50 text-amber-800",
    },
    restated_check: {
      label: "Cek Restated",
      cls: "border-amber-200 bg-amber-50 text-amber-800",
    },
    excluded_consolidation: {
      label: "Excluded (Konsolidasi)",
      cls: "border-rose-200 bg-rose-50 text-rose-700",
    },
    na: {
      label: "N/A",
      cls: "border-slate-200 bg-slate-100 text-slate-600",
    },
  };
  const item = map[status];
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.cls}`}>
      {item.label}
    </span>
  );
}

function BenchmarkBarTable({
  rows,
  valueColumnLabel,
  shareColumnLabel,
  classification,
  denominatorLabel,
}: {
  rows: HospitalBenchmarkRow[];
  valueColumnLabel: string;
  shareColumnLabel: string;
  classification: MarketShareClassification;
  denominatorLabel: string;
}) {
  const maxShare = Math.max(
    ...rows.map((r) => (r.sharePct !== null ? r.sharePct : 0)),
    1
  );

  return (
    <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
      <table className="w-full min-w-[560px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
            <th className="px-3 py-2 w-10">#</th>
            <th className="px-3 py-2">Emiten &amp; Brand</th>
            <th className="px-3 py-2 text-right">{valueColumnLabel}</th>
            <th className="px-3 py-2 w-[210px]">{shareColumnLabel}</th>
            <th className="px-3 py-2 text-right w-24">Pangsa</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1F5F9]">
          {rows.map((row) => {
            const widthPct =
              row.sharePct !== null ? Math.max((row.sharePct / maxShare) * 100, 3) : 0;
            return (
              <tr
                key={row.ticker}
                className={
                  row.isActive
                    ? "bg-[#EFF6FF]/75 font-medium"
                    : "hover:bg-[#F8FAFD]"
                }
              >
                <td className="px-3 py-2 font-mono text-[11px] text-[#64748B] tabular-nums">
                  {row.rank ?? "—"}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/companies/${row.ticker}?tab=market-share`}
                      className={`font-mono text-[12px] font-bold hover:underline ${
                        row.isActive ? "text-[#1D4ED8]" : "text-[#0B1221]"
                      }`}
                    >
                      {row.ticker}
                    </Link>
                    <span className="text-[#475569]">{row.brand}</span>
                    {row.isActive && (
                      <span className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                        Aktif
                      </span>
                    )}
                    {row.excludedFromPeerSum && (
                      <span
                        title={row.exclusionReason ?? "Terkonsolidasi pada induk"}
                        className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-700"
                      >
                        Excluded (SAME)
                      </span>
                    )}
                    {row.peerGroup === "extended" && (
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-600">
                        Ext
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-right font-mono text-[11.5px] text-[#0B1221] tabular-nums">
                  {row.displayValue}
                </td>
                <td className="px-3 py-2">
                  {row.sharePct !== null ? (
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          row.isActive ? "bg-[#2563EB]" : "bg-[#94A3B8]"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#94A3B8]">
                      {row.excludedFromPeerSum ? "Tidak diagregasi (konsolidasi)" : "Data belum tersedia"}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-mono text-[12px] font-bold tabular-nums">
                  {row.excludedFromPeerSum ? (
                    <span className="text-rose-700">Excluded</span>
                  ) : row.sharePct !== null ? (
                    <span className={row.isActive ? "text-[#1D4ED8]" : "text-[#0B1221]"}>
                      {fmtPct(row.sharePct)}
                    </span>
                  ) : (
                    <span className="text-[#94A3B8]">N/A</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-3 py-1.5 text-[10.5px] text-[#64748B]">
        <span>Penyebut: <strong className="text-[#334155]">{denominatorLabel}</strong></span>
        <ClassificationBadge type={classification} />
      </div>
    </div>
  );
}

const PEER_COLORS: Record<string, string> = {
  SILO: "#1D4ED8",
  HEAL: "#059669",
  MIKA: "#7C3AED",
  SRAJ: "#D97706",
  PRAY: "#0891B2",
  SAME: "#DC2626",
};

function HistoricalTrendChart({
  data,
  activeTicker,
}: {
  data: HospitalIssuerComputedView["historicalCorePeers"];
  activeTicker: string;
}) {
  const [selectedYear, setSelectedYear] = useState<2023 | 2024 | 2025>(2025);
  const [showAllPeers, setShowAllPeers] = useState(true);

  const visibleSeries = showAllPeers
    ? data
    : data.filter((s) => s.ticker === activeTicker || s.ticker === "SILO");

  const years: Array<2023 | 2024 | 2025> = [2023, 2024, 2025];
  const maxY = Math.max(
    ...visibleSeries.flatMap((s) => s.points.map((p) => p.corePeerSharePct ?? 0)),
    10
  );
  const yMaxCeil = Math.ceil(maxY / 10) * 10;

  const W = 560;
  const H = 190;
  const padL = 40;
  const padR = 24;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xPos = (idx: number) => padL + (idx / (years.length - 1)) * plotW;
  const yPos = (val: number) => padT + plotH - (val / yMaxCeil) * plotH;

  const activeSeries = data.find((d) => d.ticker === activeTicker) ?? null;

  return (
    <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-bold text-[#0B1221]">
              Market Share Trend 2023–2025 (Core Peers)
            </h3>
            <ClassificationBadge type="listed_peer_share" />
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Tren pangsa pendapatan 6 Core Peers (Rp27,11 T → Rp29,95 T → Rp32,24 T) &amp; perubahan dalam percentage points (pp).
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] p-0.5 text-[11px]">
            {years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                  selectedYear === yr
                    ? "bg-[#0B1221] text-white"
                    : "text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowAllPeers((v) => !v)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F8FAFD]"
          >
            {showAllPeers ? "Fokus Emiten" : "Semua Core Peers"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-lg border border-[#F1F5F9] bg-[#FAFCFF] p-2">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-[190px] w-full"
            role="img"
            aria-label="Grafik tren Core Peer Revenue Share 2023 sampai 2025"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const yVal = yMaxCeil * t;
              const y = yPos(yVal);
              return (
                <g key={t}>
                  <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                  <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="10" fill="#64748B">
                    {Math.round(yVal)}%
                  </text>
                </g>
              );
            })}

            {/* Selected year guide line */}
            <line
              x1={xPos(years.indexOf(selectedYear))}
              x2={xPos(years.indexOf(selectedYear))}
              y1={padT}
              y2={H - padB}
              stroke="#93C5FD"
              strokeWidth="1.5"
              strokeDasharray="4 2"
            />

            {/* X-axis labels */}
            {years.map((yr, idx) => (
              <text
                key={yr}
                x={xPos(idx)}
                y={H - 8}
                textAnchor="middle"
                fontSize="11"
                fontWeight={selectedYear === yr ? "700" : "500"}
                fill={selectedYear === yr ? "#0B1221" : "#64748B"}
              >
                FY {yr}
              </text>
            ))}

            {/* Series lines */}
            {visibleSeries.map((series) => {
              const isHighlighted = series.ticker === activeTicker;
              const color = PEER_COLORS[series.ticker] ?? "#475569";
              const pts = series.points
                .map((p, idx) =>
                  p.corePeerSharePct !== null ? `${xPos(idx)},${yPos(p.corePeerSharePct)}` : null
                )
                .filter(Boolean)
                .join(" ");

              return (
                <g key={series.ticker}>
                  <polyline
                    fill="none"
                    stroke={color}
                    strokeWidth={isHighlighted ? 2.8 : 1.5}
                    strokeOpacity={isHighlighted ? 1 : 0.45}
                    points={pts}
                  />
                  {series.points.map((p, idx) =>
                    p.corePeerSharePct !== null ? (
                      <circle
                        key={p.year}
                        cx={xPos(idx)}
                        cy={yPos(p.corePeerSharePct)}
                        r={isHighlighted ? 4.2 : 2.8}
                        fill={color}
                        fillOpacity={isHighlighted ? 1 : 0.55}
                        stroke="#ffffff"
                        strokeWidth="1.2"
                      />
                    ) : null
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected year snapshot + pp change table */}
        <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
          <table className="w-full border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="px-2.5 py-1.5">Ticker</th>
                <th className="px-2.5 py-1.5 text-right">Rev {selectedYear}</th>
                <th className="px-2.5 py-1.5 text-right">Share {selectedYear}</th>
                <th className="px-2.5 py-1.5 text-right">Δ 23–25</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {data.map((series) => {
                const pt = series.points.find((p) => p.year === selectedYear);
                const color = PEER_COLORS[series.ticker] ?? "#475569";
                const delta = series.twoYearDeltaPp;
                return (
                  <tr
                    key={series.ticker}
                    className={series.isActive ? "bg-[#EFF6FF]/80 font-semibold" : ""}
                  >
                    <td className="px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <Link
                          href={`/companies/${series.ticker}?tab=market-share`}
                          className="font-mono font-bold text-[#0B1221] hover:underline"
                        >
                          {series.ticker}
                        </Link>
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#334155]">
                      {pt?.revenueIdrBn !== null && pt?.revenueIdrBn !== undefined
                        ? `${pt.revenueIdrBn.toLocaleString("id-ID", { minimumFractionDigits: 2 })}`
                        : "N/A"}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums text-[#0B1221]">
                      {fmtPct(pt?.corePeerSharePct ?? null)}
                    </td>
                    <td
                      className={`px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold tabular-nums ${
                        delta !== null && delta > 0
                          ? "text-emerald-700"
                          : delta !== null && delta < 0
                          ? "text-rose-700"
                          : "text-[#64748B]"
                      }`}
                    >
                      {fmtPp(delta)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-[#E6ECF5] bg-[#FFFBEB] px-2.5 py-1.5 text-[10px] text-[#92400E]">
            {activeSeries
              ? `Catatan konsistensi ${activeSeries.ticker}: ${activeSeries.points[2]?.restatedNote ?? "Verifikasi angka restated pada LK audit FY2023–FY2025."}`
              : "Emiten ini berada di luar kelompok 6 Core Peers. Tren historis 2023–2025 di samping menampilkan 6 Core Peers sebagai acuan pasar."}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HospitalMarketShareView({
  view,
}: {
  view: HospitalIssuerComputedView;
}) {
  const { activeIssuer } = view;
  const [subView, setSubView] = useState<HospitalSubView>("overview");
  const [peerScope, setPeerScope] = useState<"core" | "extended">(
    activeIssuer.peerGroup === "core" ? "core" : "extended"
  );
  const [capacityMode, setCapacityMode] = useState<CapacityMetricMode>("units");
  const [opMode, setOpMode] = useState<OperationalMetricMode>("outpatient_visits");
  const [selectedSpecialty, setSelectedSpecialty] = useState<HospitalSpecialtyCategory>("Oncology");
  const [showMethodology, setShowMethodology] = useState(false);

  const subTabs: Array<{ id: HospitalSubView; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "revenue", label: "Revenue" },
    { id: "patients", label: "Patients" },
    { id: "capacity", label: "Capacity" },
    { id: "specialties", label: "Specialties" },
  ];

  const activeBenchmarkRows = useMemo(() => {
    return peerScope === "core"
      ? view.revenueCoreBenchmark2025
      : view.revenueExtendedBenchmark2025;
  }, [peerScope, view.revenueCoreBenchmark2025, view.revenueExtendedBenchmark2025]);

  const activeHistorical = useMemo(
    () => view.historicalCorePeers.find((h) => h.ticker === activeIssuer.ticker) ?? null,
    [view.historicalCorePeers, activeIssuer.ticker]
  );

  const specialtyIssuers = useMemo(
    () => view.allIssuers.filter((h) => h.specialtiesPresent.includes(selectedSpecialty)),
    [view.allIssuers, selectedSpecialty]
  );

  const specialtyMetricsFiltered = useMemo(
    () => view.allIndustrySpecialtyMetrics.filter((m) => m.specialty === selectedSpecialty),
    [view.allIndustrySpecialtyMetrics, selectedSpecialty]
  );

  const peerGroupBadge =
    activeIssuer.peerGroup === "core"
      ? { label: "Core Peer (6 RS Inti)", cls: "border-blue-200 bg-blue-50 text-blue-700" }
      : activeIssuer.peerGroup === "subsidiary"
      ? { label: "Subsidiary (Excluded, Konsolidasi SAME)", cls: "border-rose-200 bg-rose-50 text-rose-700" }
      : { label: "Extended Peer", cls: "border-slate-200 bg-slate-100 text-slate-700" };

  const buildExportDoc = () => {
    let subViewLabel = "Overview";
    let benchmarkTitle =
      peerScope === "core"
        ? "Competitor Benchmark: Core Peers Revenue FY 2025"
        : "Competitor Benchmark: Extended Peers Revenue FY 2025";
    let benchmarkRows = activeBenchmarkRows;
    let benchmarkDenominator =
      peerScope === "core"
        ? `Total 6 Core Peers: ${fmtBn(view.corePeersTotalRevenue2025Bn)}`
        : `Total Extended Peers: ${fmtBn(view.extendedPeersTotalRevenue2025Bn)} (RSGK excluded)`;
    let classificationLabel = "Listed Peer Share";

    if (subView === "revenue") {
      subViewLabel = peerScope === "core" ? "Revenue_Core" : "Revenue_Extended";
    } else if (subView === "patients") {
      subViewLabel = "Patients_Outpatient";
      benchmarkTitle = "Outpatient Visits FY 2025 (Core Peers)";
      benchmarkRows = view.outpatientCoreBenchmark2025;
      benchmarkDenominator = `Total awal 6 Core Peers: ${view.corePeersTotalOutpatient2025.toLocaleString("id-ID")} kunjungan`;
      classificationLabel = "Listed Peer Share (Outpatient Visits)";
    } else if (subView === "capacity") {
      if (capacityMode === "operating_beds") {
        subViewLabel = "Capacity_OperatingBeds";
        benchmarkTitle = "Operating Beds Share (Emiten Terlapor)";
        benchmarkRows = view.operatingBedsBenchmark2025;
        benchmarkDenominator = `Total Operating Beds: ${view.operatingBedsPeerTotal.toLocaleString("id-ID")} bed`;
        classificationLabel = "Listed Peer Share (Operating Beds)";
      } else if (capacityMode === "max_capacity") {
        subViewLabel = "Capacity_MaxBeds";
        benchmarkTitle = "Hospital Capacity Share (Kapasitas Maksimum)";
        benchmarkRows = view.maxCapacityBenchmark2025;
        benchmarkDenominator = `Total Kapasitas Maksimum: ${view.maxCapacityPeerTotal.toLocaleString("id-ID")} bed`;
        classificationLabel = "Listed Peer Share (Max Capacity)";
      } else {
        subViewLabel = "Capacity_NationalUnits";
        benchmarkTitle = "National Hospital Unit Share* FY 2025";
        benchmarkRows = view.nationalUnitBenchmark2025;
        benchmarkDenominator = `Estimasi awal ${view.nationalHospitalTotalUnits.toLocaleString("id-ID")} RS nasional*`;
        classificationLabel = "Estimated Unit Share*";
      }
    } else if (subView === "specialties") {
      subViewLabel = `Specialties_${selectedSpecialty.replace(/[^a-zA-Z0-9]+/g, "_")}`;
    }

    return buildHospitalMarketShareExportSvg({
      view,
      subViewLabel,
      peerScope,
      benchmarkTitle,
      benchmarkRows,
      benchmarkDenominator,
      classificationLabel,
    });
  };

  return (
    <div className="space-y-3.5" data-testid="hospital-market-share-view">
      {/* Compact Header + Sub-View Navigation */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14.5px] font-bold text-[#0B1221]">
                Market Share Rumah Sakit: {activeIssuer.ticker} ({activeIssuer.brand})
              </h2>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${peerGroupBadge.cls}`}>
                {peerGroupBadge.label}
              </span>
              <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFD] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#475569]">
                {view.asOfPeriod}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              {activeIssuer.officialName} · Dataset riset 14 emiten RS IDX dengan pemisahan eksplisit Listed Peer Share, Estimated Unit Share, dan data operasional.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 5 Sub-View Pills */}
            <div
              role="tablist"
              aria-label="Sub-tampilan Market Share Rumah Sakit"
              className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] p-0.5"
            >
              {subTabs.map((t) => {
                const active = subView === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`hospital-ms-subtab-${t.id}`}
                    onClick={() => setSubView(t.id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      active
                        ? "bg-[#0B1221] text-white shadow-2xs"
                        : "text-[#64748B] hover:text-[#0B1221]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <MarketShareExportButtons buildDocument={buildExportDoc} />
          </div>
        </div>

        {/* Consolidation Warning Banner for RSGK / SAME / JECX / BMHS */}
        {activeIssuer.excludedFromPeerSum && activeIssuer.exclusionReason && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-[11.5px] text-rose-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <strong className="font-semibold">Aturan Anti-Double Counting:</strong>{" "}
              {activeIssuer.exclusionReason}
            </div>
          </div>
        )}
        {(activeIssuer.ticker === "SAME" || activeIssuer.ticker === "JECX" || activeIssuer.ticker === "BMHS") && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11.5px] text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong className="font-semibold">Catatan Konsolidasi:</strong>{" "}
              {activeIssuer.ticker === "SAME"
                ? "Pendapatan & 8 RS SAME sudah mengkonsolidasikan RSGK (2 RS, Rp470 M) secara penuh; RSGK dikecualikan dari agregasi peer. Periksa metode akuntansi terhadap JECX pada periode berjalan."
                : activeIssuer.ticker === "JECX"
                ? "Periksa hubungan kepemilikan dan metode akuntansi antara SAME dan JECX berdasarkan periode laporan sebelum mengagregasi."
                : "BMHS mengkonsolidasikan entitas anak diagnostik DGNS (Diagnos Laboratorium Utama). Hindari penjumlahan ganda tes lab/pendapatan jika dibandingkan dengan DGNS."}
            </div>
          </div>
        )}
      </div>

      {/* OVERVIEW SUB-VIEW */}
      {subView === "overview" && (
        <div className="space-y-3.5">
          {/* 3 Headline KPI Cards (exact Section 10 structure) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Core Peer Share */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  Core Peer Share
                </span>
                <ClassificationBadge
                  type={view.corePeerRevenueSharePct !== null ? "listed_peer_share" : "na"}
                />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-[24px] font-extrabold tracking-tight text-[#0B1221] tabular-nums">
                  {activeIssuer.excludedFromPeerSum
                    ? "Excluded"
                    : view.corePeerRevenueSharePct !== null
                    ? fmtPct(view.corePeerRevenueSharePct)
                    : "—"}
                </span>
                {view.corePeerRevenueRank !== null && (
                  <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#1D4ED8]">
                    #{view.corePeerRevenueRank} / 6 Core
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                {activeIssuer.excludedFromPeerSum
                  ? "Terkonsolidasi di SAME (Rp470,00 M standalone)"
                  : activeIssuer.peerGroup === "core"
                  ? `${fmtBn(activeIssuer.revenue2025Bn)} / ${fmtBn(view.corePeersTotalRevenue2025Bn)}`
                  : "Bukan anggota 6 Core Peers"}
              </div>
              {activeHistorical?.points[2]?.deltaPpVsPrior !== null &&
                activeHistorical?.points[2]?.deltaPpVsPrior !== undefined && (
                  <div className="mt-1 text-[10.5px] font-medium text-[#475569]">
                    YoY 2024→2025:{" "}
                    <span
                      className={
                        activeHistorical.points[2].deltaPpVsPrior >= 0
                          ? "font-semibold text-emerald-700"
                          : "font-semibold text-rose-700"
                      }
                    >
                      {fmtPp(activeHistorical.points[2].deltaPpVsPrior)}
                    </span>
                  </div>
                )}
            </div>

            {/* Extended Peer Share */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  Extended Share
                </span>
                <ClassificationBadge
                  type={view.extendedPeerRevenueSharePct !== null ? "listed_peer_share" : "na"}
                />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-[24px] font-extrabold tracking-tight text-[#0B1221] tabular-nums">
                  {activeIssuer.excludedFromPeerSum
                    ? "Excluded"
                    : view.extendedPeerRevenueSharePct !== null
                    ? fmtPct(view.extendedPeerRevenueSharePct)
                    : "N/A"}
                </span>
                {view.extendedPeerRevenueRank !== null && (
                  <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#334155]">
                    #{view.extendedPeerRevenueRank} / 10 Ext
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                {activeIssuer.excludedFromPeerSum
                  ? "RSGK dikecualikan agar tidak double counting dengan SAME"
                  : activeIssuer.revenue2025Bn !== null
                  ? `${fmtBn(activeIssuer.revenue2025Bn)} / ${fmtBn(view.extendedPeersTotalRevenue2025Bn)}`
                  : "Pendapatan FY 2025 belum tersedia (N/A)"}
              </div>
            </div>

            {/* National Unit Share */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  National Unit Share*
                </span>
                <ClassificationBadge
                  type={view.nationalUnitSharePct !== null ? "estimated_unit_share" : "na"}
                />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-[24px] font-extrabold tracking-tight text-[#0B1221] tabular-nums">
                  {activeIssuer.excludedFromPeerSum
                    ? "Excluded"
                    : view.nationalUnitSharePct !== null
                    ? fmtPct(view.nationalUnitSharePct)
                    : "N/A"}
                </span>
                {view.nationalUnitRank !== null && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-800">
                    #{view.nationalUnitRank} RS IDX
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                {activeIssuer.excludedFromPeerSum
                  ? "2 RS RSGK sudah masuk dalam 8 RS SAME"
                  : activeIssuer.hospitals2025 !== null
                  ? `${activeIssuer.hospitals2025} RS / ${view.nationalHospitalTotalUnits.toLocaleString("id-ID")} RS nasional* (verifikasi Kemenkes)`
                  : "Jumlah RS aktif FY 2025 belum tersedia (N/A)"}
              </div>
            </div>
          </div>

          {/* Market Share Trend 2023–2025 */}
          <HistoricalTrendChart
            data={view.historicalCorePeers}
            activeTicker={activeIssuer.ticker}
          />

          {/* Competitor Benchmark */}
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold text-[#0B1221]">
                  Competitor Benchmark FY 2025 (Revenue Share)
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Listed Peer Revenue Share (bukan pangsa pasar nasional). Klik ticker untuk berpindah ke emiten kompetitor.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPeerScope("core")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    peerScope === "core" ? "bg-[#0B1221] text-white" : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  Core Peers (6)
                </button>
                <button
                  type="button"
                  onClick={() => setPeerScope("extended")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    peerScope === "extended" ? "bg-[#0B1221] text-white" : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  Extended Peers (14)
                </button>
              </div>
            </div>

            <BenchmarkBarTable
              rows={activeBenchmarkRows}
              valueColumnLabel="Pendapatan FY25"
              shareColumnLabel="Perbandingan Pangsa Peer"
              classification="listed_peer_share"
              denominatorLabel={
                peerScope === "core"
                  ? `Total 6 Core Peers FY2025: ${fmtBn(view.corePeersTotalRevenue2025Bn)}`
                  : `Total Extended Peers FY2025: ${fmtBn(view.extendedPeersTotalRevenue2025Bn)} (RSGK excluded)`
              }
            />
          </div>

          {/* Oncology & Specialty Position */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Stethoscope className="h-4 w-4 text-[#2563EB]" />
                  <h3 className="text-[13px] font-bold text-[#0B1221]">
                    Oncology &amp; Specialty Position
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView("specialties")}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  Lihat 12 Layanan →
                </button>
              </div>

              {/* Oncology Honest Status Box */}
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11.5px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-amber-950">Oncology Market Share (Aktual)</span>
                  <ClassificationBadge type="na" />
                </div>
                <p className="mt-1 text-amber-900">
                  <strong>Data belum tersedia.</strong> Pangsa pasar Oncology nasional belum dapat dihitung karena data pasien, tindakan, dan total pasar oncology terverifikasi belum tersedia. Listed Peer Share tidak digunakan sebagai Oncology Market Share.
                </p>
                {activeIssuer.oncologyAssets.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-[#334155]">
                    {activeIssuer.oncologyAssets.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#64748B]">
                    Tidak ada aset Oncology CoE khusus yang tercatat untuk {activeIssuer.ticker} pada dataset awal.
                  </p>
                )}
              </div>

              {/* Active Company Specialty Data Points */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Data Specialty Terverifikasi ({activeIssuer.ticker})
                </div>
                {view.activeSpecialtyMetrics.length > 0 ? (
                  <div className="space-y-1.5">
                    {view.activeSpecialtyMetrics.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2 text-[11.5px]"
                      >
                        <div>
                          <div className="font-semibold text-[#0B1221]">
                            {m.serviceLabel} · {m.metricName}
                          </div>
                          <div className="text-[10.5px] text-[#64748B]">
                            {m.periodLabel}. {m.note}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[12px] font-bold text-[#0B1221] tabular-nums">
                            {m.displayValue}
                          </span>
                          <ClassificationBadge type={m.classification} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] px-3 py-2 text-[11.5px] text-[#64748B]">
                    Belum ada metrik kuantitatif specialty terpisah untuk {activeIssuer.ticker}; profil aset kompetitif: <span className="text-[#334155] font-medium">{activeIssuer.specialtySummary}</span>.
                  </div>
                )}
              </div>
            </div>

            {/* Business Assets & Capacity Summary */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-[#2563EB]" />
                  <h3 className="text-[13px] font-bold text-[#0B1221]">
                    Business Assets &amp; Capacity ({activeIssuer.ticker})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView("capacity")}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  Detail Kapasitas →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Fasilitas Aktif (2025)
                  </div>
                  <div className="mt-0.5 font-mono text-[15px] font-bold text-[#0B1221]">
                    {activeIssuer.hospitals2025 !== null ? `${activeIssuer.hospitals2025} RS` : "N/A"}
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">
                    {activeIssuer.businessAssets.locationsSummary}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Beds (Ops vs Kapasitas)
                  </div>
                  <div className="mt-0.5 font-mono text-[13px] font-bold text-[#0B1221]">
                    {activeIssuer.bedsReportedRaw}
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">
                    Dipisahkan ketat (tidak dicampur)
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11.5px]">
                <div>
                  <span className="font-semibold text-[#0B1221]">Centers of Excellence: </span>
                  <span className="text-[#475569]">
                    {activeIssuer.businessAssets.centersOfExcellence.join(" · ")}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B1221]">Teknologi Medis: </span>
                  <span className="text-[#475569]">
                    {activeIssuer.businessAssets.medicalTechnologies.join(" · ")}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B1221]">Jaringan Klinik &amp; Kemitraan: </span>
                  <span className="text-[#475569]">
                    {activeIssuer.businessAssets.clinicNetwork} {activeIssuer.businessAssets.partnershipsAndReferral}
                  </span>
                </div>
              </div>

              {/* Active vs Under Construction vs Expansion Targets */}
              <div className="grid grid-cols-1 gap-2 border-t border-[#F1F5F9] pt-2 text-[11px] sm:grid-cols-3">
                <div className="rounded-md bg-emerald-50/70 p-2">
                  <div className="font-bold text-emerald-800">Aktif</div>
                  <div className="mt-0.5 text-emerald-900/90">
                    {activeIssuer.businessAssets.operationalStatusSummary}
                  </div>
                </div>
                <div className="rounded-md bg-amber-50/70 p-2">
                  <div className="font-bold text-amber-800">Pembangunan</div>
                  <div className="mt-0.5 text-amber-900/90">
                    {activeIssuer.businessAssets.underConstruction.join(" ")}
                  </div>
                </div>
                <div className="rounded-md bg-blue-50/70 p-2">
                  <div className="font-bold text-blue-800">Target Ekspansi</div>
                  <div className="mt-0.5 text-blue-900/90">
                    {activeIssuer.businessAssets.expansionTargets.join(" ")}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REVENUE SUB-VIEW */}
      {subView === "revenue" && (
        <div className="space-y-3.5">
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-bold text-[#0B1221]">
                  Overall Hospital Revenue Share FY 2025
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Validasi kesetaraan pengakuan pendapatan (neto vs bruto jasa dokter) terhadap laporan keuangan audit sebelum dipublikasikan.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPeerScope("core")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    peerScope === "core" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                  }`}
                >
                  Core Peers (Rp32.236,60 M)
                </button>
                <button
                  type="button"
                  onClick={() => setPeerScope("extended")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    peerScope === "extended" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                  }`}
                >
                  Extended Peers (Rp36.252,10 M)
                </button>
              </div>
            </div>

            <BenchmarkBarTable
              rows={activeBenchmarkRows}
              valueColumnLabel="Revenue FY 2025"
              shareColumnLabel="Listed Peer Revenue Share"
              classification="listed_peer_share"
              denominatorLabel={
                peerScope === "core"
                  ? `Total Core Peers FY 2025: ${fmtBn(view.corePeersTotalRevenue2025Bn)}`
                  : `Total Extended Peers FY 2025: ${fmtBn(view.extendedPeersTotalRevenue2025Bn)} (RSGK dikecualikan karena konsolidasi SAME)`
              }
            />
          </div>

          <HistoricalTrendChart
            data={view.historicalCorePeers}
            activeTicker={activeIssuer.ticker}
          />
        </div>
      )}

      {/* PATIENTS & OPERATIONAL SUB-VIEW */}
      {subView === "patients" && (
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[13.5px] font-bold text-[#0B1221]">
                  Patient &amp; Operational Share FY 2025
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Membedakan secara ketat: <strong>Pasien Unik</strong>, <strong>Kunjungan (Visits)</strong>, <strong>Tindakan (Procedures)</strong>, dan <strong>Hari Rawat Inap (Inpatient Days)</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["outpatient_visits", "Outpatient Visits (Tersedia)"],
                ["mcu", "Medical Check-Up"],
                ["inpatient_admissions", "Inpatient Admissions"],
                ["inpatient_days", "Inpatient Days"],
                ["surgery_cases", "Surgery Cases"],
                ["emergency_visits", "Emergency Visits"],
                ["bor", "Bed Occupancy Rate (BOR)"],
                ["alos", "Average Length of Stay (ALOS)"],
              ] as Array<[OperationalMetricMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setOpMode(id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  opMode === id
                    ? "border-[#0B1221] bg-[#0B1221] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFD] text-[#475569] hover:border-[#94A3B8]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {opMode === "outpatient_visits" ? (
            <div className="space-y-2.5">
              <BenchmarkBarTable
                rows={view.outpatientCoreBenchmark2025}
                valueColumnLabel="Outpatient Visits FY25"
                shareColumnLabel="Core Peer Outpatient Share"
                classification="listed_peer_share"
                denominatorLabel={`Total awal 6 Core Peers: ${view.corePeersTotalOutpatient2025.toLocaleString("id-ID")} kunjungan`}
              />
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                <strong>Catatan Verifikasi:</strong> Angka MIKA (<code>2.900.000*</code>) merupakan pembulatan riset; verifikasi jumlah aktual sebelum menghitung ulang. Kunjungan khusus mata JECX (<code>564.526 kunjungan</code>) disajikan terpisah pada kategori Ophthalmology agar tidak tercampur dengan RS umum Core Peers.
              </div>
            </div>
          ) : opMode === "mcu" ? (
            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0B1221]">Medical Check-Up (Data Operasional Terverifikasi)</span>
                <ClassificationBadge type="operational_volume" />
              </div>
              <p className="text-[#475569]">
                <strong>SRAJ (Mayapada Healthcare):</strong> <span className="font-mono font-bold text-[#0B1221]">37.904 pasien</span> MCU (FY 2025). Data pasien MCU pembanding untuk emiten lainnya belum tersedia sehingga pangsa pasar MCU belum dihitung (<code>N/A</code>).
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[12px] text-[#475569]">
              <div className="flex items-center gap-2 font-bold text-[#0B1221]">
                <ClassificationBadge type="na" />
                <span>Data belum tersedia untuk metrik ini</span>
              </div>
              <p className="mt-1 text-[11.5px] text-[#64748B]">
                Data operasional lintas emiten yang sebanding untuk metrik ini belum tersedia pada dataset awal. Tidak ada angka buatan yang ditampilkan.
              </p>
            </div>
          )}
        </div>
      )}

      {/* CAPACITY & FOOTPRINT SUB-VIEW */}
      {subView === "capacity" && (
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <BedDouble className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[13.5px] font-bold text-[#0B1221]">
                  National Hospital Footprint &amp; Bed Capacity FY 2025
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Aturan ketat: <strong>Operating Beds</strong> tidak pernah dicampur dengan <strong>Maximum Capacity Beds</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["units", "Hospital Unit Share (Nasional*)"],
                ["operating_beds", "Operating Beds Share (Peer)"],
                ["max_capacity", "Hospital Capacity Share (Peer)"],
                ["private_units", "Private Hospital Unit Share"],
              ] as Array<[CapacityMetricMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCapacityMode(id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  capacityMode === id
                    ? "border-[#0B1221] bg-[#0B1221] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFD] text-[#475569] hover:border-[#94A3B8]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {capacityMode === "units" && (
            <div className="space-y-2.5">
              <BenchmarkBarTable
                rows={view.nationalUnitBenchmark2025}
                valueColumnLabel="Jumlah RS 2025"
                shareColumnLabel="Estimated National Unit Share*"
                classification="estimated_unit_share"
                denominatorLabel={`Estimasi awal ${view.nationalHospitalTotalUnits.toLocaleString("id-ID")} rumah sakit nasional (RSGK dikecualikan karena konsolidasi SAME)`}
              />
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                *Estimasi awal menggunakan total <strong>3.288 rumah sakit nasional</strong> dari riset terlampir. Wajib verifikasi angka Kemenkes RI, tahun data, klasifikasi kelas RS, dan status operasional sebelum dipublikasikan.
              </div>
            </div>
          )}

          {capacityMode === "operating_beds" && (
            <div className="space-y-2.5">
              <BenchmarkBarTable
                rows={view.operatingBedsBenchmark2025}
                valueColumnLabel="Operating Beds"
                shareColumnLabel="Pangsa Operating Beds (Emiten Terlapor)"
                classification="listed_peer_share"
                denominatorLabel={`Total Operating Beds terlapor (HEAL, SILO, MIKA, SRAJ): ${view.operatingBedsPeerTotal.toLocaleString("id-ID")} tempat tidur`}
              />
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-900">
                Hanya mencakup emiten dengan angka <strong>tempat tidur operasional</strong> eksplisit (HEAL 8.666, SILO 4.310, MIKA 4.248, SRAJ 864). PRAY (&gt;3.000 kapasitas), SAME (1.428 kapasitas maks), MTMH (1.326), BMHS (601), dan DKHH (387) tidak dicampur sebelum klasifikasi operasionalnya terverifikasi.
              </div>
            </div>
          )}

          {capacityMode === "max_capacity" && (
            <div className="space-y-2.5">
              <BenchmarkBarTable
                rows={view.maxCapacityBenchmark2025}
                valueColumnLabel="Max Capacity Beds"
                shareColumnLabel="Pangsa Kapasitas Maksimum (Emiten Terlapor)"
                classification="listed_peer_share"
                denominatorLabel={`Total Kapasitas Maksimum terlapor (SILO, MIKA, PRAY*, SAME): ${view.maxCapacityPeerTotal.toLocaleString("id-ID")} tempat tidur`}
              />
            </div>
          )}

          {capacityMode === "private_units" && (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[12px] text-[#475569]">
              <div className="flex items-center gap-2 font-bold text-[#0B1221]">
                <ClassificationBadge type="na" />
                <span>Private Hospital Unit Share: Data belum tersedia</span>
              </div>
              <p className="mt-1 text-[11.5px] text-[#64748B]">
                Menunggu data primer Kemenkes RI mengenai jumlah rumah sakit swasta aktif dengan klasifikasi kepemilikan yang sebanding agar penyebut valid.
              </p>
            </div>
          )}
        </div>
      )}

      {/* SPECIALTIES & ONCOLOGY SUB-VIEW */}
      {subView === "specialties" && (
        <div className="space-y-3.5">
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
            <div>
              <h3 className="text-[13.5px] font-bold text-[#0B1221]">
                Analisis 12 Layanan Spesialis Prioritas &amp; Oncology
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Pilih layanan untuk melihat peta aset kompetitif 14 emiten RS serta data kuantitatif terverifikasi dengan status validasi masing-masing.
              </p>
            </div>

            {/* 12 Specialty Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {PRIORITY_SPECIALTIES.map((sp) => {
                const active = selectedSpecialty === sp;
                const hasActiveCoE = activeIssuer.specialtiesPresent.includes(sp);
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSelectedSpecialty(sp)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? "border-[#0B1221] bg-[#0B1221] text-white"
                        : "border-[#E2E8F0] bg-[#F8FAFD] text-[#475569] hover:border-[#94A3B8]"
                    }`}
                  >
                    <span>{sp}</span>
                    {hasActiveCoE && (
                      <span
                        title={`${activeIssuer.ticker} memiliki layanan ${sp}`}
                        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-emerald-500"}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedSpecialty === "Oncology" && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/75 p-3 text-[11.5px] text-amber-950">
                <strong>Prioritas Validasi Oncology:</strong> Pangsa pasar Oncology aktual saat ini berstatus <strong>Data belum tersedia</strong>. Fokus validasi berikutnya adalah jumlah pasien, pendapatan layanan oncology, tindakan radioterapi/kemoterapi, serta penyebut total pasar oncology nasional. Klaim indikatif (~40% / USD 2,1 miliar) dipisahkan dari data aktual.
              </div>
            )}

            {/* Verified Specialty Metrics for Selected Specialty */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Data Kuantitatif Tersedia ({selectedSpecialty})
              </div>
              {specialtyMetricsFiltered.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
                  <table className="w-full min-w-[600px] border-collapse text-left text-[11.5px]">
                    <thead>
                      <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        <th className="px-3 py-2">Ticker</th>
                        <th className="px-3 py-2">Layanan &amp; Metrik</th>
                        <th className="px-3 py-2 text-right">Nilai</th>
                        <th className="px-3 py-2">Periode</th>
                        <th className="px-3 py-2">Klasifikasi</th>
                        <th className="px-3 py-2">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {specialtyMetricsFiltered.map((m) => (
                        <tr
                          key={m.id}
                          className={m.ticker === activeIssuer.ticker ? "bg-[#EFF6FF]/75" : ""}
                        >
                          <td className="px-3 py-2 font-mono font-bold text-[#0B1221]">
                            <Link
                              href={`/companies/${m.ticker}?tab=market-share`}
                              className="hover:underline"
                            >
                              {m.ticker}
                            </Link>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-[#0B1221]">
                              {m.serviceLabel}: {m.metricName}
                            </div>
                            <div className="text-[10.5px] text-[#64748B]">{m.note}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-[#0B1221] tabular-nums">
                            {m.displayValue}
                          </td>
                          <td className="px-3 py-2 text-[#475569]">{m.periodLabel}</td>
                          <td className="px-3 py-2">
                            <ClassificationBadge type={m.classification} />
                          </td>
                          <td className="px-3 py-2">
                            <ValidationBadge status={m.validationStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] px-3 py-2.5 text-[11.5px] text-[#64748B]">
                  Data kuantitatif pangsa pasar <strong>{selectedSpecialty}</strong> belum tersedia. Peta aset kompetitif terverifikasi ditampilkan di bawah.
                </div>
              )}
            </div>

            {/* Competitive Assets Matrix for Selected Specialty */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Peta Aset Kompetitif: {selectedSpecialty} ({specialtyIssuers.length} Emiten)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {specialtyIssuers.map((h) => (
                  <div
                    key={h.ticker}
                    className={`rounded-lg border p-2.5 text-[11.5px] ${
                      h.ticker === activeIssuer.ticker
                        ? "border-[#93C5FD] bg-[#EFF6FF]/60"
                        : "border-[#E6ECF5] bg-[#FAFCFF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/companies/${h.ticker}?tab=market-share`}
                        className="font-mono font-bold text-[#0B1221] hover:underline"
                      >
                        {h.ticker} · {h.brand}
                      </Link>
                      {h.ticker === activeIssuer.ticker && (
                        <span className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                          Emiten Aktif
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569]">{h.specialtySummary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE SOURCES, METHODOLOGY, ANTI-DOUBLE COUNTING & AUDIT TRAIL */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white">
        <button
          type="button"
          onClick={() => setShowMethodology((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
        >
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#64748B]" />
            <span className="text-[12.5px] font-bold text-[#0B1221]">
              Sources, Methodology, Anti-Double Counting &amp; Audit Trail ({view.auditTrail.length} metrik)
            </span>
          </div>
          {showMethodology ? (
            <ChevronUp className="h-4 w-4 text-[#64748B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#64748B]" />
          )}
        </button>

        {showMethodology && (
          <div className="space-y-4 border-t border-[#E6ECF5] p-3.5 text-[11.5px]">
            {/* Anti-Double Counting Rules */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Aturan Anti-Double Counting &amp; Konsolidasi
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                {view.consolidationRules.map((rule) => (
                  <div
                    key={`${rule.ticker}_${rule.relatedTicker}`}
                    className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-[#0B1221]">
                        {rule.ticker} ↔ {rule.relatedTicker}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                          rule.excludeFromPeerSum
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {rule.excludeFromPeerSum ? "Excluded" : "Cek Akuntansi"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569]">{rule.reason}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Indicative / Unverified Claims (Strictly Isolated) */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Angka Indikatif Belum Terverifikasi (Dipisahkan dari Data Aktual)</span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {view.indicativeUnverifiedClaims.map((claim) => (
                  <div
                    key={claim.title}
                    className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5"
                  >
                    <div className="font-bold text-amber-950">{claim.title}</div>
                    <p className="mt-0.5 text-[11px] text-amber-900">{claim.claimText}</p>
                    <p className="mt-1 text-[10.5px] text-[#64748B]">
                      <strong>Alasan dipisahkan:</strong> {claim.reasonExcluded}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Full Per-Metric Audit Trail */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Audit Trail Validasi Data ({activeIssuer.ticker})
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
                <table className="w-full min-w-[720px] border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      <th className="px-2.5 py-1.5">Metrik &amp; Periode</th>
                      <th className="px-2.5 py-1.5">Pembilang / Penyebut</th>
                      <th className="px-2.5 py-1.5 text-right">Hasil</th>
                      <th className="px-2.5 py-1.5">Jenis Share</th>
                      <th className="px-2.5 py-1.5">Sumber &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {view.auditTrail.map((row, idx) => (
                      <tr key={`${row.metric}_${idx}`}>
                        <td className="px-2.5 py-1.5">
                          <div className="font-semibold text-[#0B1221]">{row.metric}</div>
                          <div className="text-[10px] text-[#64748B]">
                            {row.ticker} · {row.period} · {row.unit}
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5 text-[#475569]">
                          <div>Num: <strong className="text-[#0B1221]">{row.numerator}</strong></div>
                          <div>Den: {row.denominator}</div>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold text-[#0B1221] tabular-nums">
                          {row.percentage}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <ClassificationBadge type={row.shareType} />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <ValidationBadge status={row.validationStatus} />
                            {row.sourceUrl && (
                              <a
                                href={row.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#2563EB] hover:underline"
                              >
                                Sumber <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-[#64748B]">
                            {row.sourceName}
                            {row.sourcePage ? ` (${row.sourcePage})` : ""}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
