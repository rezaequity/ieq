"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Database,
  ExternalLink,
  FileSpreadsheet,
  History,
  Layers,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { FinancialUploadWizard } from "@/features/company/FinancialUploadWizard";
import { EodMarketPricesPanel } from "@/features/database/EodMarketPricesPanel";
import { GicsTreePicker } from "@/components/ui/GicsTreePicker";
import { CitationBadge, useToast } from "@/components/ui/UiKit";
import { useUiMode } from "@/components/layout/UiModeProvider";
import { ActivityIntensityCalendar } from "@/components/terminal/ActivityIntensityCalendar";
import type { DictionaryAccountRow } from "@/lib/financial-workstation-types";

export interface CentralDatabaseOverviewData {
  summary: {
    totalCompanies: number;
    companiesWithReports: number;
    companiesWithoutReports: number;
    completeCount: number;
    partialCount: number;
    needsMappingCount: number;
    restatedCount: number;
    dictionaryCount: number;
    calculatedRatiosCount: number;
  };
  coverage: Array<{
    companyId: string;
    ticker: string;
    officialName: string;
    reportingCurrency: string;
    sectorCode: string | null;
    sectorName: string | null;
    archetype: string | null;
    periodCount: number;
    latestPeriodEnd: string | null;
    lastUpdatedAt: string | null;
    latestVersionNo: number | null;
    qualityStatus: string;
  }>;
  importBatches: Array<Record<string, unknown>>;
  sources: Array<Record<string, unknown>>;
  dictionary: DictionaryAccountRow[];
  periods: Array<Record<string, unknown>>;
}

type DbTab =
  | "statements"
  | "market_prices"
  | "registry"
  | "dictionary"
  | "periods"
  | "imports"
  | "sources"
  | "quality"
  | "ratios";

const TABS: Array<{ id: DbTab; label: string }> = [
  { id: "registry", label: "Company Registry" },
  { id: "statements", label: "Financial Statements" },
  { id: "market_prices", label: "EOD Market Prices" },
  { id: "dictionary", label: "Account Dictionary" },
  { id: "periods", label: "Financial Periods" },
  { id: "imports", label: "Import History" },
  { id: "sources", label: "Data Sources" },
  { id: "quality", label: "Data Quality" },
  { id: "ratios", label: "Calculated Ratios" },
];

function qualityStatusLabel(s: string): string {
  switch (s) {
    case "complete":
      return "✓ Complete";
    case "restated":
      return "↻ Restated";
    case "needs_mapping":
      return "◐ Needs Mapping";
    case "partial":
      return "◐ Partial";
    case "needs_review":
      return "⚑ Needs Review";
    default:
      return "○ Belum Ada";
  }
}

function statusBadge(s: string): string {
  if (s === "complete") return "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]";
  if (s === "restated") return "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]";
  if (s === "needs_mapping" || s === "partial") return "border-[#FDE68A] bg-[#FFFBF0] text-[#92400E]";
  if (s === "needs_review") return "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]";
  return "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]";
}

