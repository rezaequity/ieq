"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Scale,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import {
  ArchetypeBadge,
  ClassificationStatusBadge,
  ConfidenceBadge,
} from "@/components/ui/Badges";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { CoverageRing } from "@/components/ui/CoverageRing";
import { GicsTreePicker } from "@/components/ui/GicsTreePicker";
import {
  ActiveFilterChipBar,
  type ActiveFilterChip,
} from "@/components/ui/InstitutionalPrimitives";
import { getSectorMonogramTheme } from "@/lib/company-logos";
import { resolveSectorModules } from "@/lib/company-research";
import { formatNullableNumber } from "@/lib/utils";

function formatMacroDriverChip(code: string): string {
  const known: Record<string, string> = {
    NEWCASTLE_COAL: "Newcastle Coal",
    BRENT_CRUDE: "Brent Crude",
    USD_IDR_RATE: "USD/IDR",
    BI_POLICY_RATE: "BI-Rate",
    NICKEL_LME: "Nickel LME",
    GOLD_PRICE: "Gold Price",
    CPO_PRICE: "CPO Price",
    ID_CPI_YOY: "Inflasi CPI",
    ID_RETAIL_SALES: "Retail Sales",
    US_10Y_YIELD: "US 10Y Yield",
  };
  if (known[code]) return known[code];
  return code
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export interface CompanySnapshotRow {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  exchangeCode?: string | null;
  reportingCurrency?: string | null;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryCode: string | null;
  subIndustryName: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
  isOfficialGics: number;
  specialCaseFlag: number;
  reviewStatus: string | null;
  listingBoard: string | null;
  listingStatus: string;
  closePriceIdr?: number | null;
  marketCapIdrBn: number | null;
  marketCapUsdMn?: number | null;
  revGrowthPct: number | null;
  roePct?: number | null;
  hasFinancials: number;
  dataCompletenessPct: number;
  logoUrl?: string | null;
}

interface DirectoryMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  coverage?: {
    totalUniverse: number;
    mappedCount: number;
    withFinancialsCount: number;
    mainBoardCount: number;
    pendingCount: number;
  };
}

function boardLabelId(board: string | null): string {
  if (!board) return "—";
  if (board === "Main") return "Papan Utama";
  if (board === "Development") return "Pengembangan";
  if (board === "Acceleration") return "Akselerasi";
  if (board === "Watchlist") return "Pemantauan Khusus";
  return board;
}

function resolveExchangeAndTicker(row: CompanySnapshotRow): {
  exchangeLabel: string;
  bareTicker: string;
} {
  const raw = row.primaryTicker.trim().toUpperCase();
  if (raw.includes(":")) {
    const [ex, tk] = raw.split(":");
    return {
      exchangeLabel: row.exchangeCode?.trim().toUpperCase() || ex || "IDX",
      bareTicker: tk || raw,
    };
  }
  return {
    exchangeLabel: row.exchangeCode?.trim().toUpperCase() || "IDX",
    bareTicker: raw,
  };
}

