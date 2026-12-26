"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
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
import { formatRatioDisplayValue } from "@/lib/ratio-registry";
import { formatNullableNumber, formatNullablePercent } from "@/lib/utils";

export interface CompanySnapshotRow {
  companyId: string;
  primaryTicker: string;
  officialName: string;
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
  marketCapIdrBn: number | null;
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

export function IssuerDirectoryClient({
  initialRows,
  initialMeta,
  sectors,
  initialFilters = {},
}: {
  initialRows: CompanySnapshotRow[];
  initialMeta: DirectoryMeta;
  sectors: Array<{ code: string; name: string }>;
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
  }, [q, exchange, sector, board, mappedOnly, status, confidence, specialCase, hasFinancials, sort, order, page]);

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
    a.download = `idx_issuer_directory_page_${meta.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-[#E6ECF5] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0B1221]">IDX Issuer Directory</h2>
          <p className="text-[11px] text-[#64748B]">
            Showing <span className="tabular-nums font-medium text-[#0B1221]">{rows.length}</span> of{" "}
            <span className="tabular-nums font-medium text-[#0B1221]">{meta.total}</span> matching
            issuers · Missing financial figures remain blank (&ldquo;—&rdquo;), never coerced to zero.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded border border-[#E6ECF5] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Page CSV</span>
        </button>
      </div>

      {/* Focus Scope Quick Presets */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E6ECF5] bg-white px-4 py-2.5 text-[11px]">
        <span className="mr-1 font-semibold uppercase tracking-wide text-[#64748B]">Fokus:</span>
        <button
          type="button"
          onClick={() => {
            setHasFinancials(hasFinancials === "true" ? "" : "true");
            setBoard("");
            setMappedOnly("");
            setStatus("");
            setSpecialCase("");
            setSort("completeness");
            setOrder("desc");
            setPage(1);
          }}
          className={`rounded-full px-3 py-1 font-semibold transition-colors ${
            hasFinancials === "true"
              ? "bg-[#059669] text-white"
              : "border border-[#059669]/40 bg-[#ECFDF5] text-[#166534] hover:bg-[#D1FAE5]"
          }`}
        >
          Emiten Ber-LK Lengkap ({meta.coverage?.withFinancialsCount ?? 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setHasFinancials("");
            setBoard("");
            setMappedOnly("true");
            setStatus("");
            setSpecialCase("");
            setSort("completeness");
            setOrder("desc");
            setPage(1);
          }}
          className={`rounded-full px-3 py-1 font-medium transition-colors ${
            mappedOnly === "true" && !board && !specialCase && !hasFinancials
              ? "bg-[#0B1221] text-white"
              : "border border-[#E6ECF5] bg-[#F8FAFD] text-[#1E293B] hover:border-[#2563EB]"
          }`}
        >
          GICS Terpetakan ({meta.coverage?.mappedCount ?? 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setHasFinancials("");
            setBoard("Main");
            setMappedOnly("");
            setStatus("");
            setSpecialCase("");
            setSort("completeness");
            setOrder("desc");
            setPage(1);
          }}
          className={`rounded-full px-3 py-1 font-medium transition-colors ${
            board === "Main" && !mappedOnly && !hasFinancials
              ? "bg-[#0B1221] text-white"
              : "border border-[#E6ECF5] bg-[#F8FAFD] text-[#1E293B] hover:border-[#2563EB]"
          }`}
        >
          Papan Utama / Main ({meta.coverage?.mainBoardCount ?? 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setHasFinancials("");
            setBoard("");
            setMappedOnly("");
            setStatus("");
            setSpecialCase("true");
            setSort("ticker");
            setOrder("asc");
            setPage(1);
          }}
          className={`rounded-full px-3 py-1 font-medium transition-colors ${
            specialCase === "true"
              ? "bg-[#0B1221] text-white"
              : "border border-[#E6ECF5] bg-[#F8FAFD] text-[#1E293B] hover:border-[#2563EB]"
          }`}
        >
          Konglomerasi Pending
        </button>
        <button
          type="button"
          onClick={() => {
            setHasFinancials("");
            setBoard("");
            setMappedOnly("");
            setStatus("");
            setConfidence("");
            setSpecialCase("");
            setSector("");
            setExchange("");
            setSort("completeness");
            setOrder("desc");
            setPage(1);
          }}
          className={`rounded-full px-3 py-1 font-medium transition-colors ${
            !board && !mappedOnly && !specialCase && !status && !sector && !hasFinancials && !exchange
              ? "bg-[#0B1221] text-white"
              : "border border-[#E6ECF5] bg-[#F8FAFD] text-[#1E293B] hover:border-[#2563EB]"
          }`}
        >
          Semua Universe ({meta.coverage?.totalUniverse ?? meta.total})
        </button>
        <Link
          href="/financial-database"
          className="ml-auto text-[11px] font-semibold text-[#2563EB] hover:underline"
        >
          + Unggah LK Emiten →
        </Link>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3 sm:grid-cols-2 lg:grid-cols-9">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
          <input
            type="search"
            aria-label="Cari ticker, nama emiten, atau sub-industri"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter ticker, nama emiten, atau sub-industri..."
            className="h-9 w-full rounded-lg border border-[#E6ECF5] bg-white pl-8 pr-3 text-[16px] text-[#0B1221] placeholder:text-[#94A3B8] focus:border-[#2563EB] sm:text-[12px]"
          />
        </div>

        <select
          aria-label="Filter by Exchange"
          value={exchange}
          onChange={(e) => {
            setExchange(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
        >
          <option value="">All Exchanges (7)</option>
          <option value="IDX">IDX (Indonesia · IDR)</option>
          <option value="NSE">NSE (India · INR)</option>
          <option value="BSE">BSE (India · INR · 30 Dual)</option>
          <option value="NASDAQ">NASDAQ (US · USD)</option>
          <option value="NYSE">NYSE (US · USD)</option>
          <option value="SET">SET (Thailand · THB)</option>
          <option value="MYX">MYX (Malaysia · MYR)</option>
        </select>

        <select
          aria-label="Filter by Listing Board"
          value={board}
          onChange={(e) => {
            setBoard(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
        >
          <option value="">All Boards (IDX)</option>
          <option value="Main">Main (Utama)</option>
          <option value="Development">Development (Pengembangan)</option>
          <option value="Acceleration">Acceleration (Akselerasi)</option>
          <option value="Watchlist">Watchlist (Pemantauan Khusus)</option>
        </select>

        <div className="lg:col-span-2">
          <GicsTreePicker
            maxDepth="sub_industry"
            placeholder="All Sectors & Industries"
            className="w-full min-w-0"
            value={sector ? { level: "sector", sectorCode: sector } : { level: "all" }}
            onChange={(sel) => {
              setSector(sel.sectorCode ?? "");
              setPage(1);
            }}
          />
        </div>

        <select
          aria-label="Filter by Classification Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
        >
          <option value="">All Statuses</option>
          <option value="provisional">Provisional</option>
          <option value="pending">Pending (No GICS)</option>
          <option value="verified">Verified</option>
          <option value="under_review">Under Review</option>
        </select>

        <select
          aria-label="Filter by Confidence"
          value={confidence}
          onChange={(e) => {
            setConfidence(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
        >
          <option value="">All Confidence</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="pending">Pending</option>
        </select>

        <select
          aria-label="Filter by Special Case"
          value={specialCase}
          onChange={(e) => {
            setSpecialCase(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
        >
          <option value="">Special Case: All</option>
          <option value="true">Conglomerate / Special Case</option>
          <option value="false">Standard Issuer</option>
        </select>
      </div>

      {/* Active Filter Summary Chips Bar */}
      <ActiveFilterChipBar
        chips={[
          ...(q.trim()
            ? [{ key: "q", label: "Pencarian", value: q.trim(), onRemove: () => { setQ(""); setPage(1); } }]
            : []),
          ...(hasFinancials === "true"
            ? [{ key: "lk", label: "Fokus", value: "Emiten Ber-LK Lengkap", onRemove: () => { setHasFinancials(""); setPage(1); } }]
            : []),
          ...(exchange
            ? [{ key: "ex", label: "Bursa", value: exchange, onRemove: () => { setExchange(""); setPage(1); } }]
            : []),
          ...(board
            ? [{ key: "bd", label: "Papan", value: board, onRemove: () => { setBoard(""); setPage(1); } }]
            : []),
          ...(sector
            ? [
                {
                  key: "sec",
                  label: "Sektor",
                  value: sectors.find((s) => s.code === sector)?.name ?? sector,
                  onRemove: () => { setSector(""); setPage(1); },
                },
              ]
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
            ? [{ key: "sc", label: "Special Case", value: specialCase === "true" ? "Conglomerate" : "Standard", onRemove: () => { setSpecialCase(""); setPage(1); } }]
            : []),
        ] satisfies ActiveFilterChip[]}
        onResetAll={() => {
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
        }}
      />

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="ieq-sticky-col bg-[#F8FAFD] px-3 py-2">
                <button type="button" onClick={() => handleSort("ticker")} className="hover:text-[#0B1221]">
                  Ticker {sort === "ticker" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("name")} className="hover:text-[#0B1221]">
                  Company Name {sort === "name" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("sector")} className="hover:text-[#0B1221]">
                  GICS Sector &amp; Sub-Industry {sort === "sector" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">Archetype</th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("status")} className="hover:text-[#0B1221]">
                  Status
                </button>
              </th>
              <th className="px-3 py-2">Confidence</th>
              <th className="px-3 py-2 text-right">Mkt Cap (IDR bn)</th>
              <th className="px-3 py-2 text-right">Rev Growth</th>
              <th className="px-3 py-2 text-right">ROE</th>
              <th className="px-3 py-2 text-right">Financials</th>
              <th className="px-3 py-2 text-right">
                <button type="button" onClick={() => handleSort("completeness")} className="hover:text-[#0B1221]">
                  Coverage {sort === "completeness" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF5]">
            {rows.map((r) => (
              <tr key={r.companyId} className="group hover:bg-[#F6F8FC]">
                <td className="ieq-sticky-col bg-white px-3 py-2 font-semibold text-[#0B1221] whitespace-nowrap group-hover:bg-[#F6F8FC]">
                  <Link
                    href={`/companies/${r.primaryTicker}`}
                    className="inline-flex items-center gap-2 hover:text-[#2563EB]"
                  >
                    <CompanyLogo
                      ticker={r.primaryTicker}
                      name={r.officialName}
                      sectorCode={r.sectorCode}
                      logoUrl={r.logoUrl}
                      size="sm"
                    />
                    <span className="font-mono hover:underline">{r.primaryTicker}</span>
                  </Link>
                </td>
                <td className="px-3 py-2 max-w-[230px]">
                  <Link href={`/companies/${r.primaryTicker}`} className="block truncate text-[#0B1221] hover:text-[#2563EB]">
                    {r.officialName}
                  </Link>
                  {r.listingBoard && (
                    <span
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        r.listingBoard === "Main"
                          ? "bg-[#0B1221]/10 text-[#0B1221]"
                          : r.listingBoard === "Watchlist"
                            ? "bg-[#E11D48]/10 text-[#A83838]"
                            : "bg-[#F1F5F9] text-[#64748B]"
                      }`}
                    >
                      {r.listingBoard === "Main"
                        ? "Utama"
                        : r.listingBoard === "Development"
                          ? "Pengembangan"
                          : r.listingBoard === "Acceleration"
                            ? "Akselerasi"
                            : r.listingBoard === "Watchlist"
                              ? "Pemantauan Khusus"
                              : r.listingBoard}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {r.subIndustryCode ? (
                    <div className="leading-snug">
                      <Link
                        href={`/industries/${r.subIndustryCode}`}
                        className="font-medium text-[#1E293B] hover:text-[#2563EB] hover:underline"
                      >
                        {r.subIndustryName}
                      </Link>
                      <div className="text-[11px] text-[#64748B]">
                        {r.sectorCode} {r.sectorName} · <span className="font-mono">{r.subIndustryCode}</span>
                      </div>
                    </div>
                  ) : r.specialCaseFlag ? (
                    <span className="text-[11px] italic text-[#8F6412]">
                      Konglomerasi / Special Case — menunggu audit segmen
                    </span>
                  ) : (
                    <span className="text-[11px] italic text-[#64748B]">
                      Peer-ready IDX — klasifikasi GICS on-demand via Admin
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <ArchetypeBadge archetype={r.accountingArchetype} />
                </td>
                <td className="px-3 py-2">
                  <ClassificationStatusBadge status={r.classificationStatus} />
                </td>
                <td className="px-3 py-2">
                  <ConfidenceBadge confidence={r.confidenceLevel} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-[#64748B]">
                  {formatNullableNumber(r.marketCapIdrBn)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[#64748B]">
                  {formatRatioDisplayValue(
                    r.revGrowthPct,
                    "percent",
                    r.revGrowthPct !== null && r.revGrowthPct !== undefined
                      ? "available"
                      : "unavailable_missing_input"
                  )}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[#0B1221]">
                  {formatRatioDisplayValue(
                    r.roePct ?? null,
                    "percent",
                    r.roePct !== null && r.roePct !== undefined
                      ? "available"
                      : "unavailable_missing_input"
                  )}
                </td>
                <td className="px-3 py-2 text-right text-[11px] text-[#64748B]">
                  {r.hasFinancials ? (
                    <span className="font-medium text-[#059669]">Available</span>
                  ) : (
                    <span>Not captured</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-medium text-[#0B1221]">
                  <CoverageRing
                    pct={r.dataCompletenessPct}
                    color={r.hasFinancials ? "#059669" : r.sectorCode === "40" ? "#2563EB" : "#64748B"}
                  />
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-[12px] text-[#64748B]">
                  No issuers match the active filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-[#E6ECF5] px-4 py-2.5 text-[12px] text-[#64748B]">
        <div className="tabular-nums">
          Page <strong className="text-[#0B1221]">{meta.page}</strong> of{" "}
          <strong className="text-[#0B1221]">{meta.totalPages}</strong> ({meta.total} total)
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={meta.page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0B1221] disabled:opacity-40 hover:bg-[#F6F8FC]"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={meta.page >= meta.totalPages || loading}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0B1221] disabled:opacity-40 hover:bg-[#F6F8FC]"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
