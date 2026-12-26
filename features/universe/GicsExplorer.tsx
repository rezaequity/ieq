"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ClassificationStatusBadge, ConfidenceBadge } from "@/components/ui/Badges";

export interface GicsExplorerNode {
  code: string;
  name: string;
  issuerCount: number;
  industryGroups: Array<{
    code: string;
    name: string;
    issuerCount: number;
    industries: Array<{
      code: string;
      name: string;
      issuerCount: number;
      subIndustries: Array<{
        code: string;
        name: string;
        issuerCount: number;
        companies: Array<{
          ticker: string;
          name: string;
          status: string;
          confidence: string;
        }>;
      }>;
    }>;
  }>;
}

export function GicsExplorer({ tree }: { tree: GicsExplorerNode[] }) {
  const [onlyRepresented, setOnlyRepresented] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "10": true,
    "1010": true,
    "101020": true,
  });

  const toggle = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section className="rounded-xl border border-[#E6ECF5] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] px-4 py-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            GICS 4-Level Explorer
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Sector → Industry Group → Industry → Sub-Industry → Listed Issuers
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[#1E293B]">
          <input
            type="checkbox"
            checked={onlyRepresented}
            onChange={(e) => setOnlyRepresented(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0B1221]"
          />
          <span>Show represented nodes only (35 / 163 Sub-Industries)</span>
        </label>
      </div>

      <div className="max-h-[480px] overflow-y-auto divide-y divide-[#F1F5F9] px-2 py-2 text-[12px]">
        {tree.map((sec) => {
          if (onlyRepresented && sec.issuerCount === 0) return null;
          const secOpen = !!expanded[sec.code];
          return (
            <div key={sec.code} className="py-1">
              <div className="flex items-center justify-between rounded px-2 py-1.5 hover:bg-[#F6F8FC]">
                <button
                  type="button"
                  onClick={() => toggle(sec.code)}
                  className="flex items-center gap-1.5 text-left font-semibold text-[#0B1221]"
                >
                  {secOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
                  )}
                  <span className="font-mono text-[11px] text-[#2563EB]">{sec.code}</span>
                  <span>{sec.name}</span>
                </button>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-[11px] text-[#64748B]">
                    {sec.issuerCount} issuers
                  </span>
                  <Link
                    href={`/sectors/${sec.code}`}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    Sector →
                  </Link>
                </div>
              </div>

              {secOpen && (
                <div className="ml-5 border-l border-[#E6ECF5] pl-3">
                  {sec.industryGroups.map((ig) => {
                    if (onlyRepresented && ig.issuerCount === 0) return null;
                    const igOpen = !!expanded[ig.code];
                    return (
                      <div key={ig.code} className="py-0.5">
                        <button
                          type="button"
                          onClick={() => toggle(ig.code)}
                          className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-[#F6F8FC]"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
                            {igOpen ? (
                              <ChevronDown className="h-3 w-3 text-[#64748B]" />
                            ) : (
                              <ChevronRight className="h-3 w-3 text-[#64748B]" />
                            )}
                            <span className="font-mono text-[11px] text-[#64748B]">{ig.code}</span>
                            <span>{ig.name}</span>
                          </span>
                          <span className="tabular-nums text-[11px] text-[#64748B]">
                            {ig.issuerCount}
                          </span>
                        </button>

                        {igOpen && (
                          <div className="ml-4 border-l border-[#E6ECF5] pl-3">
                            {ig.industries.map((ind) => {
                              if (onlyRepresented && ind.issuerCount === 0) return null;
                              const indOpen = !!expanded[ind.code];
                              return (
                                <div key={ind.code} className="py-0.5">
                                  <div className="flex items-center justify-between rounded px-2 py-1 hover:bg-[#F6F8FC]">
                                    <button
                                      type="button"
                                      onClick={() => toggle(ind.code)}
                                      className="flex items-center gap-1.5 text-left text-[#0B1221]"
                                    >
                                      {indOpen ? (
                                        <ChevronDown className="h-3 w-3 text-[#64748B]" />
                                      ) : (
                                        <ChevronRight className="h-3 w-3 text-[#64748B]" />
                                      )}
                                      <span className="font-mono text-[11px] text-[#64748B]">
                                        {ind.code}
                                      </span>
                                      <span>{ind.name}</span>
                                    </button>
                                    <Link
                                      href={`/industries/${ind.code}`}
                                      className="tabular-nums text-[11px] text-[#2563EB] hover:underline"
                                    >
                                      {ind.issuerCount}
                                    </Link>
                                  </div>

                                  {indOpen && (
                                    <div className="ml-4 border-l border-[#E6ECF5] pl-3">
                                      {ind.subIndustries.map((sub) => {
                                        if (onlyRepresented && sub.issuerCount === 0) return null;
                                        const subOpen = !!expanded[sub.code];
                                        return (
                                          <div key={sub.code} className="py-0.5">
                                            <div className="flex items-center justify-between rounded px-2 py-1 hover:bg-[#F6F8FC]">
                                              <button
                                                type="button"
                                                onClick={() => toggle(sub.code)}
                                                className="flex items-center gap-1.5 text-left text-[#0B1221]"
                                              >
                                                {sub.companies.length > 0 ? (
                                                  subOpen ? (
                                                    <ChevronDown className="h-3 w-3 text-[#2563EB]" />
                                                  ) : (
                                                    <ChevronRight className="h-3 w-3 text-[#2563EB]" />
                                                  )
                                                ) : (
                                                  <span className="inline-block w-3" />
                                                )}
                                                <span className="font-mono text-[11px] text-[#1E293B]">
                                                  {sub.code}
                                                </span>
                                                <span className="font-medium">{sub.name}</span>
                                              </button>
                                              <div className="flex items-center gap-2">
                                                <span className="tabular-nums text-[11px] text-[#64748B]">
                                                  {sub.issuerCount}
                                                </span>
                                                <Link
                                                  href={`/industries/${sub.code}`}
                                                  className="text-[11px] text-[#2563EB] hover:underline"
                                                >
                                                  Profile →
                                                </Link>
                                              </div>
                                            </div>

                                            {subOpen && sub.companies.length > 0 && (
                                              <div className="ml-5 mt-1 mb-1.5 space-y-1">
                                                {sub.companies.map((c) => (
                                                  <Link
                                                    key={c.ticker}
                                                    href={`/companies/${c.ticker}`}
                                                    className="flex items-center justify-between rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1 hover:border-[#2563EB]/50 hover:bg-white"
                                                  >
                                                    <div className="truncate">
                                                      <span className="font-semibold text-[#0B1221]">
                                                        {c.ticker}
                                                      </span>
                                                      <span className="ml-2 text-[#0B1221]">
                                                        {c.name}
                                                      </span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                      <ClassificationStatusBadge status={c.status} />
                                                      <ConfidenceBadge confidence={c.confidence} />
                                                    </div>
                                                  </Link>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
