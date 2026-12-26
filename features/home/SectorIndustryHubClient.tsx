"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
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
  hasFinancialsCount?: number;
  subIndustries: SectorSubSummary[];
  topTickers: string[];
}

interface SectorIndustryHubClientProps {
  sectors: SectorHubItem[];
  totalIndustries: number;
  totalSubIndustries: number;
  representedSubIndustries: number;
}

const DONUT_COLORS = [
  "#1D4ED8",
  "#2563EB",
  "#3B82F6",
  "#60A5FA",
  "#6366F1",
  "#8B5CF6",
  "#0EA5E9",
  "#059669",
  "#94A3B8",
  "#CBD5E1",
  "#E6ECF5",
];

export function SectorIndustryHubClient({
  sectors,
  totalIndustries,
  totalSubIndustries,
  representedSubIndustries,
}: SectorIndustryHubClientProps) {
  const [expandedCode, setExpandedCode] = useState<string | null>(
    sectors.find((s) => (s.hasFinancialsCount ?? 0) > 0)?.code ?? sectors[0]?.code ?? null
  );

  const totalMapped = sectors.reduce((acc, s) => acc + s.issuerCount, 0);
  const largestSector = sectors[0] ?? null;
  const activeLkSector = sectors.find((s) => (s.hasFinancialsCount ?? 0) > 0) ?? null;
  const expandedSector = sectors.find((s) => s.code === expandedCode) ?? null;

  const openGicsTree = () => {
    const el = document.getElementById("gics-tree-explorer") as HTMLDetailsElement | null;
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Compute SVG Donut segments
  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let runningOffset = 0;
  const segments = sectors.map((sec, idx) => {
    const frac = totalMapped > 0 ? sec.issuerCount / totalMapped : 0;
    const segLen = Math.max(1.5, frac * circumference - 1.5);
    const offset = runningOffset;
    runningOffset += frac * circumference;
    const color =
      (sec.hasFinancialsCount ?? 0) > 0 ? "#059669" : DONUT_COLORS[idx % DONUT_COLORS.length];
    return { sec, segLen, offset, color };
  });

  return (
    <section className="ieq-card flex flex-col overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[16px] font-extrabold text-[#0B1221]">
            Komposisi 11 Sektor GICS
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[#64748B]">
            {totalIndustries} Industries · {representedSubIndustries}/{totalSubIndustries} Sub-Industries aktif
          </p>
        </div>
        <Link
          href="/sectors"
          className="shrink-0 text-[12px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
        >
          Heatmap →
        </Link>
      </div>

      {/* Compact Fintech Action Bar */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <Link
          href="/sectors"
          className="ieq-press inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>Sektor ({sectors.length})</span>
        </Link>
        <Link
          href="/industries"
          className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] hover:border-[#2563EB]/45 hover:bg-white hover:text-[#2563EB]"
        >
          <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Industri ({totalIndustries})</span>
        </Link>
        <Link
          href="/industries?representedOnly=true"
          className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] hover:border-[#059669]/45 hover:bg-white hover:text-[#059669]"
        >
          <GitBranch className="h-3.5 w-3.5 text-[#059669]" />
          <span>Sub-Industri</span>
        </Link>
        <button
          type="button"
          onClick={openGicsTree}
          className="ieq-press inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] hover:border-[#2563EB]/45 hover:bg-white hover:text-[#2563EB]"
        >
          <Network className="h-3.5 w-3.5 text-[#64748B]" />
          <span>Pohon GICS</span>
        </button>
      </div>

      {/* Opsi E Visual Donut Chart + Highlights */}
      <div className="mb-4 flex flex-col items-center gap-4 rounded-xl border border-[#F1F5F9] bg-[#F8FAFD] p-3.5 sm:flex-row">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Distribusi ${totalMapped} emiten terpetakan pada 11 sektor GICS`}
          className="shrink-0"
        >
          {segments.map(({ sec, segLen, offset, color }) => (
            <circle
              key={sec.code}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={expandedCode === sec.code ? strokeWidth + 3 : strokeWidth}
              strokeDasharray={`${segLen.toFixed(2)} ${circumference.toFixed(2)}`}
              strokeDashoffset={(-offset).toFixed(2)}
              transform={`rotate(-90 ${cx} ${cy})`}
              aria-label={`${sec.code} · ${sec.name}: ${sec.issuerCount} emiten`}
              className="cursor-pointer transition-opacity hover:opacity-85"
              onClick={() => setExpandedCode(sec.code)}
            />
          ))}
          <text
            x={cx}
            y={cy - 2}
            textAnchor="middle"
            fill="#0B1221"
            fontSize="20"
            fontWeight="700"
            className="font-mono tabular-nums"
          >
            {totalMapped}
          </text>
          <text
            x={cx}
            y={cy + 13}
            textAnchor="middle"
            fill="#64748B"
            fontSize="9"
            fontWeight="700"
          >
            GICS MAPPED
          </text>
        </svg>

        <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
          {largestSector && (
            <button
              type="button"
              onClick={() => setExpandedCode(largestSector.code)}
              className="rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-left transition-colors hover:border-[#2563EB]"
            >
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#2563EB]">
                Sektor Terbesar
              </div>
              <div className="mt-0.5 truncate font-display text-[13.5px] font-extrabold text-[#1D4ED8]">
                {largestSector.name} ({largestSector.issuerCount})
              </div>
              <div className="font-mono text-[10px] text-[#475569] tabular-nums">
                {totalMapped > 0 ? ((largestSector.issuerCount / totalMapped) * 100).toFixed(1) : "0.0"}% dari {totalMapped}
              </div>
            </button>
          )}
          {activeLkSector && (
            <button
              type="button"
              onClick={() => setExpandedCode(activeLkSector.code)}
              className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-left transition-colors hover:border-[#059669]"
            >
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#059669]">
                Sektor Aktif Ber-LK
              </div>
              <div className="mt-0.5 truncate font-display text-[13.5px] font-extrabold text-[#065F46]">
                {activeLkSector.name} ({activeLkSector.issuerCount})
              </div>
              <div className="font-mono text-[10px] font-semibold text-[#059669] tabular-nums">
                ✓ {activeLkSector.hasFinancialsCount} emiten LK terverifikasi
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Interactive 2-Column Ranked Legend for ALL 11 Sectors */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
        {segments.map(({ sec, color }) => {
          const isSelected = sec.code === expandedCode;
          const hasLk = (sec.hasFinancialsCount ?? 0) > 0;
          return (
            <button
              key={sec.code}
              type="button"
              onClick={() => setExpandedCode(isSelected ? null : sec.code)}
              aria-expanded={isSelected}
              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                isSelected
                  ? "bg-[#EFF6FF] font-bold text-[#1D4ED8]"
                  : "hover:bg-[#F8FAFD] text-[#334155]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span className={`truncate ${hasLk ? "font-bold text-[#059669]" : ""}`}>
                  {sec.name}
                  {hasLk ? " ✓" : ""}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[11.5px] font-bold text-[#0B1221] tabular-nums">
                {sec.issuerCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline Expanded Sub-Industries Drawer for Selected Sector */}
      {expandedSector && (
        <div className="mt-3.5 rounded-xl border border-[#BFDBFE] bg-[#F8FAFD] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded bg-[#2563EB] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {expandedSector.code}
              </span>
              <span className="truncate font-display text-[13px] font-extrabold text-[#0B1221]">
                {expandedSector.name}{" "}
                <span className="font-mono text-[11.5px] font-semibold text-[#64748B] tabular-nums">
                  ({expandedSector.issuerCount})
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpandedCode(null)}
              className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#64748B] hover:text-[#0B1221]"
            >
              <span>Tutup</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {expandedSector.subIndustries.slice(0, 6).map((sub) => (
              <Link
                key={sub.code}
                href={`/industries/${sub.code}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                <span>{sub.name}</span>
                <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
                  ({sub.issuerCount})
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E6ECF5] pt-2.5">
            <Link
              href={`/sectors/${expandedSector.code}`}
              className="ieq-press inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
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
              className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#334155] hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <span>Compare Sektor</span>
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
