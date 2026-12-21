"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";

export interface HomeTickerRow {
  primaryTicker: string;
  officialName: string;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryName: string | null;
  accountingArchetype: string;
  classificationStatus: string;
  confidenceLevel: string;
}

export interface HomeCohortPreset {
  id: string;
  label: string;
  tickers: string[];
}

interface QuickTickerHubClientProps {
  companies: HomeTickerRow[];
  cohorts: HomeCohortPreset[];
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
  "ICBP",
  "UNTR",
];

function archetypeBadgeStyle(archetype: string): string {
  switch (archetype) {
    case "bank":
      return "bg-[#3973B9]/10 text-[#294765] border-[#3973B9]/25";
    case "mining_energy":
      return "bg-[#D69B32]/10 text-[#8F6412] border-[#D69B32]/30";
    case "telecom":
      return "bg-[#23856D]/10 text-[#1B6B56] border-[#23856D]/25";
    default:
      return "bg-[#F5F7FA] text-[#475569] border-[#E2E8F0]";
  }
}

export function QuickTickerHubClient({
  companies,
  cohorts,
  pendingCount,
}: QuickTickerHubClientProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = companies;

    if (activeFilter === "pending") {
      list = list.filter((c) => c.classificationStatus === "pending");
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
          (c.subIndustryName ?? "").toLowerCase().includes(q) ||
          c.accountingArchetype.toLowerCase().includes(q)
      );
    }

    // Prioritize flagship IDX tickers at top when browsing "all" without search query
    if (activeFilter === "all" && !q) {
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

  return (
    <section className="flex flex-col rounded-md border border-[#E2E8F0] bg-white">
      <div className="border-b border-[#E2E8F0] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#172B4D]">
              Akses Cepat Emiten &amp; Ticker
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Cari langsung emiten IDX atau pilih cohort populer untuk membuka Workstation &amp; Compare.
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
            {filtered.length} / {companies.length} emiten
          </span>
        </div>

        {/* Prominent Instant Filter Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAll(false);
            }}
            placeholder="Filter cepat ticker atau nama emiten (mis. BBCA, PTBA, ASII, TLKM)..."
            className="w-full rounded-md border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-[13px] text-[#17202D] placeholder:text-[#94A3B8] focus:border-[#3973B9] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Cohort Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveFilter("all");
              setShowAll(false);
            }}
            className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
              activeFilter === "all"
                ? "bg-[#172B4D] text-white"
                : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#294765] hover:border-[#3973B9] hover:bg-white"
            }`}
          >
            Semua ({companies.length})
          </button>

          {cohorts.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setActiveFilter(ch.id);
                setShowAll(false);
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                activeFilter === ch.id
                  ? "bg-[#172B4D] text-white"
                  : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#294765] hover:border-[#3973B9] hover:bg-white"
              }`}
            >
              {ch.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setActiveFilter("pending");
              setShowAll(false);
            }}
            className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
              activeFilter === "pending"
                ? "bg-[#8F6412] text-white"
                : "border border-[#D69B32]/40 bg-[#D69B32]/10 text-[#8F6412] hover:bg-[#D69B32]/20"
            }`}
          >
            {pendingCount} Pending Konglomerasi
          </button>
        </div>
      </div>

      {/* Clean Compact Institutional Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-4 py-2.5">Ticker</th>
              <th className="px-3 py-2.5">Nama Emiten</th>
              <th className="px-3 py-2.5">Sektor GICS</th>
              <th className="px-3 py-2.5">Archetype</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                  Tidak ada emiten yang cocok dengan filter &ldquo;{query}&rdquo;.
                </td>
              </tr>
            ) : (
              visibleRows.map((c) => (
                <tr key={c.primaryTicker} className="transition-colors hover:bg-[#F5F7FA]">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <Link
                      href={`/companies/${c.primaryTicker}`}
                      className="inline-flex items-center gap-2.5 font-mono text-[12px] font-bold text-[#172B4D] hover:text-[#3973B9]"
                    >
                      <CompanyLogo
                        ticker={c.primaryTicker}
                        name={c.officialName}
                        sectorCode={c.sectorCode}
                        size="sm"
                      />
                      <span className="hover:underline">{c.primaryTicker}</span>
                    </Link>
                  </td>
                  <td className="max-w-[230px] truncate px-3 py-2.5 text-[#17202D]" title={c.officialName}>
                    <Link href={`/companies/${c.primaryTicker}`} className="hover:text-[#3973B9]">
                      {c.officialName}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {c.sectorCode && c.sectorName ? (
                      <Link
                        href={`/sectors/${c.sectorCode}`}
                        className="text-[#294765] hover:text-[#3973B9] hover:underline"
                      >
                        {c.sectorName}
                      </Link>
                    ) : (
                      <span className="inline-block rounded bg-[#D69B32]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#8F6412]">
                        Pending
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span
                      className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${archetypeBadgeStyle(
                        c.accountingArchetype
                      )}`}
                    >
                      {c.accountingArchetype}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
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
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px]">
        <Link
          href="/companies"
          className="inline-flex items-center gap-1 font-medium text-[#3973B9] hover:underline"
        >
          <span>Buka Direktori Lengkap ({companies.length} Emiten)</span>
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
