"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  Grid3X3,
  Info,
  LineChart as LineChartIcon,
  MoreHorizontal,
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

  // Inline expandable Driver detail row state (single open accordion at a time)
  const [expandedDriverCode, setExpandedDriverCode] = useState<string | null>(
    initialDriverCode ?? null
  );
  const [panelTab, setPanelTab] = useState<"chart" | "data" | "mechanism">("chart");
  const [chartRange, setChartRange] = useState<DriverRangePreset>("3Y");

  // Compact header & 30/70 resizable split layout state (Ringkas default for 100%-zoom fit-to-screen)
  const [headerDensity, setHeaderDensity] = useState<"compact" | "full">("compact");
  const [descExpanded, setDescExpanded] = useState(false);
  const [infoDataOpen, setInfoDataOpen] = useState(false);
  const [actionOverflowOpen, setActionOverflowOpen] = useState(false);
  const [leftPanePct, setLeftPanePct] = useState(30);
  const [chartFullWidth, setChartFullWidth] = useState(false);
  const [viewportSize, setViewportSize] = useState({ width: 1440, height: 820 });
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const actionOverflowRef = useRef<HTMLDivElement | null>(null);

  // Track viewport width & height dynamically for true 100%-zoom desktop fit-to-screen sizing
  useEffect(() => {
    function syncViewport() {
      if (typeof window !== "undefined") {
        setViewportSize({ width: window.innerWidth, height: window.innerHeight });
      }
    }
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  const isMdUpViewport = viewportSize.width >= 768;

  // Close mobile action overflow menu on outside click
  useEffect(() => {
    if (!actionOverflowOpen) return;
    function onDocClick(e: MouseEvent) {
      if (actionOverflowRef.current && !actionOverflowRef.current.contains(e.target as Node)) {
        setActionOverflowOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [actionOverflowOpen]);

  // Pointer drag resize for 30/70 vertical divider (clamped cleanly 22%–48%)
  useEffect(() => {
    if (!isDraggingSplit) return;
    function onMove(e: PointerEvent) {
      const box = splitContainerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((e.clientX - box.left) / box.width) * 100;
      setLeftPanePct(Math.round(Math.min(48, Math.max(22, pct))));
    }
    function onUp() {
      setIsDraggingSplit(false);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [isDraggingSplit]);

  // Exact fit-to-screen plot height budget on desktop 100% zoom (1280x720, 1366x768, 1440x900, 1920x1080)
  // Accounts for sticky topbar (52px) + parent row (~70px) + compact header/tabs/toolbar/footer (~340px)
  const fitPlotHeightPx = useMemo(() => {
    const vh = viewportSize.height;
    if (viewportSize.width < 1024) {
      return Math.max(230, Math.min(320, Math.round(vh * 0.34)));
    }
    const maxCap = vh >= 1020 ? 420 : vh >= 880 ? 355 : 300;
    const base = Math.max(210, Math.min(maxCap, vh - 460));
    return headerDensity === "full" ? Math.min(480, base + 65) : base;
  }, [viewportSize.height, viewportSize.width, headerDensity]);

  // Matching max-height for Left Impact container so long impact notes scroll internally
  const splitPanelMaxHeightPx = fitPlotHeightPx + 110;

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
    if (expandedDriverCode) next.set("driver", expandedDriverCode);
    else next.delete("driver");
    const qs = next.toString();
    const targetUrl = qs ? `/drivers?${qs}` : "/drivers";
    window.history.replaceState(null, "", targetUrl);
  }, [selectedSector, activeTab, layerFilter, expandedDriverCode, searchParams]);

  // Escape key closes modals, heatmap popover, or expanded inline driver panel cleanly
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (cohortPicker) setCohortPicker(null);
        else if (activeHeatCell) setActiveHeatCell(null);
        else if (expandedDriverCode) setExpandedDriverCode(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cohortPicker, activeHeatCell, expandedDriverCode]);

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

  // Auto-jump pagination if a driver is expanded via URL param or Heatmap shortcut
  useEffect(() => {
    if (!expandedDriverCode) return;
    const idx = sectorTableRows.findIndex((r) => r.driver.driverCode === expandedDriverCode);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / pageSize) + 1;
      if (targetPage !== page) setPage(targetPage);
    }
  }, [expandedDriverCode, sectorTableRows, pageSize, page]);

  // Fast lookups for expanded driver panel
  const linksByDriverMap = useMemo(() => {
    const map = new Map<string, WorkspaceSectorDriverLink[]>();
    for (const l of sectorLinks) {
      const list = map.get(l.driverCode) ?? [];
      list.push(l);
      map.set(l.driverCode, list);
    }
    return map;
  }, [sectorLinks]);

  const transmissionsByDriverMap = useMemo(() => {
    const map = new Map<string, WorkspaceTransmissionEdge[]>();
    for (const t of transmissions) {
      if (t.sourceDriverCode) {
        const list = map.get(t.sourceDriverCode) ?? [];
        list.push(t);
        map.set(t.sourceDriverCode, list);
      }
      if (t.targetDriverCode && t.targetDriverCode !== t.sourceDriverCode) {
        const list = map.get(t.targetDriverCode) ?? [];
        list.push(t);
        map.set(t.targetDriverCode, list);
      }
    }
    return map;
  }, [transmissions]);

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

  function toggleDriverRow(
    code: string,
    preferredTab?: "chart" | "data" | "mechanism"
  ) {
    if (expandedDriverCode === code) {
      if (preferredTab && panelTab !== preferredTab) {
        setPanelTab(preferredTab);
      } else {
        setExpandedDriverCode(null);
      }
      return;
    }
    setExpandedDriverCode(code);
    setPanelTab(preferredTab ?? "chart");
    setDescExpanded(false);
    setInfoDataOpen(false);
    setActionOverflowOpen(false);
    // Align opened row cleanly near top of viewport so compact header + 30/70 panel fits 100% in one desktop screen
    window.setTimeout(() => {
      const rowEl = document.querySelector(`[data-driver-row="${code}"]`);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 40);
  }

  function resetDetailLayout() {
    setLeftPanePct(30);
    setChartFullWidth(false);
    setHeaderDensity("compact");
    setDescExpanded(false);
    setInfoDataOpen(false);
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

  // Full-width Inline Expandable Detail Driver Panel — Compact Header + 30/70 Resizable Split (Fit-to-Screen @ 100% Zoom)
  function renderInlineDriverDetailPanel(
    driver: WorkspaceDriverMaster,
    sectorLink: WorkspaceSectorDriverLink | null
  ) {
    const freshness = computeFreshnessStatus(driver.latestDate, driver.frequency);
    const driverAllLinks = linksByDriverMap.get(driver.driverCode) ?? [];
    const driverTransmissions = transmissionsByDriverMap.get(driver.driverCode) ?? [];
    const policy = driver.updatePolicy ?? "MANUAL";
    const connMeta =
      CONNECTION_LABEL[driver.connectionStatus ?? "manual_only"] ??
      CONNECTION_LABEL.manual_only;
    const isFullHeader = headerDensity === "full";
    const showInfoBlock = isFullHeader || infoDataOpen;
    const hasLongDesc = Boolean(driver.description && driver.description.length > 105);
    const hasSyncAlert =
      driver.connectionStatus === "error" ||
      (policy === "AUTO" && driver.connectionStatus === "stale");
    const hasCustomLayout =
      leftPanePct !== 30 || chartFullWidth || headerDensity !== "compact";

    return (
      <div
        role="region"
        aria-label={`Detail driver ${driver.driverName}`}
        className="ieq-expand-panel rounded-xl border border-[#2563EB]/30 border-t-[3px] border-t-[#2563EB] bg-white p-3 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.16),0_2px_8px_rgba(37,99,235,0.08)] sm:p-4"
      >
        {/* COMPACT HEADER: Single-line badges, proportional title, 1-line metadata, collapsible description & Info Data, top-right actions */}
        <div className="space-y-2 border-b border-[#E6ECF5] pb-2.5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              {/* Row 1: Combined Badges (Level, Category, ID, Freshness, Mode, Connection) */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="rounded bg-[#0B1221] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  L{driver.layer}
                </span>
                <span className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                  {driver.category}
                </span>
                <span className="ieq-mono-pill py-0 text-[10px] font-semibold text-[#2563EB]">
                  {driver.driverCode}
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
                  className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${POLICY_STYLE[policy].cls}`}
                >
                  {POLICY_STYLE[policy].label}
                  {policy === "AUTO" ? ` · ${driver.syncSchedule ?? "manual"}` : ""}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${connMeta.cls}`}
                >
                  {connMeta.label}
                </span>
              </div>

              {/* Row 2: Proportional Title + Single-Line Metadata */}
              <div className="flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-3">
                <h3 className="font-display text-[15px] font-extrabold leading-snug tracking-[-0.02em] text-[#0B1221] sm:text-[16.5px]">
                  {driver.driverName}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#475569]">
                  <span>
                    Satuan: <strong className="font-mono text-[#0B1221]">{driver.unit}</strong>
                  </span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span>
                    Frekuensi: <strong className="text-[#0B1221]">{driver.frequency}</strong>
                  </span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span>
                    Sumber:{" "}
                    <strong className="font-medium text-[#0B1221]">
                      {driver.sourceName || "Tier 1/2"}
                    </strong>
                  </span>
                  <button
                    type="button"
                    aria-expanded={showInfoBlock}
                    onClick={() => setInfoDataOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0 text-[10.5px] font-semibold transition-colors ${
                      hasSyncAlert
                        ? "border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]"
                        : showInfoBlock
                          ? "border-[#2563EB]/40 bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E6ECF5] bg-[#F8FAFD] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0B1221]"
                    }`}
                  >
                    <Info className="h-3 w-3" />
                    <span>Info Data</span>
                    {showInfoBlock ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>

              {/* Row 3: Clamped Description (1 line in Ringkas mode with Selengkapnya toggle) */}
              {driver.description && (
                <div className="flex items-baseline gap-x-2 text-[11.5px] leading-snug text-[#475569]">
                  <p
                    className={
                      !isFullHeader && !descExpanded
                        ? "line-clamp-1 min-w-0 flex-1"
                        : "min-w-0 flex-1"
                    }
                  >
                    {driver.description}
                  </p>
                  {!isFullHeader && hasLongDesc && (
                    <button
                      type="button"
                      onClick={() => setDescExpanded((prev) => !prev)}
                      className="shrink-0 text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      {descExpanded ? "Ringkas" : "Selengkapnya"}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Top-Right Compact Action Buttons (+ Overflow Menu on Small Screens) */}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setManagerModal({
                      open: true,
                      tab: "observations",
                      driverCode: driver.driverCode,
                      sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
                    })
                  }
                  className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#2563EB]/35 bg-[#EFF6FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Input / Edit Observasi</span>
                  <span className="sm:hidden">Input</span>
                </button>
              )}

              <Link
                href={`/drivers/${driver.driverCode}${
                  selectedSector !== "ALL" ? `?fromSector=${selectedSector}` : ""
                }`}
                className="ieq-press hidden items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB] sm:inline-flex"
              >
                <span>Halaman Detail</span>
                <ExternalLink className="h-3 w-3" />
              </Link>

              {/* Compact Overflow Menu for Small Screens (< sm) */}
              <div className="relative sm:hidden" ref={actionOverflowRef}>
                <button
                  type="button"
                  aria-label="Menu aksi tambahan"
                  aria-expanded={actionOverflowOpen}
                  onClick={() => setActionOverflowOpen((prev) => !prev)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569]"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {actionOverflowOpen && (
                  <div className="absolute right-0 z-40 mt-1 w-48 rounded-lg border border-[#E5E7EB] bg-white p-1 shadow-xl">
                    <Link
                      href={`/drivers/${driver.driverCode}${
                        selectedSector !== "ALL" ? `?fromSector=${selectedSector}` : ""
                      }`}
                      onClick={() => setActionOverflowOpen(false)}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Halaman Detail</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setInfoDataOpen((prev) => !prev);
                        setActionOverflowOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:bg-[#F8FAFD]"
                    >
                      <Info className="h-3.5 w-3.5" />
                      <span>{infoDataOpen ? "Sembunyikan Info Data" : "Tampilkan Info Data"}</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setExpandedDriverCode(null)}
                aria-label={`Tutup detail ${driver.driverName}`}
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-1 text-[11.5px] font-semibold text-[#475569] hover:border-[#CBD5E1] hover:bg-white hover:text-[#0B1221]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          {/* Collapsible Info Data Disclosure (Connector, Sync Policy & Manual Input Notes) */}
          {showInfoBlock && (
            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px] text-[#475569] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0B1221]">
                  Info Data &amp; Konektor ({POLICY_STYLE[policy].label} · {connMeta.label})
                </span>
                {driver.lastSyncAt && (
                  <span className="font-mono text-[10.5px] text-[#64748B] tabular-nums">
                    Sync terakhir: {driver.lastSyncAt.slice(0, 16).replace("T", " ")}Z
                  </span>
                )}
              </div>
              {driver.policyReason && (
                <p className="leading-relaxed text-[#475569]">{driver.policyReason}</p>
              )}
              {hasSyncAlert && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[#92400E]">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {driver.connectionStatus === "error"
                        ? `Sync gagal (${driver.lastSyncError || "koneksi bermasalah"}). Observasi terakhir tetap dipertahankan.`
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
                          driverCode: driver.driverCode,
                          sectorCode: selectedSector !== "ALL" ? selectedSector : undefined,
                        })
                      }
                      className="rounded border border-[#D97706] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                    >
                      Perbarui Manual
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Compact Tab Bar + Ringkas/Lengkap Toggle + Observation Count & Latest Date */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="ieq-seg flex-wrap" role="tablist" aria-label="Tab Detail Driver">
              {(
                [
                  { id: "chart", label: "Grafik" },
                  { id: "data", label: `Data (${driver.observationCount})` },
                  { id: "mechanism", label: "Mekanisme" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={panelTab === t.id}
                  onClick={() => setPanelTab(t.id)}
                  className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                    panelTab === t.id
                      ? "bg-white text-[#0B1221] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="inline-flex items-center rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-0.5 text-[10.5px]"
                role="radiogroup"
                aria-label="Mode kepadatan tampilan detail"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={headerDensity === "compact"}
                  onClick={() => setHeaderDensity("compact")}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    headerDensity === "compact"
                      ? "bg-white text-[#0B1221] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  Ringkas
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={headerDensity === "full"}
                  onClick={() => setHeaderDensity("full")}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    headerDensity === "full"
                      ? "bg-white text-[#0B1221] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0B1221]"
                  }`}
                >
                  Lengkap
                </button>
              </div>

              <span className="font-mono text-[10.5px] text-[#64748B] tabular-nums">
                {driver.observationCount > 0 ? (
                  <>
                    {driver.observationCount} obs ·{" "}
                    <span className="whitespace-nowrap">Terbaru {driver.latestDate ?? "—"}</span>
                  </>
                ) : (
                  "0 obs aktual"
                )}
              </span>
            </div>
          </div>
        </div>

        {/* PANEL BODY */}
        <div className="pt-3">
          {panelTab === "chart" && (
            <div
              ref={splitContainerRef}
              className={`flex flex-col gap-3 ${
                !chartFullWidth ? "lg:flex-row lg:items-stretch lg:gap-0" : ""
              } ${isDraggingSplit ? "select-none" : ""}`}
            >
              {/* LEFT CONTAINER (~30% on Desktop, full-width below Chart on Tablet/Mobile): Impact & Keterangan */}
              {!chartFullWidth && (
                <aside
                  aria-label="Impact dan Keterangan Driver"
                  style={
                    {
                      "--left-pane-w": `${leftPanePct}%`,
                      "--split-max-h": `${splitPanelMaxHeightPx}px`,
                    } as React.CSSProperties
                  }
                  className="order-2 w-full min-w-0 shrink-0 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3.5 text-[11.5px] space-y-3 lg:order-1 lg:w-[var(--left-pane-w)] lg:min-w-[235px] lg:max-h-[var(--split-max-h)] lg:overflow-y-auto"
                >
                  {sectorLink ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-1.5">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                            Impact &amp; Keterangan
                          </div>
                          <div className="mt-0.5 font-display text-[13px] font-bold text-[#0B1221]">
                            {sectorLink.sectorCode} · {sectorLink.sectorName}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              RELEVANCE_META[sectorLink.importance].badgeClass
                            }`}
                          >
                            {RELEVANCE_META[sectorLink.importance].label}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              sectorLink.reviewStatus === "reviewed"
                                ? "border-[#059669]/30 bg-[#ECFDF5] text-[#166534]"
                                : "border-[#D97706]/40 bg-[#FFFBF0] text-[#8F6412]"
                            }`}
                          >
                            {sectorLink.reviewStatus === "reviewed" ? "Ditinjau" : "Draft"}
                          </span>
                        </div>
                      </div>

                      {/* Target Mekanisme */}
                      {(sectorLink.scenarioText || sectorLink.targetMetricText) && (
                        <div className="space-y-1.5 rounded-lg border border-[#E6ECF5] bg-white p-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                            Target Mekanisme
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {sectorLink.scenarioText && (
                              <span className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 font-medium text-[#0B1221]">
                                {sectorLink.scenarioText}
                              </span>
                            )}
                            {sectorLink.targetMetricText && (
                              <>
                                <ArrowRight className="h-3 w-3 shrink-0 text-[#64748B]" />
                                <span className="rounded bg-[#EBF2FA] px-2 py-0.5 font-semibold text-[#0B1221]">
                                  {sectorLink.targetMetricText}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Arah Dampak & Lag */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                            (
                              DIRECTION_META[sectorLink.impactDirection] ??
                              DIRECTION_META.unknown
                            ).badgeClass
                          }`}
                        >
                          {(
                            DIRECTION_META[sectorLink.impactDirection] ??
                            DIRECTION_META.unknown
                          ).symbol}{" "}
                          {(
                            DIRECTION_META[sectorLink.impactDirection] ??
                            DIRECTION_META.unknown
                          ).label}
                        </span>
                        <span className="rounded border border-[#E6ECF5] bg-white px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#475569] tabular-nums">
                          Lag: {sectorLink.lagText || "Belum diketahui"}
                        </span>
                      </div>

                      {/* Penjelasan Dampak */}
                      {sectorLink.analyticalNote && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                            Penjelasan Dampak
                          </div>
                          <p className="leading-relaxed text-[#334155]">
                            {sectorLink.analyticalNote}
                          </p>
                        </div>
                      )}

                      {/* Jalur Bersyarat */}
                      {sectorLink.impactChannels && (
                        <div className="space-y-1.5 border-t border-[#E6ECF5] pt-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                            Jalur Bersyarat
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {(
                              [
                                ["revenue", "Pendapatan"],
                                ["cost", "Biaya"],
                                ["balanceSheet", "Neraca"],
                                ["valuation", "Valuasi"],
                              ] as const
                            ).map(([k, lbl]) => {
                              const dir = sectorLink.impactChannels?.[k];
                              if (!dir || dir === "neutral") return null;
                              const cls =
                                dir === "positive"
                                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                                  : dir === "negative"
                                    ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                                    : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
                              return (
                                <span
                                  key={k}
                                  className={`rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${cls}`}
                                >
                                  {lbl}: {dir === "positive" ? "+" : dir === "negative" ? "−" : "±"}
                                </span>
                              );
                            })}
                          </div>
                          {sectorLink.impactChannels.conditionNote && (
                            <p className="text-[11px] leading-relaxed text-[#475569]">
                              {sectorLink.impactChannels.conditionNote}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Keterangan Tambahan (Sektor Terkait Lain & Jalur Transmisi) */}
                      {(driverAllLinks.length > 1 || driverTransmissions.length > 0) && (
                        <details className="rounded-lg border border-[#E6ECF5] bg-white p-2.5">
                          <summary className="cursor-pointer text-[11px] font-semibold text-[#0B1221]">
                            Keterangan Tambahan ({driverAllLinks.length} sektor ·{" "}
                            {driverTransmissions.length} transmisi)
                          </summary>
                          <div className="mt-2 space-y-1.5 text-[11px] text-[#475569]">
                            {driverAllLinks.length > 1 && (
                              <div className="flex flex-wrap gap-1">
                                {driverAllLinks.map((l) => (
                                  <button
                                    key={l.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedSector(l.sectorCode);
                                      setPage(1);
                                    }}
                                    className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-1.5 py-0.5 text-[10px] font-medium text-[#1E293B] hover:border-[#2563EB] hover:text-[#2563EB]"
                                  >
                                    {l.sectorCode} · {l.sectorName}
                                  </button>
                                ))}
                              </div>
                            )}
                            {driverTransmissions.slice(0, 3).map((t) => (
                              <div
                                key={t.id}
                                className="rounded border border-[#F1F5F9] bg-[#F8FAFD] px-2 py-1 text-[10.5px]"
                              >
                                <span className="font-semibold text-[#0B1221]">
                                  → {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode}
                                </span>{" "}
                                {t.typicalLagQuarters !== null ? `(Lag ${t.typicalLagQuarters}Q)` : ""}
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Impact &amp; Keterangan
                      </div>
                      <p className="leading-relaxed text-[#475569]">
                        {driver.description ||
                          "Pilih salah satu sektor GICS spesifik untuk melihat pemetaan dampak target mekanisme secara langsung."}
                      </p>
                      {driverAllLinks.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                            Sektor Terhubung ({driverAllLinks.length})
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {driverAllLinks.map((l) => (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() => {
                                  setSelectedSector(l.sectorCode);
                                  setPage(1);
                                }}
                                className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                              >
                                {l.sectorCode} · {l.sectorName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              )}

              {/* DRAGGABLE VERTICAL RESIZE DIVIDER (Desktop lg+ only) */}
              {!chartFullWidth && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Tarik untuk mengubah lebar panel Impact dan Chart"
                  aria-valuemin={22}
                  aria-valuemax={48}
                  aria-valuenow={leftPanePct}
                  tabIndex={0}
                  title="Tarik kiri/kanan untuk mengatur lebar panel (klik ganda untuk reset 30/70)"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setIsDraggingSplit(true);
                  }}
                  onDoubleClick={() => setLeftPanePct(30)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      setLeftPanePct((p) => Math.max(22, p - 2));
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault();
                      setLeftPanePct((p) => Math.min(48, p + 2));
                    } else if (e.key === "Home") {
                      e.preventDefault();
                      setLeftPanePct(30);
                    }
                  }}
                  className="group hidden w-3.5 shrink-0 cursor-col-resize items-center justify-center focus:outline-none lg:order-2 lg:flex"
                >
                  <span
                    className={`h-12 w-1 rounded-full transition-colors ${
                      isDraggingSplit
                        ? "bg-[#2563EB]"
                        : "bg-[#CBD5E1] group-hover:bg-[#2563EB] group-focus-visible:bg-[#2563EB]"
                    }`}
                  />
                </div>
              )}

              {/* RIGHT CONTAINER (~70% on Desktop, FIRST on Tablet/Mobile): Chart Preview */}
              <div className="order-1 min-w-0 flex-1 lg:order-3">
                <InteractiveDriverChart
                  driverCode={driver.driverCode}
                  driverName={driver.driverName}
                  unit={driver.unit}
                  frequency={driver.frequency}
                  defaultChartType={
                    sectorLink?.recommendedChartType ?? driver.defaultChartType
                  }
                  sourceLabel={driver.sourceName}
                  observations={driver.observations}
                  range={chartRange}
                  onRangeChange={setChartRange}
                  canEdit={canEdit}
                  onOpenInput={() =>
                    setManagerModal({
                      open: true,
                      tab: "observations",
                      driverCode: driver.driverCode,
                    })
                  }
                  comparableSeries={comparableSeries}
                  compact={false}
                  fitHeightPx={fitPlotHeightPx}
                  denseToolbar
                  isChartExpanded={chartFullWidth}
                  onToggleChartExpand={() => setChartFullWidth((prev) => !prev)}
                  showResetLayout={hasCustomLayout}
                  onResetLayout={resetDetailLayout}
                />
              </div>
            </div>
          )}

          {panelTab === "data" && (
            <div className="space-y-3">
              {driver.observations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-6 text-center text-[12.5px] text-[#64748B]">
                  Belum ada baris observasi historis untuk{" "}
                  <strong className="font-mono text-[#0B1221]">{driver.driverCode}</strong>.
                  <p className="mt-1 text-[11.5px]">
                    Data kosong ditampilkan secara jujur tanpa angka simulasi atau estimasi buatan.
                  </p>
                  {canEdit && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setManagerModal({
                            open: true,
                            tab: "observations",
                            driverCode: driver.driverCode,
                          })
                        }
                        className="ieq-press rounded-lg bg-[#0B1221] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                      >
                        + Input Observasi Sekarang
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="max-h-96 overflow-auto rounded-lg border border-[#E6ECF5]">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead className="sticky top-0 bg-[#F8FAFD] text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                      <tr className="border-b border-[#E6ECF5]">
                        <th className="px-3.5 py-2.5">Tanggal</th>
                        <th className="px-3.5 py-2.5 text-right">Nilai ({driver.unit})</th>
                        <th className="px-3.5 py-2.5">Revisi</th>
                        <th className="px-3.5 py-2.5">Sumber</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {[...driver.observations].reverse().map((o) => (
                        <tr
                          key={`${o.observationDate}-${o.revisionNo}`}
                          className="hover:bg-[#F8FAFD]"
                        >
                          <td className="px-3.5 py-2 font-mono text-[#0B1221] tabular-nums">
                            {o.observationDate}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono font-semibold text-[#0B1221] tabular-nums">
                            {o.value !== null
                              ? formatNullableNumber(o.value, { decimals: 2 })
                              : "—"}
                          </td>
                          <td className="px-3.5 py-2 font-mono text-[#64748B]">
                            v{o.revisionNo}
                          </td>
                          <td className="px-3.5 py-2 text-[#64748B]">
                            {o.sourceName || driver.sourceName || "—"}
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
            <div className="space-y-4 text-[12.5px]">
              {driver.description && (
                <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Definisi Variabel
                  </div>
                  <p className="mt-1 leading-relaxed text-[#0B1221]">{driver.description}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Sektor GICS Terhubung ({driverAllLinks.length})
                  </div>
                  {driverAllLinks.length === 0 ? (
                    <p className="mt-2 text-[12px] text-[#64748B]">
                      Belum terhubung ke sektor GICS tertentu.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {driverAllLinks.map((l) => (
                        <div
                          key={l.id}
                          className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSector(l.sectorCode);
                                setPage(1);
                              }}
                              className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                            >
                              {l.sectorCode} · {l.sectorName}
                            </button>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${RELEVANCE_META[l.importance].badgeClass}`}
                            >
                              {RELEVANCE_META[l.importance].label}
                            </span>
                          </div>
                          {l.targetMetricText && (
                            <div className="mt-1 text-[11px] font-medium text-[#1E293B]">
                              Target: {l.targetMetricText} · Lag: {l.lagText || "Belum diketahui"}
                            </div>
                          )}
                          {l.analyticalNote && (
                            <p className="mt-1 text-[11.5px] leading-relaxed text-[#475569]">
                              {l.analyticalNote}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Jalur Transmisi Tercatat ({driverTransmissions.length})
                  </div>
                  {driverTransmissions.length === 0 ? (
                    <p className="mt-2 text-[12px] text-[#64748B]">
                      Belum ada jalur transmisi eksplisit untuk variabel ini.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {driverTransmissions.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-lg border border-[#E6ECF5] bg-white p-3 text-[12px]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0B1221]">
                            <span>{t.sourceDriverName}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span className="text-[#059669]">
                              {t.targetDriverName ?? t.targetMetricName ?? t.targetMetricCode}
                            </span>
                            <span className="ml-auto font-mono text-[10.5px] text-[#64748B]">
                              Lag: {t.typicalLagQuarters !== null ? `${t.typicalLagQuarters}Q` : "—"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-[#64748B]">
                            {t.mechanismDescription}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-1">
                <Link
                  href={`/drivers/${driver.driverCode}${
                    selectedSector !== "ALL" ? `?fromSector=${selectedSector}` : ""
                  }`}
                  className="ieq-press inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1221] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <span>Buka Halaman Detail &amp; Emiten IDX Terkait →</span>
                </Link>
              </div>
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
                  setExpandedDriverCode(null);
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
                      driverCode: expandedDriverCode ?? sectorTableRows[0]?.driver.driverCode,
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
      {/* TAB 1: FULL-WIDTH DRIVER TABLE + INLINE EXPANDABLE DETAIL ACCORDION   */}
      {/* ===================================================================== */}
      {activeTab === "sector" && (
        <section className="ieq-card min-w-0 overflow-hidden">
          {/* Sub-pills & Compact Filter Toolbar */}
          <div className="space-y-3 border-b border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRelevanceFilter("primary");
                    setPage(1);
                  }}
                  className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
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
                  className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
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
                  className="rounded-full border border-[#2563EB]/30 bg-[#EBF2FA] px-3 py-1 text-[11.5px] font-semibold text-[#0B1221] hover:bg-[#DBEAFE]"
                >
                  Peta Relevansi →
                </button>
              </div>

              {/* Layer Quick Pills L1–L4 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hidden text-[11px] font-medium text-[#64748B] sm:inline">
                  Layer:
                </span>
                {[1, 2, 3, 4].map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLayerFilter((prev) => (prev === l ? null : l));
                      setPage(1);
                    }}
                    title={LAYER_META[l].label}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold transition-colors ${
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

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <select
                aria-label="Filter kategori"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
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
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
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
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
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
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
              >
                <option value="ALL">Semua Status</option>
                <option value="has_data">Ada Data Aktual</option>
                <option value="no_data">Belum Ada Data</option>
                <option value="reviewed">Kurasi Ditinjau</option>
                <option value="draft">Kurasi Draft</option>
              </select>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Urutkan"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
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
                    className="ieq-press shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:bg-[#E6ECF5]"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* DESKTOP & TABLET (md+): Full-Width Table with Inline Expandable Row */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                  <th className="px-5 py-3">Driver &amp; Target Mekanisme</th>
                  <th className="px-3.5 py-3">Relevansi</th>
                  <th className="px-3.5 py-3 text-center">Tren (16 Obs)</th>
                  <th className="px-4 py-3 text-right">Nilai Terakhir (Aktual)</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#64748B]">
                      Tidak ada driver yang cocok dengan filter aktif.{" "}
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="font-semibold text-[#2563EB] underline"
                        >
                          Reset filter
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row) => {
                    const isExpanded = row.driver.driverCode === expandedDriverCode;
                    const relMeta = row.relevance ? RELEVANCE_META[row.relevance] : null;
                    return (
                      <Fragment key={row.driver.driverCode}>
                        <tr
                          data-driver-row={row.driver.driverCode}
                          onClick={() => toggleDriverRow(row.driver.driverCode)}
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleDriverRow(row.driver.driverCode);
                            }
                          }}
                          className={`scroll-mt-16 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB] ${
                            isExpanded
                              ? "bg-[#EFF6FF]/90"
                              : "hover:bg-[#F8FAFD]"
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded border border-[#E6ECF5] bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#1E293B]">
                                L{row.driver.layer}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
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
                                    className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                                      row.driver.connectionStatus === "error"
                                        ? "bg-[#FEF2F2] text-[#B91C1C]"
                                        : "bg-[#FFFBEB] text-[#92400E]"
                                    }`}
                                  >
                                    {row.driver.connectionStatus === "error"
                                      ? "Sync Error"
                                      : "Kedaluwarsa"}
                                  </span>
                                )}
                              <span className="text-[13px] font-semibold text-[#0B1221]">
                                {row.driver.driverName}
                              </span>
                              <span className="hidden font-mono text-[10.5px] text-[#64748B] xl:inline">
                                {row.driver.driverCode}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#64748B]">
                              <span className="font-mono">
                                {row.driver.unit} · {row.driver.frequency}
                              </span>
                              {row.link?.targetMetricText && (
                                <span className="font-medium text-[#1E293B]">
                                  → {row.link.targetMetricText}
                                </span>
                              )}
                              {selectedSector === "ALL" &&
                                row.linkedSectorBadges.length > 0 && (
                                  <span className="text-[#2563EB]">
                                    {row.linkedSectorBadges
                                      .slice(0, 3)
                                      .map((s) => `${s.sectorCode} · ${s.sectorName}`)
                                      .join(", ")}
                                    {row.linkedSectorBadges.length > 3
                                      ? ` +${row.linkedSectorBadges.length - 3}`
                                      : ""}
                                  </span>
                                )}
                            </div>
                          </td>
                          <td className="px-3.5 py-3.5 whitespace-nowrap">
                            {relMeta ? (
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${relMeta.badgeClass}`}
                                >
                                  {relMeta.label}
                                </span>
                                {row.reviewStatus === "draft" && (
                                  <span className="text-[9.5px] font-medium uppercase tracking-wide text-[#B45309]">
                                    Draft kurasi
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3.5 text-center">
                            <DriverMiniSparkline observations={row.driver.observations} />
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                            {row.driver.latestValue !== null ? (
                              <div>
                                <div className="font-mono text-[13px] font-semibold text-[#0B1221]">
                                  {formatNullableNumber(row.driver.latestValue, { decimals: 2 })}{" "}
                                  <span className="text-[11px] font-medium text-[#475569]">
                                    {row.driver.unit}
                                  </span>
                                </div>
                                <div className="mt-0.5 font-mono text-[10.5px] text-[#64748B]">
                                  {row.driver.latestDate}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11.5px] text-[#94A3B8]">Belum ada data</span>
                            )}
                          </td>
                          <td
                            className="px-5 py-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-expanded={isExpanded && panelTab === "chart"}
                                onClick={() =>
                                  toggleDriverRow(row.driver.driverCode, "chart")
                                }
                                className={`ieq-press inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                  isExpanded && panelTab === "chart"
                                    ? "border-[#2563EB] bg-[#2563EB] text-white shadow-2xs"
                                    : "border-[#CBD5E1] bg-white text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                                }`}
                              >
                                <LineChartIcon className="h-3.5 w-3.5" />
                                <span>
                                  {isExpanded && panelTab === "chart" ? "Tutup" : "Grafik"}
                                </span>
                                {isExpanded && panelTab === "chart" ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-expanded={isExpanded && panelTab === "mechanism"}
                                onClick={() =>
                                  toggleDriverRow(row.driver.driverCode, "mechanism")
                                }
                                className={`ieq-press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                  isExpanded && panelTab === "mechanism"
                                    ? "border-[#0B1221] bg-[#0B1221] text-white"
                                    : "border-[#E6ECF5] bg-[#F8FAFD] text-[#475569] hover:border-[#CBD5E1] hover:bg-white hover:text-[#0B1221]"
                                }`}
                              >
                                <span>Detail</span>
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* INLINE EXPANDABLE DETAIL PANEL ROW (mounts only on md+ viewport to prevent hidden duplicate DOM) */}
                        {isExpanded && isMdUpViewport && (
                          <tr className="bg-[#EEF2F7]/80">
                            <td colSpan={5} className="p-2 sm:p-2.5">
                              {renderInlineDriverDetailPanel(row.driver, row.link)}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* MOBILE (< md): Clean Full-Width Stacked Rows with Inline Expandable Panel */}
          <div className="divide-y divide-[#E6ECF5] md:hidden">
            {paginatedRows.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                Tidak ada driver yang cocok dengan filter aktif.{" "}
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="font-semibold text-[#2563EB] underline"
                  >
                    Reset filter
                  </button>
                )}
              </div>
            ) : (
              paginatedRows.map((row) => {
                const isExpanded = row.driver.driverCode === expandedDriverCode;
                const relMeta = row.relevance ? RELEVANCE_META[row.relevance] : null;
                return (
                  <div
                    key={row.driver.driverCode}
                    className={isExpanded ? "bg-[#EFF6FF]/60" : "bg-white"}
                  >
                    <div className="space-y-2.5 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-[#E6ECF5] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1E293B]">
                            L{row.driver.layer}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                              POLICY_STYLE[row.driver.updatePolicy ?? "MANUAL"].cls
                            }`}
                          >
                            {POLICY_STYLE[row.driver.updatePolicy ?? "MANUAL"].label}
                          </span>
                          {relMeta && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${relMeta.badgeClass}`}
                            >
                              {relMeta.label}
                            </span>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {row.driver.latestValue !== null ? (
                            <>
                              <div className="font-mono text-[12.5px] font-bold text-[#0B1221]">
                                {formatNullableNumber(row.driver.latestValue, { decimals: 2 })}{" "}
                                <span className="text-[10.5px] font-medium text-[#475569]">
                                  {row.driver.unit}
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-[#64748B]">
                                {row.driver.latestDate}
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8]">Belum ada data</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-[13.5px] font-semibold leading-snug text-[#0B1221]">
                          {row.driver.driverName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#64748B]">
                          <span className="font-mono">
                            {row.driver.unit} · {row.driver.frequency}
                          </span>
                          {row.link?.targetMetricText && (
                            <span className="font-medium text-[#1E293B]">
                              → {row.link.targetMetricText}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <DriverMiniSparkline observations={row.driver.observations} />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-expanded={isExpanded && panelTab === "chart"}
                            onClick={() => toggleDriverRow(row.driver.driverCode, "chart")}
                            className={`ieq-press inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold ${
                              isExpanded && panelTab === "chart"
                                ? "border-[#2563EB] bg-[#2563EB] text-white"
                                : "border-[#CBD5E1] bg-white text-[#0B1221]"
                            }`}
                          >
                            <LineChartIcon className="h-3.5 w-3.5" />
                            <span>
                              {isExpanded && panelTab === "chart" ? "Tutup" : "Grafik"}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-expanded={isExpanded && panelTab === "mechanism"}
                            onClick={() =>
                              toggleDriverRow(row.driver.driverCode, "mechanism")
                            }
                            className={`ieq-press inline-flex min-h-[34px] items-center rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold ${
                              isExpanded && panelTab === "mechanism"
                                ? "border-[#0B1221] bg-[#0B1221] text-white"
                                : "border-[#E6ECF5] bg-[#F8FAFD] text-[#475569]"
                            }`}
                          >
                            Detail
                          </button>
                        </div>
                      </div>
                    </div>

                    {isExpanded && !isMdUpViewport && (
                      <div className="border-t border-[#CBD5E1]/70 bg-[#EEF2F7]/80 p-2.5">
                        {renderInlineDriverDetailPanel(row.driver, row.link)}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2.5 text-[11.5px] text-[#64748B] sm:px-5">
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
                className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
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
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#0B1221] disabled:opacity-45"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#0B1221] disabled:opacity-45"
              >
                Next
              </button>
            </div>
          </div>
        </section>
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
                    setExpandedDriverCode(activeHeatCell.driverCode);
                    setPanelTab("chart");
                    setActiveTab("sector");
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
