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
  hasFinancials: number;
  dataCompletenessPct: number;
}

interface DirectoryMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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
  initialFilters?: { sector?: string; status?: string; confidence?: string; specialCase?: string };
}) {
  const [rows, setRows] = useState<CompanySnapshotRow[]>(initialRows);
  const [meta, setMeta] = useState<DirectoryMeta>(initialMeta);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState(initialFilters.sector ?? "");
  const [status, setStatus] = useState(initialFilters.status ?? "");
  const [confidence, setConfidence] = useState(initialFilters.confidence ?? "");
  const [specialCase, setSpecialCase] = useState(initialFilters.specialCase ?? "");
  const [sort, setSort] = useState<"ticker" | "name" | "sector" | "status" | "completeness">("ticker");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(initialMeta.page);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (sector) params.set("sector", sector);
        if (status) params.set("status", status);
        if (confidence) params.set("confidence", confidence);
        if (specialCase) params.set("specialCase", specialCase);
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
  }, [q, sector, status, confidence, specialCase, sort, order, page]);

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
    <section className="rounded-md border border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#172B4D]">IDX Issuer Directory</h2>
          <p className="text-[11px] text-[#64748B]">
            Showing <span className="tabular-nums font-medium text-[#17202D]">{rows.length}</span> of{" "}
            <span className="tabular-nums font-medium text-[#17202D]">{meta.total}</span> matching
            issuers · Missing financial figures remain blank (&ldquo;—&rdquo;), never coerced to zero.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Page CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by ticker, company, or sub-industry..."
            className="h-8 w-full rounded border border-[#CBD5E1] bg-white pl-8 pr-3 text-[12px] text-[#17202D] focus:border-[#3973B9] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by GICS Sector"
          value={sector}
          onChange={(e) => {
            setSector(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#17202D]"
        >
          <option value="">All Sectors (11)</option>
          {sectors.map((s) => (
            <option key={s.code} value={s.code}>
              {s.code} · {s.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Classification Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#17202D]"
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
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#17202D]"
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
          className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#17202D]"
        >
          <option value="">Special Case: All</option>
          <option value="true">Conglomerate / Special Case</option>
          <option value="false">Standard Issuer</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("ticker")} className="hover:text-[#172B4D]">
                  Ticker {sort === "ticker" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("name")} className="hover:text-[#172B4D]">
                  Company Name {sort === "name" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("sector")} className="hover:text-[#172B4D]">
                  GICS Sector &amp; Sub-Industry {sort === "sector" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
              <th className="px-3 py-2">Archetype</th>
              <th className="px-3 py-2">
                <button type="button" onClick={() => handleSort("status")} className="hover:text-[#172B4D]">
                  Status
                </button>
              </th>
              <th className="px-3 py-2">Confidence</th>
              <th className="px-3 py-2 text-right">Mkt Cap (IDR bn)</th>
              <th className="px-3 py-2 text-right">Rev Growth</th>
              <th className="px-3 py-2 text-right">Financials</th>
              <th className="px-3 py-2 text-right">
                <button type="button" onClick={() => handleSort("completeness")} className="hover:text-[#172B4D]">
                  Coverage {sort === "completeness" ? (order === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((r) => (
              <tr key={r.companyId} className="hover:bg-[#F5F7FA]/80">
                <td className="px-3 py-2 font-semibold text-[#172B4D] whitespace-nowrap">
                  <Link
                    href={`/companies/${r.primaryTicker}`}
                    className="inline-flex items-center gap-2 hover:text-[#3973B9]"
                  >
                    <CompanyLogo
                      ticker={r.primaryTicker}
                      name={r.officialName}
                      sectorCode={r.sectorCode}
                      size="sm"
                    />
                    <span className="font-mono hover:underline">{r.primaryTicker}</span>
                  </Link>
                </td>
                <td className="px-3 py-2 max-w-[230px] truncate">
                  <Link href={`/companies/${r.primaryTicker}`} className="text-[#17202D] hover:text-[#3973B9]">
                    {r.officialName}
                  </Link>
                </td>
                <td className="px-3 py-2">
                  {r.subIndustryCode ? (
                    <div className="leading-snug">
                      <Link
                        href={`/industries/${r.subIndustryCode}`}
                        className="font-medium text-[#294765] hover:text-[#3973B9] hover:underline"
                      >
                        {r.subIndustryName}
                      </Link>
                      <div className="text-[11px] text-[#64748B]">
                        {r.sectorCode} {r.sectorName} · <span className="font-mono">{r.subIndustryCode}</span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[11px] italic text-[#64748B]">
                      Withheld — diversification review pending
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
                <td className="px-3 py-2 text-right tabular-nums text-[#64748B]">
                  {formatNullablePercent(r.revGrowthPct)}
                </td>
                <td className="px-3 py-2 text-right text-[11px] text-[#64748B]">
                  {r.hasFinancials ? (
                    <span className="font-medium text-[#23856D]">Available</span>
                  ) : (
                    <span>Not captured</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-medium text-[#17202D]">
                  {formatNullablePercent(r.dataCompletenessPct, 0)}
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
      <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-2.5 text-[12px] text-[#64748B]">
        <div className="tabular-nums">
          Page <strong className="text-[#17202D]">{meta.page}</strong> of{" "}
          <strong className="text-[#17202D]">{meta.totalPages}</strong> ({meta.total} total)
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={meta.page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] font-medium text-[#172B4D] disabled:opacity-40 hover:bg-[#F5F7FA]"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={meta.page >= meta.totalPages || loading}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] font-medium text-[#172B4D] disabled:opacity-40 hover:bg-[#F5F7FA]"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
