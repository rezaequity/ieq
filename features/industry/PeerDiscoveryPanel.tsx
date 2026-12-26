"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckSquare, Square } from "lucide-react";
import { ClassificationStatusBadge, ConfidenceBadge } from "@/components/ui/Badges";

export interface PeerIssuerItem {
  companyId: string;
  primaryTicker: string;
  officialName: string;
  classificationStatus: string;
  confidenceLevel: string;
  hasFinancials: number;
}

export function PeerDiscoveryPanel({
  subIndustryName,
  peers,
}: {
  subIndustryName: string;
  peers: PeerIssuerItem[];
}) {
  const [selected, setSelected] = useState<string[]>(() =>
    peers.slice(0, Math.min(5, peers.length)).map((p) => p.primaryTicker)
  );

  const toggle = (ticker: string) => {
    setSelected((prev) =>
      prev.includes(ticker) ? prev.filter((t) => t !== ticker) : [...prev, ticker]
    );
  };

  const selectAll = () => setSelected(peers.map((p) => p.primaryTicker));
  const clearAll = () => setSelected([]);

  const compareHref =
    selected.length >= 2
      ? `/compare?mode=company&tickers=${encodeURIComponent(selected.join(","))}`
      : "/compare";

  return (
    <section className="rounded-xl border border-[#E6ECF5] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] px-4 py-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            Peer Directory &amp; Custom Peer Discovery ({peers.length})
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Select constituents in {subIndustryName} to build a custom benchmarking cohort.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <button
            type="button"
            onClick={selectAll}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
          >
            Select All
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B] hover:bg-[#F6F8FC]"
          >
            Clear
          </button>
          <Link
            href={compareHref}
            className={`rounded px-3 py-1 text-[11px] font-medium ${
              selected.length >= 2
                ? "bg-[#0B1221] text-white hover:bg-[#1E293B]"
                : "pointer-events-none bg-[#E6ECF5] text-[#64748B]"
            }`}
          >
            Compare Selected ({selected.length}) →
          </Link>
        </div>
      </div>

      {peers.length === 0 ? (
        <div className="px-4 py-6 text-[12px] text-[#64748B]">
          No IDX issuers mapped to this GICS node in Research Build v0.1.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="w-10 px-3 py-2">Pick</th>
                <th className="px-3 py-2">Ticker</th>
                <th className="px-3 py-2">Official Company Name</th>
                <th className="px-3 py-2">Classification</th>
                <th className="px-3 py-2">Confidence</th>
                <th className="px-3 py-2 text-right">Financials</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5]">
              {peers.map((c) => {
                const checked = selected.includes(c.primaryTicker);
                return (
                  <tr key={c.companyId} className="hover:bg-[#F6F8FC]">
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => toggle(c.primaryTicker)}
                        aria-label={`Select ${c.primaryTicker} for peer comparison`}
                        className="text-[#0B1221] hover:text-[#2563EB]"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[#2563EB]" />
                        ) : (
                          <Square className="h-4 w-4 text-[#94A3B8]" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#0B1221]">
                      <Link
                        href={`/companies/${c.primaryTicker}`}
                        className="hover:text-[#2563EB] hover:underline"
                      >
                        {c.primaryTicker}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-[#0B1221]">{c.officialName}</td>
                    <td className="px-3 py-2">
                      <ClassificationStatusBadge status={c.classificationStatus} />
                    </td>
                    <td className="px-3 py-2">
                      <ConfidenceBadge confidence={c.confidenceLevel} />
                    </td>
                    <td className="px-3 py-2 text-right text-[11px] text-[#64748B]">
                      {c.hasFinancials ? "Available" : "Not captured"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
