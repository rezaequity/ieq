"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Database,
  ExternalLink,
  Grid3X3,
  Info,
  LineChart as LineChartIcon,
  Network,
  Pencil,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { InteractiveDriverChart } from "@/components/charts/InteractiveDriverChart";
import { GicsTreePicker } from "@/components/ui/GicsTreePicker";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import {
  computeFreshnessStatus,
  DIRECTION_META,
  RELEVANCE_META,
  type DriverRangePreset,
  type DriverRelevanceCode,
} from "@/lib/driver-analytics";
import type { RoleCode } from "@/lib/rbac";
import { formatNullableNumber } from "@/lib/utils";
import type {
  WorkspaceDriverMaster,
  WorkspaceImportBatch,
  WorkspacePeerCohort,
  WorkspaceSectorDriverLink,
  WorkspaceSectorSummary,
  WorkspaceTransmissionEdge,
} from "@/services/driver-service";
import { DriverDataManagerModal } from "./DriverDataManagerModal";
import { DriverPolicyModal } from "./DriverPolicyModal";
import { DriverRebalanceModal } from "./DriverRebalanceModal";
import { CitationBadge, useToast } from "@/components/ui/UiKit";

function DriverMiniSparkline({
  observations,
}: {
  observations: Array<{ value: number | null }>;
}) {
  const pts = observations
    .map((o) => o.value)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .slice(-16);

  if (pts.length < 2) {
    return <span className="font-mono text-[10px] text-[#CBD5E1]">—</span>;
  }

  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 64;
  const h = 22;
  const pad = 2;

  const coords = pts.map((v, i) => {
    const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const delta = pts[pts.length - 1] - pts[0];
  const stroke = delta > 0 ? "#059669" : delta < 0 ? "#E11D48" : "#2563EB";

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="inline-block shrink-0 overflow-visible"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
      />
    </svg>
  );
}

interface SectorMacroWorkspaceClientProps {
  userRole: RoleCode | null;
  sectors: WorkspaceSectorSummary[];
  drivers: WorkspaceDriverMaster[];
  sectorLinks: WorkspaceSectorDriverLink[];
  transmissions: WorkspaceTransmissionEdge[];
  peerCohorts: WorkspacePeerCohort[];
  importBatches: WorkspaceImportBatch[];
  initialSector: string;
  initialTab: "sector" | "heatmap" | "transmission" | "peers";
  initialLayer?: number;
  initialDriverCode?: string;
}

const LAYER_META: Record<number, { short: string; label: string }> = {
  1: { short: "L1", label: "Makro & Global" },
  2: { short: "L2", label: "Sektor & Regulasi" },
  3: { short: "L3", label: "Ekonomi Industri" },
  4: { short: "L4", label: "KPI Operasional" },
};

const POLICY_STYLE: Record<
  "AUTO" | "MANUAL" | "UNAVAILABLE",
  { label: string; cls: string }
> = {
  AUTO: {
    label: "AUTO",
    cls: "border-[#059669]/40 bg-[#ECFDF5] text-[#166534]",
  },
  MANUAL: {
    label: "MANUAL",
    cls: "border-[#2563EB]/35 bg-[#EFF6FF] text-[#1E40AF]",
  },
  UNAVAILABLE: {
    label: "UNAVAILABLE",
    cls: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
  },
};

const CONNECTION_LABEL: Record<string, { label: string; cls: string }> = {
  connected: { label: "Terhubung", cls: "bg-[#ECFDF5] text-[#166534]" },
  stale: { label: "Kedaluwarsa", cls: "bg-[#FFFBEB] text-[#92400E]" },
  error: { label: "Sync Gagal", cls: "bg-[#FEF2F2] text-[#B91C1C]" },
  manual_only: { label: "Manual", cls: "bg-[#F1F5F9] text-[#475569]" },
  unavailable: { label: "Belum Tersedia", cls: "bg-[#F1F5F9] text-[#64748B]" },
};

export function SectorMacroWorkspaceClient({
  userRole,
  sectors,
  drivers,
  sectorLinks,
  transmissions,
  peerCohorts,
  importBatches,
  initialSector,
  initialTab,
  initialLayer,
  initialDriverCode,
}: SectorMacroWorkspaceClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const searchParams = useSearchParams();
  const canEdit = userRole === "researcher" || userRole === "admin";
  const isAdmin = userRole === "admin";

  // Primary workspace state (URL synced)
  const [selectedSector, setSelectedSector] = useState<string>(initialSector);
  const [activeTab, setActiveTab] = useState<"sector" | "heatmap" | "transmission" | "peers">(initialTab);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [relevanceFilter, setRelevanceFilter] = useState<"ALL" | DriverRelevanceCode>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [layerFilter, setLayerFilter] = useState<number | null>(initialLayer ?? null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "has_data" | "no_data" | "reviewed" | "draft">("ALL");
  const [policyFilter, setPolicyFilter] = useState<"ALL" | "AUTO" | "MANUAL" | "UNAVAILABLE">("ALL");
  const [sortBy, setSortBy] = useState<"relevance" | "name" | "latest" | "layer">("relevance");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);

  const [showRebalanceModal, setShowRebalanceModal] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  // Selected driver & right detail panel state (Desktop sticky panel + Mobile full-screen sheet)
  const [selectedDriverCode, setSelectedDriverCode] = useState<string | null>(
    initialDriverCode ?? null
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(Boolean(initialDriverCode));
  const [panelTab, setPanelTab] = useState<"chart" | "data" | "mechanism">("chart");
  const [chartRange, setChartRange] = useState<DriverRangePreset>("3Y");
  const panelCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  // Heatmap state
  const [heatCategory, setHeatCategory] = useState("ALL");
  const [heatReviewFilter, setHeatReviewFilter] = useState<"ALL" | "reviewed" | "draft">("ALL");
  const [activeHeatCell, setActiveHeatCell] = useState<WorkspaceSectorDriverLink | null>(null);

  // Transmission Matrix state
  const [txViewMode, setTxViewMode] = useState<"table" | "flow">("table");
  const [txSectorFilter, setTxSectorFilter] = useState<string>("ALL");
  const [txDirFilter, setTxDirFilter] = useState<string>("ALL");
  const [selectedTxEdge, setSelectedTxEdge] = useState<WorkspaceTransmissionEdge | null>(
    transmissions[0] ?? null
  );

  // Peer Cohort Compare picker (for cohorts > 8 members)
  const [cohortPicker, setCohortPicker] = useState<WorkspacePeerCohort | null>(null);
  const [pickedTickers, setPickedTickers] = useState<string[]>([]);

  // Kelola Data modal & feedback banner
  const [managerModal, setManagerModal] = useState<{
    open: boolean;
    tab: "master" | "observations" | "curation" | "autosync";
    driverCode?: string;
    sectorCode?: string;
  }>({ open: false, tab: "observations" });
  const [syncingQuick, setSyncingQuick] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  async function handleQuickAutoSync() {
    setSyncingQuick(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "all" }),
      });
      const json = (await res.json()) as {
        data?: { summaryText: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        const msg = json.error?.message || "Gagal menjalankan Auto-Sync data aktual.";
        pushToast({ tone: "error", title: "Auto-Sync gagal", description: msg });
        return;
      }
      pushToast({ tone: "success", title: "Auto-Sync selesai", description: json.data.summaryText });
      router.refresh();
    } catch {
      pushToast({ tone: "error", title: "Auto-Sync gagal", description: "Kesalahan jaringan saat menjalankan Auto-Sync." });
    } finally {
      setSyncingQuick(false);
    }
  }

  // Debounce global search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput.trim().toLowerCase());
      setPage(1);
    }, 200);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Sync key context (sector, tab, driver, layer) cleanly to URL without scroll jump
  useEffect(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    if (selectedSector && selectedSector !== "ALL") next.set("sector", selectedSector);
    else next.delete("sector");
    if (activeTab !== "sector") next.set("tab", activeTab);
    else next.delete("tab");
    if (layerFilter) next.set("layer", String(layerFilter));
    else next.delete("layer");
    if (selectedDriverCode) next.set("driver", selectedDriverCode);
    else next.delete("driver");
    const qs = next.toString();
    const targetUrl = qs ? `/drivers?${qs}` : "/drivers";
    window.history.replaceState(null, "", targetUrl);
  }, [selectedSector, activeTab, layerFilter, selectedDriverCode, searchParams]);

  // Escape key closes mobile sheet / popover / panel cleanly
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (cohortPicker) setCohortPicker(null);
        else if (activeHeatCell) setActiveHeatCell(null);
        else if (mobileSheetOpen) setMobileSheetOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cohortPicker, activeHeatCell, mobileSheetOpen]);

  const activeDrivers = useMemo(
    () => drivers.filter((d) => !d.isArchived),
    [drivers]
  );
  const driverMap = useMemo(
    () => new Map(activeDrivers.map((d) => [d.driverCode, d])),
    [activeDrivers]
  );

  const currentSectorObj = useMemo(
    () => sectors.find((s) => s.code === selectedSector) ?? null,
    [sectors, selectedSector]
  );

  // Build rows for Tab 1 (Sector-First Driver Table)
  const sectorTableRows = useMemo(() => {
    type RowItem = {
      driver: WorkspaceDriverMaster;
      link: WorkspaceSectorDriverLink | null;
      relevance: DriverRelevanceCode | null;
      reviewStatus: "draft" | "reviewed" | null;
      linkedSectorBadges: Array<{ sectorCode: string; sectorName: string; importance: DriverRelevanceCode }>;
    };

    const linksByDriver = new Map<string, WorkspaceSectorDriverLink[]>();
    for (const l of sectorLinks) {
      const arr = linksByDriver.get(l.driverCode) ?? [];
      arr.push(l);
      linksByDriver.set(l.driverCode, arr);
    }

    let base: RowItem[];
    if (selectedSector !== "ALL") {
      const links = sectorLinks.filter((l) => l.sectorCode === selectedSector);
      base = [];
      for (const l of links) {
        const drv = driverMap.get(l.driverCode);
        if (!drv) continue;
        base.push({
          driver: drv,
          link: l,
          relevance: l.importance,
          reviewStatus: l.reviewStatus,
          linkedSectorBadges: (linksByDriver.get(drv.driverCode) ?? []).map((x) => ({
            sectorCode: x.sectorCode,
            sectorName: x.sectorName,
            importance: x.importance,
          })),
        });
      }
    } else {
      base = activeDrivers.map((drv) => {
        const dLinks = linksByDriver.get(drv.driverCode) ?? [];
        const primaryLink = dLinks[0] ?? null;
        return {
          driver: drv,
          link: primaryLink,
          relevance: primaryLink?.importance ?? null,
          reviewStatus: primaryLink?.reviewStatus ?? null,
          linkedSectorBadges: dLinks.map((x) => ({
            sectorCode: x.sectorCode,
            sectorName: x.sectorName,
            importance: x.importance,
          })),
        };
      });
    }

    // Apply filters
    const filtered = base.filter((row) => {
      if (debouncedQ) {
        const hay = `${row.driver.driverName} ${row.driver.driverCode} ${row.driver.category} ${row.link?.targetMetricText ?? ""} ${row.link?.analyticalNote ?? ""}`.toLowerCase();
        if (!hay.includes(debouncedQ)) return false;
      }
      if (layerFilter !== null && row.driver.layer !== layerFilter) return false;
      if (relevanceFilter !== "ALL" && row.relevance !== relevanceFilter) return false;
      if (categoryFilter !== "ALL" && row.driver.category !== categoryFilter) return false;
      if (statusFilter === "has_data" && row.driver.observationCount === 0) return false;
      if (statusFilter === "no_data" && row.driver.observationCount > 0) return false;
      if (statusFilter === "reviewed" && row.reviewStatus !== "reviewed") return false;
      if (statusFilter === "draft" && row.reviewStatus !== "draft") return false;
      if (policyFilter !== "ALL" && (row.driver.updatePolicy ?? "MANUAL") !== policyFilter) return false;
      return true;
    });

    // Sort cleanly
    filtered.sort((a, b) => {
      if (sortBy === "relevance") {
        const ra = a.relevance ? RELEVANCE_META[a.relevance].rank : 9;
        const rb = b.relevance ? RELEVANCE_META[b.relevance].rank : 9;
        if (ra !== rb) return ra - rb;
        return a.driver.driverName.localeCompare(b.driver.driverName);
      }
      if (sortBy === "layer") {
        if (a.driver.layer !== b.driver.layer) return a.driver.layer - b.driver.layer;
        return a.driver.driverName.localeCompare(b.driver.driverName);
      }
      if (sortBy === "latest") {
        return (b.driver.latestDate ?? "").localeCompare(a.driver.latestDate ?? "");
      }
      return a.driver.driverName.localeCompare(b.driver.driverName);
    });

    return filtered;
  }, [
    selectedSector,
    sectorLinks,
    driverMap,
    activeDrivers,
    debouncedQ,
    layerFilter,
    relevanceFilter,
    categoryFilter,
    statusFilter,
    policyFilter,
    sortBy,
  ]);

  // Auto-select first row on desktop if selectedDriverCode is null or not in active list
  const effectiveSelectedCode = useMemo(() => {
    if (selectedDriverCode && driverMap.has(selectedDriverCode)) {
      return selectedDriverCode;
    }
    return sectorTableRows[0]?.driver.driverCode ?? activeDrivers[0]?.driverCode ?? null;
  }, [selectedDriverCode, driverMap, sectorTableRows, activeDrivers]);

  const selectedDriverObj = effectiveSelectedCode
    ? driverMap.get(effectiveSelectedCode) ?? null
    : null;
  const selectedDriverSectorLink = useMemo(() => {
    if (!selectedDriverObj) return null;
    if (selectedSector !== "ALL") {
      return (
        sectorLinks.find(
          (l) => l.sectorCode === selectedSector && l.driverCode === selectedDriverObj.driverCode
        ) ?? null
      );
    }
    return sectorLinks.find((l) => l.driverCode === selectedDriverObj.driverCode) ?? null;
  }, [selectedDriverObj, selectedSector, sectorLinks]);

  const selectedDriverAllLinks = useMemo(() => {
    if (!selectedDriverObj) return [];
    return sectorLinks.filter((l) => l.driverCode === selectedDriverObj.driverCode);
  }, [selectedDriverObj, sectorLinks]);

  const selectedDriverTransmissions = useMemo(() => {
    if (!selectedDriverObj) return [];
    return transmissions.filter(
      (t) =>
        t.sourceDriverCode === selectedDriverObj.driverCode ||
        t.targetDriverCode === selectedDriverObj.driverCode
    );
  }, [selectedDriverObj, transmissions]);

  // Categories available in current scope
  const availableCategories = useMemo(() => {
    const set = new Set(activeDrivers.map((d) => d.category));
    return Array.from(set).sort();
  }, [activeDrivers]);

  // Pagination for Tab 1
  const totalPages = Math.max(1, Math.ceil(sectorTableRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = sectorTableRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  // KPIs for selected sector (or all sectors)
  const kpiMetrics = useMemo(() => {
    if (currentSectorObj) {
      const needsUpdate = currentSectorObj.curatedDriverCount - currentSectorObj.availableSeriesCount;
      return {
        title: `${currentSectorObj.code} · ${currentSectorObj.name}`,
        curatedCount: currentSectorObj.curatedDriverCount,
        curatedSub: `${currentSectorObj.primaryDriverCount} utama · ${currentSectorObj.reviewedLinkCount} ditinjau · ${currentSectorObj.draftLinkCount} draft`,
        availableCount: currentSectorObj.availableSeriesCount,
        needsUpdateCount: needsUpdate,
      };
    }
    const availableAll = activeDrivers.filter((d) => d.observationCount > 0).length;
    return {
      title: "Semua 11 Sektor GICS",
      curatedCount: activeDrivers.length,
      curatedSub: `${sectorLinks.length} tautan sektor · ${transmissions.length} jalur transmisi`,
      availableCount: availableAll,
      needsUpdateCount: activeDrivers.length - availableAll,
    };
  }, [currentSectorObj, activeDrivers, sectorLinks.length, transmissions.length]);

  // Heatmap rows (Variables that appear in at least 1 sector link, sorted by cross-sector reach)
  const heatmapData = useMemo(() => {
    const linkLookup = new Map<string, WorkspaceSectorDriverLink>();
    const countByDriver = new Map<string, number>();

    for (const l of sectorLinks) {
      if (heatReviewFilter !== "ALL" && l.reviewStatus !== heatReviewFilter) continue;
      linkLookup.set(`${l.driverCode}::${l.sectorCode}`, l);
      countByDriver.set(l.driverCode, (countByDriver.get(l.driverCode) ?? 0) + 1);
    }

    const vars = activeDrivers
      .filter((d) => {
        if ((countByDriver.get(d.driverCode) ?? 0) === 0) return false;
        if (heatCategory !== "ALL" && d.category !== heatCategory) return false;
        if (debouncedQ) {
          const hay = `${d.driverName} ${d.driverCode} ${d.category}`.toLowerCase();
          if (!hay.includes(debouncedQ)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = (countByDriver.get(b.driverCode) ?? 0) - (countByDriver.get(a.driverCode) ?? 0);
        if (diff !== 0) return diff;
        return a.driverName.localeCompare(b.driverName);
      });

    return { vars, linkLookup };
  }, [activeDrivers, sectorLinks, heatCategory, heatReviewFilter, debouncedQ]);

  // Filtered transmissions
  const filteredTransmissions = useMemo(() => {
    return transmissions.filter((t) => {
      if (txSectorFilter !== "ALL" && t.sectorCode !== txSectorFilter) return false;
      if (txDirFilter !== "ALL" && t.direction !== txDirFilter) return false;
      if (debouncedQ) {
        const hay = `${t.sourceDriverName} ${t.targetDriverName ?? ""} ${t.targetMetricName ?? ""} ${t.sectorName ?? ""} ${t.mechanismDescription}`.toLowerCase();
        if (!hay.includes(debouncedQ)) return false;
      }
      return true;
    });
  }, [transmissions, txSectorFilter, txDirFilter, debouncedQ]);

  function openDriverPanel(code: string) {
    setSelectedDriverCode(code);
    setMobileSheetOpen(true);
    setTimeout(() => panelCloseBtnRef.current?.focus(), 60);
  }

  function resetFilters() {
    setSearchInput("");
    setDebouncedQ("");
    setRelevanceFilter("ALL");
    setCategoryFilter("ALL");
    setLayerFilter(null);
    setStatusFilter("ALL");
    setPolicyFilter("ALL");
    setPage(1);
  }

  const hasActiveFilter =
    Boolean(debouncedQ) ||
    relevanceFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    layerFilter !== null ||
    statusFilter !== "ALL" ||
    policyFilter !== "ALL";

  const comparableSeries = useMemo(
    () =>
      activeDrivers
        .filter((d) => d.observationCount > 0)
        .map((d) => ({
          driverCode: d.driverCode,
          driverName: d.driverName,
          unit: d.unit,
          frequency: d.frequency,
          observations: d.observations,
        })),
    [activeDrivers]
  );

  // Reusable Detail Panel body (renders in Desktop Right Sticky Pane AND Mobile Full-Screen Sheet)
  function renderDriverDetailPanel(isMobileSheet: boolean) {
    if (!selectedDriverObj) {
      return (
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-6 text-center text-[12px] text-[#64748B]">
          Pilih salah satu driver di tabel kiri untuk membuka grafik, data observasi, dan mekanisme dampaknya.
        </div>
      );
    }

    const freshness = computeFreshnessStatus(
      selectedDriverObj.latestDate,
      selectedDriverObj.frequency
    );

    return (
      <div
        className={`flex flex-col rounded-xl border border-[#E6ECF5] bg-white ${
          isMobileSheet ? "h-full rounded-none border-0" : "lg:sticky lg:top-18"
        }`}
      >
        {/* Panel Header */}
        <div className="border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#0B1221] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  L{selectedDriverObj.layer}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#2563EB]">
                  {selectedDriverObj.driverCode}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    freshness.status === "fresh"
                      ? "bg-[#ECFDF5] text-[#166534]"
                      : freshness.status === "stale"
                        ? "bg-[#FFFBF0] text-[#8F6412]"
                        : "bg-[#F1F5F9] text-[#64748B]"
                  }`}
                >
                  {freshness.label}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                    POLICY_STYLE[selectedDriverObj.updatePolicy ?? "MANUAL"].cls
                  }`}
                >
                  {POLICY_STYLE[selectedDriverObj.updatePolicy ?? "MANUAL"].label}
                  {selectedDriverObj.updatePolicy === "AUTO" ? ` · ${selectedDriverObj.syncSchedule ?? "manual"}` : ""}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    (CONNECTION_LABEL[selectedDriverObj.connectionStatus ?? "manual_only"] ?? CONNECTION_LABEL.manual_only).cls
                  }`}
                >
                  {(CONNECTION_LABEL[selectedDriverObj.connectionStatus ?? "manual_only"] ?? CONNECTION_LABEL.manual_only).label}
                </span>
              </div>
              <h3 className="mt-1 text-[15px] font-semibold text-[#0B1221] leading-snug">
                {selectedDriverObj.driverName}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#64748B]">
                <span>Satuan: <strong className="text-[#0B1221]">{selectedDriverObj.unit}</strong></span>
                <span>·</span>
                <span>Frekuensi: <strong className="text-[#0B1221]">{selectedDriverObj.frequency}</strong></span>
                <span>·</span>
                <span>Sumber: {selectedDriverObj.sourceName || "Tier 1/2"}</span>
                {selectedDriverObj.lastSyncAt && (
                  <>
                    <span>·</span>
                    <span className="font-mono text-[10px]">
                      Sync: {selectedDriverObj.lastSyncAt.slice(0, 16).replace("T", " ")}Z
                    </span>
                  </>
                )}
              </div>
              {selectedDriverObj.policyReason && (
                <p className="mt-1 text-[10.5px] leading-snug text-[#475569]">
                  {selectedDriverObj.policyReason}
                </p>
              )}
              {(selectedDriverObj.connectionStatus === "error" ||
                (selectedDriverObj.updatePolicy === "AUTO" &&
                  selectedDriverObj.connectionStatus === "stale")) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[10.5px] text-[#92400E]">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {selectedDriverObj.connectionStatus === "error"
                        ? `Sync gagal (${selectedDriverObj.lastSyncError || "koneksi bermasalah"}). Observasi terakhir tetap dipertahankan.`
                        : "Observasi terakhir sudah kedaluwarsa untuk jadwal sinkronisasi ini."}
                    </span>
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setManagerModal({
                          open: true,
                          tab: "observations",
                          driverCode: selectedDriverObj.driverCode,
                          sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
                        })
                      }
                      className="rounded border border-[#D97706] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                    >
                      Perbarui Manual
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Link
                href={`/drivers/${selectedDriverObj.driverCode}${
                  selectedSector !== "ALL" ? `?fromSector=${selectedSector}` : ""
                }`}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                Detail <ExternalLink className="h-3 w-3" />
              </Link>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setManagerModal({
                      open: true,
                      tab: "observations",
                      driverCode: selectedDriverObj.driverCode,
                      sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
                    })
                  }
                  title="Input Observasi / Edit Variabel"
                  className="rounded border border-[#CBD5E1] bg-white p-1.5 text-[#0B1221] hover:bg-[#EBF2FA]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {isMobileSheet && (
                <button
                  ref={panelCloseBtnRef}
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Tutup panel driver"
                  className="rounded border border-[#CBD5E1] bg-white p-1.5 text-[#475569] hover:bg-[#F1F5F9]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Panel Tabs: Grafik | Data | Mekanisme */}
          <div className="mt-3 ieq-seg">
            {(
              [
                { id: "chart", label: "Grafik" },
                { id: "data", label: `Data (${selectedDriverObj.observationCount})` },
                { id: "mechanism", label: "Mekanisme" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPanelTab(t.id)}
                className={`rounded-[7px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  panelTab === t.id
                    ? "bg-white text-[#0B1221] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Panel Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {panelTab === "chart" && (
            <>
              <InteractiveDriverChart
                driverCode={selectedDriverObj.driverCode}
                driverName={selectedDriverObj.driverName}
                unit={selectedDriverObj.unit}
                frequency={selectedDriverObj.frequency}
                defaultChartType={
                  selectedDriverSectorLink?.recommendedChartType ??
                  selectedDriverObj.defaultChartType
                }
                sourceLabel={selectedDriverObj.sourceName}
                observations={selectedDriverObj.observations}
                range={chartRange}
                onRangeChange={setChartRange}
                canEdit={canEdit}
                onOpenInput={() =>
                  setManagerModal({
                    open: true,
                    tab: "observations",
                    driverCode: selectedDriverObj.driverCode,
                  })
                }
                comparableSeries={comparableSeries}
                compact
              />

              {/* Compact Sector Impact Summary under Chart */}
              {selectedDriverSectorLink && (
                <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px]">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-[#0B1221]">
                      Dampak ke {selectedDriverSectorLink.sectorCode} · {selectedDriverSectorLink.sectorName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          RELEVANCE_META[selectedDriverSectorLink.importance].badgeClass
                        }`}
                      >
                        {RELEVANCE_META[selectedDriverSectorLink.importance].label}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          selectedDriverSectorLink.reviewStatus === "reviewed"
                            ? "border-[#059669]/30 bg-[#ECFDF5] text-[#166534]"
                            : "border-[#D97706]/40 bg-[#FFFBF0] text-[#8F6412]"
                        }`}
                      >
                        {selectedDriverSectorLink.reviewStatus === "reviewed" ? "Ditinjau" : "Draft"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {selectedDriverSectorLink.scenarioText && (
                      <span className="rounded bg-white px-2 py-0.5 font-medium text-[#0B1221] border border-[#E6ECF5]">
                        {selectedDriverSectorLink.scenarioText}
                      </span>
                    )}
                    {selectedDriverSectorLink.targetMetricText && (
                      <>
                        <ArrowRight className="h-3 w-3 text-[#64748B]" />
                        <span className="rounded bg-[#EBF2FA] px-2 py-0.5 font-semibold text-[#0B1221]">
                          {selectedDriverSectorLink.targetMetricText}
                        </span>
                      </>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        (DIRECTION_META[selectedDriverSectorLink.impactDirection] ?? DIRECTION_META.unknown)
                          .badgeClass
                      }`}
                    >
                      {(DIRECTION_META[selectedDriverSectorLink.impactDirection] ?? DIRECTION_META.unknown).symbol}{" "}
                      {(DIRECTION_META[selectedDriverSectorLink.impactDirection] ?? DIRECTION_META.unknown).label}
                    </span>
                    <span className="text-[#64748B] tabular-nums">
                      Lag: {selectedDriverSectorLink.lagText || "Belum diketahui"}
                    </span>
                  </div>
                  {selectedDriverSectorLink.analyticalNote && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#475569]">
                      {selectedDriverSectorLink.analyticalNote}
                    </p>
                  )}
                  {selectedDriverSectorLink.impactChannels && (
                    <div className="mt-2 space-y-1 border-t border-[#E6ECF5] pt-2 text-[10.5px]">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-[#64748B]">Jalur Bersyarat:</span>
                        {(
                          [
                            ["revenue", "Pendapatan"],
                            ["cost", "Biaya"],
                            ["balanceSheet", "Neraca"],
                            ["valuation", "Valuasi"],
                          ] as const
                        ).map(([k, lbl]) => {
                          const dir = selectedDriverSectorLink.impactChannels?.[k];
                          if (!dir || dir === "neutral") return null;
                          const cls =
                            dir === "positive"
                              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                              : dir === "negative"
                                ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                                : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
                          return (
                            <span key={k} className={`rounded border px-1.5 py-0 font-semibold ${cls}`}>
                              {lbl}: {dir === "positive" ? "+" : dir === "negative" ? "−" : "±"}
                            </span>
                          );
                        })}
                      </div>
                      {selectedDriverSectorLink.impactChannels.conditionNote && (
                        <p className="text-[10.5px] text-[#475569]">
                          {selectedDriverSectorLink.impactChannels.conditionNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {panelTab === "data" && (
            <div className="space-y-3">
              {selectedDriverObj.observations.length === 0 ? (
                <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center text-[12px] text-[#64748B]">
                  Belum ada baris observasi untuk <strong>{selectedDriverObj.driverCode}</strong>.
                  {canEdit && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setManagerModal({
                            open: true,
                            tab: "observations",
                            driverCode: selectedDriverObj.driverCode,
                          })
                        }
                        className="rounded bg-[#0B1221] px-3 py-1.5 text-[11px] font-semibold text-white"
                      >
                        + Input Observasi Sekarang
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="max-h-80 overflow-auto rounded border border-[#E6ECF5]">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-[#F8FAFD] text-[10px] uppercase text-[#64748B]">
                      <tr className="border-b border-[#E6ECF5]">
                        <th className="px-2.5 py-2">Tanggal</th>
                        <th className="px-2.5 py-2 text-right">Nilai ({selectedDriverObj.unit})</th>
                        <th className="px-2.5 py-2">Rev</th>
                        <th className="px-2.5 py-2">Sumber</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {[...selectedDriverObj.observations].reverse().map((o) => (
                        <tr key={`${o.observationDate}-${o.revisionNo}`}>
                          <td className="px-2.5 py-1.5 font-mono text-[#0B1221]">{o.observationDate}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums">
                            {o.value !== null ? formatNullableNumber(o.value, { decimals: 2 }) : "—"}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-[#64748B]">v{o.revisionNo}</td>
                          <td className="px-2.5 py-1.5 text-[#64748B] truncate max-w-[140px]">
                            {o.sourceName || selectedDriverObj.sourceName || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {panelTab === "mechanism" && (
            <div className="space-y-3 text-[12px]">
              {selectedDriverObj.description && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Definisi Variabel
                  </div>
                  <p className="mt-1 leading-relaxed text-[#0B1221]">{selectedDriverObj.description}</p>
                </div>
              )}

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Sektor GICS Terhubung ({selectedDriverAllLinks.length})
                </div>
                <div className="mt-1.5 space-y-1.5">
                  {selectedDriverAllLinks.map((l) => (
                    <div key={l.id} className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSector(l.sectorCode)}
                          className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                        >
                          {l.sectorCode} · {l.sectorName}
                        </button>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${RELEVANCE_META[l.importance].badgeClass}`}>
                          {RELEVANCE_META[l.importance].label}
                        </span>
                      </div>
                      {l.analyticalNote && <p className="mt-1 text-[#475569]">{l.analyticalNote}</p>}
                    </div>
                  ))}
                </div>
              </div>

              {selectedDriverTransmissions.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Jalur Transmisi Tercatat ({selectedDriverTransmissions.length})
                  </div>
                  <div className="mt-1.5 space-y-1.5">
                    {selectedDriverTransmissions.map((t) => (
                      <div key={t.id} className="rounded border border-[#E6ECF5] p-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1 font-semibold text-[#0B1221]">
                          <span>{t.sourceDriverName}</span>
                          <ArrowRight className="h-3 w-3 text-[#2563EB]" />
                          <span className="text-[#059669]">
                            {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode}
                          </span>
                          <span className="ml-auto text-[10px] text-[#64748B]">
                            Lag: {t.typicalLagQuarters !== null ? `${t.typicalLagQuarters}Q` : "—"}
                          </span>
                        </div>
                        <p className="mt-1 text-[#64748B]">{t.mechanismDescription}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Link
                href={`/drivers/${selectedDriverObj.driverCode}`}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0B1221] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
              >
                Buka Halaman Detail &amp; Emiten IDX Terkait →
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Sector Selector Bar */}
      <section className="ieq-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
              <Link href="/" className="hover:text-[#0B1221]">
                Home
              </Link>
              <span>/</span>
              <span className="text-[#0B1221]">Economic Drivers</span>
              {currentSectorObj && (
                <>
                  <span>/</span>
                  <span className="font-semibold text-[#2563EB]">
                    {currentSectorObj.code} · {currentSectorObj.name}
                  </span>
                </>
              )}
              <CitationBadge
                source={`D1 Live · ${activeDrivers.length} Variabel`}
                status="verified"
                className="ml-1"
              />
            </div>
            <h1 className="mt-1.5 font-display text-[22px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[24px]">
              Economic Drivers — Sector Macro Intelligence
            </h1>
            <p className="mt-1 max-w-3xl text-[12px] text-[#64748B]">
              Riset makro berbasis 11 sektor GICS: pilih sektor, temukan driver terkurasi, buka grafik &amp; mekanisme transmisi 5-layer, dan kelola observasi historis secara fleksibel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prominent GICS Sector Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="gics-sector-selector" className="sr-only">
                Pilih Sektor GICS
              </label>
              <select
                id="gics-sector-selector"
                value={selectedSector}
                onChange={(e) => {
                  setSelectedSector(e.target.value);
                  setSelectedDriverCode(null);
                  setPage(1);
                }}
                className="rounded-lg border border-[#E6ECF5] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs focus:border-[#2563EB]"
              >
                <option value="ALL">Semua 11 Sektor GICS ({activeDrivers.length} variabel)</option>
                {sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} · {s.name} ({s.curatedDriverCount} driver)
                  </option>
                ))}
              </select>
            </div>

            {/* Global Driver Search */}
            <div className="relative w-52 sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari driver, kode, kategori..."
                className="w-full rounded-lg border border-[#E6ECF5] bg-white py-1.5 pl-8 pr-2.5 text-[16px] sm:text-[12px] text-[#0B1221] focus:border-[#2563EB]"
              />
            </div>

            {/* Policy Matrix Modal Button */}
            <button
              type="button"
              onClick={() => setShowPolicyModal(true)}
              title="Lihat matriks kebijakan pembaruan AUTO / MANUAL / UNAVAILABLE untuk seluruh 11 sektor"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
              Kebijakan Update
            </button>

            {/* Kelola Data, Blueprint Rebalance & Auto-Sync CTAs (Editors/Admins) */}
            {canEdit ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRebalanceModal(true)}
                  title="Pratinjau diff 11 sektor, pemisahan seri gabungan, konflik, & audit korelasi"
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-[12px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Audit Blueprint
                </button>
                <button
                  type="button"
                  disabled={syncingQuick}
                  onClick={handleQuickAutoSync}
                  title="Tarik otomatis 21 seri aktual resmi (ECB FX, World Bank Makro IDN, & 15 Komoditas Pink Sheet)"
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[12px] font-semibold text-[#059669] hover:bg-[#D1FAE5] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingQuick ? "animate-spin" : ""}`} />
                  {syncingQuick ? "Syncing..." : "Auto-Sync"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setManagerModal({
                      open: true,
                      tab: "observations",
                      driverCode: selectedDriverObj?.driverCode,
                      sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
                    })
                  }
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
                >
                  <Database className="h-3.5 w-3.5" />
                  Kelola Data
                </button>
              </div>
            ) : (
              <Link
                href="/auth/sign-in"
                className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-1.5 text-[12px] font-semibold text-[#475569] hover:border-[#2563EB]/45 hover:text-[#0B1221]"
              >
                <Database className="h-3.5 w-3.5" />
                Sign In (Editor)
              </Link>
            )}
          </div>
        </div>

        {/* Live 4-KPI Summary Strip Calculated From D1 */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              Sektor Terpilih
            </div>
            <div className="mt-0.5 truncate font-display text-[15px] font-extrabold text-[#0B1221]">
              {kpiMetrics.title}
            </div>
            <div className="text-[11px] text-[#64748B]">
              Kurasi analitis (bukan daftar resmi MSCI)
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab("sector");
              setStatusFilter("ALL");
            }}
            className="ieq-press rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#2563EB]/45"
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              Driver Terkurasi
            </div>
            <div className="mt-0.5 font-mono text-[20px] font-bold text-[#0B1221] tabular-nums">
              {kpiMetrics.curatedCount}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">{kpiMetrics.curatedSub}</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("sector");
              setStatusFilter("has_data");
            }}
            className="ieq-press rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#059669]/50"
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              Seri Data Tersedia (Aktual)
            </div>
            <div className="mt-0.5 font-mono text-[20px] font-bold text-[#059669] tabular-nums">
              {kpiMetrics.availableCount} / {kpiMetrics.curatedCount}
            </div>
            <div className="text-[11px] text-[#64748B]">Klik untuk filter seri berobservasi</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("sector");
              setStatusFilter("no_data");
            }}
            className="ieq-press rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-3 text-left transition-colors hover:border-[#D97706]/50"
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              Perlu Input / Pembaruan
            </div>
            <div className="mt-0.5 font-mono text-[20px] font-bold text-[#B45309] tabular-nums">
              {kpiMetrics.needsUpdateCount}
            </div>
            <div className="text-[11px] text-[#64748B]">Klik untuk lihat seri belum terisi</div>
          </button>
        </div>

        {/* Workspace View Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
          <div className="ieq-seg max-w-full overflow-x-auto no-scrollbar" role="tablist">
            {(
              [
                { id: "sector", label: "Driver Sektor", icon: BarChart3, count: sectorTableRows.length },
                { id: "heatmap", label: "Peta Relevansi (Heatmap)", icon: Grid3X3, count: sectors.length },
                { id: "transmission", label: "Matriks Transmisi", icon: Network, count: transmissions.length },
                { id: "peers", label: "Peer Cohorts", icon: Users, count: peerCohorts.length },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? "bg-white text-[#0B1221] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-[#2563EB]" : ""}`} />
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      active ? "bg-[#EFF6FF] text-[#2563EB]" : "bg-white/80 text-[#64748B]"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Feedback Banner */}
      {banner && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-[#059669]/40 bg-[#ECFDF5] px-4 py-2.5 text-[12px] text-[#166534]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="text-[11px] font-semibold underline">
            Tutup
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: ALTERNATIF A — SECTOR DRIVER TABLE + RIGHT CHART & DETAIL PANEL */}
      {/* ===================================================================== */}
      {activeTab === "sector" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* LEFT PANE (7 cols ~58%): Filters + Sector Driver Table */}
          <section className="min-w-0 overflow-hidden rounded-xl border border-[#E6ECF5] bg-white lg:col-span-7">
            {/* Sub-pills & Compact Filter Toolbar */}
            <div className="space-y-2.5 border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRelevanceFilter("primary");
                      setPage(1);
                    }}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      relevanceFilter === "primary"
                        ? "border-[#0B1221] bg-[#0B1221] text-white"
                        : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0B1221]"
                    }`}
                  >
                    Driver Utama
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRelevanceFilter("ALL");
                      setPage(1);
                    }}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      relevanceFilter === "ALL"
                        ? "border-[#0B1221] bg-[#0B1221] text-white"
                        : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0B1221]"
                    }`}
                  >
                    Semua Driver ({sectorTableRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("heatmap")}
                    className="rounded-full border border-[#2563EB]/30 bg-[#EBF2FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1221] hover:bg-[#DBEAFE]"
                  >
                    Peta Relevansi →
                  </button>
                </div>

                {/* Layer Quick Pills L1–L4 */}
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => {
                        setLayerFilter((prev) => (prev === l ? null : l));
                        setPage(1);
                      }}
                      title={LAYER_META[l].label}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        layerFilter === l
                          ? "border-[#2563EB] bg-[#2563EB] text-white"
                          : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#2563EB]"
                      }`}
                    >
                      L{l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <select
                  aria-label="Filter kategori"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
                >
                  <option value="ALL">Semua Kategori</option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter mode pembaruan"
                  value={policyFilter}
                  onChange={(e) => {
                    setPolicyFilter(e.target.value as typeof policyFilter);
                    setPage(1);
                  }}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
                >
                  <option value="ALL">Semua Mode Update</option>
                  <option value="AUTO">AUTO (Terverifikasi)</option>
                  <option value="MANUAL">MANUAL</option>
                  <option value="UNAVAILABLE">UNAVAILABLE</option>
                </select>

                <select
                  aria-label="Filter relevansi"
                  value={relevanceFilter}
                  onChange={(e) => {
                    setRelevanceFilter(e.target.value as "ALL" | DriverRelevanceCode);
                    setPage(1);
                  }}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
                >
                  <option value="ALL">Semua Relevansi</option>
                  <option value="primary">Utama</option>
                  <option value="secondary">Pendukung</option>
                  <option value="contextual">Kondisional</option>
                </select>

                <select
                  aria-label="Filter status data"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as typeof statusFilter);
                    setPage(1);
                  }}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="has_data">Ada Data Aktual</option>
                  <option value="no_data">Belum Ada Data</option>
                  <option value="reviewed">Kurasi Ditinjau</option>
                  <option value="draft">Kurasi Draft</option>
                </select>

                <div className="flex items-center gap-1">
                  <select
                    aria-label="Urutkan"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] text-[#0B1221]"
                  >
                    <option value="relevance">Urut: Relevansi</option>
                    <option value="name">Urut: Nama A–Z</option>
                    <option value="layer">Urut: Layer</option>
                    <option value="latest">Urut: Update Terbaru</option>
                  </select>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="shrink-0 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#E6ECF5]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                    <th className="px-3.5 py-2.5">Driver &amp; Target Mekanisme</th>
                    <th className="px-3 py-2.5">Relevansi</th>
                    <th className="hidden sm:table-cell px-2.5 py-2.5 text-center">Tren (16 Obs)</th>
                    <th className="px-3 py-2.5 text-right">Terakhir (Aktual)</th>
                    <th className="px-3 py-2.5 text-right">Visual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5]">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                        Tidak ada driver yang cocok dengan filter aktif.{" "}
                        {hasActiveFilter && (
                          <button type="button" onClick={resetFilters} className="font-semibold text-[#2563EB] underline">
                            Reset filter
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row) => {
                      const isSelected = row.driver.driverCode === effectiveSelectedCode;
                      const relMeta = row.relevance ? RELEVANCE_META[row.relevance] : null;
                      return (
                        <tr
                          key={row.driver.driverCode}
                          onClick={() => openDriverPanel(row.driver.driverCode)}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openDriverPanel(row.driver.driverCode);
                            }
                          }}
                          className={`cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB] ${
                            isSelected ? "bg-[#EBF2FA]/85" : "hover:bg-[#F8FAFD]"
                          }`}
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded border border-[#E6ECF5] bg-white px-1 py-0.5 font-mono text-[10px] font-semibold text-[#1E293B]">
                                L{row.driver.layer}
                              </span>
                              <span
                                className={`rounded border px-1 py-0 font-mono text-[9px] font-bold ${
                                  POLICY_STYLE[row.driver.updatePolicy ?? "MANUAL"].cls
                                }`}
                              >
                                {POLICY_STYLE[row.driver.updatePolicy ?? "MANUAL"].label}
                              </span>
                              {(row.driver.connectionStatus === "stale" ||
                                row.driver.connectionStatus === "error") &&
                                row.driver.updatePolicy === "AUTO" && (
                                  <span
                                    title={
                                      row.driver.connectionStatus === "error"
                                        ? "Sync terakhir gagal — observasi terakhir dipertahankan"
                                        : "Observasi AUTO kedaluwarsa"
                                    }
                                    className={`rounded px-1 py-0 text-[9px] font-semibold ${
                                      row.driver.connectionStatus === "error"
                                        ? "bg-[#FEF2F2] text-[#B91C1C]"
                                        : "bg-[#FFFBEB] text-[#92400E]"
                                    }`}
                                  >
                                    {row.driver.connectionStatus === "error" ? "Sync Error" : "Kedaluwarsa"}
                                  </span>
                                )}
                              <span className="font-semibold text-[#0B1221]">
                                {row.driver.driverName}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[#64748B]">
                              <span className="font-mono">{row.driver.unit} · {row.driver.frequency}</span>
                              {row.link?.targetMetricText && (
                                <span className="text-[#1E293B]">→ {row.link.targetMetricText}</span>
                              )}
                              {selectedSector === "ALL" && row.linkedSectorBadges.length > 0 && (
                                <span className="text-[#2563EB]">
                                  {row.linkedSectorBadges
                                    .slice(0, 2)
                                    .map((s) => `${s.sectorCode} · ${s.sectorName}`)
                                    .join(", ")}
                                  {row.linkedSectorBadges.length > 2 ? ` +${row.linkedSectorBadges.length - 2}` : ""}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {relMeta ? (
                              <div className="flex flex-col items-start gap-1">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${relMeta.badgeClass}`}>
                                  {relMeta.label}
                                </span>
                                {row.reviewStatus === "draft" && (
                                  <span className="text-[9px] font-medium uppercase tracking-wide text-[#B45309]">
                                    Draft kurasi
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="hidden sm:table-cell px-2.5 py-2.5 text-center">
                            <DriverMiniSparkline observations={row.driver.observations} />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                            {row.driver.latestValue !== null ? (
                              <div>
                                <div className="font-mono font-semibold text-[#0B1221]">
                                  {formatNullableNumber(row.driver.latestValue, { decimals: 2 })} {row.driver.unit}
                                </div>
                                <div className="text-[10px] text-[#64748B]">{row.driver.latestDate}</div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#94A3B8]">Belum ada data</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <span
                              className={`ieq-press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                isSelected
                                  ? "border-[#2563EB] bg-[#2563EB] text-white"
                                  : "border-[#E6ECF5] bg-white text-[#0B1221] hover:border-[#2563EB]/45"
                              }`}
                            >
                              <LineChartIcon className="h-3 w-3" />
                              Grafik
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2 text-[11px] text-[#64748B]">
              <div className="flex items-center gap-2 tabular-nums">
                <span>
                  Halaman <strong className="text-[#0B1221]">{safePage}</strong> / {totalPages} ({sectorTableRows.length} driver)
                </span>
                <select
                  aria-label="Baris per halaman"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value) as 10 | 20 | 50);
                    setPage(1);
                  }}
                  className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[11px]"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-medium text-[#0B1221] disabled:opacity-45"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-medium text-[#0B1221] disabled:opacity-45"
                >
                  Next
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT PANE (Desktop 5 cols ~42%): Sticky Interactive Chart & Detail Panel */}
          <aside className="hidden min-w-0 lg:block lg:col-span-5" aria-label="Panel detail driver">
            {renderDriverDetailPanel(false)}
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: PETA RELEVANSI (HEATMAP: VARIABEL vs 11 SEKTOR GICS)          */}
      {/* ===================================================================== */}
      {activeTab === "heatmap" && (
        <section className="space-y-3 rounded-xl border border-[#E6ECF5] bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0B1221]">
                Peta Relevansi: Variabel Ekonomi vs 11 Sektor GICS
              </h2>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded border border-[#2563EB]/30 bg-[#EBF2FA] px-2.5 py-1 text-[11px] text-[#0B1221]">
                <Info className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <span>
                  Warna menunjukkan <strong>tingkat relevansi analitis</strong> (Utama / Pendukung / Kondisional), <strong>bukan</strong> arah dampak positif atau negatif. Klik sel untuk membuka mekanisme.
                </span>
              </div>
            </div>

            {/* 4-State Relevance Legend */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded bg-[#0B1221]" /> Utama
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded border border-[#2563EB]/40 bg-[#93C5FD]/55" /> Pendukung
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded border border-dashed border-[#CBD5E1] bg-[#E6ECF5]/70" /> Kondisional
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded border border-[#E6ECF5] bg-[#F8FAFD]" /> Belum Dikurasi
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter kategori heatmap"
              value={heatCategory}
              onChange={(e) => setHeatCategory(e.target.value)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px]"
            >
              <option value="ALL">Semua Kategori ({heatmapData.vars.length} variabel)</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter status peninjauan heatmap"
              value={heatReviewFilter}
              onChange={(e) => setHeatReviewFilter(e.target.value as typeof heatReviewFilter)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px]"
            >
              <option value="ALL">Semua Status Kurasi (Ditinjau + Draft)</option>
              <option value="reviewed">Hanya Ditinjau (Reviewed)</option>
              <option value="draft">Hanya Kandidat Draft</option>
            </select>
          </div>

          {/* Clicked Heatmap Cell Explanation Panel */}
          {activeHeatCell && (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-[#0B1221] bg-[#F8FAFD] p-3.5 text-[12px]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#0B1221]">
                    {driverMap.get(activeHeatCell.driverCode)?.driverName ?? activeHeatCell.driverCode} ×{" "}
                    {activeHeatCell.sectorCode} · {activeHeatCell.sectorName}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${RELEVANCE_META[activeHeatCell.importance].badgeClass}`}>
                    {RELEVANCE_META[activeHeatCell.importance].label}
                  </span>
                  <span className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                    {activeHeatCell.reviewStatus === "reviewed" ? "Ditinjau" : "Draft"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#475569]">
                  {activeHeatCell.scenarioText && <span>Skenario: <strong>{activeHeatCell.scenarioText}</strong></span>}
                  {activeHeatCell.targetMetricText && <span>→ Target: <strong>{activeHeatCell.targetMetricText}</strong></span>}
                  <span>· Arah: <strong>{(DIRECTION_META[activeHeatCell.impactDirection] ?? DIRECTION_META.unknown).label}</strong></span>
                  <span>· Lag: <strong>{activeHeatCell.lagText || "Belum diketahui"}</strong></span>
                </div>
                {activeHeatCell.analyticalNote && (
                  <p className="text-[11px] text-[#64748B]">{activeHeatCell.analyticalNote}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSector(activeHeatCell.sectorCode);
                    setSelectedDriverCode(activeHeatCell.driverCode);
                    setActiveTab("sector");
                    setMobileSheetOpen(true);
                  }}
                  className="rounded bg-[#0B1221] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  Buka Grafik &amp; Detail →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveHeatCell(null)}
                  aria-label="Tutup detail sel"
                  className="rounded border border-[#CBD5E1] bg-white p-1 text-[#64748B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded border border-[#E6ECF5]">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold text-[#475569]">
                  <th className="sticky left-0 z-10 min-w-[200px] border-r border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2">
                    Variabel Makro / Komoditas / Kebijakan
                  </th>
                  {sectors.map((s) => (
                    <th key={s.code} className="min-w-[82px] px-1.5 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSector(s.code);
                          setActiveTab("sector");
                        }}
                        className="hover:text-[#2563EB] hover:underline"
                      >
                        <div className="font-mono text-[10px] text-[#2563EB]">{s.code}</div>
                        <div className="truncate max-w-[78px]" title={s.name}>
                          {s.name.split(" ")[0]}
                        </div>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {heatmapData.vars.slice(0, 45).map((drv) => (
                  <tr key={drv.driverCode} className="hover:bg-[#F8FAFD]">
                    <td className="sticky left-0 z-10 border-r border-[#E6ECF5] bg-white px-3 py-1.5">
                      <div className="font-semibold text-[#0B1221]">{drv.driverName}</div>
                      <div className="font-mono text-[9px] text-[#64748B]">
                        {drv.category} · {drv.unit}
                      </div>
                    </td>
                    {sectors.map((s) => {
                      const cell = heatmapData.linkLookup.get(`${drv.driverCode}::${s.code}`);
                      return (
                        <td key={s.code} className="p-1 text-center">
                          {cell ? (
                            <button
                              type="button"
                              onClick={() => setActiveHeatCell(cell)}
                              title={`${drv.driverName} × ${s.code} ${s.name}: ${RELEVANCE_META[cell.importance].label} (${cell.reviewStatus})`}
                              className={`w-full rounded border px-1 py-1 text-[10px] font-semibold transition-transform hover:scale-[1.03] ${
                                RELEVANCE_META[cell.importance].heatClass
                              }`}
                            >
                              {RELEVANCE_META[cell.importance].short}
                            </button>
                          ) : (
                            <span
                              title="Belum dikurasi pada sektor ini"
                              className="inline-block w-full rounded border border-[#F1F5F9] bg-[#F8FAFD] py-1 text-[10px] text-[#CBD5E1]"
                            >
                              —
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: MATRIKS & ALUR TRANSMISI (TABLE VIEW + FLOW VIEW)             */}
      {/* ===================================================================== */}
      {activeTab === "transmission" && (
        <section className="space-y-4 rounded-xl border border-[#E6ECF5] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0B1221]">
                Matriks &amp; Alur Transmisi 5-Layer ({filteredTransmissions.length} Hubungan Aktual)
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Menampilkan jalur kausal terdokumentasi di database (sumber → target, arah, lag, dan mekanisme ekonomi).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <GicsTreePicker
                maxDepth="sub_industry"
                compact
                placeholder="Semua Sektor"
                className="min-w-[180px]"
                value={txSectorFilter !== "ALL" ? { level: "sector", sectorCode: txSectorFilter } : { level: "all" }}
                onChange={(sel) => setTxSectorFilter(sel.sectorCode ?? "ALL")}
              />
              <select
                aria-label="Filter arah transmisi"
                value={txDirFilter}
                onChange={(e) => setTxDirFilter(e.target.value)}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px]"
              >
                <option value="ALL">Semua Arah</option>
                <option value="positive">Positif</option>
                <option value="negative">Negatif</option>
                <option value="mixed">Campuran</option>
              </select>
              <div className="ieq-seg text-[11px]">
                <button
                  type="button"
                  onClick={() => setTxViewMode("table")}
                  className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                    txViewMode === "table" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"
                  }`}
                >
                  Table View
                </button>
                <button
                  type="button"
                  onClick={() => setTxViewMode("flow")}
                  className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                    txViewMode === "flow" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"
                  }`}
                >
                  Flow View
                </button>
              </div>
            </div>
          </div>

          {txViewMode === "table" ? (
            <div className="overflow-x-auto rounded border border-[#E6ECF5]">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2">Source Driver</th>
                    <th className="px-3 py-2">Target Driver / Financial Outcome</th>
                    <th className="px-3 py-2">Arah</th>
                    <th className="px-3 py-2">Lag</th>
                    <th className="px-3 py-2">Sektor GICS</th>
                    <th className="px-3 py-2">Mekanisme</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5]">
                  {filteredTransmissions.map((t) => {
                    const dm = DIRECTION_META[t.direction] ?? DIRECTION_META.unknown;
                    return (
                      <tr key={t.id} className="align-top hover:bg-[#F8FAFD]">
                        <td className="px-3 py-2 whitespace-nowrap">
                          <Link
                            href={`/drivers/${t.sourceDriverCode}`}
                            className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                          >
                            L{t.sourceLayer} · {t.sourceDriverName}
                          </Link>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {t.targetDriverCode ? (
                            <Link
                              href={`/drivers/${t.targetDriverCode}`}
                              className="font-medium text-[#1E293B] hover:text-[#2563EB] hover:underline"
                            >
                              {t.targetDriverName}
                            </Link>
                          ) : (
                            <span className="rounded border border-[#059669]/30 bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                              L5 · {t.targetMetricName ?? t.targetMetricCode}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}>
                            {dm.symbol} {dm.label}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#64748B] whitespace-nowrap">
                          {t.typicalLagQuarters !== null ? `${t.typicalLagQuarters}Q` : "—"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {t.sectorCode ? (
                            <Link
                              href={`/sectors/${t.sectorCode}`}
                              className="font-medium text-[#2563EB] hover:underline"
                            >
                              {t.sectorCode} · {t.sectorName}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#475569] max-w-md">
                          {t.mechanismDescription}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-8">
                {filteredTransmissions.map((t) => {
                  const dm = DIRECTION_META[t.direction] ?? DIRECTION_META.unknown;
                  const active = selectedTxEdge?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTxEdge(t)}
                      className={`flex w-full flex-wrap items-center gap-2 rounded-md border p-3 text-left transition-colors ${
                        active
                          ? "border-[#0B1221] bg-[#EBF2FA]/70"
                          : "border-[#E6ECF5] bg-white hover:border-[#2563EB]"
                      }`}
                    >
                      <span className="rounded bg-[#0B1221] px-2 py-1 text-[11px] font-semibold text-white">
                        L{t.sourceLayer} · {t.sourceDriverName}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}>
                        {dm.symbol} {dm.label} · {t.typicalLagQuarters !== null ? `${t.typicalLagQuarters}Q` : "lag —"}
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#2563EB]" />
                      {t.targetDriverCode ? (
                        <span className="rounded border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[11px] font-semibold text-[#0B1221]">
                          {t.targetDriverName}
                          <span className="ml-1.5 text-[9px] font-normal text-[#8F6412]">(Jalur ke L5 belum lengkap)</span>
                        </span>
                      ) : (
                        <span className="rounded border border-[#059669]/40 bg-[#ECFDF5] px-2 py-1 text-[11px] font-semibold text-[#166534]">
                          L5 · {t.targetMetricName ?? t.targetMetricCode}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-4 lg:col-span-4">
                {selectedTxEdge ? (
                  <div className="space-y-2.5 text-[12px]">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Detail Mekanisme Jalur Terpilih
                    </div>
                    <div className="font-semibold text-[#0B1221]">
                      {selectedTxEdge.sourceDriverName} →{" "}
                      {selectedTxEdge.targetDriverName ?? selectedTxEdge.targetMetricName ?? selectedTxEdge.targetMetricCode}
                    </div>
                    <p className="text-[12px] leading-relaxed text-[#475569]">
                      {selectedTxEdge.mechanismDescription}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                      {selectedTxEdge.sectorCode && (
                        <Link
                          href={`/sectors/${selectedTxEdge.sectorCode}`}
                          className="rounded border border-[#CBD5E1] bg-white px-2 py-1 font-medium text-[#2563EB] hover:underline"
                        >
                          Sektor {selectedTxEdge.sectorCode} · {selectedTxEdge.sectorName}
                        </Link>
                      )}
                      <Link
                        href={`/drivers/${selectedTxEdge.sourceDriverCode}`}
                        className="rounded bg-[#0B1221] px-2.5 py-1 font-semibold text-white hover:bg-[#1E293B]"
                      >
                        Buka Detail Driver →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#64748B]">Klik salah satu jalur di kiri untuk melihat mekanisme ekonomi.</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: PEER COHORTS IDX (WITH LOGO + DIRECT /COMPARE)                 */}
      {/* ===================================================================== */}
      {activeTab === "peers" && (
        <section className="space-y-3">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {peerCohorts.map((pg) => {
              const directTickers = pg.members.slice(0, 8).map((m) => m.ticker);
              const needsPicker = pg.members.length > 8;
              return (
                <div
                  key={pg.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E6ECF5] bg-white p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[#0B1221]">{pg.name}</h3>
                      <span className="shrink-0 rounded bg-[#F6F8FC] px-2 py-0.5 text-[11px] font-semibold text-[#1E293B] tabular-nums">
                        {pg.memberCount} emiten
                      </span>
                    </div>
                    {pg.description && (
                      <p className="mt-1 text-[11px] text-[#64748B]">{pg.description}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {pg.members.slice(0, 8).map((m) => (
                        <Link
                          key={m.ticker}
                          href={`/companies/${m.ticker}`}
                          className="inline-flex items-center gap-1 rounded border border-[#E6ECF5] bg-[#F8FAFD] px-1.5 py-1 font-mono text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]"
                        >
                          <CompanyLogo
                            ticker={m.ticker}
                            name={m.name}
                            sectorCode={m.sectorCode}
                            logoUrl={m.logoUrl}
                            size="xs"
                          />
                          <span>{m.ticker}</span>
                        </Link>
                      ))}
                      {pg.members.length > 8 && (
                        <span className="inline-flex items-center rounded bg-[#F1F5F9] px-2 py-1 text-[10px] font-semibold text-[#64748B]">
                          +{pg.members.length - 8} lainnya
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCohortPicker(pg);
                        setPickedTickers(directTickers);
                      }}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline"
                    >
                      Lihat Anggota ({pg.memberCount})
                    </button>
                    {needsPicker ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCohortPicker(pg);
                          setPickedTickers(directTickers);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-[#0B1221] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                      >
                        <Scale className="h-3 w-3" /> Pilih &amp; Bandingkan
                      </button>
                    ) : (
                      <Link
                        href={`/compare?tickers=${encodeURIComponent(directTickers.join(","))}`}
                        className="inline-flex items-center gap-1 rounded bg-[#0B1221] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                      >
                        <Scale className="h-3 w-3" /> Bandingkan Peer →
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* MOBILE FULL-SCREEN DRIVER DETAIL SHEET (< lg) */}
      {mobileSheetOpen && activeTab === "sector" && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Detail Driver Layar Penuh"
        >
          {renderDriverDetailPanel(true)}
        </div>
      )}

      {/* PEER COHORT MEMBER PICKER MODAL */}
      {cohortPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setCohortPicker(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#E6ECF5] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-[15.5px] font-extrabold text-[#0B1221]">{cohortPicker.name}</h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Pilih 2 hingga 8 emiten untuk dibandingkan di Comparison Center ({pickedTickers.length}/8 terpilih).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCohortPicker(null)}
                aria-label="Tutup dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF5] text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto">
              {cohortPicker.members.map((m) => {
                const checked = pickedTickers.includes(m.ticker);
                return (
                  <label
                    key={m.ticker}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E6ECF5] px-3 py-2 text-[12px] hover:bg-[#F8FAFD]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && pickedTickers.length >= 8}
                        onChange={(e) => {
                          if (e.target.checked) setPickedTickers((prev) => [...prev, m.ticker]);
                          else setPickedTickers((prev) => prev.filter((x) => x !== m.ticker));
                        }}
                        className="accent-[#2563EB]"
                      />
                      <CompanyLogo ticker={m.ticker} name={m.name} sectorCode={m.sectorCode} logoUrl={m.logoUrl} size="xs" />
                      <span className="font-mono font-bold text-[#0B1221]">{m.ticker}</span>
                      <span className="truncate text-[#475569]">{m.name}</span>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCohortPicker(null)}
                className="ieq-press rounded-[9px] border border-[#E6ECF5] px-3.5 py-1.5 text-[12px] font-semibold text-[#475569] hover:bg-[#F8FAFD]"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={pickedTickers.length < 2}
                onClick={() => {
                  router.push(`/compare?tickers=${encodeURIComponent(pickedTickers.join(","))}`);
                }}
                className="ieq-press rounded-[9px] bg-[#2563EB] px-4 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-45"
              >
                Bandingkan {pickedTickers.length} Emiten →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KELOLA DATA FLEXIBLE INPUT MODAL */}
      {managerModal.open && (
        <DriverDataManagerModal
          initialTab={managerModal.tab}
          initialDriverCode={managerModal.driverCode}
          initialSectorCode={managerModal.sectorCode}
          isAdmin={isAdmin}
          drivers={drivers}
          sectors={sectors}
          sectorLinks={sectorLinks}
          importBatches={importBatches}
          onClose={() => setManagerModal({ open: false, tab: "observations" })}
          onSaved={(msg) => {
            setManagerModal({ open: false, tab: "observations" });
            pushToast({ tone: "success", title: "Data driver diperbarui", description: msg });
            router.refresh();
          }}
        />
      )}
      {showRebalanceModal && (
        <DriverRebalanceModal
          isAdmin={isAdmin}
          onClose={() => setShowRebalanceModal(false)}
          onApplied={() => {
            pushToast({ tone: "success", title: "Audit blueprint diterapkan" });
            router.refresh();
          }}
        />
      )}
      {showPolicyModal && (
        <DriverPolicyModal
          isAdmin={isAdmin}
          canEdit={canEdit}
          initialSectorCode={selectedSector}
          onClose={() => setShowPolicyModal(false)}
          onOpenManualInput={(driverCode) => {
            setShowPolicyModal(false);
            setManagerModal({
              open: true,
              tab: "observations",
              driverCode,
              sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
            });
          }}
          onUpdated={(msg) => {
            if (msg) pushToast({ tone: "success", title: "Kebijakan update diperbarui", description: msg });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
