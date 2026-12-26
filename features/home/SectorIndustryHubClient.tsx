"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Layers,
  LayoutGrid,
  Network,
} from "lucide-react";

export interface SectorSubSummary {
  code: string;
  name: string;
  issuerCount: number;
}

export interface SectorHubItem {
  code: string;
  name: string;
  issuerCount: number;
  subIndustries: SectorSubSummary[];
  topTickers: string[];
}

interface SectorIndustryHubClientProps {
  sectors: SectorHubItem[];
  totalIndustries: number;
  totalSubIndustries: number;
  representedSubIndustries: number;
}

export function SectorIndustryHubClient({
  sectors,
  totalIndustries,
  totalSubIndustries,
  representedSubIndustries,
}: SectorIndustryHubClientProps) {
  const [expandedCode, setExpandedCode] = useState<string | null>(sectors[0]?.code ?? null);

  const expandedSector = sectors.find((s) => s.code === expandedCode) ?? null;
  const collapsedSectors = sectors.filter((s) => s.code !== expandedCode);

  const openGicsTree = () => {
    const el = document.getElementById("gics-tree-explorer") as HTMLDetailsElement | null;
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
      <div className="mb-3">
        <h2 className="text-[15px] font-semibold text-[#172B4D]">Peta 11 Sektor GICS IDX</h2>
        <p className="mt-0.5 text-[11px] text-[#64748B]">
          Klik sektor untuk melihat sub-industri aktif secara inline, atau lompat ke direktori GICS.
        </p>
      </div>

      {/* 4-Button Institutional Icon Toolbar (Option 2) */}
      <div className="mb-3.5 flex flex-wrap items-center gap-1.5">
        <Link
          href="/sectors"
          className="inline-flex items-center gap-1.5 rounded border border-[#3973B9] bg-[#3973B9] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#294765]"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>Sektor ({sectors.length})</span>
        </Link>
        <Link
          href="/industries"
          className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:text-[#3973B9]"
        >
          <Layers className="h-3.5 w-3.5 text-[#3973B9]" />
          <span>Industri ({totalIndustries})</span>
        </Link>
        <Link
          href="/industries?representedOnly=true"
          className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:text-[#3973B9]"
        >
          <GitBranch className="h-3.5 w-3.5 text-[#23856D]" />
          <span>Sub-Industri ({representedSubIndustries}/{totalSubIndustries})</span>
        </Link>
        <button
          type="button"
          onClick={openGicsTree}
          className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:text-[#3973B9]"
        >
          <Network className="h-3.5 w-3.5 text-[#64748B]" />
          <span>Pohon GICS</span>
        </button>
      </div>

      {/* Expanded Inline Sector Card */}
      {expandedSector && (
        <div className="mb-2.5 rounded-md border border-[#3973B9] bg-[#F8FAFC] p-3">
          <button
            type="button"
            onClick={() => setExpandedCode(null)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-[#3973B9]">
                {expandedSector.code}
              </span>
              <span className="text-[13px] font-semibold text-[#172B4D]">
                {expandedSector.name}{" "}
                <span className="font-mono text-[12px] text-[#475569] tabular-nums">
                  ({expandedSector.issuerCount})
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3973B9]">
              <span>Tutup</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* Sub-Industries Clickable Pills */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {expandedSector.subIndustries.slice(0, 6).map((sub) => (
              <Link
                key={sub.code}
                href={`/industries/${sub.code}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17202D] transition-colors hover:border-[#3973B9] hover:text-[#3973B9]"
              >
                <span>{sub.name}</span>
                <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
                  ({sub.issuerCount})
                </span>
                <ArrowRight className="h-3 w-3 text-[#94A3B8]" />
              </Link>
            ))}
            {expandedSector.subIndustries.length > 6 && (
              <Link
                href={`/sectors/${expandedSector.code}`}
                className="inline-flex items-center rounded-full border border-dashed border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3973B9] hover:border-[#3973B9]"
              >
                +{expandedSector.subIndustries.length - 6} sub-industri lain
              </Link>
            )}
          </div>

          {/* Inline Sector Actions */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5">
            <Link
              href={`/sectors/${expandedSector.code}`}
              className="inline-flex items-center gap-1 rounded bg-[#3973B9] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#294765]"
            >
              <span>Buka Sektor {expandedSector.name}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
            <Link
              href={
                expandedSector.topTickers.length >= 2
                  ? `/compare?tickers=${expandedSector.topTickers.slice(0, 4).join(",")}`
                  : "/compare"
              }
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:text-[#3973B9]"
            >
              <span>Compare Sektor</span>
            </Link>
          </div>
        </div>
      )}

      {/* Remaining Sectors Compact 2-Column Grid */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {collapsedSectors.map((sec) => (
          <button
            key={sec.code}
            type="button"
            onClick={() => setExpandedCode(sec.code)}
            aria-label={`Buka sub-industri untuk sektor ${sec.name} (${sec.issuerCount} emiten)`}
            className="group flex items-center justify-between gap-1.5 rounded border border-[#E2E8F0] bg-white px-2.5 py-2 text-left transition-colors hover:border-[#3973B9] hover:bg-[#F8FAFC]"
          >
            <div className="min-w-0 text-[12px] font-semibold leading-snug text-[#172B4D] group-hover:text-[#3973B9]">
              {sec.name}{" "}
              <span className="font-mono text-[11px] font-medium text-[#64748B] tabular-nums">
                ({sec.issuerCount})
              </span>
            </div>
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-[#64748B] group-hover:text-[#3973B9]"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
