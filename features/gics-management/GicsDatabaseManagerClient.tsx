"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileSpreadsheet,
  ImageOff,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { GicsTreePicker } from "@/components/ui/GicsTreePicker";
import {
  ActiveFilterChipBar,
  type ActiveFilterChip,
} from "@/components/ui/InstitutionalPrimitives";
import type { RoleCode } from "@/lib/rbac";
import { formatByteSize } from "@/lib/logo-optimizer";
import type {
  GicsCompanyRecord,
  GicsManagementSummary,
  GicsSyncConfig,
  GicsSyncSchedule,
  GicsTaxonomyLookup,
} from "@/services/gics-management-service";
import { GicsBatchReviewModal } from "./GicsBatchReviewModal";
import { GicsBulkImportModal } from "./GicsBulkImportModal";
import { GicsCompanyModal } from "./GicsCompanyModal";
import { GicsLogoManagerModal } from "./GicsLogoManagerModal";
import { ApprovalBanner, CitationBadge, useToast } from "@/components/ui/UiKit";
import { useUiMode } from "@/components/layout/UiModeProvider";
import { ActivityIntensityCalendar } from "@/components/terminal/ActivityIntensityCalendar";

export interface GicsUpdateRunRecord {
  id: string;
  runMode: string;
  sourceName: string;
  status: string;
  recordsScanned: number;
  recordsInserted: number;
  recordsUpdated: number;
  recordsDeleted: number;
  recordsFailed: number;
  errorMessage: string | null;
  createdAt: string;
}

interface GicsDatabaseManagerClientProps {
  userRole: RoleCode | null;
  initialSummary: GicsManagementSummary;
  initialCompanies: GicsCompanyRecord[];
  initialTotal: number;
  initialPageSize: number;
  taxonomy: GicsTaxonomyLookup;
  initialHistory: GicsUpdateRunRecord[];
}

type SortKey = "ticker" | "name" | "sector" | "industry" | "updatedAt" | "status";

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Belum pernah";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function scheduleLabel(schedule: GicsSyncSchedule, enabled: boolean): string {
  if (!enabled || schedule === "manual") return "Manual";
  if (schedule === "daily") return "Harian (Aktif)";
  if (schedule === "weekly") return "Mingguan (Aktif)";
  return "Bulanan (Aktif)";
}