function formatNativePrice(row: CompanySnapshotRow): string | null {
  if (row.closePriceIdr === null || row.closePriceIdr === undefined) return null;
  const { exchangeLabel } = resolveExchangeAndTicker(row);
  const ccy = (row.reportingCurrency || "").trim().toUpperCase();
  if (exchangeLabel === "NASDAQ" || exchangeLabel === "NYSE" || ccy === "USD") {
    return `$${row.closePriceIdr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (exchangeLabel === "NSE" || exchangeLabel === "BSE" || ccy === "INR") {
    return `₹${row.closePriceIdr.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  if (exchangeLabel === "SET" || ccy === "THB") {
    return `฿${row.closePriceIdr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (exchangeLabel === "MYX" || ccy === "MYR") {
    return `RM ${row.closePriceIdr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return formatNullableNumber(row.closePriceIdr, { decimals: 0 });
}

function formatCompactMcap(row: CompanySnapshotRow): string | null {
  if (row.marketCapIdrBn !== null && row.marketCapIdrBn !== undefined) {
    if (Math.abs(row.marketCapIdrBn) >= 1000) {
      return `Rp ${(row.marketCapIdrBn / 1000).toLocaleString("en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} T`;
    }
    return `Rp ${formatNullableNumber(row.marketCapIdrBn, { decimals: 0 })} B`;
  }
  if (row.marketCapUsdMn !== null && row.marketCapUsdMn !== undefined) {
    if (Math.abs(row.marketCapUsdMn) >= 1_000_000) {
      return `$${(row.marketCapUsdMn / 1_000_000).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} T`;
    }
    if (Math.abs(row.marketCapUsdMn) >= 1000) {
      return `$${(row.marketCapUsdMn / 1000).toLocaleString("en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} B`;
    }
    return `$${formatNullableNumber(row.marketCapUsdMn, { decimals: 0 })} M`;
  }
  return null;
}

export function IssuerDirectoryClient({
  initialRows,
  initialMeta,
  sectors,
  canEdit = false,
  initialFilters = {},
}: {
  initialRows: CompanySnapshotRow[];
  initialMeta: DirectoryMeta;
  sectors: Array<{ code: string; name: string }>;
  canEdit?: boolean;
  initialFilters?: {
    sector?: string;
    board?: string;
    mappedOnly?: string;
    status?: string;
    confidence?: string;
    specialCase?: string;
    hasFinancials?: string;
  };
}) {
  const [rows, setRows] = useState<CompanySnapshotRow[]>(initialRows);
  const [selectedRow, setSelectedRow] = useState<CompanySnapshotRow | null>(null);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(
    Boolean(
      initialFilters.board ||
        initialFilters.status ||
        initialFilters.confidence ||
        initialFilters.specialCase ||
        initialFilters.mappedOnly
    )
  );
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);

  const lastRowBtnRef = useRef<HTMLButtonElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);

  const [meta, setMeta] = useState<DirectoryMeta>(initialMeta);
  const [q, setQ] = useState("");
  const [exchange, setExchange] = useState("");
  const [sector, setSector] = useState(initialFilters.sector ?? "");
  const [board, setBoard] = useState(initialFilters.board ?? "");
  const [mappedOnly, setMappedOnly] = useState(initialFilters.mappedOnly ?? "");
  const [status, setStatus] = useState(initialFilters.status ?? "");
  const [confidence, setConfidence] = useState(initialFilters.confidence ?? "");
  const [specialCase, setSpecialCase] = useState(initialFilters.specialCase ?? "");
  const [hasFinancials, setHasFinancials] = useState(initialFilters.hasFinancials ?? "");
  const [sort, setSort] = useState<"ticker" | "name" | "sector" | "status" | "completeness">("completeness");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(initialMeta.page);
  const [loading, setLoading] = useState(false);
  const [syncingEod, setSyncingEod] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [rightTab, setRightTab] = useState<"preview" | "summary">("preview");
  const [compareBasket, setCompareBasket] = useState<CompanySnapshotRow[]>([]);
  const [topSectors, setTopSectors] = useState<
    Array<{ code: string; name: string; issuerCount: number }>
  >([]);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/sectors")
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        const json = raw as { data?: Array<{ code: string; name: string; issuerCount: number }> } | null;
        if (!active || !json?.data) return;
        const sorted = [...json.data]
          .filter((s) => (s.issuerCount ?? 0) > 0)
          .sort((a, b) => b.issuerCount - a.issuerCount)
          .slice(0, 5);
        setTopSectors(sorted);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activePreviewRow = selectedRow ?? rows[0] ?? null;

  const toggleCompareItem = (row: CompanySnapshotRow) => {
    setCompareBasket((prev) => {
      if (prev.some((c) => c.companyId === row.companyId)) {
        return prev.filter((c) => c.companyId !== row.companyId);
      }
      if (prev.length >= 4) return prev;
      return [...prev, row];
    });
  };

  // Close popovers / drawers on Escape or outside click
  useEffect(() => {
    if (!selectedRow && !downloadMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (downloadMenuOpen) setDownloadMenuOpen(false);
        else if (selectedRow) {
          setSelectedRow(null);
          lastRowBtnRef.current?.focus();
        }
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (
        downloadMenuOpen &&
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(e.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [selectedRow, downloadMenuOpen]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (exchange) params.set("exchange", exchange);
        if (sector) params.set("sector", sector);
        if (board) params.set("board", board);
        if (mappedOnly) params.set("mappedOnly", mappedOnly);
        if (status) params.set("status", status);
        if (confidence) params.set("confidence", confidence);
        if (specialCase) params.set("specialCase", specialCase);
        if (hasFinancials) params.set("hasFinancials", hasFinancials);
        params.set("sort", sort);
        params.set("order", order);
        params.set("page", String(page));
        params.set("limit", "25");

        const res = await fetch(`/api/v1/companies?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data: CompanySnapshotRow[];
            meta: DirectoryMeta;
          };
          setRows(json.data);
          setMeta(json.meta);
        }
      } catch {
        // Ignore aborted fetch
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, exchange, sector, board, mappedOnly, status, confidence, specialCase, hasFinancials, sort, order, page, reloadTick]);

  const handleTriggerEodSync = async () => {
    if (syncingEod) return;
    const targetEx = exchange || "IDX";
    setSyncingEod(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/v1/admin/eod-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exchangeCode: targetEx, limit: 200 }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: {
          updatedCount: number;
          requestedCount: number;
          recomputedCount: number;
          asOfDate: string | null;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setSyncNotice({
          ok: false,
          text: json.error?.message || `Gagal sinkronisasi EOD ${targetEx}.`,
        });
        return;
      }
      const d = json.data;
      setSyncNotice({
        ok: true,
        text: `Sync ${targetEx} selesai: ${d.updatedCount}/${d.requestedCount} emiten diperbarui${
          d.asOfDate ? ` (per ${d.asOfDate})` : ""
        }${d.recomputedCount > 0 ? ` · ${d.recomputedCount} rasio dihitung ulang` : ""}.`,
      });
      setReloadTick((t) => t + 1);
    } catch {
      setSyncNotice({ ok: false, text: "Gagal terhubung ke layanan sinkronisasi EOD." });
    } finally {
      setSyncingEod(false);
    }
  };

  const handleSort = (col: typeof sort) => {
    if (sort === col) {
      setOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSort(col);
      setOrder("asc");
    }
    setPage(1);
  };

  const exportCsv = () => {
    const headers = [
      "Ticker",
      "Company Name",
      "Sector Code",
      "Sector",
      "Sub-Industry Code",
      "Sub-Industry",
      "Classification Status",
      "Confidence",
      "Official GICS",
      "Special Case",
      "Listing Board",
      "Has Financials",
      "Completeness (%)",
    ];
    const csvRows = [
      headers.join(","),
      ...rows.map((r) =>
        [
          r.primaryTicker,
          `"${(r.officialName ?? "").replace(/"/g, '""')}"`,
          r.sectorCode ?? "",
          `"${(r.sectorName ?? "Pending").replace(/"/g, '""')}"`,
          r.subIndustryCode ?? "",
          `"${(r.subIndustryName ?? "Pending").replace(/"/g, '""')}"`,
          r.classificationStatus,
          r.confidenceLevel,
          r.isOfficialGics ? "Yes" : "No",
          r.specialCaseFlag ? "Yes" : "No",
          r.listingBoard ?? "",
          r.hasFinancials ? "Yes" : "No",
          r.dataCompletenessPct,
        ].join(",")
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `direktori_emiten_page_${meta.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setDownloadMenuOpen(false);
  };

  const advancedFilterCount = [board, status, confidence, specialCase, mappedOnly].filter(Boolean).length;
  const activeTemplateSector = sector || "all_industries";
  const templateSectorName = sector
    ? sectors.find((s) => s.code === sector)?.name ?? `Sektor ${sector}`
    : "Semua 11 Sektor & All Industries";

  const isQuickAll = !hasFinancials && !board && !mappedOnly && !status && !confidence && !specialCase && !sector && !exchange;
  const isQuickLk = hasFinancials === "true" && !board;
  const isQuickMain = board === "Main" && !hasFinancials;

  const resetAllFilters = () => {
    setQ("");
    setExchange("");
    setBoard("");
    setSector("");
    setMappedOnly("");
    setStatus("");
    setConfidence("");
    setSpecialCase("");
    setHasFinancials("");
    setSort("completeness");
    setOrder("desc");
    setPage(1);
  };

  const activeChips: ActiveFilterChip[] = [
    ...(q.trim()
      ? [{ key: "q", label: "Cari", value: q.trim(), onRemove: () => { setQ(""); setPage(1); } }]
      : []),
    ...(hasFinancials === "true"
      ? [{ key: "lk", label: "LK", value: "Tersedia", onRemove: () => { setHasFinancials(""); setPage(1); } }]
      : []),
    ...(exchange
      ? [{ key: "ex", label: "Bursa", value: exchange, onRemove: () => { setExchange(""); setPage(1); } }]
      : []),
    ...(sector
      ? [{
          key: "sec",
          label: "Sektor",
          value: sectors.find((s) => s.code === sector)?.name ?? sector,
          onRemove: () => { setSector(""); setPage(1); },
        }]
      : []),
    ...(board
      ? [{ key: "bd", label: "Papan", value: boardLabelId(board), onRemove: () => { setBoard(""); setPage(1); } }]
      : []),
    ...(mappedOnly
      ? [{ key: "map", label: "GICS", value: mappedOnly === "true" ? "Terpetakan" : "Pending", onRemove: () => { setMappedOnly(""); setPage(1); } }]
      : []),
    ...(status
      ? [{ key: "st", label: "Status", value: status, onRemove: () => { setStatus(""); setPage(1); } }]
      : []),
    ...(confidence
      ? [{ key: "cf", label: "Confidence", value: confidence, onRemove: () => { setConfidence(""); setPage(1); } }]
      : []),
    ...(specialCase
      ? [{ key: "sc", label: "Khusus", value: specialCase === "true" ? "Konglomerasi" : "Standar", onRemove: () => { setSpecialCase(""); setPage(1); } }]
      : []),
  ];

  return (
    <div className="space-y-3">
      {/* 1. Single Primary Page Header + Unified Unduh Menu */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="font-display text-[20px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[22px]">
            Direktori Emiten
          </h1>
          <span className="text-[11.5px] text-[#64748B] tabular-nums">
            {(meta.coverage?.totalUniverse ?? meta.total).toLocaleString("id-ID")} emiten · 7 bursa
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Unified Download Dropdown: Research Templates (.DOCX / .XLSX) + Export CSV */}
          <div className="relative" ref={downloadMenuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={downloadMenuOpen}
              onClick={() => setDownloadMenuOpen((prev) => !prev)}
              className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/50 hover:text-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Download className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Unduh</span>
              <ChevronDown
                className={`h-3 w-3 text-[#64748B] transition-transform duration-150 ${downloadMenuOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {downloadMenuOpen && (
              <div
                role="menu"
                aria-label="Menu unduh data dan templat"
                className="fixed inset-x-3 top-20 z-50 mx-auto max-w-[320px] rounded-xl border border-[#CBD5E1] bg-white p-1.5 shadow-[0_18px_40px_-12px_rgba(11,18,33,0.24)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[300px]"
              >
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Ekspor Tabel Aktif
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={exportCsv}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-[#0B1221] hover:bg-[#F8FAFD]"
                >
                  <Download className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold">Ekspor CSV Halaman Ini</div>
                    <div className="text-[10.5px] text-[#64748B]">{rows.length} baris sesuai filter aktif</div>
                  </div>
                </button>

                <div className="my-1 border-t border-[#EEF2F7]" />
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Templat Riset ({templateSectorName})
                </div>
                <a
                  role="menuitem"
                  href={`/api/v1/companies/research-template?format=docx&sector=${encodeURIComponent(activeTemplateSector)}`}
                  download
                  onClick={() => setDownloadMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-[#0B1221] hover:bg-[#EFF6FF]"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1D4ED8]">Templat Riset (.DOCX)</div>
                    <div className="text-[10.5px] text-[#64748B]">Teks, tabel, dan foto siap unggah ke database riset</div>
                  </div>
                </a>
                <a
                  role="menuitem"
                  href={`/api/v1/companies/research-template?format=xlsx&sector=${encodeURIComponent(activeTemplateSector)}`}
                  download
                  onClick={() => setDownloadMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-[#0B1221] hover:bg-[#F8FAFD]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold">Templat Excel Multi-Sheet (.XLSX)</div>
                    <div className="text-[10.5px] text-[#64748B]">5 sheet siap import di Kelola Data</div>
                  </div>
                </a>
              </div>
            )}
          </div>

          {canEdit && (
            <>
              <button
                type="button"
                disabled={syncingEod}
                onClick={() => void handleTriggerEodSync()}
                className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingEod ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{syncingEod ? "Syncing..." : `Sync Harga ${exchange || "IDX"}`}</span>
              </button>
              <Link
                href="/financial-database"
                className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:border-[#2563EB]/40 hover:bg-white hover:text-[#0B1221]"
              >
                <Upload className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                <span>Kelola LK</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {syncNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[12px] font-medium ${
            syncNotice.ok
              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
          }`}
        >
          <span>{syncNotice.text}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            aria-label="Tutup notifikasi sync"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 2-Container Split Layout (Opsi 1: 65% Left Directory Table : 35% Right Research Workbench) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
      {/* LEFT CONTAINER (65%): Search, Filters & 4-Column Stacked Table (Foto 2 Style) */}
      <section className="overflow-hidden rounded-xl border border-[#E6ECF5] bg-white shadow-2xs">
        {/* 2. Prominent Search + Bursa + Sektor + Filter lainnya */}
        <div className="border-b border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-2.5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari ticker atau nama emiten"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari ticker atau nama emiten (mis. BBCA, AADI, AAPL)..."
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-[16px] text-[#0B1221] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none sm:text-[12.5px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter Bursa"
                value={exchange}
                onChange={(e) => {
                  setExchange(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1221] focus:border-[#2563EB] sm:w-[136px]"
              >
                <option value="">Semua Bursa</option>
                <option value="IDX">IDX</option>
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
                <option value="NASDAQ">NASDAQ</option>
                <option value="NYSE">NYSE</option>
                <option value="SET">SET</option>
                <option value="MYX">MYX</option>
              </select>

              <div className="min-w-0 sm:w-[215px]">
                <GicsTreePicker
                  maxDepth="sub_industry"
                  placeholder="Semua Sektor"
                  className="w-full min-w-0"
                  value={sector ? { level: "sector", sectorCode: sector } : { level: "all" }}
                  onChange={(sel) => {
                    setSector(sel.sectorCode ?? "");
                    setPage(1);
                  }}
                />
              </div>

              <button
                type="button"
                aria-expanded={moreFiltersOpen}
                onClick={() => setMoreFiltersOpen((prev) => !prev)}
                className={`ieq-press col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition-colors sm:col-span-1 ${
                  moreFiltersOpen || advancedFilterCount > 0
                    ? "border-[#2563EB]/50 bg-[#EFF6FF] text-[#1D4ED8]"
                    : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#94A3B8] hover:text-[#0B1221]"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filter lainnya</span>
                {advancedFilterCount > 0 && (
                  <span className="rounded-full bg-[#2563EB] px-1.5 py-0 font-mono text-[10px] text-white">
                    {advancedFilterCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* 3. Collapsible Advanced Technical Filters (Board, Status, Confidence, Special Case, GICS) */}
          {moreFiltersOpen && (
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#E6ECF5] pt-2.5 sm:grid-cols-3 lg:grid-cols-5">
              <select
                aria-label="Filter Papan Pencatatan"
                value={board}
                onChange={(e) => {
                  setBoard(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11.5px] text-[#0B1221]"
              >
                <option value="">Papan: Semua</option>
                <option value="Main">Papan Utama (Main)</option>
                <option value="Development">Pengembangan</option>
                <option value="Acceleration">Akselerasi</option>
                <option value="Watchlist">Pemantauan Khusus</option>
              </select>

              <select
                aria-label="Filter Status Klasifikasi"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11.5px] text-[#0B1221]"
              >
                <option value="">Status: Semua</option>
                <option value="verified">Verified</option>
                <option value="provisional">Provisional</option>
                <option value="under_review">Under Review</option>
                <option value="pending">Pending (No GICS)</option>
              </select>

              <select
                aria-label="Filter Confidence"
                value={confidence}
                onChange={(e) => {
                  setConfidence(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11.5px] text-[#0B1221]"
              >
                <option value="">Confidence: Semua</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="pending">Pending</option>
              </select>

              <select
                aria-label="Filter Kondisi Khusus"
                value={specialCase}
                onChange={(e) => {
                  setSpecialCase(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11.5px] text-[#0B1221]"
              >
                <option value="">Khusus: Semua</option>
                <option value="true">Konglomerasi / Special Case</option>
                <option value="false">Emiten Standar</option>
              </select>

              <select
                aria-label="Filter Pemetaan GICS"
                value={mappedOnly}
                onChange={(e) => {
                  setMappedOnly(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11.5px] text-[#0B1221]"
              >
                <option value="">GICS: Semua</option>
                <option value="true">Sudah Terpetakan ({meta.coverage?.mappedCount ?? 0})</option>
              </select>
            </div>
          )}
        </div>

        {/* 4. Stockbit-Inspired Clean Pill Tabs + Compact Showing Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F7] bg-white px-4 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pilihan cepat emiten">
            <button
              type="button"
              onClick={resetAllFilters}
              className={`rounded-full border px-3.5 py-1 text-[12px] font-semibold transition-colors ${
                isQuickAll
                  ? "border-[#059669] bg-[#ECFDF5]/60 text-[#059669]"
                  : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0B1221]"
              }`}
            >
              Semua ({(meta.coverage?.totalUniverse ?? meta.total).toLocaleString("id-ID")})
            </button>
            <button
              type="button"
              onClick={() => {
                setHasFinancials(hasFinancials === "true" ? "" : "true");
                setBoard("");
                setSort("completeness");
                setOrder("desc");
                setPage(1);
              }}
              className={`rounded-full border px-3.5 py-1 text-[12px] font-semibold transition-colors ${
                isQuickLk
                  ? "border-[#059669] bg-[#ECFDF5] text-[#059669]"
                  : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#059669]/50 hover:text-[#059669]"
              }`}
            >
              LK tersedia ({meta.coverage?.withFinancialsCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => {
                setBoard(board === "Main" ? "" : "Main");
                setHasFinancials("");
                setSort("completeness");
                setOrder("desc");
                setPage(1);
              }}
              className={`rounded-full border px-3.5 py-1 text-[12px] font-semibold transition-colors ${
                isQuickMain
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                  : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0B1221]"
              }`}
            >
              Papan Utama ({meta.coverage?.mainBoardCount ?? 0})
            </button>
          </div>

          <p className="text-[11.5px] text-[#64748B] tabular-nums">
            Menampilkan <strong className="font-mono text-[#0B1221]">{rows.length}</strong> dari{" "}
            <strong className="font-mono text-[#0B1221]">{meta.total.toLocaleString("id-ID")}</strong> emiten
          </p>
        </div>

        {/* Active Filter Chips (only shown when active) */}
        <ActiveFilterChipBar chips={activeChips} onResetAll={resetAllFilters} />

        {/* 5. 4-Column Stacked Table (Foto 2 Style: Emiten stacked + Sektor & Sub-Industri stacked + Price/MCap + Bursa) */}
        <div>
          {/* Mobile Compact List (< 640px): zero horizontal overflow */}
          <div className="divide-y divide-[#F1F5F9] sm:hidden">
            {rows.map((r) => {
              const isSelected = activePreviewRow?.companyId === r.companyId;
              const secTheme = getSectorMonogramTheme(r.sectorCode);
              const { exchangeLabel, bareTicker } = resolveExchangeAndTicker(r);
              const mcapDisplay = formatCompactMcap(r);

              return (
                <div
                  key={r.companyId}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedRow(r);
                    setRightTab("preview");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedRow(r);
                      setRightTab("preview");
                    }
                  }}
                  className={`flex items-start justify-between gap-3 px-3.5 py-3 transition-colors ${
                    isSelected ? "bg-[#EFF6FF]/70" : "bg-white active:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <CompanyLogo
                      ticker={r.primaryTicker}
                      name={r.officialName}
                      sectorCode={r.sectorCode}
                      logoUrl={r.logoUrl}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[13px] font-bold tracking-tight text-[#0B1221]">
                          {bareTicker}
                        </span>
                        <span className="inline-flex items-center rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#334155]">
                          {exchangeLabel}
                        </span>
                        {r.hasFinancials === 1 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#ECFDF5] px-1.5 py-0 text-[9.5px] font-semibold text-[#059669]">
                            <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                            LK
                          </span>
                        )}
                        {r.listingBoard === "Watchlist" && (
                          <span className="rounded bg-[#FEF2F2] px-1.5 py-0 text-[9.5px] font-semibold text-[#B91C1C]">
                            FCA
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/companies/${r.primaryTicker}`}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-0.5 block truncate text-[12px] font-medium text-[#1E293B] hover:text-[#2563EB]"
                      >
                        {r.officialName}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-[#64748B]">
                        {r.sectorCode && r.sectorName ? (
                          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#334155]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: secTheme.accentBar }}
                            />
                            {r.sectorName}
                          </span>
                        ) : (
                          <span>{r.specialCaseFlag ? "Konglomerasi" : "Pending"}</span>
                        )}
                        {r.subIndustryName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{r.subIndustryName}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-[12.5px] font-bold">
                      {formatNativePrice(r) ? (
                        <span className="text-[#059669]">{formatNativePrice(r)}</span>
                      ) : (
                        <span className="font-normal text-[#94A3B8]">—</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10.5px] font-medium text-[#64748B]">
                      {mcapDisplay ?? <span className="text-[#94A3B8]">—</span>}
                    </div>
                  </div>
                </div>
              );
            })}
            {!loading && rows.length === 0 && (
              <div className="px-4 py-10 text-center text-[12px] text-[#64748B]">
                Tidak ada emiten yang cocok dengan filter aktif.{" "}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Reset filter
                </button>
              </div>
            )}
          </div>

          {/* Desktop & Tablet Uniform 4-Column Stacked Table (>= 640px) */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[600px] table-fixed border-collapse text-left text-[12.5px]">
              <colgroup>
                <col className="w-[41%]" />
                <col className="w-[33%]" />
                <col className="w-[16%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b-2 border-[#EEF2F7] bg-[#F8FAFD] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-3.5 py-2.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("ticker")}
                      className="uppercase tracking-wider hover:text-[#0B1221] focus-visible:outline-none focus-visible:underline"
                    >
                      Emiten {sort === "ticker" ? (order === "asc" ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort("sector")}
                      className="uppercase tracking-wider hover:text-[#0B1221] focus-visible:outline-none focus-visible:underline"
                    >
                      Sektor &amp; Sub-Industri {sort === "sector" ? (order === "asc" ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  <th className="border-l border-[#EEF2F7] px-3 py-2.5 text-right whitespace-nowrap">
                    Price / MCap
                  </th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Bursa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {rows.map((r) => {
                  const isSelected = activePreviewRow?.companyId === r.companyId;
                  const secTheme = getSectorMonogramTheme(r.sectorCode);
                  const { exchangeLabel, bareTicker } = resolveExchangeAndTicker(r);
                  const mcapDisplay = formatCompactMcap(r);

                  return (
                    <tr
                      key={r.companyId}
                      aria-selected={isSelected || undefined}
                      onClick={() => {
                        setSelectedRow(r);
                        setRightTab("preview");
                      }}
                      className={`group cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#EFF6FF]/75"
                          : "bg-white hover:bg-[#F8FAFC]"
                      }`}
                    >
                      {/* Col 1: Emiten (Logo + Stacked Ticker + Official Name — Foto 2 Style) */}
                      <td className="px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              lastRowBtnRef.current = e.currentTarget;
                              setSelectedRow(r);
                              setRightTab("preview");
                            }}
                            aria-label={`Preview ${bareTicker} ${r.officialName}`}
                            className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                          >
                            <CompanyLogo
                              ticker={r.primaryTicker}
                              name={r.officialName}
                              sectorCode={r.sectorCode}
                              logoUrl={r.logoUrl}
                              size="lg"
                            />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/companies/${r.primaryTicker}`}
                                onClick={(e) => e.stopPropagation()}
                                title={`Buka detail ${bareTicker}`}
                                className={`truncate font-mono text-[13px] font-bold tracking-tight hover:underline ${
                                  isSelected
                                    ? "text-[#2563EB]"
                                    : "text-[#0B1221] group-hover:text-[#2563EB]"
                                }`}
                              >
                                {bareTicker}
                              </Link>
                              {r.hasFinancials === 1 && (
                                <span
                                  title="Laporan Keuangan tersedia di D1"
                                  className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#ECFDF5] px-1.5 py-0 text-[9.5px] font-semibold text-[#059669]"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                                  LK
                                </span>
                              )}
                              {r.listingBoard === "Watchlist" && (
                                <span
                                  title="Papan Pemantauan Khusus (Watchlist)"
                                  className="shrink-0 rounded bg-[#FEF2F2] px-1.5 py-0 text-[9.5px] font-semibold text-[#B91C1C]"
                                >
                                  FCA
                                </span>
                              )}
                            </div>
                            <div
                              title={r.officialName}
                              className="truncate text-[11.5px] text-[#64748B]"
                            >
                              {r.officialName}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Col 2: Sektor & Sub-Industri (Stacked 2-line — Foto 2 Style) */}
                      <td className="px-3 py-2.5">
                        <div className="min-w-0">
                          {r.sectorCode && r.sectorName ? (
                            <span
                              title={r.sectorName}
                              className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-[#0B1221]"
                            >
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: secTheme.accentBar }}
                              />
                              <span className="truncate">{r.sectorName}</span>
                            </span>
                          ) : r.specialCaseFlag ? (
                            <span className="block truncate text-[12px] font-semibold text-[#B45309]">
                              Konglomerasi
                            </span>
                          ) : (
                            <span className="block truncate text-[12px] font-medium text-[#94A3B8]">
                              Pending
                            </span>
                          )}
                          {r.subIndustryCode && r.subIndustryName ? (
                            <Link
                              href={`/industries/${r.subIndustryCode}`}
                              onClick={(e) => e.stopPropagation()}
                              title={`${r.subIndustryCode} · ${r.subIndustryName}`}
                              className="mt-0.5 block truncate text-[11px] text-[#64748B] hover:text-[#2563EB] hover:underline"
                            >
                              {r.subIndustryName}
                            </Link>
                          ) : (
                            <div className="mt-0.5 truncate text-[11px] text-[#94A3B8]">—</div>
                          )}
                        </div>
                      </td>

                      {/* Col 3: Price / Market Cap (Stacked right-aligned tabular-nums) */}
                      <td className="border-l border-[#F1F5F9] px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[12.5px] font-bold">
                          {formatNativePrice(r) ? (
                            <span className="text-[#059669]">{formatNativePrice(r)}</span>
                          ) : (
                            <span className="font-normal text-[#94A3B8]">—</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] font-medium text-[#64748B]">
                          {mcapDisplay ?? <span className="text-[#94A3B8]">—</span>}
                        </div>
                      </td>

                      {/* Col 4: Bursa */}
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#334155]">
                          {exchangeLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-[12px] text-[#64748B]">
                      Tidak ada emiten yang cocok dengan filter aktif.{" "}
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="font-semibold text-[#2563EB] hover:underline"
                      >
                        Reset filter
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Tablet & Mobile (< lg) Slide-Over Detail Drawer */}
        {selectedRow && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Ringkasan ${selectedRow.primaryTicker}`}
            onClick={() => {
              setSelectedRow(null);
              lastRowBtnRef.current?.focus();
            }}
            className="fixed inset-0 z-50 flex justify-end bg-[#0B1221]/40 backdrop-blur-[1px] lg:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-sm flex-col border-l border-[#E6ECF5] bg-white p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#E6ECF5] pb-3.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <CompanyLogo
                    ticker={selectedRow.primaryTicker}
                    name={selectedRow.officialName}
                    sectorCode={selectedRow.sectorCode}
                    logoUrl={selectedRow.logoUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-display text-[14px] font-bold leading-snug text-[#0B1221]">
                      {selectedRow.officialName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11.5px] font-semibold text-[#64748B]">
                      {selectedRow.primaryTicker}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRow(null);
                    lastRowBtnRef.current?.focus();
                  }}
                  aria-label="Tutup panel ringkasan"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <dl className="mt-3 flex-1 divide-y divide-[#F1F5F9] overflow-y-auto text-[12px]">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Sektor GICS</dt>
                  <dd className="text-right font-medium text-[#0B1221]">
                    {selectedRow.sectorCode ? `${selectedRow.sectorCode} · ${selectedRow.sectorName}` : "Pending"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Sub-Industri</dt>
                  <dd className="text-right font-medium text-[#0B1221]">
                    {selectedRow.subIndustryName
                      ? `${selectedRow.subIndustryName} (${selectedRow.subIndustryCode})`
                      : "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Papan Pencatatan</dt>
                  <dd className="font-medium text-[#0B1221]">{boardLabelId(selectedRow.listingBoard)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Archetype</dt>
                  <dd><ArchetypeBadge archetype={selectedRow.accountingArchetype} /></dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Status &amp; Confidence</dt>
                  <dd className="flex items-center gap-1">
                    <ClassificationStatusBadge status={selectedRow.classificationStatus} />
                    <ConfidenceBadge confidence={selectedRow.confidenceLevel} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">Laporan Keuangan</dt>
                  <dd className={`font-semibold ${selectedRow.hasFinancials ? "text-[#059669]" : "text-[#64748B]"}`}>
                    {selectedRow.hasFinancials ? "Tersedia" : "Belum tersedia"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-[#64748B]">ROE / Cakupan Data</dt>
                  <dd className="font-mono font-semibold text-[#0B1221]">
                    {selectedRow.roePct !== null && selectedRow.roePct !== undefined
                      ? `${selectedRow.roePct.toFixed(1)}%`
                      : "—"}{" "}
                    · {selectedRow.dataCompletenessPct}%
                  </dd>
                </div>
              </dl>

              <div className="flex gap-2 border-t border-[#E6ECF5] pt-3.5">
                <Link
                  href={`/companies/${selectedRow.primaryTicker}`}
                  className="flex-1 rounded-lg bg-[#2563EB] px-3 py-2 text-center text-[12px] font-semibold text-white"
                >
                  Detail Lengkap →
                </Link>
                <Link
                  href={`/compare?ticker=${selectedRow.primaryTicker}`}
                  className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[12px] font-semibold text-[#0B1221]"
                >
                  Compare
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[#E6ECF5] px-4 py-2 text-[11.5px] text-[#64748B]">
          <div className="tabular-nums">
            Halaman <strong className="text-[#0B1221]">{meta.page}</strong> dari{" "}
            <strong className="text-[#0B1221]">{meta.totalPages}</strong> ({meta.total.toLocaleString("id-ID")} emiten)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={meta.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221] hover:bg-[#F8FAFD] disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages || loading}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221] hover:bg-[#F8FAFD] disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT CONTAINER (35%): Sticky 2-Tab Research Workbench (Preview Emiten | Ringkasan & Bandingkan) */}
      <aside className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs lg:sticky lg:top-4">
        {/* 2-Tab Segmented Switcher */}
        <div
          role="tablist"
          aria-label="Panel kanan Direktori Emiten"
          className="grid grid-cols-2 gap-1 rounded-lg bg-[#F1F5F9] p-1 text-[11.5px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === "preview"}
            onClick={() => setRightTab("preview")}
            className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              rightTab === "preview"
                ? "bg-white text-[#0B1221] shadow-2xs"
                : "text-[#64748B] hover:text-[#0B1221]"
            }`}
          >
            Preview Emiten
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === "summary"}
            onClick={() => setRightTab("summary")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              rightTab === "summary"
                ? "bg-white text-[#0B1221] shadow-2xs"
                : "text-[#64748B] hover:text-[#0B1221]"
            }`}
          >
            <span>Ringkasan</span>
            {compareBasket.length > 0 && (
              <span className="rounded-full bg-[#2563EB] px-1.5 py-0 font-mono text-[9.5px] text-white">
                {compareBasket.length}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: Persistent Company Quick Preview */}
        {rightTab === "preview" && (
          <div className="mt-3.5">
            {activePreviewRow ? (() => {
              const { exchangeLabel, bareTicker } = resolveExchangeAndTicker(activePreviewRow);
              const mcapDisplay = formatCompactMcap(activePreviewRow);
              const inBasket = compareBasket.some((c) => c.companyId === activePreviewRow.companyId);

              return (
                <div className="space-y-3.5">
                  {/* Opsi 3: Ultra-Compact Identity + Price-Right Header + Inline Progress Strip */}
                  <div className="space-y-2.5 border-b border-[#EEF2F7] pb-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CompanyLogo
                          ticker={activePreviewRow.primaryTicker}
                          name={activePreviewRow.officialName}
                          sectorCode={activePreviewRow.sectorCode}
                          logoUrl={activePreviewRow.logoUrl}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[14.5px] font-bold tracking-tight text-[#0B1221]">
                              {bareTicker}
                            </span>
                            <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#334155]">
                              {exchangeLabel}
                            </span>
                            {activePreviewRow.listingBoard === "Watchlist" && (
                              <span className="rounded bg-[#FEF2F2] px-1.5 py-0 text-[9.5px] font-semibold text-[#B91C1C]">
                                FCA
                              </span>
                            )}
                          </div>
                          <p
                            title={activePreviewRow.officialName}
                            className="mt-0.5 truncate text-[11.5px] font-medium text-[#475569]"
                          >
                            {activePreviewRow.officialName}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-[14.5px] font-bold leading-tight">
                          {formatNativePrice(activePreviewRow) ? (
                            <span className="text-[#059669]">
                              {formatNativePrice(activePreviewRow)}
                            </span>
                          ) : (
                            <span className="font-normal text-[#94A3B8]">—</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-[#64748B]">
                          MCap {mcapDisplay ?? "—"}
                        </div>
                      </div>
                    </div>

                    {/* Inline LK Badge + Data Completeness Progress Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                          activePreviewRow.hasFinancials === 1
                            ? "border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]"
                            : "bg-[#F1F5F9] text-[#64748B]"
                        }`}
                      >
                        {activePreviewRow.hasFinancials === 1 && (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          LK: {activePreviewRow.hasFinancials === 1 ? "Tersedia" : "Belum ada"}
                        </span>
                      </span>

                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="text-[10.5px] font-semibold text-[#64748B]">Data</span>
                        <div
                          className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E6ECF5]"
                          role="progressbar"
                          aria-label="Cakupan data emiten"
                          aria-valuenow={activePreviewRow.dataCompletenessPct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={`h-full rounded-full ${
                              activePreviewRow.hasFinancials === 1
                                ? "bg-[#059669]"
                                : "bg-[#2563EB]"
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, activePreviewRow.dataCompletenessPct))}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#0B1221]">
                          {activePreviewRow.dataCompletenessPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Opsi 1: Compact GICS Breadcrumb + Tag Strip */}
                  <div className="space-y-2 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] leading-snug">
                      {activePreviewRow.sectorCode && activePreviewRow.sectorName ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: getSectorMonogramTheme(activePreviewRow.sectorCode)
                                .accentBar,
                            }}
                          />
                          <Link
                            href={`/sectors/${activePreviewRow.sectorCode}`}
                            className="font-bold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                          >
                            {activePreviewRow.sectorName}
                          </Link>
                        </>
                      ) : (
                        <span className="font-semibold text-[#64748B]">
                          {activePreviewRow.specialCaseFlag ? "Konglomerasi" : "Pending GICS"}
                        </span>
                      )}

                      {activePreviewRow.subIndustryCode && activePreviewRow.subIndustryName && (
                        <>
                          <span aria-hidden="true" className="font-semibold text-[#94A3B8]">
                            ›
                          </span>
                          <Link
                            href={`/industries/${activePreviewRow.subIndustryCode}`}
                            className="font-semibold text-[#2563EB] hover:underline"
                          >
                            {activePreviewRow.subIndustryName}
                          </Link>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                        {boardLabelId(activePreviewRow.listingBoard)}
                      </span>
                      <ArchetypeBadge archetype={activePreviewRow.accountingArchetype} />
                      <ClassificationStatusBadge status={activePreviewRow.classificationStatus} />
                      <ConfidenceBadge confidence={activePreviewRow.confidenceLevel} />
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCompareItem(activePreviewRow)}
                      className={`ieq-press inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-semibold transition-colors ${
                        inBasket
                          ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#CBD5E1] bg-white text-[#0B1221] hover:bg-[#F8FAFD]"
                      }`}
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{inBasket ? "Di Keranjang" : "+ Bandingkan"}</span>
                    </button>
                    <Link
                      href={`/companies/${activePreviewRow.primaryTicker}`}
                      className="ieq-press inline-flex items-center justify-center gap-1 rounded-lg bg-[#2563EB] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      <span>Buka Detail</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {/* Overview Business Model (Opsi 1 — Structured Business Canvas Mini, merged in same container) */}
                  {(() => {
                    const { primary: mod } = resolveSectorModules(
                      activePreviewRow.sectorCode,
                      activePreviewRow.subIndustryCode
                    );
                    const topProducts = mod.productCategories.slice(0, 3);
                    const topAssets = mod.assetTypes.slice(0, 3);
                    const topDrivers = mod.linkedMacroCodes.slice(0, 4);
                    const topKpis = mod.recommendedKpis.slice(0, 4);

                    return (
                      <div className="space-y-2.5 border-t border-[#E6ECF5] pt-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[12px] font-bold tracking-tight text-[#0B1221]">
                            Overview Business Model
                          </h3>
                          <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[9.5px] font-semibold text-[#1D4ED8]">
                            {activePreviewRow.subIndustryName
                              ? "Basis: Sub-Industri"
                              : `Basis: ${mod.shortLabel}`}
                          </span>
                        </div>

                        <p className="text-[11.5px] leading-relaxed text-[#475569]">
                          <strong className="font-semibold text-[#0B1221]">{mod.titleId}</strong>
                          {activePreviewRow.subIndustryName
                            ? `, dengan fokus pada ${activePreviewRow.subIndustryName}.`
                            : "."}
                        </p>

                        <div className="space-y-2">
                          {/* Model Pendapatan & Aset */}
                          <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2">
                            <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B]">
                              Produk &amp; Aset Inti
                            </div>
                            <div className="mt-1 text-[11px] font-medium leading-snug text-[#0B1221]">
                              {topProducts.join(" · ")}
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-[#64748B]">
                              Aset: {topAssets.join(", ")}
                            </div>
                          </div>

                          {/* Driver & Sensitivitas Utama */}
                          {topDrivers.length > 0 && (
                            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2">
                              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B]">
                                Driver &amp; Sensitivitas Utama
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {topDrivers.map((drv) => (
                                  <Link
                                    key={drv}
                                    href={`/drivers${activePreviewRow.sectorCode ? `?sector=${encodeURIComponent(activePreviewRow.sectorCode)}` : ""}`}
                                    className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                                  >
                                    {formatMacroDriverChip(drv)}
                                  </Link>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* KPI Kunci Analisis */}
                          {topKpis.length > 0 && (
                            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2">
                              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B]">
                                KPI Kunci Analisis
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {topKpis.map((kpi) => (
                                  <span
                                    key={kpi.code}
                                    title={kpi.description}
                                    className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1E293B]"
                                  >
                                    {kpi.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-0.5 text-[11px]">
                          <span className="text-[#64748B]">{mod.shortLabel}</span>
                          <Link
                            href={`/companies/${activePreviewRow.primaryTicker}?tab=business`}
                            className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                          >
                            <span>Business &amp; Assets</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })() : (
              <div className="py-10 text-center text-[12px] text-[#64748B]">
                Tidak ada emiten untuk ditampilkan.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Directory Summary, Quick Exchange Switcher & Compare Basket */}
        {rightTab === "summary" && (
          <div className="mt-3.5 space-y-4">
            {/* Compare Basket (up to 4 tickers -> /compare) */}
            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#0B1221]">
                  Keranjang Bandingkan
                </span>
                <span className="font-mono text-[10.5px] font-semibold text-[#64748B] tabular-nums">
                  {compareBasket.length}/4
                </span>
              </div>
              {compareBasket.length === 0 ? (
                <p className="mt-1.5 text-[11px] text-[#64748B]">
                  Tambahkan 2–4 emiten dari tab Preview untuk membandingkan langsung di halaman Compare.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {compareBasket.map((item) => {
                    const { bareTicker, exchangeLabel } = resolveExchangeAndTicker(item);
                    return (
                      <div
                        key={item.companyId}
                        className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11.5px]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono font-bold text-[#0B1221]">{bareTicker}</span>
                          <span className="truncate text-[10.5px] text-[#64748B]">
                            {item.sectorName ?? "Pending"} · {exchangeLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompareItem(item)}
                          aria-label={`Hapus ${bareTicker} dari perbandingan`}
                          className="rounded p-0.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  <Link
                    href={`/compare?tickers=${encodeURIComponent(
                      compareBasket.map((c) => c.primaryTicker).join(",")
                    )}`}
                    className="ieq-press mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bandingkan ({compareBasket.length}) di /compare</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Quick Exchange Filter Grid (4x2 balanced, zero orphan button) */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
                  Filter Cepat Bursa
                </span>
                {exchange && (
                  <button
                    type="button"
                    onClick={() => {
                      setExchange("");
                      setPage(1);
                    }}
                    className="text-[10.5px] font-semibold text-[#2563EB] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { value: "", label: "Semua" },
                  { value: "IDX", label: "IDX" },
                  { value: "NSE", label: "NSE" },
                  { value: "BSE", label: "BSE" },
                  { value: "NASDAQ", label: "NASDAQ" },
                  { value: "NYSE", label: "NYSE" },
                  { value: "SET", label: "SET" },
                  { value: "MYX", label: "MYX" },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => {
                      setExchange(ex.value);
                      setPage(1);
                    }}
                    className={`rounded-md border px-2 py-1.5 text-center font-mono text-[10.5px] font-semibold transition-colors ${
                      exchange === ex.value
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0B1221]"
                    }`}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Top 5 Sectors by Live Issuer Count (Click to filter left table) */}
            {topSectors.length > 0 && (() => {
              const maxSecCount = Math.max(...topSectors.map((s) => s.issuerCount), 1);
              return (
                <div className="border-t border-[#EEF2F7] pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
                      Top 5 Sektor (Klik Filter)
                    </span>
                    <Link
                      href="/sectors"
                      className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#2563EB] hover:underline"
                    >
                      <span>Semua 11</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="space-y-1.5">
                    {topSectors.map((sec) => {
                      const isActiveSec = sector === sec.code;
                      const pct = Math.max(8, Math.round((sec.issuerCount / maxSecCount) * 100));
                      const secTheme = getSectorMonogramTheme(sec.code);
                      return (
                        <button
                          key={sec.code}
                          type="button"
                          onClick={() => {
                            setSector(isActiveSec ? "" : sec.code);
                            setPage(1);
                          }}
                          className={`grid w-full grid-cols-[minmax(0,118px)_1fr_34px] items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors ${
                            isActiveSec
                              ? "bg-[#EFF6FF] ring-1 ring-[#BFDBFE]"
                              : "hover:bg-[#F8FAFD]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-[#0B1221]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: secTheme.accentBar }}
                            />
                            <span className="truncate">{sec.name}</span>
                          </span>
                          <span className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                            <span
                              className="block h-full rounded-full bg-[#2563EB]"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className="text-right font-mono text-[10.5px] font-bold text-[#334155] tabular-nums">
                            {sec.issuerCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Population & GICS Coverage Bar + 3 KPIs */}
            {(() => {
              const totalPop = meta.coverage?.totalUniverse ?? meta.total;
              const mappedPop = meta.coverage?.mappedCount ?? 0;
              const pendingPop = meta.coverage?.pendingCount ?? Math.max(0, totalPop - mappedPop);
              const lkPop = meta.coverage?.withFinancialsCount ?? 0;
              const mappedPct = totalPop > 0 ? Math.round((mappedPop / totalPop) * 1000) / 10 : 0;

              return (
                <div className="space-y-2.5 border-t border-[#EEF2F7] pt-3 text-[11.5px] tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
                      Cakupan Data Direktori
                    </span>
                    <span className="font-mono text-[10.5px] font-bold text-[#0B1221]">
                      {mappedPct.toFixed(1)}% GICS
                    </span>
                  </div>

                  <div
                    className="flex h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
                    role="progressbar"
                    aria-label="Persentase emiten terpetakan GICS"
                    aria-valuenow={Math.round(mappedPct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full bg-[#2563EB]"
                      style={{ width: `${Math.min(100, mappedPct)}%` }}
                    />
                    <div
                      className="h-full bg-[#F59E0B]/75"
                      style={{ width: `${Math.max(0, 100 - mappedPct)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2">
                      <div className="text-[9.5px] font-medium text-[#64748B]">Populasi</div>
                      <div className="font-mono text-[13px] font-bold text-[#0B1221]">
                        {totalPop.toLocaleString("id-ID")}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2">
                      <div className="text-[9.5px] font-medium text-[#64748B]">Terpetakan</div>
                      <div className="font-mono text-[13px] font-bold text-[#2563EB]">
                        {mappedPop.toLocaleString("id-ID")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setHasFinancials(hasFinancials === "true" ? "" : "true");
                        setBoard("");
                        setPage(1);
                      }}
                      className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/60 px-2.5 py-2 text-left transition-colors hover:bg-[#ECFDF5]"
                    >
                      <div className="text-[9.5px] font-semibold text-[#059669]">Ber-LK</div>
                      <div className="font-mono text-[13px] font-bold text-[#059669]">
                        {lkPop.toLocaleString("id-ID")}
                      </div>
                    </button>
                  </div>

                  {/* 2x2 Quick Research Module Shortcuts */}
                  <div className="border-t border-[#EEF2F7] pt-3">
                    <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
                      Pintasan Modul Riset
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <Link
                        href="/sectors"
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      >
                        <span>11 Sektor GICS</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/stock-picker"
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      >
                        <span>Stock Picker</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/compare"
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      >
                        <span>Compare Peers</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/gics-management"
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                      >
                        <span>Pending ({pendingPop})</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </aside>
      </div>
    </div>
  );
}
