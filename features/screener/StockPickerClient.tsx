"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  FlaskConical,
  Info,
  Lock,
  RotateCcw,
  Save,
  Scale,
  Sliders,
  X,
} from "lucide-react";
import { PillarRadarChart } from "@/components/charts/PillarRadarChart";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { GicsTreePicker } from "@/components/ui/GicsTreePicker";
import { CitationBadge, useToast } from "@/components/ui/UiKit";
import { useUiMode } from "@/components/layout/UiModeProvider";
import type { RankingLens, ScoredIssuerOutput } from "@/lib/scoring-engine";
import type { ScreenerPreviewOutput, ScreeningTemplateDto } from "@/services/screener-service";

interface StockPickerClientProps {
  templates: ScreeningTemplateDto[];
  sectors: { code: string; name: string }[];
  initialPreview: ScreenerPreviewOutput;
}

const LENSES: { id: RankingLens; label: string; desc: string }[] = [
  { id: "best_overall", label: "Best Overall", desc: "Bobot 9-pillar penuh" },
  { id: "best_growth", label: "Best Growth", desc: "Growth · Quality · Catalysts" },
  { id: "best_value", label: "Best Value", desc: "Valuation · Cash Flow Yield" },
  { id: "best_quality", label: "Best Quality", desc: "ROIC · Profitability · Solvency" },
  { id: "best_risk_adjusted", label: "Best Risk-Adjusted", desc: "Penalti leverage / NPL / QA lemah" },
];

