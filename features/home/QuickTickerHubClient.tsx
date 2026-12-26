"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { CoverageRing } from "@/components/ui/CoverageRing";

export interface HomeTickerRow {
  primaryTicker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryName: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
  listingBoard: string | null;
  marketCapIdrBn: number | null;
  specialCaseFlag: number;
  hasFinancials?: number;
  latestPeriodLabel?: string | null;
  roePct?: number | null;
  derX?: number | null;
  revGrowthPct?: number | null;
  dataCompletenessPct?: number;
  logoUrl?: string | null;
}

export interface HomeCohortPreset {
  id: string;
  label: string;
  tickers: string[];
}

interface QuickTickerHubClientProps {
  companies: HomeTickerRow[];
  cohorts: HomeCohortPreset[];
  totalUniverseCount: number;
  mappedCoreCount: number;
  mainBoardCount: number;
  withFinancialsCount?: number;
  pendingCount: number;
}

const FEATURED_TICKER_ORDER = [
  "AADI",
  "BBCA",
  "BBRI",
  "BMRI",
  "BBNI",
  "PTBA",
  "ADRO",
  "TLKM",
  "ASII",
  "AMMN",
  "ICBP",
  "UNTR",
  "BRIS",
];

export function QuickTickerHubClient({
  companies,
  cohorts,
  totalUniverseCount,
  mappedCoreCount,
  mainBoardCount,
  withFinancialsCount = 0,
}: QuickTickerHubClientProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("core");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = companies;

    if (activeFilter === "with_lk") {
      list = list.filter((c) => c.hasFinancials === 1);
    } else if (activeFilter === "core") {
      list = list.filter((c) => c.classificationStatus !== "pending" || c.specialCaseFlag === 1);
    } else if (activeFilter === "main") {
      list = list.filter((c) => c.listingBoard === "Main");
    } else if (activeFilter === "conglomerates") {
      list = list.filter((c) => c.specialCaseFlag === 1);
    } else if (activeFilter !== "all") {
      const cohort = cohorts.find((ch) => ch.id === activeFilter);
      if (cohort) {
        const set = new Set(cohort.tickers);
        list = list.filter((c) => set.has(c.primaryTicker));
      }
    }

    if (q) {
      list = list.filter(
        (c) =>
          c.primaryTicker.toLowerCase().includes(q) ||
          c.officialName.toLowerCase().includes(q) ||
          (c.sectorName ?? "").toLowerCase().includes(q) ||
          (c.subIndustryName ?? "").toLowerCase().includes(q)
      );
    }

    if ((activeFilter === "core" || activeFilter === "main") && !q) {
      const rank = new Map(FEATURED_TICKER_ORDER.map((t, i) => [t, i]));
      return [...list].sort((a, b) => {
        const lkDiff = (b.hasFinancials ?? 0) - (a.hasFinancials ?? 0);
        if (lkDiff !== 0) return lkDiff;
        const ra = rank.has(a.primaryTicker) ? rank.get(a.primaryTicker)! : 999;
        const rb = rank.has(b.primaryTicker) ? rank.get(b.primaryTicker)! : 999;
        if (ra !== rb) return ra - rb;
        return a.primaryTicker.localeCompare(b.primaryTicker);
      });
    }

    return list;
  }, [companies, cohorts, activeFilter, query]);

  const visibleRows = showAll ? filtered : filtered.slice(0, 8);

  const chipClass = (active: boolean) =>
    active
      ? "rounded-lg bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#0B1221] shadow-xs whitespace-nowrap"
      : "rounded-lg px-3 py-1.5 text-[11.5px] font-medium text-[#64748B] hover:text-[#0B1221] whitespace-nowrap";

  return (
    <section className="ieq-card flex flex-col overflow-hidden">
      <div className="space-y-3 border-b border-[#F1F5F9] p-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[16px] font-extrabold text-[#0B1221]">
              Research Watchlist &amp; Akses Cepat Emiten
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              Prioritas emiten ber-LK &amp; Core GICS — tekan{" "}
              <span className="font-mono text-[#0B1221]">Ctrl+K</span> untuk cari ke seluruh{" "}
              {totalUniverseCount.toLocaleString("id-ID")} emiten lintas 7 bursa.
            </p>
          </div>
          <span className="rounded-full bg-[#F8FAFD] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#64748B] tabular-nums">
            {filtered.length} cocok
          </span>
        </div>

        {/* Clean Airy Search Input (16px on mobile to prevent iOS zoom) */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Cari emiten berdasarkan nama, ticker, atau sektor"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAll(false);
            }}
            placeholder="Cari berdasarkan nama, ticker, atau sektor (mis. AADI, BBCA, PTBA, ASII)..."
            className="w-full rounded-[10px] border border-[#E6ECF5] bg-[#F8FAFD] py-2 pl-9 pr-3 text-[16px] text-[#0B1221] placeholder:text-[#94A3B8] transition-colors focus:border-[#2563EB] focus:bg-white sm:text-[13px]"
          />
        </div>

        {/* Opsi E Segmented Filter Rail (Horizontal swipe on mobile, zero clutter) */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          <div className="ieq-seg shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveFilter("core");
                setShowAll(false);
              }}
              className={chipClass(activeFilter === "core")}
            >
              Core GICS ({mappedCoreCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFilter("with_lk");
                setShowAll(false);
              }}
              className={
                activeFilter === "with_lk"
                  ? "rounded-lg bg-[#059669] px-3 py-1.5 text-[11.5px] font-bold text-white shadow-xs whitespace-nowrap"
                  : "rounded-lg px-3 py-1.5 text-[11.5px] font-semibold text-[#059669] hover:bg-[#ECFDF5] whitespace-nowrap"
              }
            >
              ✓ Ber-LK ({withFinancialsCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFilter("main");
                setShowAll(false);
              }}
              className={chipClass(activeFilter === "main")}
            >
              Papan Utama ({mainBoardCount})
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {cohorts.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setActiveFilter(ch.id);
                  setShowAll(false);
                }}
                className={
                  activeFilter === ch.id
                    ? "rounded-full border border-[#2563EB] bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap"
                    : "rounded-full border border-[#E6ECF5] bg-white px-3 py-1 text-[11px] font-medium text-[#475569] hover:border-[#2563EB]/45 hover:text-[#0B1221] whitespace-nowrap"
                }
              >
                {ch.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setActiveFilter("conglomerates");
                setShowAll(false);
              }}
              className={
                activeFilter === "conglomerates"
                  ? "rounded-full border border-[#2563EB] bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap"
                  : "rounded-full border border-[#E6ECF5] bg-white px-3 py-1 text-[11px] font-medium text-[#475569] hover:border-[#2563EB]/45 hover:text-[#0B1221] whitespace-nowrap"
              }
            >
              Konglomerasi
            </button>
          </div>
        </div>
      </div>

      {/* Nordic Fintech Precision Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#F1F5F9] bg-[#F8FAFD] text-[10px] font-bold uppercase tracking-[0.05em] text-[#94A3B8]">
              <th className="ieq-sticky-col bg-[#F8FAFD] px-3 py-2.5">Emiten</th>
              <th className="px-2.5 py-2.5">Sektor</th>
              <th className="px-2.5 py-2.5">LK</th>
              <th className="px-2.5 py-2.5 text-right">ROE</th>
              <th className="px-2.5 py-2.5 text-right">Cakupan</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                  Tidak ada emiten yang cocok dengan filter &ldquo;{query}&rdquo;. Tekan{" "}
                  <span className="font-mono font-semibold text-[#0B1221]">Ctrl+K</span> untuk mencari ke seluruh {totalUniverseCount.toLocaleString("id-ID")} emiten.
                </td>
              </tr>
            ) : (
              visibleRows.map((c) => {
                const hasLk = c.hasFinancials === 1;
                const completeness = c.dataCompletenessPct ?? 0;
                const ringColor = hasLk ? "#059669" : c.sectorCode === "40" ? "#2563EB" : "#64748B";

                return (
                  <tr
                    key={c.primaryTicker}
                    className={`group transition-colors ${
                      hasLk ? "bg-[#ECFDF5]/40 hover:bg-[#ECFDF5]/70" : "hover:bg-[#F8FAFD]"
                    }`}
                  >
                    <td
                      className={`ieq-sticky-col px-3 py-2.5 whitespace-nowrap ${
                        hasLk ? "bg-[#F4FCF8] group-hover:bg-[#ECFDF5]" : "bg-white group-hover:bg-[#F8FAFD]"
                      }`}
                    >
                      <Link
                        href={`/companies/${c.primaryTicker}`}
                        className="flex items-center gap-2"
                      >
                        <CompanyLogo
                          ticker={c.primaryTicker}
                          name={c.officialName}
                          sectorCode={c.sectorCode}
                          logoUrl={c.logoUrl}
                          size="xs"
                        />
                        <div className="min-w-0 max-w-[145px]">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[12px] font-bold ${
                                hasLk ? "text-[#059669]" : "text-[#0B1221] group-hover:text-[#2563EB]"
                              }`}
                            >
                              {c.primaryTicker}
                            </span>
                          </div>
                          <div
                            className="truncate text-[10.5px] font-medium text-[#475569]"
                            title={c.officialName}
                          >
                            {c.officialName}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="max-w-[132px] px-2.5 py-2.5">
                      {c.sectorCode && c.sectorName ? (
                        <div className="min-w-0">
                          <Link
                            href={`/sectors/${c.sectorCode}`}
                            className="block truncate text-[11.5px] font-semibold text-[#334155] hover:text-[#2563EB] hover:underline"
                          >
                            {c.sectorName}
                          </Link>
                          {c.subIndustryName && (
                            <div className="truncate text-[10px] text-[#64748B]">
                              {c.subIndustryName}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {hasLk ? (
                        <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                          ✓ {c.latestPeriodLabel ?? "LK"}
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-[#94A3B8]">Belum</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[11.5px] tabular-nums whitespace-nowrap">
                      {c.roePct !== null && c.roePct !== undefined ? (
                        <span className={`font-bold ${c.roePct >= 0 ? "text-[#059669]" : "text-[#E11D48]"}`}>
                          {c.roePct.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                      <CoverageRing pct={completeness} color={ringColor} size={18} />
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/companies/${c.primaryTicker}`}
                          className="ieq-press rounded-lg border border-[#E6ECF5] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                        >
                          Buka
                        </Link>
                        <Link
                          href={`/compare?ticker=${c.primaryTicker}`}
                          className="ieq-press rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-1 text-[10.5px] font-medium text-[#475569] hover:border-[#2563EB]/45 hover:bg-white hover:text-[#2563EB]"
                        >
                          vs
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Controls */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] bg-[#F8FAFD] px-5 py-3 text-[12px]">
        <Link
          href="/companies"
          className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
        >
          <span>Direktori Lengkap ({totalUniverseCount.toLocaleString("id-ID")} Emiten · 7 Bursa)</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>

        {filtered.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-[11.5px] font-semibold text-[#475569] hover:text-[#2563EB]"
          >
            {showAll ? "Ringkas (8 baris)" : `Tampilkan semua ${filtered.length} hasil`}
          </button>
        )}
      </div>
    </section>
  );
}