export function GicsDatabaseManagerClient({
  userRole,
  initialSummary,
  initialCompanies,
  initialTotal,
  initialPageSize,
  taxonomy,
  initialHistory,
}: GicsDatabaseManagerClientProps) {
  const { pushToast } = useToast();
  const { isTerminal } = useUiMode();
  const canEdit = userRole === "researcher" || userRole === "admin";
  const isAdmin = userRole === "admin";

  // Data state
  const [summary, setSummary] = useState<GicsManagementSummary>(initialSummary);
  const [companies, setCompanies] = useState<GicsCompanyRecord[]>(initialCompanies);
  const [total, setTotal] = useState(initialTotal);
  const [history, setHistory] = useState<GicsUpdateRunRecord[]>(initialHistory);

  // Query state
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [industryFilter, setIndustryFilter] = useState("ALL");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [exchangeFilter, setExchangeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [classificationStatusFilter, setClassificationStatusFilter] = useState<
    "all" | "verified" | "provisional" | "pending"
  >("all");
  const [logoFilter, setLogoFilter] = useState<"all" | "missing" | "present">("all");
  const [sortBy, setSortBy] = useState<SortKey>("ticker");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [loadingTable, setLoadingTable] = useState(false);

  // Batch Review Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchReviewOpen, setBatchReviewOpen] = useState(false);

  // Feedback banner
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modals
  const [companyModal, setCompanyModal] = useState<{
    open: boolean;
    mode: "create" | "edit";
    company: GicsCompanyRecord | null;
  }>({ open: false, mode: "create", company: null });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [logoModal, setLogoModal] = useState<{
    open: boolean;
    company: GicsCompanyRecord | null;
  }>({ open: false, company: null });
  const [deleteTarget, setDeleteTarget] = useState<GicsCompanyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Sync schedule state
  const [schedule, setSchedule] = useState<GicsSyncSchedule>(initialSummary.syncConfig.schedule);
  const [syncEnabled, setSyncEnabled] = useState<boolean>(initialSummary.syncConfig.enabled);
  const [syncSourceName, setSyncSourceName] = useState<string>(initialSummary.syncConfig.sourceName);
  const [syncSourceUrl, setSyncSourceUrl] = useState<string>(initialSummary.syncConfig.sourceUrl);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [runningUpdateNow, setRunningUpdateNow] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchCompaniesAndSummary = useCallback(async () => {
    setLoadingTable(true);
    try {
      const sp = new URLSearchParams();
      if (debouncedQ) sp.set("q", debouncedQ);
      if (sectorFilter !== "ALL") sp.set("sector", sectorFilter);
      if (industryFilter !== "ALL") sp.set("industry", industryFilter);
      if (countryFilter !== "ALL") sp.set("country", countryFilter);
      if (exchangeFilter !== "ALL") sp.set("exchange", exchangeFilter);
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (classificationStatusFilter !== "all") {
        sp.set("classificationStatus", classificationStatusFilter);
      }
      if (logoFilter !== "all") sp.set("logo", logoFilter);
      sp.set("sort", sortBy);
      sp.set("dir", sortDir);
      sp.set("page", String(page));
      sp.set("pageSize", String(pageSize));

      const res = await fetch(`/api/v1/admin/gics/companies?${sp.toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: {
          items: GicsCompanyRecord[];
          total: number;
          summary: GicsManagementSummary;
        };
      };
      if (json.data) {
        setCompanies(json.data.items);
        setTotal(json.data.total);
        setSummary(json.data.summary);
      }
    } finally {
      setLoadingTable(false);
    }
  }, [
    debouncedQ,
    sectorFilter,
    industryFilter,
    countryFilter,
    exchangeFilter,
    statusFilter,
    classificationStatusFilter,
    logoFilter,
    sortBy,
    sortDir,
    page,
    pageSize,
  ]);

  const refreshHistory = useCallback(async () => {
    const res = await fetch("/api/v1/admin/gics/sync");
    if (!res.ok) return;
    const json = (await res.json()) as {
      data?: { syncConfig: GicsSyncConfig; history: GicsUpdateRunRecord[] };
    };
    if (json.data) {
      setHistory(json.data.history);
      setSummary((prev) => ({ ...prev, syncConfig: json.data!.syncConfig }));
    }
  }, []);

  // Trigger reload when filters/sorting/pagination change
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!hydrated) {
      setHydrated(true);
      return;
    }
    void fetchCompaniesAndSummary();
  }, [fetchCompaniesAndSummary, hydrated]);

  const industryOptions = useMemo(() => {
    if (sectorFilter === "ALL" || sectorFilter === "PENDING") return taxonomy.industries;
    return taxonomy.industries.filter((i) => i.sectorCode === sectorFilter);
  }, [taxonomy.industries, sectorFilter]);

  function handleSort(column: SortKey) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir(column === "updatedAt" ? "desc" : "asc");
    }
    setPage(1);
  }

  function renderSortIcon(column: SortKey) {
    if (sortBy !== column) return <ArrowUpDown className="h-3 w-3 text-[#94A3B8]" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#0B1221]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#0B1221]" />
    );
  }

  function resetAllFilters() {
    setSearchInput("");
    setDebouncedQ("");
    setSectorFilter("ALL");
    setIndustryFilter("ALL");
    setCountryFilter("ALL");
    setExchangeFilter("ALL");
    setStatusFilter("all");
    setClassificationStatusFilter("all");
    setLogoFilter("all");
    setSelectedIds(new Set());
    setSortBy("ticker");
    setSortDir("asc");
    setPage(1);
  }

  const selectedCompanyObjects = useMemo(
    () => companies.filter((c) => selectedIds.has(c.companyId)),
    [companies, selectedIds]
  );

  const allOnPageSelected =
    companies.length > 0 && companies.every((c) => selectedIds.has(c.companyId));

  function toggleSelectAllOnPage() {
    if (allOnPageSelected) {
      const next = new Set(selectedIds);
      for (const c of companies) next.delete(c.companyId);
      setSelectedIds(next);
    } else {
      const next = new Set(selectedIds);
      for (const c of companies) next.add(c.companyId);
      setSelectedIds(next);
    }
  }

  function toggleSelectRow(companyId: string) {
    const next = new Set(selectedIds);
    if (next.has(companyId)) next.delete(companyId);
    else next.add(companyId);
    setSelectedIds(next);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/v1/admin/gics/companies/${encodeURIComponent(deleteTarget.companyId)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        const msg = json.error?.message || "Gagal menghapus perusahaan.";
        pushToast({ tone: "error", title: "Gagal menghapus", description: msg });
        return;
      }
      pushToast({
        tone: "success",
        title: `${deleteTarget.primaryTicker} dihapus`,
        description: `${deleteTarget.officialName} berhasil dihapus dari database GICS.`,
      });
      setDeleteTarget(null);
      await Promise.all([fetchCompaniesAndSummary(), refreshHistory()]);
    } catch {
      pushToast({ tone: "error", title: "Kesalahan jaringan", description: "Gagal menghubungi server saat menghapus perusahaan." });
    } finally {
      setDeleting(false);
    }
  }

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSavingSchedule(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/admin/gics/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schedule,
          enabled: schedule === "manual" ? false : syncEnabled,
          sourceName: syncSourceName.trim(),
          sourceUrl: syncSourceUrl.trim(),
        }),
      });
      const json = (await res.json()) as {
        data?: { syncConfig: GicsSyncConfig };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        pushToast({ tone: "error", title: "Gagal menyimpan jadwal", description: json.error?.message || "Periksa kembali konfigurasi." });
        return;
      }
      setSummary((prev) => ({ ...prev, syncConfig: json.data!.syncConfig }));
      setSyncEnabled(json.data.syncConfig.enabled);
      pushToast({
        tone: "success",
        title: "Jadwal pembaruan disimpan",
        description: scheduleLabel(json.data.syncConfig.schedule, json.data.syncConfig.enabled),
      });
    } catch {
      pushToast({ tone: "error", title: "Kesalahan jaringan", description: "Gagal menyimpan jadwal pembaruan." });
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleUpdateNow() {
    if (!isAdmin) {
      pushToast({
        tone: "error",
        title: "Akses dibatasi",
        description: "Hanya akun Admin yang dapat menjalankan Update Now.",
      });
      return;
    }
    setRunningUpdateNow(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/admin/gics/sync", { method: "POST" });
      const json = (await res.json()) as {
        data?: {
          status: string;
          message: string;
          syncConfig: GicsSyncConfig;
          history: GicsUpdateRunRecord[];
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        pushToast({ tone: "error", title: "Update Now gagal", description: json.error?.message || "Gagal menjalankan pembaruan." });
        return;
      }
      setHistory(json.data.history);
      setSummary((prev) => ({ ...prev, syncConfig: json.data!.syncConfig }));
      pushToast({
        tone: json.data.status === "failed" ? "error" : "success",
        title: json.data.status === "failed" ? "Update GICS gagal" : "Update GICS selesai",
        description: json.data.message,
      });
      await fetchCompaniesAndSummary();
    } catch {
      pushToast({ tone: "error", title: "Kesalahan jaringan", description: "Gagal menjalankan Update Now." });
    } finally {
      setRunningUpdateNow(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasActiveFilter =
    Boolean(debouncedQ) ||
    sectorFilter !== "ALL" ||
    industryFilter !== "ALL" ||
    countryFilter !== "ALL" ||
    exchangeFilter !== "ALL" ||
    statusFilter !== "all" ||
    classificationStatusFilter !== "all" ||
    logoFilter !== "all";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6ECF5] pb-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#64748B]">
            <Link href="/" className="hover:text-[#0B1221]">
              Home
            </Link>
            <span>/</span>
            <Link href="/admin" className="hover:text-[#0B1221]">
              Admin &amp; Governance
            </Link>
            <span>/</span>
            <span className="text-[#0B1221]">GICS Database Management</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mt-1 font-display text-[22px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[25px]">
              GICS Database Management
            </h1>
            <CitationBadge
              source={`D1 · ${summary.totalCompanies.toLocaleString("id-ID")} Emiten`}
              asOf={summary.lastUpdatedAt ? summary.lastUpdatedAt.slice(0, 10) : null}
              status="verified"
              className="mt-1"
            />
          </div>
          <p className="mt-1 max-w-3xl text-[12px] text-[#64748B]">
            Pusat pengelolaan database perusahaan berbasis klasifikasi Global Industry Classification Standard (GICS), manajemen &amp; kompresi logo persisten (Cloudflare R2), import massal CSV/Excel, serta pembaruan berkala dengan riwayat audit lengkap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userRole ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] font-medium text-[#0B1221]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isAdmin ? "bg-[#059669]" : canEdit ? "bg-[#2563EB]" : "bg-[#D97706]"
                }`}
              />
              Role: <strong className="uppercase">{userRole}</strong>
            </span>
          ) : (
            <Link
              href="/auth/sign-in"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2563EB] bg-[#EBF2FA] px-3 py-1.5 text-[12px] font-semibold text-[#0B1221] hover:bg-[#DBEAFE]"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-[#2563EB]" />
              Sign In untuk Mengelola Database
            </Link>
          )}
        </div>
      </div>

      {/* RBAC Read-Only Notice */}
      {!canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D97706]/40 bg-[#FFFBF0] px-4 py-2.5 text-[12px] text-[#7A540E]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              <strong>Mode Hanya-Baca (Read-Only):</strong> Perubahan database GICS, import massal, upload logo, dan jadwal pembaruan dibatasi untuk pengguna dengan hak akses <strong>Researcher</strong> atau <strong>Admin</strong>.
            </span>
          </div>
          {!userRole && (
            <Link href="/auth/sign-in" className="font-semibold text-[#0B1221] underline">
              Masuk sekarang
            </Link>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-[12px] ${
            banner.type === "success"
              ? "border-[#059669]/40 bg-[#ECFDF5] text-[#166534]"
              : "border-[#E11D48]/40 bg-[#FFF5F5] text-[#A83838]"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* v2 Terminal Mode Activity Intensity Calendar for GICS Update Runs (Reference Image 3 & 5) */}
      {isTerminal && (
        <ActivityIntensityCalendar
          title="Kalender Pembaruan Database GICS"
          subtitle="Riwayat sinkronisasi, impor massal & verifikasi GICS"
          dates={history.map((h) => h.createdAt)}
          emptyNote="Belum ada riwayat sinkronisasi dalam 12 minggu terakhir."
          stats={[
            {
              label: "Total Perusahaan",
              value: summary.totalCompanies.toLocaleString("id-ID"),
              sub: `${summary.activeCompanies} aktif`,
            },
            {
              label: "Terpetakan GICS",
              value: summary.classifiedCompanies.toLocaleString("id-ID"),
              sub: `${summary.pendingCompanies} pending`,
            },
            {
              label: "Tanpa Logo",
              value: summary.missingLogoCount.toLocaleString("id-ID"),
              sub: `${summary.withLogoCount} berlogo`,
            },
            {
              label: "Riwayat Update",
              value: String(history.length),
              sub: scheduleLabel(summary.syncConfig.schedule, summary.syncConfig.enabled),
            },
          ]}
        />
      )}

      {/* Dashboard Summary KPI Cards (6 Cards) */}
      {!isTerminal && (
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Total Perusahaan</span>
            <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
          </div>
          <div className="mt-1.5 text-[22px] font-bold text-[#0B1221] tabular-nums">
            {summary.totalCompanies.toLocaleString("id-ID")}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
            {summary.activeCompanies} aktif · {summary.inactiveCompanies} nonaktif
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Total Sektor</span>
            <Layers className="h-3.5 w-3.5 text-[#059669]" />
          </div>
          <div className="mt-1.5 text-[22px] font-bold text-[#0B1221] tabular-nums">
            {summary.totalSectors}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
            {summary.classifiedCompanies} terpetakan · {summary.pendingCompanies} pending
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Total Industri</span>
            <Database className="h-3.5 w-3.5 text-[#1E293B]" />
          </div>
          <div className="mt-1.5 text-[22px] font-bold text-[#0B1221] tabular-nums">
            {summary.totalIndustries}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
            {summary.totalSubIndustries} sub-industri resmi GICS
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setLogoFilter((prev) => (prev === "missing" ? "all" : "missing"));
            setPage(1);
          }}
          className={`rounded-md border p-3.5 text-left transition-colors ${
            logoFilter === "missing"
              ? "border-[#D97706] bg-[#FFFBF0]"
              : "border-[#E6ECF5] bg-white hover:border-[#D97706]"
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Tanpa Logo</span>
            <ImageOff className="h-3.5 w-3.5 text-[#D97706]" />
          </div>
          <div className="mt-1.5 text-[22px] font-bold text-[#0B1221] tabular-nums">
            {summary.missingLogoCount.toLocaleString("id-ID")}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
            {summary.withLogoCount} berlogo · Klik untuk filter
          </div>
        </button>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Update Terakhir</span>
            <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
          </div>
          <div className="mt-1.5 text-[13px] font-semibold text-[#0B1221] tabular-nums leading-snug">
            {formatTimestamp(summary.syncConfig.lastRunAt ?? summary.lastUpdatedAt)}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">
            Status run: <span className="font-medium capitalize">{summary.syncConfig.lastRunStatus}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
            <span>Auto-Update</span>
            <CalendarClock className="h-3.5 w-3.5 text-[#059669]" />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                summary.syncConfig.enabled ? "bg-[#059669]" : "bg-[#94A3B8]"
              }`}
            />
            <span className="text-[14px] font-bold text-[#0B1221]">
              {scheduleLabel(summary.syncConfig.schedule, summary.syncConfig.enabled)}
            </span>
          </div>
          <div className="mt-1 text-[11px] leading-snug text-[#64748B]" title={summary.syncConfig.nextRunAt ?? ""}>
            {summary.syncConfig.nextRunAt
              ? `Berikutnya: ${formatTimestamp(summary.syncConfig.nextRunAt)}`
              : "Pembaruan manual / on-demand"}
          </div>
        </div>
      </section>
      )}

      {/* Classification Review Progress & Visual Asset Coverage Strip */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold text-[#0B1221]">
                Progres Review &amp; Verifikasi Klasifikasi GICS
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Sisa belum diverifikasi:{" "}
                <strong className="font-mono text-[#0B1221]">
                  {(summary.provisionalCompanies + summary.pendingCompanies).toLocaleString("id-ID")}
                </strong>{" "}
                emiten ({summary.provisionalCompanies} provisional · {summary.pendingCompanies} pending)
              </p>
            </div>
            <span className="font-mono text-[13px] font-bold text-[#059669]">
              {summary.totalCompanies > 0
                ? `${((summary.verifiedCompanies / summary.totalCompanies) * 100).toFixed(1)}% Verified`
                : "0%"}
            </span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
            <div
              className="bg-[#059669]"
              style={{
                width: `${summary.totalCompanies > 0 ? (summary.verifiedCompanies / summary.totalCompanies) * 100 : 0}%`,
              }}
              title={`Verified: ${summary.verifiedCompanies}`}
            />
            <div
              className="bg-[#2563EB]"
              style={{
                width: `${summary.totalCompanies > 0 ? (summary.provisionalCompanies / summary.totalCompanies) * 100 : 0}%`,
              }}
              title={`Provisional: ${summary.provisionalCompanies}`}
            />
            <div
              className="bg-[#D97706]"
              style={{
                width: `${summary.totalCompanies > 0 ? (summary.pendingCompanies / summary.totalCompanies) * 100 : 0}%`,
              }}
              title={`Pending: ${summary.pendingCompanies}`}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
            {(
              [
                { key: "verified", label: `Verified (${summary.verifiedCompanies})`, cls: "border-[#059669]/40 text-[#166534] bg-[#ECFDF5]" },
                { key: "provisional", label: `Provisional (${summary.provisionalCompanies})`, cls: "border-[#2563EB]/40 text-[#1E3A8A] bg-[#EBF2FA]" },
                { key: "pending", label: `Pending (${summary.pendingCompanies})`, cls: "border-[#D97706]/40 text-[#7A540E] bg-[#FFFBF0]" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => {
                  setClassificationStatusFilter((prev) => (prev === pill.key ? "all" : pill.key));
                  setPage(1);
                }}
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition-colors ${pill.cls} ${
                  classificationStatusFilter === pill.key ? "ring-2 ring-[#0B1221]/30" : "opacity-85 hover:opacity-100"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold text-[#0B1221]">
                Cakupan Aset Visual (Logo &amp; Cover Sektor/Industri)
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Fallback monogram konsisten aktif untuk emiten tanpa logo; optimasi WebP/SVG otomatis.
              </p>
            </div>
            <Link href="/sectors" className="text-[11px] font-semibold text-[#2563EB] hover:underline">
              Kelola Cover Sektor →
            </Link>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2.5 text-[11px]">
            <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2">
              <div className="text-[#64748B]">Logo Emiten</div>
              <div className="mt-0.5 font-mono text-[13px] font-bold text-[#0B1221]">
                {summary.withLogoCount} / {summary.totalCompanies}
              </div>
              <div className="text-[10px] text-[#64748B]">
                {summary.totalCompanies > 0
                  ? `${((summary.withLogoCount / summary.totalCompanies) * 100).toFixed(1)}%`
                  : "0%"}
              </div>
            </div>
            <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2">
              <div className="text-[#64748B]">Cover Sektor</div>
              <div className="mt-0.5 font-mono text-[13px] font-bold text-[#0B1221]">
                {summary.visualAssets?.sectorsWithCover ?? 0} / {summary.visualAssets?.totalSectors ?? 11}
              </div>
              <div className="text-[10px] text-[#64748B]">
                {summary.visualAssets?.totalSectors
                  ? `${Math.round((summary.visualAssets.sectorsWithCover / summary.visualAssets.totalSectors) * 100)}%`
                  : "0%"}
              </div>
            </div>
            <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2">
              <div className="text-[#64748B]">Cover Industri</div>
              <div className="mt-0.5 font-mono text-[13px] font-bold text-[#0B1221]">
                {summary.visualAssets?.industriesWithCover ?? 0} / {summary.visualAssets?.totalIndustries ?? 74}
              </div>
              <div className="text-[10px] text-[#64748B]">
                {summary.visualAssets?.totalIndustries
                  ? `${((summary.visualAssets.industriesWithCover / summary.visualAssets.totalIndustries) * 100).toFixed(1)}%`
                  : "0%"}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Database Toolbar & Table Card */}
      {selectedCompanyObjects.length > 0 && (
        <ApprovalBanner
          title={`Human-in-the-Loop Batch Review (${selectedCompanyObjects.length} emiten dipilih)`}
          summary="Tinjau preview perubahan klasifikasi GICS & referensi sumber sebelum menyetujui. Emiten tanpa bukti klasifikasi tetap dipertahankan sebagai Provisional."
          actions={
            <>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="ieq-press rounded-[9px] border border-[#BFDBFE] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
              >
                Batal Pilihan
              </button>
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => setBatchReviewOpen(true)}
                className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-45"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Tinjau &amp; Verifikasi ({selectedCompanyObjects.length})
              </button>
            </>
          }
        />
      )}

      <section className="ieq-card overflow-hidden">
        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="font-display text-[15px] font-extrabold text-[#0B1221]">
              Database Perusahaan &amp; Klasifikasi GICS
            </h2>
            <p className="text-[11.5px] text-[#64748B] tabular-nums">
              Menampilkan {companies.length} dari {total.toLocaleString("id-ID")} perusahaan yang cocok.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isAdmin || selectedCompanyObjects.length === 0}
              onClick={() => setBatchReviewOpen(true)}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[12px] font-semibold text-[#059669] hover:bg-[#D1FAE5] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
              Batch Review ({selectedCompanyObjects.length})
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setCompanyModal({ open: true, mode: "create", company: null })}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Company
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setImportModalOpen(true)}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#059669]" />
              Import Data
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setLogoModal({ open: true, company: null })}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#2563EB]" />
              Upload Logo
            </button>
            <button
              type="button"
              disabled={!isAdmin || runningUpdateNow}
              onClick={handleUpdateNow}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-[12px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#2563EB] ${runningUpdateNow ? "animate-spin" : ""}`} />
              {runningUpdateNow ? "Updating..." : "Update Now"}
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3">
          <div className="relative min-w-[200px] flex-[1.4]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <input
              type="search"
              aria-label="Cari nama perusahaan atau ticker di database GICS"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama perusahaan atau ticker..."
              className="w-full rounded-lg border border-[#E6ECF5] bg-white py-1.5 pl-8 pr-2.5 text-[16px] sm:text-[12px] text-[#0B1221] focus:border-[#2563EB]"
            />
          </div>

          <div className="min-w-[230px] flex-[1.6]">
            <GicsTreePicker
              maxDepth="industry"
              includePendingOption
              placeholder="Semua Sektor & Industri GICS"
              value={
                sectorFilter === "PENDING"
                  ? { level: "pending" }
                  : industryFilter !== "ALL"
                    ? { level: "industry", sectorCode: sectorFilter !== "ALL" ? sectorFilter : undefined, industryCode: industryFilter }
                    : sectorFilter !== "ALL"
                      ? { level: "sector", sectorCode: sectorFilter }
                      : { level: "all" }
              }
              onChange={(sel) => {
                if (sel.level === "all") {
                  setSectorFilter("ALL");
                  setIndustryFilter("ALL");
                } else if (sel.level === "pending") {
                  setSectorFilter("PENDING");
                  setIndustryFilter("ALL");
                } else if (sel.level === "industry" && sel.industryCode) {
                  setSectorFilter(sel.sectorCode ?? "ALL");
                  setIndustryFilter(sel.industryCode);
                } else if (sel.sectorCode) {
                  setSectorFilter(sel.sectorCode);
                  setIndustryFilter("ALL");
                }
                setPage(1);
              }}
            />
          </div>

          <select
            aria-label="Filter Negara"
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
            className="min-w-[96px] rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="ALL">Negara</option>
            {summary.countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Bursa"
            value={exchangeFilter}
            onChange={(e) => {
              setExchangeFilter(e.target.value);
              setPage(1);
            }}
            className="min-w-[88px] rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="ALL">Bursa</option>
            {summary.exchanges.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "active" | "inactive");
              setPage(1);
            }}
            className="min-w-[90px] rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>

          <select
            aria-label="Filter Klasifikasi GICS"
            value={classificationStatusFilter}
            onChange={(e) => {
              setClassificationStatusFilter(
                e.target.value as "all" | "verified" | "provisional" | "pending"
              );
              setPage(1);
            }}
            className="min-w-[118px] rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">Klasifikasi</option>
            <option value="verified">Verified</option>
            <option value="provisional">Provisional</option>
            <option value="pending">Pending</option>
          </select>

          <select
            aria-label="Filter Logo"
            value={logoFilter}
            onChange={(e) => {
              setLogoFilter(e.target.value as "all" | "missing" | "present");
              setPage(1);
            }}
            className="min-w-[92px] rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">Logo</option>
            <option value="missing">Tanpa Logo</option>
            <option value="present">Berlogo</option>
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="ieq-press shrink-0 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              Reset
            </button>
          )}
        </div>

        {/* Active Filter Summary Chips Bar */}
        <ActiveFilterChipBar
          chips={[
            ...(debouncedQ
              ? [{ key: "q", label: "Pencarian", value: debouncedQ, onRemove: () => { setSearchInput(""); setDebouncedQ(""); setPage(1); } }]
              : []),
            ...(sectorFilter !== "ALL"
              ? [{ key: "sec", label: "Sektor", value: sectorFilter === "PENDING" ? "Pending GICS" : (taxonomy.sectors.find((s) => s.code === sectorFilter)?.name ?? sectorFilter), onRemove: () => { setSectorFilter("ALL"); setIndustryFilter("ALL"); setPage(1); } }]
              : []),
            ...(industryFilter !== "ALL"
              ? [{ key: "ind", label: "Industri", value: industryFilter, onRemove: () => { setIndustryFilter("ALL"); setPage(1); } }]
              : []),
            ...(countryFilter !== "ALL"
              ? [{ key: "ctry", label: "Negara", value: countryFilter, onRemove: () => { setCountryFilter("ALL"); setPage(1); } }]
              : []),
            ...(exchangeFilter !== "ALL"
              ? [{ key: "ex", label: "Bursa", value: exchangeFilter, onRemove: () => { setExchangeFilter("ALL"); setPage(1); } }]
              : []),
            ...(statusFilter !== "all"
              ? [{ key: "st", label: "Aktif", value: statusFilter, onRemove: () => { setStatusFilter("all"); setPage(1); } }]
              : []),
            ...(classificationStatusFilter !== "all"
              ? [{ key: "cls", label: "Klasifikasi", value: classificationStatusFilter.toUpperCase(), onRemove: () => { setClassificationStatusFilter("all"); setPage(1); } }]
              : []),
            ...(logoFilter !== "all"
              ? [{ key: "lg", label: "Logo", value: logoFilter === "missing" ? "Tanpa Logo" : "Berlogo", onRemove: () => { setLogoFilter("all"); setPage(1); } }]
              : []),
          ] satisfies ActiveFilterChip[]}
          onResetAll={resetAllFilters}
        />

        {/* Company Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="sticky left-0 z-10 w-9 min-w-[36px] max-w-[36px] bg-[#F8FAFD] px-2.5 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua emiten di halaman ini"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllOnPage}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1]"
                  />
                </th>
                <th className="px-3 py-2.5">Logo</th>
                <th className="sticky left-9 z-10 bg-[#F8FAFD] px-3 py-2.5 shadow-[inset_-1px_0_0_#E6ECF5]">
                  <button
                    type="button"
                    onClick={() => handleSort("ticker")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    Ticker {renderSortIcon("ticker")}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    Perusahaan {renderSortIcon("name")}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("sector")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    GICS Sector {renderSortIcon("sector")}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("industry")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    Industry &amp; Sub-Industry {renderSortIcon("industry")}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("updatedAt")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    Sumber &amp; Update {renderSortIcon("updatedAt")}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("status")}
                    className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                  >
                    Status {renderSortIcon("status")}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5]">
              {loadingTable && companies.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#64748B]">
                    Memuat data perusahaan...
                  </td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#64748B]">
                    Tidak ada perusahaan yang cocok dengan kriteria pencarian / filter.
                  </td>
                </tr>
              ) : (
                companies.map((comp) => (
                  <tr key={comp.companyId} className="group align-middle hover:bg-[#F6F8FC]">
                    <td className="sticky left-0 z-10 w-9 min-w-[36px] max-w-[36px] bg-white px-2.5 py-2 group-hover:bg-[#F6F8FC]">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${comp.primaryTicker}`}
                        checked={selectedIds.has(comp.companyId)}
                        onChange={() => toggleSelectRow(comp.companyId)}
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1]"
                      />
                    </td>
                    {/* Logo cell */}
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setLogoModal({ open: true, company: comp })}
                        title={
                          comp.logoUrl
                            ? `Logo tersimpan (${formatByteSize(comp.logoCompressedBytes)}). Klik untuk ganti/hapus.`
                            : "Belum ada logo. Klik untuk unggah logo."
                        }
                        className="group relative inline-flex items-center justify-center rounded-md disabled:cursor-default"
                      >
                        <CompanyLogo
                          ticker={comp.primaryTicker}
                          name={comp.officialName}
                          sectorCode={comp.sectorCode}
                          logoUrl={comp.logoUrl}
                          size="md"
                        />
                        {comp.logoUrl && (
                          <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full border border-white bg-[#059669]" />
                        )}
                      </button>
                    </td>

                    {/* Ticker & Exchange */}
                    <td className="sticky left-9 z-10 bg-white px-3 py-2 whitespace-nowrap shadow-[inset_-1px_0_0_#E6ECF5] group-hover:bg-[#F6F8FC]">
                      <Link
                        href={`/companies/${comp.primaryTicker}`}
                        className="font-mono text-[12px] font-bold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                      >
                        {comp.primaryTicker}
                      </Link>
                      <div className="text-[10px] text-[#64748B]">
                        {comp.exchangeCode} · {comp.countryName}
                      </div>
                    </td>

                    {/* Company Name & Website */}
                    <td className="px-3 py-2 max-w-[260px]">
                      <div className="truncate font-medium text-[#0B1221]" title={comp.officialName}>
                        {comp.officialName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#64748B]">
                        {comp.listingBoard && <span>{comp.listingBoard}</span>}
                        {comp.officialWebsite && (
                          <a
                            href={comp.officialWebsite}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline truncate max-w-[160px]"
                          >
                            {comp.officialWebsite.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        )}
                      </div>
                    </td>

                    {/* GICS Sector */}
                    <td className="px-3 py-2 whitespace-nowrap">
                      {comp.sectorCode ? (
                        <div>
                          <span className="rounded bg-[#EBF2FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0B1221]">
                            {comp.sectorCode}
                          </span>
                          <span className="ml-1.5 font-medium text-[#0B1221]">{comp.sectorName}</span>
                          {comp.industryGroupCode && (
                            <div className="mt-0.5 text-[10px] text-[#64748B]">
                              IG {comp.industryGroupCode} · {comp.industryGroupName ?? "—"}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="rounded border border-[#D97706]/40 bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#8F6412]">
                          Pending GICS
                        </span>
                      )}
                    </td>

                    {/* Industry & Sub-Industry */}
                    <td className="px-3 py-2 max-w-[260px]">
                      {comp.industryCode ? (
                        <div>
                          <div className="truncate text-[11px] font-medium text-[#0B1221]" title={`${comp.industryCode} ${comp.industryName ?? ""}`}>
                            <span className="font-mono text-[10px] text-[#64748B]">{comp.industryCode}</span>{" "}
                            {comp.industryName ?? "—"}
                          </div>
                          <div className="truncate text-[10px] text-[#64748B]" title={`${comp.subIndustryCode} ${comp.subIndustryName ?? ""}`}>
                            <span className="font-mono">{comp.subIndustryCode}</span>{" "}
                            {comp.subIndustryName ?? "—"}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#94A3B8]">Belum terpetakan</span>
                      )}
                    </td>

                    {/* Source & Last Updated */}
                    <td className="px-3 py-2 max-w-[190px]">
                      <div className="truncate text-[11px] text-[#475569]" title={comp.dataSourceLabel ?? ""}>
                        {comp.dataSourceLabel ?? "IDX Daftar Saham"}
                      </div>
                      <div className="text-[10px] tabular-nums text-[#64748B]">
                        {formatTimestamp(comp.updatedAt)}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="px-3 py-2 whitespace-nowrap space-y-1">
                      <div>
                        {comp.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#166534]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#94A3B8]" />
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <div>
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                            comp.classificationStatus === "verified"
                              ? "bg-[#ECFDF5] text-[#166534]"
                              : comp.classificationStatus === "provisional"
                                ? "bg-[#EBF2FA] text-[#1E3A8A]"
                                : "bg-[#FFFBF0] text-[#8F6412]"
                          }`}
                        >
                          {comp.classificationStatus}
                        </span>
                      </div>
                    </td>

                    {/* Row Actions */}
                    <td className="px-3 py-2 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setLogoModal({ open: true, company: comp })}
                          title="Upload / Ganti Logo"
                          className="rounded border border-[#E6ECF5] bg-white p-1.5 text-[#2563EB] hover:bg-[#EBF2FA] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setCompanyModal({ open: true, mode: "edit", company: comp })}
                          title="Edit Perusahaan"
                          className="rounded border border-[#E6ECF5] bg-white p-1.5 text-[#0B1221] hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => setDeleteTarget(comp)}
                          title={isAdmin ? "Hapus Perusahaan" : "Hanya Admin dapat menghapus"}
                          className="rounded border border-[#E6ECF5] bg-white p-1.5 text-[#A83838] hover:bg-[#FFF5F5] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2.5 text-[12px]">
          <div className="flex items-center gap-2 text-[#64748B] tabular-nums">
            <span>
              Halaman <strong className="text-[#0B1221]">{page}</strong> dari{" "}
              <strong className="text-[#0B1221]">{totalPages}</strong> ({total.toLocaleString("id-ID")} data)
            </span>
            <select
              aria-label="Jumlah baris per halaman"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] text-[#0B1221]"
            >
              <option value={25}>25 / halaman</option>
              <option value={50}>50 / halaman</option>
              <option value={100}>100 / halaman</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loadingTable}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:bg-[#EBF2FA] disabled:opacity-45"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loadingTable}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:bg-[#EBF2FA] disabled:opacity-45"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Operations Grid: Periodic Auto-Update Schedule + Update History */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Periodic Update Schedule Settings */}
        <div className="rounded-xl border border-[#E6ECF5] bg-white lg:col-span-5">
          <div className="border-b border-[#E6ECF5] px-4 py-3">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">
              Pengaturan Pembaruan Berkala
            </h2>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Konfigurasi jadwal pembaruan otomatis dan sumber data GICS yang sah/berlisensi.
            </p>
          </div>

          <form onSubmit={handleSaveSchedule} className="space-y-3.5 p-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Frekuensi Jadwal
              </label>
              <div className="ieq-seg grid w-full grid-cols-4">
                {(
                  [
                    { value: "manual", label: "Manual" },
                    { value: "daily", label: "Harian" },
                    { value: "weekly", label: "Mingguan" },
                    { value: "monthly", label: "Bulanan" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => {
                      setSchedule(opt.value);
                      if (opt.value === "manual") setSyncEnabled(false);
                      else setSyncEnabled(true);
                    }}
                    className={`rounded-[7px] px-2 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                      schedule === opt.value
                        ? "bg-white text-[#0B1221] shadow-2xs"
                        : "text-[#64748B] hover:text-[#0B1221]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {schedule !== "manual" && (
              <label className="flex items-center gap-2 text-[12px] text-[#0B1221]">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={syncEnabled}
                  onChange={(e) => setSyncEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1]"
                />
                <span>Aktifkan pembaruan otomatis sesuai jadwal ({schedule})</span>
              </label>
            )}

            <div>
              <label
                htmlFor="gics-sync-source-name"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]"
              >
                Nama Sumber Data Resmi / Terkonfigurasi
              </label>
              <input
                id="gics-sync-source-name"
                type="text"
                disabled={!isAdmin}
                value={syncSourceName}
                onChange={(e) => setSyncSourceName(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] disabled:bg-[#F8FAFD]"
              />
            </div>

            <div>
              <label
                htmlFor="gics-sync-source-url"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]"
              >
                URL Feed HTTPS Berlisensi (Opsional — JSON / CSV)
              </label>
              <input
                id="gics-sync-source-url"
                type="url"
                disabled={!isAdmin}
                value={syncSourceUrl}
                onChange={(e) => setSyncSourceUrl(e.target.value)}
                placeholder="https://provider-berlisensi.contoh/gics-idx-feed.json"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] disabled:bg-[#F8FAFD]"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Kepatuhan Lisensi: Standar GICS adalah merek dagang MSCI &amp; S&amp;P Dow Jones Indices. Jika feed API berlisensi belum diisi, <strong>Update Now</strong> menjalankan verifikasi &amp; sinkronisasi internal non-destruktif tanpa memalsukan data eksternal.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] pt-3">
              <button
                type="submit"
                disabled={!isAdmin || savingSchedule}
                className="rounded bg-[#0B1221] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-45"
              >
                {savingSchedule ? "Menyimpan..." : "Simpan Jadwal"}
              </button>
              <button
                type="button"
                disabled={!isAdmin || runningUpdateNow}
                onClick={handleUpdateNow}
                className="inline-flex items-center gap-1.5 rounded border border-[#2563EB] bg-[#EBF2FA] px-3.5 py-1.5 text-[12px] font-semibold text-[#0B1221] hover:bg-[#DBEAFE] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${runningUpdateNow ? "animate-spin" : ""}`} />
                {runningUpdateNow ? "Menjalankan..." : "Update Now"}
              </button>
            </div>
          </form>
        </div>

        {/* Update History Table */}
        <div className="rounded-xl border border-[#E6ECF5] bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E6ECF5] px-4 py-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0B1221]">
                Riwayat Pembaruan &amp; Log Perubahan ({history.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Mencatat setiap tambah/edit/hapus manual, import massal, upload logo, dan sinkronisasi berkala.
              </p>
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                <tr className="border-b border-[#E6ECF5]">
                  <th className="px-3 py-2">Waktu</th>
                  <th className="px-3 py-2">Mode &amp; Sumber</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Perubahan</th>
                  <th className="px-3 py-2">Pesan / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                      Belum ada riwayat pembaruan yang tercatat. Jalankan &ldquo;Update Now&rdquo;, import CSV/Excel, atau edit perusahaan.
                    </td>
                  </tr>
                ) : isTerminal ? (
                  (() => {
                    const grouped = new Map<string, typeof history>();
                    for (const run of history) {
                      const dayKey = String(run.createdAt ?? "").slice(0, 10) || "Tanpa Tanggal";
                      const list = grouped.get(dayKey) ?? [];
                      list.push(run);
                      grouped.set(dayKey, list);
                    }
                    return Array.from(grouped.entries()).map(([dayKey, runs]) => (
                      <Fragment key={dayKey}>
                        <tr className="bg-[#F7F8FA]">
                          <td
                            colSpan={5}
                            className="px-3 py-1.5 text-[10.5px] font-semibold tracking-wide text-[#374151]"
                          >
                            <span className="font-mono">{dayKey}</span>
                            <span className="ml-2 font-normal text-[#6B7280]">
                              · {runs.length} pembaruan
                            </span>
                          </td>
                        </tr>
                        {runs.map((run) => (
                          <tr key={run.id} className="align-top hover:bg-[#F9FAFB]">
                            <td className="px-3 py-2 whitespace-nowrap font-mono tabular-nums text-[#6B7280]">
                              {formatTimestamp(run.createdAt)}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-[#111827]">{run.sourceName}</div>
                              <span className="ieq-mono-pill mt-0.5 inline-block text-[9.5px] uppercase text-[#4B5563]">
                                {run.runMode.replace("_", " ")}
                              </span>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {run.status === "succeeded" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#166534]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                                  Berhasil
                                </span>
                              )}
                              {run.status === "partial" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFBF0] px-2 py-0.5 font-semibold text-[#8F6412]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                                  Parsial
                                </span>
                              )}
                              {run.status === "failed" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5F5] px-2 py-0.5 font-semibold text-[#A83838]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
                                  Gagal
                                </span>
                              )}
                              {run.status === "skipped" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#64748B]">
                                  Dilewati
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-right font-mono tabular-nums text-[#111827]">
                              <span className="text-[#059669]">+{run.recordsInserted}</span>{" "}
                              <span className="text-[#2563EB]">~{run.recordsUpdated}</span>{" "}
                              {run.recordsDeleted > 0 && (
                                <span className="text-[#A83838]">-{run.recordsDeleted}</span>
                              )}{" "}
                              {run.recordsFailed > 0 && (
                                <span className="text-[#D97706]">!{run.recordsFailed}</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[#6B7280] max-w-[220px]">
                              {run.errorMessage ? (
                                <span
                                  title={run.errorMessage}
                                  className="line-clamp-2 break-words text-[#A83838]"
                                >
                                  {run.errorMessage}
                                </span>
                              ) : (
                                <span>{run.recordsScanned} dipindai</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ));
                  })()
                ) : (
                  history.map((run) => (
                    <tr key={run.id} className="align-top hover:bg-[#F8FAFD]">
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums text-[#64748B]">
                        {formatTimestamp(run.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#0B1221]">{run.sourceName}</div>
                        <div className="font-mono text-[10px] uppercase text-[#64748B]">
                          {run.runMode.replace("_", " ")}
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {run.status === "succeeded" && (
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#166534]">
                            Berhasil
                          </span>
                        )}
                        {run.status === "partial" && (
                          <span className="rounded bg-[#FFFBF0] px-1.5 py-0.5 font-semibold text-[#8F6412]">
                            Parsial
                          </span>
                        )}
                        {run.status === "failed" && (
                          <span className="rounded bg-[#FFF5F5] px-1.5 py-0.5 font-semibold text-[#A83838]">
                            Gagal
                          </span>
                        )}
                        {run.status === "skipped" && (
                          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-semibold text-[#64748B]">
                            Dilewati
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-right font-mono tabular-nums text-[#0B1221]">
                        <span className="text-[#059669]">+{run.recordsInserted}</span>{" "}
                        <span className="text-[#2563EB]">~{run.recordsUpdated}</span>{" "}
                        {run.recordsDeleted > 0 && (
                          <span className="text-[#A83838]">-{run.recordsDeleted}</span>
                        )}{" "}
                        {run.recordsFailed > 0 && (
                          <span className="text-[#D97706]">!{run.recordsFailed}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[#64748B] max-w-[220px]">
                        {run.errorMessage ? (
                          <span
                            title={run.errorMessage}
                            className="line-clamp-2 break-words text-[#A83838]"
                          >
                            {run.errorMessage}
                          </span>
                        ) : (
                          <span>{run.recordsScanned} dipindai</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Modals */}
      {companyModal.open && (
        <GicsCompanyModal
          mode={companyModal.mode}
          initialCompany={companyModal.company}
          taxonomy={taxonomy}
          onClose={() => setCompanyModal({ open: false, mode: "create", company: null })}
          onSaved={(msg) => {
            setCompanyModal({ open: false, mode: "create", company: null });
            pushToast({ tone: "success", title: "Data perusahaan disimpan", description: msg });
            void Promise.all([fetchCompaniesAndSummary(), refreshHistory()]);
          }}
          onOpenLogoUpload={(company) => {
            setCompanyModal({ open: false, mode: "create", company: null });
            setLogoModal({ open: true, company });
          }}
        />
      )}

      {importModalOpen && (
        <GicsBulkImportModal
          onClose={() => setImportModalOpen(false)}
          onCommitted={(msg) => {
            setImportModalOpen(false);
            pushToast({ tone: "success", title: "Import GICS selesai", description: msg });
            void Promise.all([fetchCompaniesAndSummary(), refreshHistory()]);
          }}
        />
      )}

      {logoModal.open && (
        <GicsLogoManagerModal
          targetCompany={logoModal.company}
          onClose={() => setLogoModal({ open: false, company: null })}
          onCompleted={(msg) => {
            setLogoModal({ open: false, company: null });
            pushToast({ tone: "success", title: "Logo diperbarui", description: msg });
            void Promise.all([fetchCompaniesAndSummary(), refreshHistory()]);
          }}
        />
      )}

      {batchReviewOpen && selectedCompanyObjects.length > 0 && (
        <GicsBatchReviewModal
          selectedCompanies={selectedCompanyObjects}
          onClose={() => setBatchReviewOpen(false)}
          onCompleted={(msg) => {
            setBatchReviewOpen(false);
            setSelectedIds(new Set());
            pushToast({ tone: "success", title: "Batch review selesai", description: msg });
            void Promise.all([fetchCompaniesAndSummary(), refreshHistory()]);
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#E6ECF5] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-[#FFF1F2] p-2.5 text-[#E11D48]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 id="delete-confirm-title" className="font-display text-[15.5px] font-extrabold text-[#0B1221]">
                  Konfirmasi Penghapusan Perusahaan
                </h3>
                <p className="mt-1 text-[12px] text-[#475569]">
                  Anda akan menghapus <strong>{deleteTarget.primaryTicker}</strong> ({deleteTarget.officialName}) beserta klasifikasi GICS dan logo terkait dari database. Tindakan ini dicatat di audit log dan tidak dapat dibatalkan.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="ieq-press rounded-[9px] border border-[#E6ECF5] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#475569] hover:bg-[#F8FAFD]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="ieq-press rounded-[9px] bg-[#E11D48] px-4 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#BE123C] disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : `Ya, Hapus ${deleteTarget.primaryTicker}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
