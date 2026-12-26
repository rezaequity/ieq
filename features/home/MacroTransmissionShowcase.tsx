"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  Check,
  GitBranch,
  Layers,
  LayoutGrid,
  Save,
  SlidersHorizontal,
  Table2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  buildCausalChainsFromEdges,
  MACRO_LAYOUT_OPTIONS,
  type CausalChainNode,
  type HomepageMacroLayout,
  type MacroTransmissionEdge,
} from "@/lib/macro-layout";
import { CitationBadge } from "@/components/ui/UiKit";
import type {
  HomepageMacroDriverDto,
  HomepageSectorDriverDto,
} from "@/services/driver-service";

interface MacroTransmissionShowcaseProps {
  drivers: HomepageMacroDriverDto[];
  transmissions: MacroTransmissionEdge[];
  sectorDrivers: HomepageSectorDriverDto[];
  initialLayout: HomepageMacroLayout;
  isAdmin: boolean;
}

function directionMeta(dir: string): {
  label: string;
  symbol: string;
  badgeClass: string;
  borderClass: string;
  lineClass: string;
} {
  const d = (dir || "").toLowerCase();
  if (d === "positive") {
    return {
      label: "Positif",
      symbol: "▲",
      badgeClass: "border-[#A7F3D0] bg-[#ECFDF5] text-[#166534]",
      borderClass: "border-l-[#059669]",
      lineClass: "text-[#059669]",
    };
  }
  if (d === "negative") {
    return {
      label: "Negatif",
      symbol: "▼",
      badgeClass: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
      borderClass: "border-l-[#E11D48]",
      lineClass: "text-[#E11D48]",
    };
  }
  return {
    label: "Campuran",
    symbol: "±",
    badgeClass: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
    borderClass: "border-l-[#D97706]",
    lineClass: "text-[#B45309]",
  };
}

function formatLag(lag: number | null | undefined): string {
  if (lag === null || lag === undefined) return "Belum ditentukan";
  if (lag === 0) return "0Q (Langsung)";
  return `${lag}Q lag`;
}

