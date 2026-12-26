"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Scale,
  Search,
  Square,
  X,
} from "lucide-react";
import {
  ArchetypeBadge,
  ClassificationStatusBadge,
  ConfidenceBadge,
} from "@/components/ui/Badges";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import {
  buildCompareIssuersUrl,
  DEFAULT_ISSUER_FILTERS,
  filterAndSortIssuers,
  toggleBoundedSelection,
  type IssuerFilterState,
  type WorkstationIssuerItem,
} from "@/lib/sector-workstation";

const PAGE_SIZE = 15;

interface SectorIssuerScreeningTabProps {
  sectorCode: string;
  sectorName: string;
  issuers: WorkstationIssuerItem[];
  industries: { code: string; name: string }[];
  subIndustries: { code: string; name: string; parentIndustryCode: string }[];
  filters: IssuerFilterState;
  onChangeFilters: (next: IssuerFilterState) => void;
  selectedTickers: string[];
  onChangeSelectedTickers: (next: string[]) => void;
}

export function SectorIssuerScreeningTab({
  sectorCode,
  sectorName,
  issuers,
  industries,
  subIndustries,
  filters,
  onChangeFilters,
  selectedTickers,
  onChangeSelectedTickers,
}: SectorIssuerScreeningTabProps) {
  const [page, setPage] = useState(1);
  const [limitNotice, setLimitNotice] = useState(false);

  const filteredIssuers = useMemo(
    () => filterAndSortIssuers(issuers, filters),
    [issuers, filters]
  );

  const totalPages = Math.max(1, Math.ceil(filteredIssuers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedIssuers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredIssuers.slice(start, start + PAGE_SIZE);
  }, [filteredIssuers, safePage]);

  const availableSubIndustries = useMemo(() => {
    if (!filters.industryCode) return subIndustries;
    return subIndustries.filter((s) => s.parentIndustryCode === filters.industryCode);
  }, [subIndustries, filters.industryCode]);

  const selectedIssuerObjects = useMemo(() => {
    const byTicker = new Map(issuers.map((i) => [i.primaryTicker, i]));
    return selectedTickers
      .map((t) => byTicker.get(t))
      .filter((x): x is WorkstationIssuerItem => Boolean(x));
  }, [issuers, selectedTickers]);

  const selectedDistinctSubIndustries = useMemo(
    () => new Set(selectedIssuerObjects.map((i) => i.subIndustryCode).filter(Boolean)),
    [selectedIssuerObjects]
  );

  const updateFilter = (patch: Partial<IssuerFilterState>) => {
    setPage(1);
    onChangeFilters({ ...filters, ...patch });
  };

  const handleSort = (col: IssuerFilterState["sortBy"]) => {
    if (filters.sortBy === col) {
      updateFilter({ sortDir: filters.sortDir === "asc" ? "desc" : "asc" });
    } else {
      updateFilter({ sortBy: col, sortDir: "asc" });
    }
  };

  const handleToggleTicker = (ticker: string) => {
    const res = toggleBoundedSelection(selectedTickers, ticker, 4);
    setLimitNotice(res.limitReached);
    onChangeSelectedTickers(res.next);
  };

  const hasActiveFilter =
    filters.q.trim() !== "" ||
    filters.industryCode !== "" ||
    filters.subIndustryCode !== "" ||
    filters.status !== "" ||
    filters.confidence !== "" ||
    filters.hasFinancials !== "all";

  const SortIcon = ({ col }: { col: IssuerFilterState["sortBy"] }) => {
    if (filters.sortBy !== col) {
      return <ArrowUpDown className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />;
    }
    return filters.sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Filter Toolbar */}
      <section
        aria-label="Filter screening emiten"
        className="rounded-lg border border-[#E6ECF5] bg-white p-3.5"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          {/* Pencarian */}
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="issuer-search-input"
              aria-label="Cari ticker atau nama emiten"
              value={filters.q}
              onChange={(e) => updateFilter({ q: e.target.value })}
              placeholder="Cari ticker atau nama perusahaan..."
              className="w-full rounded-md border border-[#CBD5E1] bg-white py-1.5 pr-3 pl-8 text-[12px] text-[#0B1221] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          {/* Filter Industri (6-digit) */}
          <select
            aria-label="Filter Industri"
            data-testid="issuer-filter-industry"
            value={filters.industryCode}
            onChange={(e) =>
              updateFilter({ industryCode: e.target.value, subIndustryCode: "" })
            }
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="">Semua Industri ({industries.length})</option>
            {industries.map((ind) => (
              <option key={ind.code} value={ind.code}>
                {ind.code} · {ind.name}
              </option>
            ))}
          </select>

          {/* Filter Sub-Industri (8-digit) */}
          <select
            aria-label="Filter Sub-Industri"
            data-testid="issuer-filter-subindustry"
            value={filters.subIndustryCode}
            onChange={(e) => updateFilter({ subIndustryCode: e.target.value })}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="">Semua Sub-Industri ({availableSubIndustries.length})</option>
            {availableSubIndustries.map((sub) => (
              <option key={sub.code} value={sub.code}>
                {sub.code} · {sub.name}
              </option>
            ))}
          </select>

          {/* Filter Confidence & Status */}
          <select
            aria-label="Filter Confidence"
            value={filters.confidence}
            onChange={(e) => updateFilter({ confidence: e.target.value })}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="">Semua Confidence</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {/* Filter Ketersediaan LK */}
          <select
            aria-label="Filter Ketersediaan Laporan Keuangan"
            data-testid="issuer-filter-financials"
            value={filters.hasFinancials}
            onChange={(e) =>
              updateFilter({
                hasFinancials: e.target.value as IssuerFilterState["hasFinancials"],
              })
            }
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <option value="all">Semua LK</option>
            <option value="yes">Sudah Ada LK</option>
            <option value="no">Belum Ada LK</option>
          </select>
        </div>

        {/* Result count + status filter pills + reset */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            <span data-testid="issuer-result-count" className="text-[#475569] tabular-nums">
              Menampilkan{" "}
              <strong className="font-semibold text-[#0B1221]">
                {filteredIssuers.length}
              </strong>{" "}
              dari {issuers.length} emiten unik di {sectorName}
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              •
            </span>
            <select
              aria-label="Filter Status Klasifikasi"
              value={filters.status}
              onChange={(e) => updateFilter({ status: e.target.value })}
              className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 text-[11px] text-[#475569]"
            >
              <option value="">Status: Semua</option>
              <option value="verified">Verified</option>
              <option value="provisional">Provisional</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              data-testid="issuer-reset-filters"
              onClick={() => {
                setPage(1);
                onChangeFilters(DEFAULT_ISSUER_FILTERS);
              }}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </section>

      {/* Bar Pilihan Perbandingan 2–4 Emiten (persisten saat filter berubah) */}
      {selectedTickers.length > 0 && (
        <div
          data-testid="issuer-compare-bar"
          role="region"
          aria-label="Emiten terpilih untuk dibandingkan"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#2563EB]/40 bg-[#EEF4FB] px-4 py-2.5 text-[12px]"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#0B1221]">
                Emiten Terpilih ({selectedTickers.length}/4):
              </span>
              {selectedTickers.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0B1221]"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => handleToggleTicker(t)}
                    aria-label={`Hapus ${t} dari pilihan perbandingan`}
                    className="text-[#64748B] hover:text-[#0B1221]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            {selectedDistinctSubIndustries.size > 1 && (
              <p className="text-[11px] text-[#92400E]">
                Catatan: Pilihan mencakup lintas sub-industri dalam sektor {sectorName}. Konteks kesebandingan akan ditampilkan di halaman perbandingan.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedTickers.length >= 2 ? (
              <Link
                data-testid="compare-selected-issuers-link"
                href={buildCompareIssuersUrl(selectedTickers, sectorCode)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1221] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bandingkan Terpilih ({selectedTickers.length})</span>
              </Link>
            ) : (
              <span className="rounded-md bg-[#CBD5E1] px-3 py-1.5 text-[11.5px] font-medium text-[#475569]">
                Pilih min. 2 emiten
              </span>
            )}
            <button
              type="button"
              data-testid="clear-selected-issuers-btn"
              onClick={() => {
                onChangeSelectedTickers([]);
                setLimitNotice(false);
              }}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#F6F8FC]"
            >
              Hapus Pilihan
            </button>
          </div>
        </div>
      )}

      {limitNotice && (
        <div
          role="alert"
          className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-[11.5px] font-medium text-[#92400E]"
        >
          Maksimal 4 emiten dapat dibandingkan sekaligus. Hapus salah satu ticker terpilih untuk mengganti.
        </div>
      )}

      {/* Tabel Emiten */}
      {filteredIssuers.length === 0 ? (
        <div
          data-testid="issuer-empty-state"
          className="rounded-lg border border-[#E6ECF5] bg-white p-8 text-center"
        >
          <p className="text-[13px] font-semibold text-[#0B1221]">
            Tidak ada emiten yang cocok dengan filter aktif.
          </p>
          <p className="mt-1 text-[11.5px] text-[#64748B]">
            Coba longgarkan kata kunci pencarian atau reset filter industri dan ketersediaan LK.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                onChangeFilters(DEFAULT_ISSUER_FILTERS);
              }}
              className="mt-3 rounded-md bg-[#0B1221] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#1E293B]"
            >
              Tampilkan Semua Emiten Sektor
            </button>
          )}
        </div>
      ) : (
        <section className="overflow-hidden rounded-lg border border-[#E6ECF5] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  <th className="w-10 px-3 py-2.5 text-center">Pilih</th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort("ticker")}
                      className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                    >
                      <span>Emiten</span>
                      <SortIcon col="ticker" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort("subIndustry")}
                      className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                    >
                      <span>Sub-Industri</span>
                      <SortIcon col="subIndustry" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">Arketipe</th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                    >
                      <span>Status</span>
                      <SortIcon col="status" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleSort("confidence")}
                      className="inline-flex items-center gap-1 hover:text-[#0B1221]"
                    >
                      <span>Confidence</span>
                      <SortIcon col="confidence" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-center">Data LK</th>
                  <th className="px-3 py-2.5 text-right">Profil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {paginatedIssuers.map((c) => {
                  const isChecked = selectedTickers.includes(c.primaryTicker);
                  return (
                    <tr
                      key={c.companyId}
                      className={`transition-colors ${
                        isChecked ? "bg-[#EEF4FB]/70" : "hover:bg-[#F6F8FC]"
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          data-testid={`select-issuer-${c.primaryTicker}`}
                          onClick={() => handleToggleTicker(c.primaryTicker)}
                          aria-pressed={isChecked}
                          aria-label={`Pilih ${c.primaryTicker} untuk perbandingan`}
                          className="inline-flex items-center justify-center rounded p-1 text-[#475569] hover:text-[#0B1221] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                        >
                          {isChecked ? (
                            <CheckSquare className="h-4 w-4 text-[#2563EB]" />
                          ) : (
                            <Square className="h-4 w-4 text-[#94A3B8]" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/companies/${c.primaryTicker}`}
                          className="flex items-center gap-2.5 group"
                        >
                          <CompanyLogo
                            ticker={c.primaryTicker}
                            name={c.officialName}
                            sectorCode={c.sectorCode}
                            logoUrl={c.logoUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-mono text-[12px] font-bold text-[#0B1221] group-hover:text-[#2563EB] group-hover:underline">
                              {c.primaryTicker}
                            </div>
                            <div className="max-w-[220px] truncate text-[11px] text-[#64748B]">
                              {c.officialName}
                            </div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">
                        {c.subIndustryCode ? (
                          <Link
                            href={`/industries/${c.subIndustryCode}`}
                            className="text-[11.5px] font-medium text-[#1E293B] hover:text-[#2563EB] hover:underline"
                          >
                            {c.subIndustryName}
                            <span className="ml-1 font-mono text-[10px] text-[#64748B]">
                              ({c.subIndustryCode})
                            </span>
                          </Link>
                        ) : (
                          <span className="text-[#94A3B8]">Belum terpetakan</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <ArchetypeBadge archetype={c.accountingArchetype} />
                      </td>
                      <td className="px-3 py-2.5">
                        <ClassificationStatusBadge status={c.classificationStatus} />
                      </td>
                      <td className="px-3 py-2.5">
                        <ConfidenceBadge confidence={c.confidenceLevel} />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {c.hasFinancials ? (
                          <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[10.5px] font-semibold text-[#166534]">
                            {c.latestPeriodLabel ?? "Tersedia"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 text-[10.5px] text-[#64748B]">
                            Belum Ada
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Link
                          href={`/companies/${c.primaryTicker}`}
                          className="font-medium text-[#2563EB] hover:underline"
                        >
                          Buka →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2.5 text-[11.5px] text-[#475569]">
              <span className="tabular-nums">
                Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong> (
                {filteredIssuers.length} emiten)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#0B1221] hover:bg-[#EEF4FB] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#0B1221] hover:bg-[#EEF4FB] disabled:opacity-40"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
