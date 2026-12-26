"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { formatNullableNumber } from "@/lib/utils";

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

function boardLabel(board: string | null): string {
  switch (board) {
    case "Main":
      return "Utama";
    case "Development":
      return "Pengembangan";
    case "Acceleration":
      return "Akselerasi";
    case "Watchlist":
      return "Pemantauan Khusus";
    default:
      return "—";
  }
}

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
      ? "rounded-full border border-[#3973B9] bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#172B4D] transition-colors"
      : "rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#3973B9] hover:text-[#172B4D]";

  return (
    <section className="flex flex-col rounded-md border border-[#E2E8F0] bg-white">
      <div className="space-y-3 border-b border-[#F1F5F9] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#172B4D]">
              Akses Cepat Emiten &amp; Ticker
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Fokus Emiten Utama &amp; Core GICS — gunakan <span className="font-mono">Ctrl+K</span> untuk cari ke seluruh {totalUniverseCount.toLocaleString("id-ID")} emiten lintas 7 bursa.
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
            {filtered.length} emiten cocok
          </span>
        </div>

        {/* Option 3 Clean Airy Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
          <input
            type="search"
            aria-label="Cari emiten berdasarkan nama, ticker, atau sektor"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAll(false);
            }}
            placeholder="Cari berdasarkan nama, ticker, atau sektor (mis. AADI, BBCA, PTBA, ASII)..."
            className="w-full rounded-md border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-[13px] text-[#17202D] placeholder:text-[#94A3B8] focus:border-[#3973B9]"
          />
        </div>

        {/* Option 3 Rounded Pill Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveFilter("with_lk");
              setShowAll(false);
            }}
            className={
              activeFilter === "with_lk"
                ? "rounded-full border border-[#23856D] bg-[#23856D] px-3 py-1 text-[11px] font-semibold text-white transition-colors"
                : "rounded-full border border-[#23856D]/40 bg-[#ECFDF5] px-3 py-1 text-[11px] font-semibold text-[#166534] transition-colors hover:bg-[#D1FAE5]"
            }
          >
            ✓ Ber-LK Lengkap ({withFinancialsCount})
          </button>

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
              setActiveFilter("main");
              setShowAll(false);
            }}
            className={chipClass(activeFilter === "main")}
          >
            Papan Utama ({mainBoardCount})
          </button>

          {cohorts.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setActiveFilter(ch.id);
                setShowAll(false);
              }}
              className={chipClass(activeFilter === ch.id)}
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
            className={chipClass(activeFilter === "conglomerates")}
          >
            Konglomerasi
          </button>
        </div>
      </div>

      {/* Option 3 Clean Spacious Institutional Table (Strict Zero Fabrication: no fake prices) */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#F1F5F9] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B]">
              <th className="ieq-sticky-col bg-[#F8FAFC] px-4 py-2.5">Ticker</th>
              <th className="px-3 py-2.5">Company Name</th>
              <th className="px-3 py-2.5">Sector (GICS)</th>
              <th className="px-3 py-2.5">Papan</th>
              <th className="px-3 py-2.5 text-right">Mkt Cap (IDR bn)</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                  Tidak ada emiten yang cocok dengan filter &ldquo;{query}&rdquo;. Coba tekan{" "}
                  <span className="font-mono font-semibold text-[#172B4D]">Ctrl+K</span> untuk mencari ke seluruh {totalUniverseCount} emiten IDX.
                </td>
              </tr>
            ) : (
              visibleRows.map((c) => (
                <tr key={c.primaryTicker} className="group transition-colors hover:bg-[#F8FAFC]">
                  <td className="ieq-sticky-col bg-white px-4 py-3 whitespace-nowrap group-hover:bg-[#F8FAFC]">
                    <Link
                      href={`/companies/${c.primaryTicker}`}
                      className="inline-flex items-center gap-2.5 font-mono text-[12px] font-bold text-[#172B4D] hover:text-[#3973B9]"
                    >
                      <CompanyLogo
                        ticker={c.primaryTicker}
                        name={c.officialName}
                        sectorCode={c.sectorCode}
                        logoUrl={c.logoUrl}
                        size="sm"
                      />
                      <span className="hover:underline">{c.primaryTicker}</span>
                    </Link>
                  </td>
                  <td className="max-w-[220px] px-3 py-3" title={c.officialName}>
                    <Link
                      href={`/companies/${c.primaryTicker}`}
                      className="block truncate font-medium text-[#17202D] hover:text-[#3973B9]"
                    >
                      {c.officialName}
                    </Link>
                  </td>
                  <td className="max-w-[180px] px-3 py-3">
                    {c.sectorCode && c.sectorName ? (
                      <div className="min-w-0">
                        <Link
                          href={`/sectors/${c.sectorCode}`}
                          className="block truncate font-medium text-[#294765] hover:text-[#3973B9] hover:underline"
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
                      <span className="inline-block rounded bg-[#D69B32]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#8F6412]">
                        Pending Segmen
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        c.listingBoard === "Main"
                          ? "bg-[#172B4D]/10 text-[#172B4D]"
                          : "bg-[#F1F5F9] text-[#64748B]"
                      }`}
                    >
                      {boardLabel(c.listingBoard)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-[12px] text-[#64748B] tabular-nums whitespace-nowrap">
                    {c.marketCapIdrBn !== null ? `${formatNullableNumber(c.marketCapIdrBn)} B` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/companies/${c.primaryTicker}`}
                        className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#172B4D] transition-colors hover:border-[#172B4D] hover:bg-[#172B4D] hover:text-white"
                      >
                        Buka
                      </Link>
                      <Link
                        href={`/compare?ticker=${c.primaryTicker}`}
                        className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#294765] transition-colors hover:border-[#3973B9] hover:bg-white hover:text-[#3973B9]"
                      >
                        Compare
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Controls */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] bg-[#F8FAFC] px-4 py-2.5 text-[12px]">
        <Link
          href="/companies"
          className="inline-flex items-center gap-1 font-medium text-[#3973B9] hover:underline"
        >
          <span>Buka Direktori Lengkap ({totalUniverseCount.toLocaleString("id-ID")} Emiten · 7 Bursa)</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>

        {filtered.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-[11px] font-medium text-[#294765] hover:text-[#3973B9] hover:underline"
          >
            {showAll ? "Ringkas (8 baris)" : `Tampilkan semua ${filtered.length} hasil`}
          </button>
        )}
      </div>
    </section>
  );
}