function formatDriverValue(val: number | null, unit: string): string {
  if (val === null || val === undefined) return "Belum tersedia";
  return `${val.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
}

function formatDriverDelta(latest: number | null, previous: number | null): {
  text: string;
  tone: "pos" | "neg" | "neutral";
} {
  if (latest === null || previous === null) {
    return { text: "Belum tersedia", tone: "neutral" };
  }
  const diff = latest - previous;
  const pct = previous !== 0 ? (diff / Math.abs(previous)) * 100 : null;
  const sign = diff > 0 ? "+" : "";
  const pctStr = pct !== null ? ` (${sign}${pct.toFixed(1)}%)` : "";
  return {
    text: `${sign}${diff.toFixed(2)}${pctStr}`,
    tone: diff > 0 ? "pos" : diff < 0 ? "neg" : "neutral",
  };
}

function layerLabel(layer: number): string {
  switch (layer) {
    case 1:
      return "L1 Makro";
    case 2:
      return "L2 Sektor";
    case 3:
      return "L3 Industri";
    case 4:
      return "L4 Operasional";
    case 5:
      return "L5 Finansial";
    default:
      return `L${layer}`;
  }
}

export function MacroTransmissionShowcase({
  drivers,
  transmissions,
  sectorDrivers,
  initialLayout,
  isAdmin,
}: MacroTransmissionShowcaseProps) {
  const [activeLayout, setActiveLayout] = useState<HomepageMacroLayout>(initialLayout);
  const [savedLayout, setSavedLayout] = useState<HomepageMacroLayout>(initialLayout);
  const [showPreviewBar, setShowPreviewBar] = useState<boolean>(false);
  const [sectorFilter, setSectorFilter] = useState<string>("all");
  const [directionFilter, setDirectionFilter] = useState<"all" | "positive" | "negative">("all");
  const [showAllRows, setShowAllRows] = useState(false);
  const [showAllSectors, setShowAllSectors] = useState(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>("");
  const [selectedFlowNode, setSelectedFlowNode] = useState<{
    chainId: string;
    node: CausalChainNode;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const driverByCode = useMemo(() => {
    const m = new Map<string, HomepageMacroDriverDto>();
    for (const d of drivers) m.set(d.driverCode, d);
    return m;
  }, [drivers]);

  // Distinct sectors represented in transmissions (real D1 only)
  const sectorFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of transmissions) {
      if (t.sectorCode && t.sectorName) map.set(t.sectorCode, t.sectorName);
    }
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [transmissions]);

  // Filtered transmissions (sector + optional KPI direction filter)
  const filteredTransmissions = useMemo(() => {
    return transmissions.filter((t) => {
      if (sectorFilter !== "all" && t.sectorCode !== sectorFilter) return false;
      if (directionFilter !== "all" && t.direction !== directionFilter) return false;
      return true;
    });
  }, [transmissions, sectorFilter, directionFilter]);

  // Prioritized transmissions: L1 macro drivers first, ensuring diverse sectors AND both positive & negative impacts appear in top rows
  const prioritizedTransmissions = useMemo(() => {
    const baseSorted = [...filteredTransmissions].sort((a, b) => {
      if (a.sourceLayer !== b.sourceLayer) return a.sourceLayer - b.sourceLayer;
      return a.id.localeCompare(b.id);
    });
    if (sectorFilter !== "all" || directionFilter !== "all") return baseSorted;

    // Pick diverse lead rows: first one per sector among Layer 1 drivers (guaranteeing CPO negative & BI-Rate & Coal & Nickel appear upfront)
    const featured: MacroTransmissionEdge[] = [];
    const usedIds = new Set<string>();
    const preferredOrder = [
      "tr_bank_1",
      "tr_coal_1",
      "tr_stap_1",
      "tr_met_1",
      "tr_prop_1",
      "tr_coal_5",
      "tr_bank_2",
    ];
    for (const pid of preferredOrder) {
      const hit = baseSorted.find((t) => t.id === pid);
      if (hit) {
        featured.push(hit);
        usedIds.add(hit.id);
      }
    }
    for (const t of baseSorted) {
      if (!usedIds.has(t.id)) featured.push(t);
    }
    return featured;
  }, [filteredTransmissions, sectorFilter, directionFilter]);

  // Build real multi-hop 5-Layer causal chains from D1 edges
  const causalChains = useMemo(
    () => buildCausalChainsFromEdges(filteredTransmissions),
    [filteredTransmissions]
  );

  // Selected edge for Opsi E side detail panel
  const selectedEdge = useMemo(() => {
    return (
      prioritizedTransmissions.find((t) => t.id === selectedEdgeId) ??
      prioritizedTransmissions[0] ??
      null
    );
  }, [prioritizedTransmissions, selectedEdgeId]);

  const selectedChainForEdge = useMemo(() => {
    if (!selectedEdge) return null;
    const allChains = buildCausalChainsFromEdges(transmissions);
    return (
      allChains.find(
        (ch) =>
          ch.id === selectedEdge.id ||
          ch.mechanisms.some((m) => m.edgeId === selectedEdge.id) ||
          ch.nodes.some((n) => n.code === selectedEdge.sourceDriverCode)
      ) ?? null
    );
  }, [selectedEdge, transmissions]);

  // Real D1 summary metrics for Opsi E
  const summaryStats = useMemo(() => {
    const sectorSet = new Set<string>();
    for (const sd of sectorDrivers) sectorSet.add(sd.sectorCode);
    const positiveCount = transmissions.filter((t) => t.direction === "positive").length;
    const negativeCount = transmissions.filter((t) => t.direction === "negative").length;
    const mixedCount = transmissions.filter(
      (t) => t.direction !== "positive" && t.direction !== "negative"
    ).length;
    return {
      totalDrivers: drivers.length,
      totalTransmissions: transmissions.length,
      impactedSectors: sectorSet.size,
      positiveCount,
      negativeCount,
      mixedCount,
    };
  }, [drivers, transmissions, sectorDrivers]);

  // Cards data for Opsi B (primary Layer 1-2 drivers paired with actual transmission/sector links)
  const macroDriverCards = useMemo(() => {
    const primaryDrivers = drivers.filter((d) => d.layer <= 2);
    return primaryDrivers
      .map((d) => {
        const edge = transmissions.find(
          (t) =>
            t.sourceDriverCode === d.driverCode &&
            (sectorFilter === "all" || t.sectorCode === sectorFilter)
        );
        const secLinks = sectorDrivers.filter(
          (sd) =>
            sd.driverCode === d.driverCode &&
            (sectorFilter === "all" || sd.sectorCode === sectorFilter)
        );
        if (sectorFilter !== "all" && !edge && secLinks.length === 0) return null;
        const primarySec = secLinks[0];
        return {
          driver: d,
          direction: edge?.direction ?? primarySec?.impactDirection ?? "mixed",
          lagQuarters: edge?.typicalLagQuarters ?? primarySec?.typicalLagQuarters ?? null,
          sectorCode: edge?.sectorCode ?? primarySec?.sectorCode ?? null,
          sectorName: edge?.sectorName ?? primarySec?.sectorName ?? "Lintas Sektor",
          targetLabel:
            edge?.targetDriverName ??
            edge?.targetMetricName ??
            primarySec?.analyticalNote ??
            d.description ??
            "—",
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [drivers, transmissions, sectorDrivers, sectorFilter]);

  // Sector Impact grouping for Opsi D
  const sectorImpactCards = useMemo(() => {
    const PRIORITY_SECTORS = ["40", "10", "15", "30", "60", "25", "50", "20", "35", "45", "55"];
    const bySec = new Map<
      string,
      { sectorCode: string; sectorName: string; drivers: HomepageSectorDriverDto[] }
    >();
    for (const sd of sectorDrivers) {
      const group = bySec.get(sd.sectorCode) ?? {
        sectorCode: sd.sectorCode,
        sectorName: sd.sectorName,
        drivers: [],
      };
      group.drivers.push(sd);
      bySec.set(sd.sectorCode, group);
    }
    return Array.from(bySec.values()).sort((a, b) => {
      const ia = PRIORITY_SECTORS.indexOf(a.sectorCode);
      const ib = PRIORITY_SECTORS.indexOf(b.sectorCode);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [sectorDrivers]);

  async function handleSaveDefaultLayout() {
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homepageMacroLayout: activeLayout }),
      });
      if (res.ok) {
        setSavedLayout(activeLayout);
        setSaveMsg(`Opsi ${activeLayout} disimpan sebagai tampilan default homepage.`);
      } else {
        const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setSaveMsg(err?.error?.message ?? "Gagal menyimpan pengaturan (perlu role admin).");
      }
    } finally {
      setSaving(false);
    }
  }

  const activeMeta =
    MACRO_LAYOUT_OPTIONS.find((o) => o.id === activeLayout) ?? MACRO_LAYOUT_OPTIONS[0];

  const renderSectorPills = () => (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => {
          setSectorFilter("all");
          setShowAllRows(false);
        }}
        className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
          sectorFilter === "all"
            ? "bg-[#0B1221] text-white"
            : "border border-[#E6ECF5] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#0B1221]"
        }`}
      >
        Semua Sektor ({transmissions.length})
      </button>
      {sectorFilterOptions.map((s) => (
        <button
          key={s.code}
          type="button"
          onClick={() => {
            setSectorFilter(s.code);
            setShowAllRows(false);
          }}
          className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
            sectorFilter === s.code
              ? "bg-[#0B1221] text-white"
              : "border border-[#E6ECF5] bg-white text-[#475569] hover:border-[#2563EB] hover:text-[#0B1221]"
          }`}
        >
          {s.name}
        </button>
      ))}
    </div>
  );

  return (
    <section className="ieq-card overflow-hidden">
      {/* Unified Header + Design Preview Mode Bar (A–F) */}
      <div className="border-b border-[#E6ECF5] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[16px] font-extrabold tracking-[-0.02em] text-[#0B1221]">
                Driver Makro Utama &amp; Matriks Transmisi
              </h2>
              <CitationBadge
                source="D1 Live · WB / ECB / BI"
                asOf={
                  drivers.reduce<string | null>(
                    (acc, d) => (d.latestDate && (!acc || d.latestDate > acc) ? d.latestDate : acc),
                    null
                  )
                }
                status="verified"
              />
            </div>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Hubungan terstruktur dari variabel makroekonomi &amp; komoditas hingga KPI operasional dan finansial emiten IDX — berbasis data aktual database tanpa estimasi palsu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreviewBar((prev) => !prev)}
              className={`ieq-press inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                showPreviewBar
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E6ECF5] bg-white text-[#334155] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Preview Desain ({activeLayout})</span>
            </button>

            <Link
              href="/drivers"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              <span>
                {activeLayout === "C"
                  ? "Explore Transmission"
                  : activeLayout === "F"
                    ? "Lihat Analisis Lengkap"
                    : "Lihat Semua Drivers"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Collapsible Interactive Preview Switcher (Opsi A – Opsi F) */}
        {showPreviewBar && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E293B]">
                  <span>Pilih Tampilan:</span>
                </span>
                {(["A", "B", "C", "D", "E", "F"] as const).map((id) => {
                  const opt = MACRO_LAYOUT_OPTIONS.find((o) => o.id === id)!;
                  const isSelected = activeLayout === id;
                  const isSaved = savedLayout === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveLayout(id);
                        setSaveMsg(null);
                      }}
                      title={opt.subtitle}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isSelected
                          ? "bg-[#2563EB] text-white shadow-xs"
                          : "border border-[#CBD5E1] bg-white text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      }`}
                    >
                      <span>{opt.shortLabel}</span>
                      {isSaved && (
                        <span
                          className={`ml-0.5 rounded px-1 text-[9px] font-semibold uppercase ${
                            isSelected ? "bg-white/20 text-white" : "bg-[#ECFDF5] text-[#166534]"
                          }`}
                        >
                          Default
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                {isAdmin && activeLayout !== savedLayout ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDefaultLayout}
                    className="inline-flex items-center gap-1 rounded bg-[#059669] px-2.5 py-1 font-semibold text-white transition-colors hover:bg-[#1B6B56] disabled:opacity-60"
                  >
                    <Save className="h-3 w-3" />
                    <span>{saving ? "Menyimpan..." : `Simpan Opsi ${activeLayout} sebagai Default`}</span>
                  </button>
                ) : (
                  <Link
                    href="/admin"
                    className="text-[#64748B] hover:text-[#2563EB] hover:underline"
                  >
                    Default tersimpan: <strong className="text-[#0B1221]">Opsi {savedLayout}</strong> · Pengaturan Admin
                  </Link>
                )}
              </div>
            </div>

            <div className="text-[11px] text-[#64748B]">
              <strong className="text-[#0B1221]">{activeMeta.title}</strong> — {activeMeta.subtitle}
            </div>
          </div>
        )}

        {saveMsg && (
          <div className="flex items-center gap-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-medium text-[#166534]">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{saveMsg}</span>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* OPSI A — COMPACT TRANSMISSION TABLE                                   */}
      {/* ===================================================================== */}
      {activeLayout === "A" && (
        <div className="p-4 sm:p-5 space-y-4">
          {renderSectorPills()}

          <div className="overflow-x-auto rounded-md border border-[#E6ECF5]">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  <th className="px-4 py-3">Driver Makro</th>
                  <th className="px-3 py-3">Arah</th>
                  <th className="px-3 py-3">Lag</th>
                  <th className="px-3 py-3">Target Transmisi</th>
                  <th className="px-3 py-3">Sektor</th>
                  <th className="px-4 py-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {(showAllRows
                  ? prioritizedTransmissions
                  : prioritizedTransmissions.slice(0, 5)
                ).map((t) => {
                  const dm = directionMeta(t.direction);
                  return (
                    <tr key={t.id} className="transition-colors hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#0B1221] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                            L{t.sourceLayer}
                          </span>
                          <Link
                            href={`/drivers/${t.sourceDriverCode}`}
                            className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                          >
                            {t.sourceDriverName}
                          </Link>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${dm.badgeClass}`}
                        >
                          <span>{dm.symbol}</span>
                          <span>{dm.label}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#475569] tabular-nums whitespace-nowrap">
                        {formatLag(t.typicalLagQuarters)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-[#0B1221]">
                          {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode ?? "—"}
                        </div>
                        <div className="mt-0.5 max-w-md truncate text-[11px] text-[#64748B]">
                          {t.mechanismDescription}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {t.sectorCode && t.sectorName ? (
                          <Link
                            href={`/sectors/${t.sectorCode}`}
                            className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 text-[11px] font-medium text-[#1E293B] hover:border-[#2563EB] hover:text-[#2563EB]"
                          >
                            {t.sectorName}
                          </Link>
                        ) : (
                          <span className="text-[#64748B]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/drivers/${t.sourceDriverCode}`}
                          className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
                        >
                          <span>Detail</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[11px] text-[#64748B] tabular-nums">
              Menampilkan{" "}
              {Math.min(
                showAllRows ? prioritizedTransmissions.length : 5,
                prioritizedTransmissions.length
              )}{" "}
              dari {prioritizedTransmissions.length} jalur transmisi aktual.
            </span>
            {prioritizedTransmissions.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                {showAllRows
                  ? "Ringkas (5 utama)"
                  : `Tampilkan semua ${prioritizedTransmissions.length} jalur`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPSI B — MACRO DRIVER CARDS                                           */}
      {/* ===================================================================== */}
      {activeLayout === "B" && (
        <div className="p-4 sm:p-5 space-y-4">
          {renderSectorPills()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(showAllRows ? macroDriverCards : macroDriverCards.slice(0, 8)).map((item) => {
              const dm = directionMeta(item.direction);
              const delta = formatDriverDelta(item.driver.latestValue, item.driver.previousValue);
              return (
                <div
                  key={item.driver.driverCode}
                  className={`flex flex-col justify-between rounded-md border border-[#E6ECF5] border-l-4 ${dm.borderClass} bg-white p-3.5 transition-shadow hover:shadow-sm`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#0B1221] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {layerLabel(item.driver.layer)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}
                      >
                        {dm.symbol} {dm.label}
                      </span>
                    </div>

                    <h3 className="mt-2 text-[13px] font-semibold leading-snug text-[#0B1221]">
                      {item.driver.driverName}
                    </h3>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 rounded bg-[#F8FAFD] p-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-[#64748B]">Nilai Terbaru</div>
                        <div className="mt-0.5 font-mono font-semibold text-[#0B1221] tabular-nums">
                          {formatDriverValue(item.driver.latestValue, item.driver.unit)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#64748B]">Perubahan</div>
                        <div
                          className={`mt-0.5 font-mono font-semibold tabular-nums ${
                            delta.tone === "pos"
                              ? "text-[#166534]"
                              : delta.tone === "neg"
                                ? "text-[#B91C1C]"
                                : "text-[#64748B]"
                          }`}
                        >
                          {delta.text}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span className="font-mono text-[#475569] tabular-nums">
                        Lag: <strong className="text-[#0B1221]">{formatLag(item.lagQuarters)}</strong>
                      </span>
                      {item.sectorCode ? (
                        <Link
                          href={`/sectors/${item.sectorCode}`}
                          className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 text-[10px] font-medium text-[#1E293B] hover:border-[#2563EB]"
                        >
                          {item.sectorName}
                        </Link>
                      ) : (
                        <span className="text-[10px] text-[#64748B]">{item.sectorName}</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-[#F1F5F9] pt-2.5">
                    <Link
                      href={`/drivers/${item.driver.driverCode}`}
                      className="inline-flex w-full items-center justify-between text-[11px] font-semibold text-[#2563EB] hover:text-[#0B1221]"
                    >
                      <span>Detail &amp; Observasi</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {macroDriverCards.length > 8 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                {showAllRows
                  ? "Ringkas (8 kartu)"
                  : `Tampilkan semua ${macroDriverCards.length} kartu driver makro`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPSI C — INTERACTIVE TRANSMISSION FLOW                                */}
      {/* ===================================================================== */}
      {activeLayout === "C" && (
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderSectorPills()}
            <span className="text-[11px] text-[#64748B]">
              Klik node manapun untuk membaca penjelasan transmisi.
            </span>
          </div>

          <div className="space-y-3">
            {(showAllRows ? causalChains : causalChains.slice(0, 4)).map((chain) => {
              const dm = directionMeta(chain.primaryDirection);
              const activeNodeHere =
                selectedFlowNode && selectedFlowNode.chainId === chain.id
                  ? selectedFlowNode.node
                  : null;
              return (
                <div
                  key={chain.id}
                  className={`rounded-md border border-[#E6ECF5] border-l-4 ${dm.borderClass} bg-[#FCFDFE] p-3.5`}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#0B1221]">{chain.sectorName}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}
                      >
                        {dm.symbol} {dm.label}
                      </span>
                      <span className="font-mono text-[#64748B] tabular-nums">
                        Total lag: {formatLag(chain.totalLagQuarters)}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase text-[#64748B]">
                      Confidence: {chain.confidenceLevel}
                    </span>
                  </div>

                  {/* Interactive Horizontal Node Graph */}
                  <div className="flex flex-wrap items-center gap-2">
                    {chain.nodes.map((node, idx) => {
                      const isNodeSelected = activeNodeHere?.id === node.id;
                      const edgeDir = node.direction ? directionMeta(node.direction) : null;
                      return (
                        <div key={node.id} className="flex items-center gap-2">
                          {idx > 0 && (
                            <div className="flex flex-col items-center">
                              {edgeDir && (
                                <span
                                  className={`text-[9px] font-mono font-semibold ${edgeDir.lineClass}`}
                                >
                                  {edgeDir.symbol}
                                  {node.lagQuarters !== null && node.lagQuarters !== undefined
                                    ? ` ${node.lagQuarters}Q`
                                    : ""}
                                </span>
                              )}
                              <ArrowRight
                                className={`h-4 w-4 ${edgeDir ? edgeDir.lineClass : "text-[#94A3B8]"}`}
                              />
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedFlowNode(
                                isNodeSelected ? null : { chainId: chain.id, node }
                              )
                            }
                            className={`rounded-md border px-3 py-1.5 text-left transition-colors ${
                              isNodeSelected
                                ? "border-[#0B1221] bg-[#0B1221] text-white ring-2 ring-[#2563EB]/30"
                                : node.kind === "sector"
                                  ? "border-[#CBD5E1] bg-[#F6F8FC] text-[#0B1221] hover:border-[#2563EB]"
                                  : node.kind === "metric"
                                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#166534] hover:border-[#059669]"
                                    : "border-[#CBD5E1] bg-white text-[#0B1221] hover:border-[#2563EB]"
                            }`}
                          >
                            <div
                              className={`font-mono text-[9px] font-semibold uppercase ${
                                isNodeSelected ? "text-slate-200" : "text-[#64748B]"
                              }`}
                            >
                              {node.layerTag}
                            </div>
                            <div className="text-[12px] font-semibold leading-tight">
                              {node.label}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Clickable Node Explanation Panel */}
                  {activeNodeHere && (
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded border border-[#2563EB]/30 bg-[#F0F6FC] p-3 text-[12px]">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="font-semibold text-[#0B1221]">
                          {activeNodeHere.layerTag} · {activeNodeHere.label}
                        </div>
                        <p className="text-[#1E293B]">{activeNodeHere.description}</p>
                      </div>
                      <Link
                        href={activeNodeHere.href}
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-[#0B1221] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1E293B]"
                      >
                        <span>Buka Halaman</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {causalChains.length > 4 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                {showAllRows
                  ? "Ringkas (4 alur)"
                  : `Tampilkan semua ${causalChains.length} alur transmisi`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPSI D — SECTOR IMPACT DASHBOARD                                      */}
      {/* ===================================================================== */}
      {activeLayout === "D" && (
        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {(showAllSectors ? sectorImpactCards : sectorImpactCards.slice(0, 6)).map((sec) => (
              <div
                key={sec.sectorCode}
                className="flex flex-col justify-between rounded-xl border border-[#E6ECF5] bg-white p-4 transition-colors hover:border-[#2563EB]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                    <Link
                      href={`/sectors/${sec.sectorCode}`}
                      className="flex items-center gap-2 font-semibold text-[#0B1221] hover:text-[#2563EB]"
                    >
                      <Building2 className="h-4 w-4 text-[#2563EB]" />
                      <span className="text-[14px]">{sec.sectorName}</span>
                    </Link>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {sec.drivers.length} drivers
                    </span>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {sec.drivers.slice(0, 4).map((sd) => {
                      const dm = directionMeta(sd.impactDirection);
                      return (
                        <Link
                          key={sd.id}
                          href={`/drivers/${sd.driverCode}`}
                          className="block rounded border border-[#F1F5F9] bg-[#F8FAFD] p-2.5 transition-colors hover:border-[#2563EB] hover:bg-white"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[12px] font-semibold text-[#0B1221]">
                              {sd.driverName}
                            </span>
                            <span
                              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}
                            >
                              {dm.symbol} {dm.label}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[10px] text-[#64748B]">
                            <span>{layerLabel(sd.driverLayer)}</span>
                            <span className="font-mono tabular-nums">
                              {sd.typicalLagQuarters !== null
                                ? formatLag(sd.typicalLagQuarters)
                                : "Lag: —"}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 border-t border-[#F1F5F9] pt-2.5">
                  <Link
                    href={`/sectors/${sec.sectorCode}`}
                    className="inline-flex w-full items-center justify-between text-[11px] font-semibold text-[#2563EB] hover:text-[#0B1221]"
                  >
                    <span>Lihat Driver &amp; Transmisi {sec.sectorName}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {sectorImpactCards.length > 6 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllSectors((prev) => !prev)}
                className="text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                {showAllSectors
                  ? "Ringkas (6 sektor utama)"
                  : `Tampilkan semua ${sectorImpactCards.length} sektor GICS`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPSI E — HYBRID RESEARCH DASHBOARD (DEFAULT RECOMMENDED)              */}
      {/* ===================================================================== */}
      {activeLayout === "E" && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Top: 4 Real Interactive Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setDirectionFilter("all");
                setSectorFilter("all");
              }}
              className={`rounded-md border p-3.5 text-left transition-colors ${
                directionFilter === "all" && sectorFilter === "all"
                  ? "border-[#2563EB] bg-[#F8FAFD] ring-1 ring-[#2563EB]/25"
                  : "border-[#E6ECF5] bg-[#F8FAFD] hover:border-[#2563EB]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
                <span>Total Driver Aktif</span>
                <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
              </div>
              <div className="mt-1 text-[22px] font-bold text-[#0B1221] tabular-nums">
                {summaryStats.totalDrivers}
              </div>
              <div className="text-[11px] text-[#64748B] tabular-nums">
                {summaryStats.totalTransmissions} jalur transmisi · klik reset
              </div>
            </button>

            <Link
              href="/sectors"
              className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3.5 transition-colors hover:border-[#2563EB]"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B]">
                <span>Sektor Terdampak</span>
                <LayoutGrid className="h-3.5 w-3.5 text-[#1E293B]" />
              </div>
              <div className="mt-1 text-[22px] font-bold text-[#0B1221] tabular-nums">
                {summaryStats.impactedSectors}
              </div>
              <div className="text-[11px] text-[#64748B]">
                Terhubung ke taksonomi 11 Sektor GICS
              </div>
            </Link>

            <button
              type="button"
              onClick={() =>
                setDirectionFilter((prev) => (prev === "positive" ? "all" : "positive"))
              }
              className={`rounded-md border p-3.5 text-left transition-colors ${
                directionFilter === "positive"
                  ? "border-[#059669] bg-[#ECFDF5] ring-2 ring-[#059669]/25"
                  : "border-[#A7F3D0] bg-[#ECFDF5]/60 hover:border-[#059669]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#166534]">
                <span>Dampak Positif</span>
                <TrendingUp className="h-3.5 w-3.5 text-[#059669]" />
              </div>
              <div className="mt-1 text-[22px] font-bold text-[#166534] tabular-nums">
                {summaryStats.positiveCount}
              </div>
              <div className="text-[11px] text-[#166534]/80">
                {directionFilter === "positive" ? "Filter aktif · klik reset" : "Klik untuk filter jalur positif"}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setDirectionFilter((prev) => (prev === "negative" ? "all" : "negative"))
              }
              className={`rounded-md border p-3.5 text-left transition-colors ${
                directionFilter === "negative"
                  ? "border-[#E11D48] bg-[#FEF2F2] ring-2 ring-[#E11D48]/25"
                  : "border-[#FECACA] bg-[#FEF2F2]/60 hover:border-[#E11D48]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[#B91C1C]">
                <span>Dampak Negatif</span>
                <TrendingDown className="h-3.5 w-3.5 text-[#E11D48]" />
              </div>
              <div className="mt-1 text-[22px] font-bold text-[#B91C1C] tabular-nums">
                {summaryStats.negativeCount}
              </div>
              <div className="text-[11px] text-[#B91C1C]/80 tabular-nums">
                {directionFilter === "negative"
                  ? "Filter aktif · klik reset"
                  : summaryStats.mixedCount > 0
                    ? `Klik filter · +${summaryStats.mixedCount} campuran`
                    : "Klik untuk filter jalur negatif"}
              </div>
            </button>
          </div>

          {/* Middle: Sector Filter Pills + Active Direction Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderSectorPills()}
            {directionFilter !== "all" && (
              <button
                type="button"
                onClick={() => setDirectionFilter("all")}
                className="rounded-full border border-[#CBD5E1] bg-[#F8FAFD] px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:border-[#2563EB]"
              >
                Filter arah: {directionFilter === "positive" ? "Positif" : "Negatif"} ×
              </button>
            )}
          </div>

          {/* Bottom: Main Transmission Table + Interactive 5-Layer Side Detail Panel */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
            {/* Left: Clickable Transmission Table */}
            <div className="overflow-x-auto rounded-md border border-[#E6ECF5]">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    <th className="px-3.5 py-2.5">Driver Makro</th>
                    <th className="px-2.5 py-2.5">Arah</th>
                    <th className="px-2.5 py-2.5">Lag</th>
                    <th className="px-3 py-2.5">Target Transmisi</th>
                    <th className="px-3 py-2.5">Sektor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {prioritizedTransmissions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                        Tidak ada jalur transmisi yang cocok dengan kombinasi filter sektor &amp; arah ini.
                      </td>
                    </tr>
                  ) : (
                    (showAllRows
                      ? prioritizedTransmissions
                      : prioritizedTransmissions.slice(0, 7)
                    ).map((t) => {
                      const dm = directionMeta(t.direction);
                      const isSelected = selectedEdge?.id === t.id;
                      return (
                        <tr
                          key={t.id}
                          onClick={() => setSelectedEdgeId(t.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-[#EFF6FF] shadow-[inset_3px_0_0_#2563EB]"
                              : "hover:bg-[#F8FAFD]"
                          }`}
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-[#0B1221] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white">
                                L{t.sourceLayer}
                              </span>
                              <span className="font-semibold text-[#0B1221]">
                                {t.sourceDriverName}
                              </span>
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}
                            >
                              {dm.symbol} {dm.label}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 font-mono text-[11px] text-[#475569] tabular-nums whitespace-nowrap">
                            {formatLag(t.typicalLagQuarters)}
                          </td>
                          <td className="px-3 py-2.5 text-[#0B1221]">
                            {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode ?? "—"}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[11px] text-[#1E293B]">
                            {t.sectorName ?? "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {prioritizedTransmissions.length > 7 && (
                <div className="flex items-center justify-between border-t border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-2 text-[11px]">
                  <span className="text-[#64748B]">
                    Klik baris untuk inspeksi 5-Layer di panel kanan.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllRows((prev) => !prev)}
                    className="font-medium text-[#2563EB] hover:underline"
                  >
                    {showAllRows
                      ? "Ringkas (7 baris)"
                      : `Tampilkan semua ${prioritizedTransmissions.length}`}
                  </button>
                </div>
              )}
            </div>

            {/* Right: 5-Layer Inspection Side Panel */}
            <aside className="rounded-md border border-[#2563EB]/35 bg-[#F8FAFD] p-4 space-y-3.5">
              {selectedEdge ? (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-[#E6ECF5] pb-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <GitBranch className="h-3.5 w-3.5 text-[#2563EB]" />
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#2563EB]">
                          Inspeksi Jalur 5-Layer
                        </span>
                      </div>
                      <h3 className="mt-1 text-[14px] font-semibold text-[#0B1221]">
                        {selectedEdge.sourceDriverName}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        directionMeta(selectedEdge.direction).badgeClass
                      }`}
                    >
                      {directionMeta(selectedEdge.direction).symbol}{" "}
                      {directionMeta(selectedEdge.direction).label}
                    </span>
                  </div>

                  {/* Real Observation Status (Zero Fabrication) */}
                  {(() => {
                    const drv = driverByCode.get(selectedEdge.sourceDriverCode);
                    return (
                      <div className="grid grid-cols-2 gap-2 rounded border border-[#E6ECF5] bg-white p-2.5 text-[11px]">
                        <div>
                          <div className="text-[10px] text-[#64748B]">Nilai Observasi Terkini</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#0B1221] tabular-nums">
                            {drv
                              ? formatDriverValue(drv.latestValue, drv.unit)
                              : "Belum tersedia"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#64748B]">Estimasi Lag · Confidence</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#0B1221] tabular-nums">
                            {formatLag(selectedEdge.typicalLagQuarters)} ·{" "}
                            <span className="capitalize">{selectedEdge.confidenceLevel}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 5-Layer Stepper */}
                  <div>
                    <div className="mb-2 text-[11px] font-semibold text-[#0B1221]">
                      Rantai Sebab-Akibat (Makro → Metrik Emiten)
                    </div>
                    <div className="space-y-1.5">
                      {(selectedChainForEdge?.nodes ?? [
                        {
                          id: "s0",
                          code: selectedEdge.sourceDriverCode,
                          label: selectedEdge.sourceDriverName,
                          layerTag: layerLabel(selectedEdge.sourceLayer),
                          kind: "driver" as const,
                          href: `/drivers/${selectedEdge.sourceDriverCode}`,
                          description: selectedEdge.sourceDescription ?? "",
                        },
                        {
                          id: "s1",
                          code: selectedEdge.targetDriverCode ?? selectedEdge.targetMetricCode ?? "",
                          label:
                            selectedEdge.targetDriverName ??
                            selectedEdge.targetMetricName ??
                            selectedEdge.targetMetricCode ??
                            "—",
                          layerTag: selectedEdge.targetDriverLayer
                            ? layerLabel(selectedEdge.targetDriverLayer)
                            : "L5 KPI",
                          kind: selectedEdge.targetDriverCode ? ("driver" as const) : ("metric" as const),
                          href: selectedEdge.targetDriverCode
                            ? `/drivers/${selectedEdge.targetDriverCode}`
                            : selectedEdge.sectorCode
                              ? `/sectors/${selectedEdge.sectorCode}`
                              : "/drivers",
                          description: selectedEdge.mechanismDescription,
                        },
                      ]).map((step, i) => (
                        <div key={step.id} className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1221] font-mono text-[10px] font-semibold text-white">
                            {i + 1}
                          </span>
                          <Link
                            href={step.href}
                            className="flex flex-1 items-center justify-between rounded border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[11px] hover:border-[#2563EB]"
                          >
                            <span className="font-semibold text-[#0B1221]">{step.label}</span>
                            <span className="font-mono text-[10px] text-[#64748B]">
                              {step.layerTag}
                            </span>
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Analytical Mechanism */}
                  <div className="rounded border border-[#E6ECF5] bg-white p-3 text-[12px]">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Mekanisme Transmisi
                    </div>
                    <p className="mt-1 leading-relaxed text-[#1E293B]">
                      {selectedEdge.mechanismDescription}
                    </p>
                  </div>

                  {/* Direct Action Links */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href={`/drivers/${selectedEdge.sourceDriverCode}`}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-[#0B1221] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                    >
                      <span>Buka Detail Driver</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    {selectedEdge.sectorCode && (
                      <Link
                        href={`/sectors/${selectedEdge.sectorCode}`}
                        className="inline-flex items-center justify-center gap-1 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      >
                        <span>Sektor {selectedEdge.sectorName}</span>
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-[12px] text-[#64748B]">
                  Pilih baris transmisi di tabel untuk melihat rincian 5-Layer.
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPSI F — EXECUTIVE HOMEPAGE (MINIMALIST RESEARCH TERMINAL)            */}
      {/* ===================================================================== */}
      {activeLayout === "F" && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="divide-y divide-[#F1F5F9] rounded-md border border-[#E6ECF5]">
            {prioritizedTransmissions.slice(0, 5).map((t) => {
              const dm = directionMeta(t.direction);
              return (
                <Link
                  key={t.id}
                  href={`/drivers/${t.sourceDriverCode}`}
                  className="group flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F8FAFD]"
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                    <Activity className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                    <span className="text-[13px] font-semibold text-[#0B1221] group-hover:text-[#2563EB]">
                      {t.sourceDriverName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}
                    >
                      {dm.symbol} {dm.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {formatLag(t.typicalLagQuarters)}
                    </span>
                  </div>

                  {/* Minimalist Horizontal Mini-Flow */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#475569]">
                    <span className="rounded bg-[#F6F8FC] px-2 py-0.5 font-medium text-[#0B1221]">
                      L{t.sourceLayer}
                    </span>
                    <ArrowRight className={`h-3 w-3 ${dm.lineClass}`} />
                    <span className="font-medium text-[#1E293B]">
                      {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode ?? "—"}
                    </span>
                    {t.sectorName && (
                      <>
                        <ArrowRight className="h-3 w-3 text-[#94A3B8]" />
                        <span className="rounded border border-[#E6ECF5] bg-white px-2 py-0.5 text-[10px] font-medium text-[#0B1221]">
                          {t.sectorName}
                        </span>
                      </>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <Table2 className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Ringkasan 5 driver makro prioritas dari 35 driver aktif di database.</span>
            </span>
            <Link
              href="/drivers"
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
            >
              <span>Lihat Analisis Lengkap</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