export function CentralDatabaseHub({
  initialData,
  canEdit,
}: {
  initialData: CentralDatabaseOverviewData;
  canEdit: boolean;
}) {
  const { pushToast } = useToast();
  const { isTerminal } = useUiMode();
  const [data, setData] = useState(initialData);
  const [activeTab, setActiveTab] = useState<DbTab>("statements");
  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [wizardTicker, setWizardTicker] = useState<string | null>(null);

  const reload = async () => {
    const res = await fetch("/api/v1/database/financials/overview");
    if (res.ok) {
      const json = (await res.json()) as { data: CentralDatabaseOverviewData };
      setData(json.data);
    }
  };

  const filteredCoverage = data.coverage.filter((c) => {
    const q = search.trim().toLowerCase();
    if (q && !(c.ticker.toLowerCase().includes(q) || c.officialName.toLowerCase().includes(q))) return false;
    if (sectorFilter && c.sectorCode !== sectorFilter) return false;
    if (statusFilter !== "all" && c.qualityStatus !== statusFilter) return false;
    return true;
  });

  const s = data.summary;

  return (
    <div className="space-y-3.5">
      {/* Compact Header: Primary Actions near Title, Secondary Provenance Metadata right */}
      <section className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Database className="h-4.5 w-4.5 text-[#2563EB]" />
            <h1 className="font-display text-[19px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[21px]">
              Central Financial Database
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {canEdit && (
              <button
                type="button"
                onClick={() => setWizardTicker("")}
                className="ieq-press inline-flex items-center gap-1 rounded-[7px] bg-[#059669] px-2.5 py-1 text-[11.5px] font-semibold text-white shadow-2xs hover:bg-[#047857]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah Laporan</span>
              </button>
            )}
            <Link
              href="/gics-management"
              className="ieq-press inline-flex items-center gap-1 rounded-[7px] border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              <span>Kelola GICS &amp; Logo ({s.totalCompanies})</span>
              <ExternalLink className="h-3 w-3 text-[#2563EB]" />
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-[11px] text-[#64748B] xl:inline">
            Single Source of Truth · 0 duplikasi antarhalaman
          </span>
          <CitationBadge source="D1 Single Source of Truth" status="verified" />
        </div>
      </section>

      {/* v2 Terminal Activity Intensity Calendar (Reference Image 3 & 5 — powered by real D1 import & period dates) */}
      {isTerminal && (
        <ActivityIntensityCalendar
          title="Kalender Pembaruan Laporan Keuangan"
          subtitle="Frekuensi impor & pencatatan periode LK di D1"
          dates={[
            ...data.importBatches.map((b) => String(b.createdAt ?? "")),
            ...data.periods.map((p) => String(p.periodEnd ?? "")),
          ]}
          emptyNote="Belum ada aktivitas impor tercatat dalam rentang 12 minggu terakhir."
          stats={[
            {
              label: "Total Emiten",
              value: s.totalCompanies.toLocaleString("id-ID"),
              sub: `${s.companiesWithReports} memiliki LK`,
            },
            {
              label: "Status Complete",
              value: String(s.completeCount),
              sub: `${s.restatedCount} restated`,
            },
            {
              label: "Import Batches",
              value: String(data.importBatches.length),
              sub: "Riwayat unggahan D1",
            },
            {
              label: "Rasio Aktif",
              value: String(s.calculatedRatiosCount),
              sub: `${s.dictionaryCount} akun PSAK`,
            },
          ]}
        />
      )}

      {/* Top 5 Summary Cards (v1 layout; in v2 summary stats are unified inside Calendar above) */}
      {!isTerminal && (
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="ieq-card p-3.5">
          <div className="text-[10.5px] font-semibold uppercase text-[#64748B]">Total Perusahaan</div>
          <div className="mt-1 font-mono text-[20px] font-bold text-[#0B1221] tabular-nums">{s.totalCompanies}</div>
          <div className="text-[11px] text-[#64748B]">{s.companiesWithReports} punya laporan · {s.companiesWithoutReports} belum</div>
        </div>
        <div className="ieq-card border-[#A7F3D0] bg-[#ECFDF5]/50 p-3.5">
          <div className="text-[10.5px] font-semibold uppercase text-[#065F46]">Complete</div>
          <div className="mt-1 font-mono text-[20px] font-bold text-[#059669] tabular-nums">{s.completeCount}</div>
          <div className="text-[11px] text-[#065F46]">Teraudit &amp; rasio siap</div>
        </div>
        <div className="ieq-card border-[#FDE68A] bg-[#FFFBEB]/60 p-3.5">
          <div className="text-[10.5px] font-semibold uppercase text-[#92400E]">Needs Mapping / Partial</div>
          <div className="mt-1 font-mono text-[20px] font-bold text-[#B45309] tabular-nums">
            {s.needsMappingCount + s.partialCount}
          </div>
          <div className="text-[11px] text-[#92400E]">Perlu kelengkapan / mapping</div>
        </div>
        <div className="ieq-card border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5">
          <div className="text-[10.5px] font-semibold uppercase text-[#1D4ED8]">Restated / Review</div>
          <div className="mt-1 font-mono text-[20px] font-bold text-[#2563EB] tabular-nums">{s.restatedCount}</div>
          <div className="text-[11px] text-[#1D4ED8]">Versi baru &amp; histori utuh</div>
        </div>
        <div className="ieq-card col-span-2 p-3.5 sm:col-span-1">
          <div className="text-[10.5px] font-semibold uppercase text-[#64748B]">Kamus Akun &amp; Rasio</div>
          <div className="mt-1 font-mono text-[20px] font-bold text-[#0B1221] tabular-nums">
            {s.dictionaryCount} / {s.calculatedRatiosCount}
          </div>
          <div className="text-[11px] text-[#64748B]">Akun PSAK ID-EN / Rasio aktif</div>
        </div>
      </section>
      )}

      {/* 9-Tab Hub */}
      <div className="ieq-card overflow-hidden">
        <div className="relative border-b border-[#E6ECF5] bg-[#F8FAFD]">
          <div
            role="tablist"
            aria-label="Central Database sections"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3 pr-8 pt-1"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`border-b-2 px-3 py-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  activeTab === t.id
                    ? "border-[#2563EB] text-[#2563EB]"
                    : "border-transparent text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-[#F8FAFD] to-transparent lg:hidden"
          />
        </div>

        <div className="p-4">
          {/* TAB: COMPANY REGISTRY */}
          {activeTab === "registry" && (
            <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-5 space-y-3 text-[12px]">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#0B1221]">
                <Layers className="h-4 w-4 text-[#2563EB]" />
                Company Registry Terpusat ({s.totalCompanies} Emiten BEI)
              </div>
              <p className="text-[#475569]">
                Registri identitas perusahaan (`company_id` stabil), klasifikasi GICS 4-level, upload logo R2, dan
                sinkronisasi massal dikelola penuh di halaman GICS Database Management yang berbagi tabel `companies`
                dan `company_latest_snapshots` yang sama.
              </p>
              <Link
                href="/gics-management"
                className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-4 py-2 font-semibold text-white hover:bg-[#1E293B]"
              >
                Buka GICS Database Management →
              </Link>
            </div>
          )}

          {/* TAB: EOD MARKET PRICES */}
          {activeTab === "market_prices" && (
            <EodMarketPricesPanel canEdit={canEdit} onCommitted={() => void reload()} />
          )}

          {/* TAB: FINANCIAL STATEMENTS COVERAGE */}
          {activeTab === "statements" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    aria-label="Cari ticker atau nama perusahaan di database keuangan"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari ticker / nama perusahaan..."
                    className="w-full sm:w-60 rounded-lg border border-[#E6ECF5] bg-white px-3 py-1.5 text-[16px] sm:text-[12px]"
                  />
                  <GicsTreePicker
                    maxDepth="sub_industry"
                    placeholder="Semua Sektor GICS"
                    className="min-w-[210px]"
                    value={sectorFilter ? { level: "sector", sectorCode: sectorFilter } : { level: "all" }}
                    onChange={(sel) => setSectorFilter(sel.sectorCode ?? "")}
                  />
                  <select
                    aria-label="Filter status kualitas laporan keuangan"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="all">Semua Status</option>
                    <option value="complete">Complete</option>
                    <option value="restated">Restated</option>
                    <option value="needs_mapping">Needs Mapping</option>
                    <option value="partial">Partial</option>
                    <option value="empty">Belum Ada Laporan</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#059669] font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Tersinkronisasi otomatis ke Financials, Valuation, Screener &amp; Compare
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[#E6ECF5]">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead className="bg-[#F8FAFD] text-[11px] font-semibold uppercase text-[#64748B]">
                    <tr>
                      <th className="ieq-sticky-col bg-[#F8FAFD] px-3 py-2">Perusahaan</th>
                      <th className="px-3 py-2">Archetype</th>
                      <th className="px-3 py-2">Periode</th>
                      <th className="px-3 py-2">Status Kualitas</th>
                      <th className="px-3 py-2">Update Terakhir</th>
                      <th className="px-3 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    {filteredCoverage.map((row) => (
                      <tr key={row.companyId} className="group hover:bg-[#F8FAFD]">
                        <td className="ieq-sticky-col bg-white px-3 py-2 whitespace-nowrap group-hover:bg-[#F8FAFD]">
                          <span className="font-mono font-bold text-[#0B1221]">{row.ticker}</span>
                          <span className="ml-2 hidden text-[#475569] sm:inline">{row.officialName}</span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#64748B]">{row.archetype ?? "non_financial"}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {row.periodCount > 0
                            ? `${row.periodCount} periode (${row.latestPeriodEnd ?? "—"})`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge(row.qualityStatus)}`}>
                            {qualityStatusLabel(row.qualityStatus)}
                            {row.latestVersionNo ? ` · v${row.latestVersionNo}` : ""}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#64748B]">
                          {row.lastUpdatedAt ? row.lastUpdatedAt.slice(0, 10) : "—"}
                        </td>
                        <td className="px-3 py-2 text-right space-x-2">
                          <Link
                            href={`/companies/${encodeURIComponent(row.ticker)}`}
                            className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                          >
                            Financials ↗
                          </Link>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setWizardTicker(row.ticker)}
                              className="ieq-press rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
                            >
                              Unggah
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: ACCOUNT DICTIONARY */}
          {activeTab === "dictionary" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
                <BookOpen className="h-4 w-4 text-[#2563EB]" />
                Kamus Akun Standar PSAK/IFRS ({data.dictionary.length} Akun &amp; Rasio — ID / EN)
              </div>
              <div className="max-h-[460px] overflow-auto rounded border border-[#E6ECF5]">
                <table className="w-full text-left text-[11.5px]">
                  <thead className="sticky top-0 bg-[#F8FAFD] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Kode</th>
                      <th className="px-3 py-2">Nama Indonesia (ID)</th>
                      <th className="px-3 py-2">English (EN)</th>
                      <th className="px-3 py-2">Grup</th>
                      <th className="px-3 py-2">Archetype</th>
                      <th className="px-3 py-2">Induk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    {data.dictionary.map((d) => (
                      <tr key={d.metricCode}>
                        <td className="px-3 py-1.5 font-mono font-semibold text-[#0B1221]">{d.metricCode}</td>
                        <td className="px-3 py-1.5">{d.labelId ?? d.metricName}</td>
                        <td className="px-3 py-1.5 text-[#475569]">{d.metricName}</td>
                        <td className="px-3 py-1.5 font-mono text-[10.5px]">{d.statementGroup ?? d.category}</td>
                        <td className="px-3 py-1.5 text-[#64748B]">{d.archetypeScope}</td>
                        <td className="px-3 py-1.5 font-mono text-[10.5px] text-[#64748B]">{d.parentMetricCode ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: FINANCIAL PERIODS */}
          {activeTab === "periods" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
                <Calendar className="h-4 w-4 text-[#2563EB]" />
                Daftar Periode Laporan Keuangan ({data.periods.length})
              </div>
              {data.periods.length === 0 ? (
                <p className="text-[12px] text-[#64748B]">Belum ada periode laporan keuangan yang diunggah.</p>
              ) : (
                <div className="overflow-x-auto rounded border border-[#E6ECF5]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#F8FAFD] text-[11px] text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Ticker</th>
                        <th className="px-3 py-2">Frekuensi / Basis</th>
                        <th className="px-3 py-2">Tahun / Q</th>
                        <th className="px-3 py-2">Akhir Periode</th>
                        <th className="px-3 py-2">Mata Uang</th>
                        <th className="px-3 py-2">Audit / Restated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {data.periods.map((p, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono font-bold text-[#0B1221]">{String(p.ticker)}</td>
                          <td className="px-3 py-2">{String(p.reportingFrequency)} ({String(p.periodBasis)})</td>
                          <td className="px-3 py-2 font-mono">
                            {String(p.fiscalYear)}{p.fiscalQuarter ? ` Q${String(p.fiscalQuarter)}` : ""}
                          </td>
                          <td className="px-3 py-2 font-mono">{String(p.periodEnd)}</td>
                          <td className="px-3 py-2 font-mono">{String(p.currencyCode)}</td>
                          <td className="px-3 py-2 text-[11px]">
                            {Number(p.isAudited) === 1 ? "Audited" : "Unaudited"}
                            {Number(p.isRestated) === 1 ? " · Restated" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: IMPORT HISTORY */}
          {activeTab === "imports" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
                <History className="h-4 w-4 text-[#2563EB]" />
                Riwayat Impor Laporan Keuangan ({data.importBatches.length})
              </div>
              {data.importBatches.length === 0 ? (
                <p className="text-[12px] text-[#64748B]">Belum ada riwayat impor laporan keuangan.</p>
              ) : (
                <div className="overflow-x-auto rounded border border-[#E6ECF5]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#F8FAFD] text-[11px] text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Waktu</th>
                        <th className="px-3 py-2">Emiten</th>
                        <th className="px-3 py-2">File &amp; Sumber</th>
                        <th className="px-3 py-2 text-right">Baris</th>
                        <th className="px-3 py-2 text-right">Unmapped</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {isTerminal
                        ? (() => {
                            const grouped = new Map<string, typeof data.importBatches>();
                            for (const b of data.importBatches) {
                              const dayKey = String(b.createdAt ?? "").slice(0, 10) || "Tanpa Tanggal";
                              const list = grouped.get(dayKey) ?? [];
                              list.push(b);
                              grouped.set(dayKey, list);
                            }
                            return Array.from(grouped.entries()).map(([dayKey, batches]) => (
                              <Fragment key={dayKey}>
                                <tr className="bg-[#F7F8FA]">
                                  <td
                                    colSpan={6}
                                    className="px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#374151]"
                                  >
                                    <span className="font-mono">{dayKey}</span>
                                    <span className="ml-2 font-normal text-[#6B7280]">
                                      · {batches.length} batch impor
                                    </span>
                                  </td>
                                </tr>
                                {batches.map((b, i) => (
                                  <tr key={`${dayKey}-${i}`} className="hover:bg-[#F9FAFB]">
                                    <td className="px-3 py-2 font-mono text-[11px] text-[#6B7280] tabular-nums">
                                      {String(b.createdAt ?? "").slice(11, 16) || String(b.createdAt ?? "").slice(0, 16)}
                                    </td>
                                    <td className="px-3 py-2">
                                      <span className="ieq-mono-pill font-bold text-[#111827]">
                                        {String(b.ticker)}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2">
                                      <div className="font-medium text-[#111827]">{String(b.filename ?? "—")}</div>
                                      <div className="text-[10.5px] text-[#6B7280]">{String(b.sourceName)}</div>
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums">{String(b.totalRows)}</td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums">{String(b.unmappedRows)}</td>
                                    <td className="px-3 py-2">
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                                        {String(b.status)}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </Fragment>
                            ));
                          })()
                        : data.importBatches.map((b, i) => (
                            <tr key={i}>
                              <td className="px-3 py-2 font-mono text-[11px]">{String(b.createdAt).slice(0, 16)}</td>
                              <td className="px-3 py-2 font-mono font-bold text-[#0B1221]">{String(b.ticker)}</td>
                              <td className="px-3 py-2">
                                <div>{String(b.filename ?? "—")}</div>
                                <div className="text-[10.5px] text-[#64748B]">{String(b.sourceName)}</div>
                              </td>
                              <td className="px-3 py-2 text-right font-mono">{String(b.totalRows)}</td>
                              <td className="px-3 py-2 text-right font-mono">{String(b.unmappedRows)}</td>
                              <td className="px-3 py-2">
                                <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]">
                                  {String(b.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: DATA SOURCES */}
          {activeTab === "sources" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
                <FileSpreadsheet className="h-4 w-4 text-[#2563EB]" />
                Sumber Data Resmi &amp; Adapter API Masa Depan ({data.sources.length})
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {data.sources.map((src, i) => (
                  <div key={i} className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px]">
                    <div className="flex items-center justify-between">
                      <strong className="text-[#0B1221]">{String(src.sourceName)}</strong>
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#475569] border border-[#E6ECF5]">
                        Tier {String(src.tier)}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#64748B]">Tipe: {String(src.sourceType)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: DATA QUALITY DASHBOARD */}
          {activeTab === "quality" && (
            <div className="space-y-3 text-[12px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
                  <ShieldCheck className="h-4 w-4 text-[#059669]" />
                  Dashboard Kualitas Data Laporan Keuangan
                </div>
                <Link href="/admin" className="text-[11.5px] font-semibold text-[#2563EB] hover:underline">
                  Buka QA &amp; Audit Governance (/admin) →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded border border-[#FDE68A] bg-[#FFFBF0] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
                    <AlertTriangle className="h-4 w-4" /> Perusahaan Tanpa Laporan
                  </div>
                  <div className="font-mono text-[20px] font-bold text-[#92400E]">{s.companiesWithoutReports}</div>
                  <p className="text-[11px] text-[#7A540E]">
                    Emiten belum memiliki laporan keuangan unggahan (ditampilkan jujur sebagai empty state).
                  </p>
                </div>
                <div className="rounded border border-[#FDE68A] bg-[#FFFBF0] p-3.5 space-y-1">
                  <div className="font-semibold text-[#92400E]">Perlu Mapping Akun</div>
                  <div className="font-mono text-[20px] font-bold text-[#92400E]">{s.needsMappingCount}</div>
                  <p className="text-[11px] text-[#7A540E]">
                    Laporan memiliki akun As Reported yang belum dihubungkan ke kamus akun standar.
                  </p>
                </div>
                <div className="rounded border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 space-y-1">
                  <div className="font-semibold text-[#1E40AF]">Versi Restated / Revisi</div>
                  <div className="font-mono text-[20px] font-bold text-[#1E40AF]">{s.restatedCount}</div>
                  <p className="text-[11px] text-[#1E40AF]">
                    Laporan disajikan ulang dengan riwayat versi sebelumnya tersimpan penuh di D1.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB: CALCULATED RATIOS */}
          {activeTab === "ratios" && (
            <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-5 space-y-2 text-[12px]">
              <strong className="text-[14px] text-[#0B1221]">
                Calculated Ratios Engine — {s.calculatedRatiosCount} Rasio Tersimpan Aktif
              </strong>
              <p className="text-[#475569]">
                Setiap kali laporan keuangan baru atau restatement disetujui melalui Wizard Unggah, mesin kalkulasi
                otomatis menghitung ulang rasio Profitabilitas, Likuiditas, Solvabilitas, Efisiensi, DuPont, dan rasio
                khusus sektor (NIM, LDR, CASA, CIR untuk Perbankan) lalu menyimpannya ke `financial_ratios` agar
                langsung terbaca oleh **Financials &amp; Ratios**, **Stock Picker (Screener)**, dan **Peer Comparison**.
              </p>
              <div className="flex gap-2 pt-2">
                <Link href="/stock-picker" className="rounded bg-[#0B1221] px-3.5 py-1.5 font-semibold text-white">
                  Buka Stock Picker (Screener) →
                </Link>
                <Link href="/compare" className="rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 font-semibold text-[#0B1221]">
                  Buka Peer Comparison →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {wizardTicker !== null && (
        <FinancialUploadWizard
          defaultTicker={wizardTicker}
          onClose={() => setWizardTicker(null)}
          onCommitted={(savedTicker) => {
            pushToast({
              tone: "success",
              title: `Laporan ${savedTicker || "Emiten"} tersimpan`,
              description: "Central Financial Database & rasio lintas halaman telah diperbarui.",
            });
            void reload();
          }}
        />
      )}
    </div>
  );
}