function formatPillarTitle(code: string): string {
  return code
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatMetricRaw(code: string, val: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (
    code.includes("MARGIN") ||
    code.includes("GROWTH") ||
    code.includes("YIELD") ||
    code.includes("CASA") ||
    code.includes("NIM") ||
    code.includes("CAR") ||
    code.includes("LDR") ||
    code.includes("NPL") ||
    code.includes("COC") ||
    code.includes("COF") ||
    code.includes("SHARE") ||
    code.includes("CONVERSION") ||
    code.includes("MOMENTUM") ||
    code.includes("SPREAD") ||
    code.includes("UPSIDE") ||
    code === "ROE" ||
    code === "ROA" ||
    code === "ROIC"
  ) {
    return `${(val * 100).toFixed(1)}%`;
  }
  if (code === "PE" || code === "PB" || code === "EV_EBITDA" || code === "DER" || code === "NET_DEBT_EBITDA") {
    return `${val.toFixed(2)}x`;
  }
  return val.toFixed(1);
}

export function StockPickerClient({
  templates,
  sectors,
  initialPreview,
}: StockPickerClientProps) {
  const { pushToast } = useToast();
  const { isTerminal } = useUiMode();
  const [templateCode, setTemplateCode] = useState(initialPreview.template.code);
  const [lens, setLens] = useState<RankingLens>(initialPreview.result.lens);
  const [sectorFilter, setSectorFilter] = useState("");
  const [excludePending, setExcludePending] = useState(false);
  const [onlyWithFinancials, setOnlyWithFinancials] = useState(false);
  const [minCompleteness, setMinCompleteness] = useState(60);
  const [simulationMode, setSimulationMode] = useState(initialPreview.isSyntheticSimulation);
  const [showWeights, setShowWeights] = useState(false);
  const [activeTableTab, setActiveTableTab] = useState<"eligible" | "ineligible">("eligible");

  const activeTemplate = useMemo(
    () => templates.find((t) => t.code === templateCode) ?? templates[0],
    [templates, templateCode]
  );

  const [weights, setWeights] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const p of initialPreview.appliedPillars) map[p.pillarCode] = p.weightPct;
    return map;
  });

  const [preview, setPreview] = useState<ScreenerPreviewOutput>(initialPreview);
  const [drawerIssuer, setDrawerIssuer] = useState<ScoredIssuerOutput | null>(null);
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);

  useEffect(() => {
    if (!drawerIssuer) return;
    const scrollY = window.scrollY;
    const prevBodyStyle = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
    };
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerIssuer(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyStyle.overflow;
      document.body.style.position = prevBodyStyle.position;
      document.body.style.top = prevBodyStyle.top;
      document.body.style.left = prevBodyStyle.left;
      document.body.style.right = prevBodyStyle.right;
      document.body.style.width = prevBodyStyle.width;
      window.removeEventListener("keydown", onKeyDown);
      window.scrollTo(0, scrollY);
    };
  }, [drawerIssuer]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ type: "ok" | "auth" | "err"; msg: string } | null>(null);

  const totalWeight = useMemo(
    () => Object.values(weights).reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0),
    [weights]
  );

  async function executePreview(overrides?: {
    nextTemplateCode?: string;
    nextLens?: RankingLens;
    nextSector?: string;
    nextExcludePending?: boolean;
    nextOnlyWithFinancials?: boolean;
    nextMinComp?: number;
    nextSim?: boolean;
    nextWeights?: Record<string, number>;
  }) {
    const tCode = overrides?.nextTemplateCode ?? templateCode;
    const lCode = overrides?.nextLens ?? lens;
    const sec = overrides?.nextSector ?? sectorFilter;
    const exPend = overrides?.nextExcludePending ?? excludePending;
    const onlyFin = overrides?.nextOnlyWithFinancials ?? onlyWithFinancials;
    const minComp = overrides?.nextMinComp ?? minCompleteness;
    const sim = overrides?.nextSim ?? simulationMode;
    const wMap = overrides?.nextWeights ?? weights;

    setLoading(true);
    setErrorMsg(null);
    setSaveFeedback(null);
    try {
      const res = await fetch("/api/v1/screener/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateCode: tCode,
          lens: lCode,
          minCompletenessPct: minComp,
          peerRelative: true,
          simulationMode: sim,
          customWeights: wMap,
          filters: {
            ...(sec ? { sectorCodes: [sec] } : {}),
            excludePending: exPend,
            onlyWithFinancials: onlyFin,
          },
        }),
      });
      const json = (await res.json()) as {
        data?: ScreenerPreviewOutput;
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Gagal menjalankan Stock Picker.");
        return;
      }
      setPreview(json.data);
      setDrawerIssuer(null);
      setSelectedTickers([]);
      if (json.data.result.eligibleCount > 0) {
        setActiveTableTab("eligible");
      } else {
        setActiveTableTab("ineligible");
      }
    } catch {
      setErrorMsg("Kesalahan jaringan saat menghitung skor.");
    } finally {
      setLoading(false);
    }
  }

  function handleTemplateSelect(code: string) {
    const tpl = templates.find((t) => t.code === code);
    if (!tpl) return;
    const nextW: Record<string, number> = {};
    for (const p of tpl.pillars) nextW[p.pillarCode] = p.weightPct;
    setTemplateCode(code);
    setWeights(nextW);
    void executePreview({ nextTemplateCode: code, nextWeights: nextW });
  }

  function handleResetWeights() {
    if (!activeTemplate) return;
    const nextW: Record<string, number> = {};
    for (const p of activeTemplate.pillars) nextW[p.pillarCode] = p.weightPct;
    setWeights(nextW);
    void executePreview({ nextWeights: nextW });
  }

  async function handleSaveSnapshot() {
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch("/api/v1/screener/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateCode,
          lens,
          minCompletenessPct: minCompleteness,
          peerRelative: true,
          simulationMode,
          customWeights: weights,
          filters: {
            ...(sectorFilter ? { sectorCodes: [sectorFilter] } : {}),
            excludePending,
          },
        }),
      });
      const json = (await res.json()) as {
        data?: { snapshotId: string };
        error?: { message: string };
      };
      if (res.status === 401) {
        setSaveFeedback({
          type: "auth",
          msg: "Sign in diperlukan untuk menyimpan snapshot ranking ke Workspace pribadi Anda.",
        });
        return;
      }
      if (!res.ok || !json.data) {
        setSaveFeedback({ type: "err", msg: json.error?.message ?? "Gagal menyimpan snapshot." });
        return;
      }
      const okMsg = `Ranking snapshot ${json.data.snapshotId} berhasil disimpan ke Workspace Anda.`;
      setSaveFeedback({ type: "ok", msg: okMsg });
      pushToast({ tone: "success", title: "Snapshot Stock Picker tersimpan", description: okMsg });
    } catch {
      setSaveFeedback({ type: "err", msg: "Kesalahan jaringan saat menyimpan snapshot." });
    } finally {
      setSaving(false);
    }
  }

  function toggleSelectTicker(ticker: string) {
    setSelectedTickers((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker);
      if (prev.length >= 8) return prev;
      return [...prev, ticker];
    });
  }

  function selectTopFour() {
    const source = activeTableTab === "eligible" ? preview.result.eligible : preview.result.ineligible;
    setSelectedTickers(source.slice(0, 4).map((x) => x.primaryTicker));
  }

  function exportCsv() {
    const rows = activeTableTab === "eligible" ? preview.result.eligible : preview.result.ineligible;
    const pillarCols = activeTemplate.pillars.map((p) => p.pillarCode);
    const headers = [
      "Rank",
      "Ticker",
      "Company",
      "Sector",
      "Archetype",
      "Eligible",
      "CoveragePct",
      "ActiveLensScore",
      "OverallScore",
      "GrowthScore",
      "ValueScore",
      "QualityScore",
      "RiskAdjustedScore",
      ...pillarCols.map((pc) => `Pillar_${pc}`),
      "EligibilityReason",
    ];
    const lines = [headers.join(",")];
    for (const row of rows) {
      const cols = [
        row.overallRank ?? "",
        row.primaryTicker,
        row.officialName,
        row.sectorName ?? "Pending",
        row.accountingArchetype,
        row.isEligible ? "YES" : "NO",
        row.dataCoveragePct,
        row.activeLensScore ?? "",
        row.overallScore ?? "",
        row.growthScore ?? "",
        row.valueScore ?? "",
        row.qualityScore ?? "",
        row.riskAdjustedScore ?? "",
        ...pillarCols.map((pc) => row.pillarScores[pc]?.score ?? ""),
        row.eligibilityReason ?? "",
      ];
      lines.push(cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ieq-stock-picker-${templateCode}-${lens}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: "success",
      title: "CSV Stock Picker diunduh",
      description: `${rows.length} baris (${activeTableTab}) berhasil diekspor.`,
    });
  }

  const r = preview.result;
  const activeLensObj = LENSES.find((l) => l.id === lens) ?? LENSES[0];

  return (
    <div className="space-y-5">
      {/* v2 Terminal Mode Interactive 4-Step Configuration Stepper (Reference Image 2 & 6) */}
      {isTerminal && (
        <nav
          aria-label="Tahapan konfigurasi screening"
          className="ieq-terminal-card overflow-x-auto no-scrollbar px-3 py-2.5"
        >
          <ol className="grid min-w-[640px] grid-cols-4 gap-2">
            {[
              {
                num: 1,
                title: "Template",
                sub: activeTemplate?.name ?? templateCode,
                done: true,
                active: false,
                targetId: "sp-step-template",
                onActivate: () => {
                  document.getElementById("sp-step-template")?.scrollIntoView({ behavior: "smooth", block: "start" });
                },
              },
              {
                num: 2,
                title: "Lensa & Filter",
                sub: `${activeLensObj.label}${sectorFilter ? ` · Sektor ${sectorFilter}` : ""}`,
                done: true,
                active: false,
                targetId: "sp-step-filters",
                onActivate: () => {
                  document.getElementById("sp-step-filters")?.scrollIntoView({ behavior: "smooth", block: "start" });
                },
              },
              {
                num: 3,
                title: "Bobot & Gate",
                sub: `Total ${totalWeight.toFixed(0)}% · Gate ≥${minCompleteness}%`,
                done: Math.abs(totalWeight - 100) <= 0.05,
                active: showWeights,
                targetId: "sp-step-weights",
                onActivate: () => {
                  setShowWeights(true);
                  window.setTimeout(() => {
                    document.getElementById("sp-step-weights")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 40);
                },
              },
              {
                num: 4,
                title: "Hasil Screening",
                sub: `${r.eligibleCount} eligible · ${r.ineligibleCount} isolated`,
                done: r.eligibleCount > 0,
                active: !showWeights,
                targetId: "sp-step-results",
                onActivate: () => {
                  document.getElementById("sp-step-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
                },
              },
            ].map((st) => (
              <li key={st.num}>
                <button
                  type="button"
                  onClick={st.onActivate}
                  className="ieq-press flex w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-[#F3F4F6]"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-bold ${
                      st.active
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                        : st.done
                          ? "border-[#2563EB] bg-[#2563EB] text-white"
                          : "border-[#D1D5DB] bg-white text-[#6B7280]"
                    }`}
                  >
                    {st.done && !st.active ? "✓" : st.num}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-[#111827]">{st.title}</div>
                    <div className="truncate text-[11px] text-[#6B7280]">{st.sub}</div>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <div className={isTerminal ? "grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start" : ""}>
      <div className="min-w-0 space-y-5">
      {/* Header & Mode Switch */}
      <section className="ieq-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[24px]">
                Explainable 9-Pillar Stock Picker
              </h1>
              <CitationBadge
                source={simulationMode ? "Simulasi 12 Benchmark" : `Live IDX · ${r.formulaVersion}`}
                status={simulationMode ? "provisional" : "verified"}
              />
            </div>
            <p className="mt-1 max-w-3xl text-[12px] text-[#64748B]">
              Mesin pemeringkatan 9 pilar tanpa tumpang-tindih metrik (<em>non-overlapping</em>) dengan
              isolasi cohort, winsorization P5–P95 (aktif saat n ≥ 10), gerbang kecukupan data (≥60%), dan audit penuh tiap metrik.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => {
                const nextSim = !simulationMode;
                setSimulationMode(nextSim);
                void executePreview({ nextSim });
              }}
              className={`ieq-press inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 font-semibold transition-colors ${
                simulationMode
                  ? "border-[#2563EB] bg-[#2563EB] text-white shadow-xs"
                  : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>{simulationMode ? "Kembali ke Data Live IDX" : "Uji Simulasi Sintetis (12 Benchmark)"}</span>
            </button>

            <button
              type="button"
              onClick={exportCsv}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              <Download className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              disabled={saving || simulationMode}
              onClick={handleSaveSnapshot}
              title={simulationMode ? "Simulasi sintetis tidak dapat disimpan sebagai snapshot resmi" : "Simpan snapshot ranking"}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Menyimpan..." : "Simpan Snapshot"}</span>
            </button>
          </div>
        </div>

        {/* Template Selector */}
        <div id="sp-step-template" className="mt-4 scroll-mt-16 border-t border-[#F1F5F9] pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="stock-picker-template-select"
              className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]"
            >
              1. Pilih Template Industri (9 Pilar Tanpa Overlap)
            </label>
            <span className="text-[10.5px] font-mono text-[#64748B] md:hidden">
              {templates.length} template
            </span>
          </div>

          <select
            id="stock-picker-template-select"
            value={templateCode}
            onChange={(e) => handleTemplateSelect(e.target.value)}
            className="w-full rounded-lg border border-[#E6ECF5] bg-white px-3 py-2 text-[16px] sm:text-[12px] font-medium text-[#0B1221] md:hidden"
          >
            {templates.map((t) => (
              <option key={t.code} value={t.code}>
                {t.name}
              </option>
            ))}
          </select>

          <div className="hidden flex-wrap gap-1.5 md:flex">
            {templates.map((t) => (
              <button
                key={t.code}
                type="button"
                onClick={() => handleTemplateSelect(t.code)}
                className={`ieq-press rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  templateCode === t.code
                    ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                    : "border-[#E6ECF5] bg-white text-[#334155] hover:border-[#2563EB]/45 hover:bg-[#F8FAFD]"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
          {activeTemplate?.description && (
            <p className="mt-2 text-[11.5px] text-[#64748B]">{activeTemplate.description}</p>
          )}
        </div>

        {/* 5 Ranking Lenses + Filters */}
        <div id="sp-step-filters" className="mt-4 scroll-mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-4">
          <div className="ieq-seg flex-wrap text-[12px]">
            {LENSES.map((l) => (
              <button
                key={l.id}
                type="button"
                title={l.desc}
                onClick={() => {
                  setLens(l.id);
                  void executePreview({ nextLens: l.id });
                }}
                className={`rounded-[7px] px-3 py-1.5 font-semibold transition-colors ${
                  lens === l.id ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {!simulationMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const next = !onlyWithFinancials;
                    setOnlyWithFinancials(next);
                    void executePreview({ nextOnlyWithFinancials: next });
                  }}
                  className={`ieq-press rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    onlyWithFinancials
                      ? "bg-[#059669] text-white shadow-xs"
                      : "border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] hover:bg-[#D1FAE5]"
                  }`}
                >
                  Emiten Ber-LK Lengkap ({preview.coverageSummary?.withFinancialsCount ?? 0} /{" "}
                  {preview.coverageSummary?.totalUniverse ?? r.cohortCount})
                </button>
                <GicsTreePicker
                  maxDepth="sub_industry"
                  placeholder="Semua Sektor (11)"
                  className="min-w-[210px]"
                  value={sectorFilter ? { level: "sector", sectorCode: sectorFilter } : { level: "all" }}
                  onChange={(sel) => {
                    const nextSec = sel.sectorCode ?? "";
                    setSectorFilter(nextSec);
                    void executePreview({ nextSector: nextSec });
                  }}
                />

                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#334155]">
                  <input
                    type="checkbox"
                    checked={excludePending}
                    onChange={(e) => {
                      setExcludePending(e.target.checked);
                      void executePreview({ nextExcludePending: e.target.checked });
                    }}
                    className="accent-[#2563EB]"
                  />
                  <span>Kecualikan Pending GICS</span>
                </label>
              </>
            )}

            {/* 2-Mode Completeness Gate Preset: Strict 60% vs Early Coverage 40% */}
            <div
              className="ieq-seg text-[11px]"
              title="Pilih ambang kelengkapan data minimum sebelum emiten masuk ranking"
            >
              <button
                type="button"
                onClick={() => {
                  setMinCompleteness(60);
                  void executePreview({ nextMinComp: 60 });
                }}
                className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                  minCompleteness === 60
                    ? "bg-white text-[#0B1221] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                Strict 60%
              </button>
              <button
                type="button"
                onClick={() => {
                  setMinCompleteness(40);
                  void executePreview({ nextMinComp: 40 });
                }}
                className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                  minCompleteness === 40
                    ? "bg-white text-[#B45309] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                Early 40%
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowWeights((prev) => !prev)}
              className={`ieq-press inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[11px] font-semibold ${
                showWeights
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E6ECF5] bg-white text-[#334155] hover:border-[#2563EB]/45"
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Atur Bobot 9 Pilar ({totalWeight.toFixed(0)}%)</span>
            </button>
          </div>
        </div>

        {/* Collapsible 9-Pillar Weight Studio */}
        {showWeights && (
          <div id="sp-step-weights" className="mt-4 scroll-mt-16 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[#0B1221]">
                Kustomisasi Bobot 9 Pilar (Harus Berjumlah 100%)
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`rounded px-2 py-0.5 font-mono font-semibold ${
                    Math.abs(totalWeight - 100) <= 0.05
                      ? "bg-[#059669]/15 text-[#1B6B56]"
                      : "bg-[#E11D48]/15 text-[#A83838]"
                  }`}
                >
                  Total: {totalWeight.toFixed(1)}%
                </span>
                <button
                  type="button"
                  onClick={handleResetWeights}
                  className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Default
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {activeTemplate.pillars.map((p) => (
                <div key={p.pillarCode} className="rounded border border-[#E6ECF5] bg-white p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#0B1221]">{formatPillarTitle(p.pillarCode)}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={weights[p.pillarCode] ?? p.weightPct}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [p.pillarCode]: Number(e.target.value) }))
                      }
                      className="w-14 rounded border border-[#CBD5E1] px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums"
                    />
                  </div>
                  <div className="mt-1 truncate font-mono text-[10px] text-[#64748B]" title={p.metrics.join(", ")}>
                    {p.metrics.join(" · ")}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-[11px] text-[#64748B]">
                <span>Min. Kelengkapan Data:</span>
                <input
                  type="number"
                  min={20}
                  max={100}
                  value={minCompleteness}
                  onChange={(e) => setMinCompleteness(Number(e.target.value))}
                  className="w-16 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-right font-mono tabular-nums text-[#0B1221]"
                />
                <span>%</span>
              </label>

              <button
                type="button"
                disabled={loading || Math.abs(totalWeight - 100) > 0.05}
                onClick={() => executePreview()}
                className="rounded bg-[#0B1221] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
              >
                {loading ? "Menghitung..." : "Terapkan Bobot & Hitung Ulang"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Banners & Feedback */}
      {errorMsg && (
        <div className="rounded-md border border-[#E11D48]/40 bg-[#E11D48]/5 px-4 py-3 text-[12px] text-[#A83838]">
          {errorMsg}
        </div>
      )}

      {saveFeedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-md border px-4 py-2.5 text-[12px] ${
            saveFeedback.type === "ok"
              ? "border-[#059669]/40 bg-[#059669]/10 text-[#1B6B56]"
              : saveFeedback.type === "auth"
                ? "border-[#2563EB]/40 bg-[#F0F6FC] text-[#0B1221]"
                : "border-[#E11D48]/40 bg-[#E11D48]/5 text-[#A83838]"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {saveFeedback.type === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {saveFeedback.msg}
          </span>
          {saveFeedback.type === "auth" && (
            <Link href="/auth/sign-in" className="rounded bg-[#0B1221] px-2.5 py-1 text-[11px] font-medium text-white">
              Sign In
            </Link>
          )}
        </div>
      )}

      {minCompleteness < 60 && (
        <div className="flex items-start gap-2 rounded-md border border-[#D97706]/50 bg-[#FFFBF0] px-4 py-2.5 text-[12px] text-[#7A540E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <span>
            <strong>Mode Early Coverage ({minCompleteness}% · Provisional):</strong> Ambang kelengkapan diturunkan sementara untuk tahap awal ingest data. Untuk keputusan final institusional, kembalikan ke <strong>Strict 60%</strong>.
          </span>
        </div>
      )}

      {preview.isSyntheticSimulation ? (
        <div className="flex items-start gap-2.5 rounded-md border border-[#2563EB]/40 bg-[#F0F6FC] px-4 py-3 text-[12px] text-[#0B1221]">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
          <div>
            <strong>Mode Simulasi Sintetis Aktif (Terisolasi):</strong> Menjalankan mesin scoring 9-pillar asli pada{" "}
            <strong>12 benchmark sintetis (<code className="font-mono">SIM*</code>)</strong> — BUKAN data emiten IDX sungguhan. Perhatikan bahwa{" "}
            <code>SIMX12</code> otomatis masuk tab <em>Ineligible</em> untuk membuktikan <strong>Cohort Isolation</strong>, dan{" "}
            <strong>P5–P95 Winsorization</strong> aktif karena cohort eligible <code>n = {r.eligibleCount} ≥ 10</code>. Klik baris mana pun untuk membuka <strong>Explainability Drawer</strong>.
          </div>
        </div>
      ) : (
        r.eligibleCount === 0 && (
          <div className="flex items-start gap-2.5 rounded-md border border-[#D97706]/40 bg-[#FFFBF0] px-4 py-3 text-[12px] text-[#7A540E]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            <div>
              <strong>Gerbang Kecukupan Data Aktif (Zero Fabrication):</strong> Saat ini{" "}
              <strong>0 / {r.cohortCount} emiten IDX live</strong> lolos ambang kelengkapan finansial{" "}
              <code>≥ {minCompleteness}%</code> + minimal 50% metrik pada pilar Valuation &amp; Profitability. Peringkat resmi akan muncul otomatis segera setelah laporan keuangan teraudit di-ingest. Ingin menguji mekanisme 9-pillar &amp; Explainability Drawer sekarang? Klik tombol{" "}
              <button
                type="button"
                onClick={() => {
                  setSimulationMode(true);
                  void executePreview({ nextSim: true });
                }}
                className="font-semibold text-[#0B1221] underline hover:text-[#2563EB]"
              >
                Uji Simulasi Sintetis (12 Benchmark)
              </button>
              .
            </div>
          </div>
        )
      )}

      {/* Cohort Summary KPI Strip */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-[#E6ECF5] bg-white px-4 py-3">
          <div className="text-[11px] uppercase text-[#64748B]">Cohort Terfilter</div>
          <div className="mt-0.5 text-[20px] font-semibold text-[#0B1221] tabular-nums">{r.cohortCount}</div>
          <div className="text-[11px] text-[#64748B]">{r.filteredOutCount} tersaring filter awal</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white px-4 py-3">
          <div className="text-[11px] uppercase text-[#64748B]">Eligible Ranked</div>
          <div className="mt-0.5 text-[20px] font-semibold text-[#059669] tabular-nums">{r.eligibleCount}</div>
          <div className="text-[11px] text-[#64748B]">Lolos gerbang ≥ {minCompleteness}%</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white px-4 py-3">
          <div className="text-[11px] uppercase text-[#64748B]">Ineligible (Isolated)</div>
          <div className="mt-0.5 text-[20px] font-semibold text-[#8F6412] tabular-nums">{r.ineligibleCount}</div>
          <div className="text-[11px] text-[#64748B]">Tidak mencemari persentil peer</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white px-4 py-3">
          <div className="text-[11px] uppercase text-[#64748B]">Winsorization (P5–P95)</div>
          <div className="mt-0.5 text-[16px] font-semibold text-[#0B1221]">
            {r.winsorizationActive ? "Aktif (n ≥ 10)" : "Exact Min-Max (n < 10)"}
          </div>
          <div className="text-[11px] text-[#64748B]">Formula {r.formulaVersion}</div>
        </div>
      </section>

      {/* Ranked & Ineligible Tables */}
      <section id="sp-step-results" className="scroll-mt-16 overflow-hidden rounded-xl border border-[#E6ECF5] bg-white">
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-4">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setActiveTableTab("eligible")}
              className={`border-b-2 px-3 py-2.5 text-[12px] font-semibold ${
                activeTableTab === "eligible"
                  ? "border-[#0B1221] text-[#0B1221]"
                  : "border-transparent text-[#64748B] hover:text-[#0B1221]"
              }`}
            >
              Peringkat Eligible ({r.eligibleCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTableTab("ineligible")}
              className={`border-b-2 px-3 py-2.5 text-[12px] font-semibold ${
                activeTableTab === "ineligible"
                  ? "border-[#0B1221] text-[#0B1221]"
                  : "border-transparent text-[#64748B] hover:text-[#0B1221]"
              }`}
            >
              Antrean Ineligible / Data Kurang ({r.ineligibleCount})
            </button>
          </div>
          <div className="flex items-center gap-2 py-1.5 text-[11px]">
            <button
              type="button"
              onClick={selectTopFour}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#1E293B] hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              Pilih Top 4
            </button>
            {selectedTickers.length >= 2 &&
              (preview.isSyntheticSimulation ? (
                <span
                  title="Simulasi sintetis menggunakan ticker SIM*; pindah ke Data Live IDX untuk membandingkan emiten BEI asli di /compare"
                  className="inline-flex items-center gap-1.5 rounded bg-[#1E293B] px-3 py-1 font-medium text-white"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>{selectedTickers.length} Simulasi Dipilih (Mode Demo)</span>
                </span>
              ) : (
                <Link
                  href={`/compare?tickers=${encodeURIComponent(selectedTickers.join(","))}`}
                  className="inline-flex items-center gap-1.5 rounded bg-[#2563EB] px-3 py-1 font-medium text-white transition-colors hover:bg-[#1E293B]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Bandingkan {selectedTickers.length} Saham Terpilih →</span>
                </Link>
              ))}
            {selectedTickers.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTickers([])}
                className="text-[#64748B] hover:text-[#E11D48]"
              >
                Clear ({selectedTickers.length})
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {activeTableTab === "eligible" ? (
            r.eligible.length === 0 ? (
              <div className="px-4 py-10 text-center text-[12px] text-[#64748B]">
                Belum ada emiten yang memenuhi ambang kelengkapan data ({minCompleteness}%). Cek tab{" "}
                <strong>Antrean Ineligible</strong> untuk rincian alasan tiap emiten.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-white text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    <th className="w-9 px-3 py-2.5 text-center">Pilih</th>
                    <th className="px-3 py-2.5 text-center">Rank</th>
                    <th className="px-3 py-2.5">Emiten</th>
                    <th className="px-3 py-2.5 text-right">Active Lens</th>
                    <th className="px-3 py-2.5 text-right">Overall</th>
                    <th className="px-3 py-2.5 text-right">Growth</th>
                    <th className="px-3 py-2.5 text-right">Value</th>
                    <th className="px-3 py-2.5 text-right">Quality</th>
                    <th className="px-3 py-2.5 text-right">Risk-Adj</th>
                    <th className="px-3 py-2.5 text-right">Coverage</th>
                    <th className="px-3 py-2.5 text-right">Explain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {r.eligible.map((row) => (
                    <tr
                      key={row.companyId}
                      onClick={() => setDrawerIssuer(row)}
                      className="cursor-pointer transition-colors hover:bg-[#F0F6FC]"
                    >
                      <td
                        className="px-3 py-2.5 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${row.primaryTicker} untuk perbandingan`}
                          checked={selectedTickers.includes(row.primaryTicker)}
                          onChange={() => toggleSelectTicker(row.primaryTicker)}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0B1221]"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0B1221] tabular-nums">
                        #{row.overallRank}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <CompanyLogo
                            ticker={row.primaryTicker}
                            name={row.officialName}
                            sectorCode={row.sectorCode}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-[#0B1221]">{row.primaryTicker}</div>
                            <div className="max-w-[200px] truncate text-[11px] text-[#64748B]">
                              {row.officialName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                            {row.activeLensScore?.toFixed(1) ?? "—"}
                          </span>
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#EFF3F9]">
                            <div
                              className={`h-full rounded-full ${
                                (row.activeLensScore ?? 0) >= 70
                                  ? "bg-[#059669]"
                                  : (row.activeLensScore ?? 0) >= 45
                                    ? "bg-[#2563EB]"
                                    : "bg-[#D97706]"
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, row.activeLensScore ?? 0))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.overallScore?.toFixed(1) ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.growthScore?.toFixed(1) ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.valueScore?.toFixed(1) ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.qualityScore?.toFixed(1) ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.riskAdjustedScore?.toFixed(1) ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-[#059669] tabular-nums">
                        {row.dataCoveragePct.toFixed(0)}%
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0B1221]">
                          <Info className="h-3 w-3 text-[#2563EB]" />
                          Audit
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-white text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  <th className="w-9 px-3 py-2.5 text-center">Pilih</th>
                  <th className="px-3 py-2.5">Emiten</th>
                  <th className="px-3 py-2.5">Sektor / Archetype</th>
                  <th className="px-3 py-2.5 text-right">Data Coverage</th>
                  <th className="px-3 py-2.5">Alasan Gating (Audit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {r.ineligible.slice(0, 30).map((row) => (
                  <tr key={row.companyId} className="hover:bg-[#F8FAFD]">
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${row.primaryTicker} untuk perbandingan`}
                        checked={selectedTickers.includes(row.primaryTicker)}
                        onChange={() => toggleSelectTicker(row.primaryTicker)}
                        className="h-3.5 w-3.5 cursor-pointer accent-[#0B1221]"
                      />
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <CompanyLogo ticker={row.primaryTicker} sectorCode={row.sectorCode} size="xs" />
                        <span className="font-mono font-bold text-[#0B1221]">{row.primaryTicker}</span>
                        <span className="max-w-[180px] truncate text-[#64748B]">{row.officialName}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#64748B]">
                      {row.sectorName ?? "Pending"} · <span className="font-mono">{row.accountingArchetype}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#8F6412]">
                      {row.dataCoveragePct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#64748B]">{row.eligibilityReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
      </div>

      {/* v2 Terminal Mode Sticky Right Criteria Summary Panel (Reference Image 2 & 6) */}
      {isTerminal && (
        <aside className="ieq-terminal-card space-y-4 p-4 xl:sticky xl:top-18">
          <div>
            <h2 className="font-display text-[15px] font-bold text-[#111827]">Summary</h2>
            <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
              Ringkasan kriteria screening aktif
            </p>
          </div>

          <dl className="divide-y divide-[#F3F4F6] text-[12px]">
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Template</dt>
              <dd className="truncate max-w-[160px] font-semibold text-[#111827]">
                {activeTemplate?.name ?? templateCode}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Lensa</dt>
              <dd className="ieq-mono-pill">{activeLensObj.label}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Sektor</dt>
              <dd className="font-medium text-[#111827]">{sectorFilter || "Semua 11 Sektor"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Gerbang Data</dt>
              <dd className="font-mono font-semibold text-[#111827]">≥ {minCompleteness}%</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Winsorization</dt>
              <dd className="font-mono text-[11px] text-[#374151]">
                {r.winsorizationActive ? "P5–P95 (n≥10)" : "Exact Min-Max"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="text-[#6B7280]">Eligible / Cohort</dt>
              <dd className="font-mono font-bold text-[#059669] tabular-nums">
                {r.eligibleCount} / {r.cohortCount}
              </dd>
            </div>
          </dl>

          <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/60 px-3 py-2.5 text-[11px] text-[#065F46]">
            {simulationMode
              ? "Mode Simulasi 12 Benchmark aktif untuk menguji bobot & ranking."
              : "Data live D1 IDX aktif. Hanya emiten lolos gerbang data yang masuk ranking."}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowWeights((prev) => !prev)}
              className="ieq-press w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-[12px] font-semibold text-[#111827] hover:bg-[#F9FAFB]"
            >
              {showWeights ? "Sembunyikan Bobot" : "Atur Bobot 9 Pilar"}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="ieq-press w-full rounded-[8px] bg-[#2563EB] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Export CSV Hasil
            </button>
          </div>
        </aside>
      )}
      </div>

      {/* Explainability Side Drawer */}
      {drawerIssuer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Explainability Audit ${drawerIssuer.primaryTicker}`}
          onClick={() => setDrawerIssuer(null)}
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/45 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto overscroll-contain bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#E6ECF5] bg-white px-5 py-4">
              <div className="flex items-center gap-3">
                <CompanyLogo
                  ticker={drawerIssuer.primaryTicker}
                  name={drawerIssuer.officialName}
                  sectorCode={drawerIssuer.sectorCode}
                  size="md"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[15px] font-bold text-[#0B1221]">
                      {drawerIssuer.primaryTicker}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#0B1221] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Award className="h-3 w-3" /> Rank #{drawerIssuer.overallRank}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#64748B]">{drawerIssuer.officialName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerIssuer(null)}
                aria-label="Tutup drawer"
                className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* Top Score Cards */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] uppercase text-[#64748B]">Active Lens</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#2563EB] tabular-nums">
                    {drawerIssuer.activeLensScore?.toFixed(1) ?? "—"}
                  </div>
                </div>
                <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] uppercase text-[#64748B]">Overall 9-Pillar</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#0B1221] tabular-nums">
                    {drawerIssuer.overallScore?.toFixed(1) ?? "—"}
                  </div>
                </div>
                <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] uppercase text-[#64748B]">Cohort / Coverage</div>
                  <div className="mt-0.5 text-[15px] font-bold text-[#059669] tabular-nums">
                    n={drawerIssuer.cohortSize} · {drawerIssuer.dataCoveragePct.toFixed(0)}%
                  </div>
                </div>
              </div>

              {/* 9-Pillar Radar Chart */}
              <PillarRadarChart
                ticker={drawerIssuer.primaryTicker}
                pillarScores={drawerIssuer.pillarScores}
              />

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded border border-[#059669]/30 bg-[#059669]/5 p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#1B6B56]">Kekuatan Utama</div>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-[#0B1221]">
                    {drawerIssuer.strengths.length > 0 ? (
                      drawerIssuer.strengths.map((s) => <li key={s}>• {s}</li>)
                    ) : (
                      <li className="text-[#64748B]">Tidak ada pilar ≥ 60</li>
                    )}
                  </ul>
                </div>
                <div className="rounded border border-[#E11D48]/30 bg-[#E11D48]/5 p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#A83838]">Area Lemah / Risiko</div>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-[#0B1221]">
                    {drawerIssuer.weaknesses.length > 0 ? (
                      drawerIssuer.weaknesses.map((w) => <li key={w}>• {w}</li>)
                    ) : (
                      <li className="text-[#64748B]">Tidak ada pilar ≤ 45</li>
                    )}
                  </ul>
                </div>
              </div>

              {/* 9-Pillar Breakdown Bars */}
              <div>
                <h3 className="font-display text-[13.5px] font-bold text-[#0B1221]">
                  Rincian Skor 9 Pilar (Normalization: {drawerIssuer.normalizationScope})
                </h3>
                <div className="mt-2.5 space-y-2.5">
                  {Object.entries(drawerIssuer.pillarScores).map(([pcode, ps]) => {
                    const barColor =
                      (ps.score ?? 0) >= 70
                        ? "bg-[#059669]"
                        : (ps.score ?? 0) >= 45
                          ? "bg-[#2563EB]"
                          : "bg-[#E11D48]";
                    return (
                      <div key={pcode} className="space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#0B1221]">
                            {formatPillarTitle(pcode)}{" "}
                            <span className="font-normal text-[#64748B]">(bobot {ps.weightPct}%)</span>
                          </span>
                          <span className="font-mono font-bold text-[#0B1221] tabular-nums">
                            {ps.score !== null ? `${ps.score.toFixed(1)} / 100` : "—"}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF3F9]">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.max(0, Math.min(100, ps.score ?? 0))}%` }}
                          />
                        </div>
                        {ps.reweightedNote && (
                          <div className="text-[10px] text-[#B45309]">{ps.reweightedNote}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Metric-Level Contribution Audit Table */}
              <div>
                <h3 className="text-[13px] font-semibold text-[#0B1221]">
                  Ledger Kontribusi Metrik (Raw vs Peer Median)
                </h3>
                <div className="mt-2 overflow-x-auto rounded border border-[#E6ECF5]">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                        <th className="px-2.5 py-2">Metrik</th>
                        <th className="px-2.5 py-2 text-right">Raw</th>
                        <th className="px-2.5 py-2 text-right">Peer Med.</th>
                        <th className="px-2.5 py-2 text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {drawerIssuer.metricContributions.map((mc) => (
                        <tr key={`${mc.pillarCode}_${mc.metricCode}`}>
                          <td className="px-2.5 py-1.5 font-mono text-[#0B1221]">
                            {mc.metricCode}{" "}
                            <span className="text-[9px] text-[#64748B]">
                              ({mc.direction === "lower_better" ? "↓" : "↑"})
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                            {formatMetricRaw(mc.metricCode, mc.rawValue)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-[#64748B] tabular-nums">
                            {formatMetricRaw(mc.metricCode, mc.peerMedian)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-[#0B1221] tabular-nums">
                            {mc.normalizedScore !== null ? mc.normalizedScore.toFixed(1) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {!preview.isSyntheticSimulation && (
                <div className="flex gap-2 border-t border-[#E6ECF5] pt-3">
                  <Link
                    href={`/companies/${drawerIssuer.primaryTicker}`}
                    className="flex-1 rounded bg-[#0B1221] px-3 py-2 text-center text-[12px] font-medium text-white hover:bg-[#1E293B]"
                  >
                    Buka Workstation {drawerIssuer.primaryTicker}
                  </Link>
                  <Link
                    href={`/compare?ticker=${drawerIssuer.primaryTicker}`}
                    className="rounded border border-[#CBD5E1] px-3 py-2 text-[12px] font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
                  >
                    Compare Peer
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
