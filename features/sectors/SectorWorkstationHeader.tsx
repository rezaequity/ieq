"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronDown,
  Cpu,
  Factory,
  FileSpreadsheet,
  Flame,
  HeartPulse,
  Landmark,
  Layers,
  MapPin,
  Radio,
  ShoppingBag,
  ShoppingCart,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  focalPointToObjectPosition,
  getSectorPlaceholderPalette,
  type SectorCoverMeta,
} from "@/lib/sector-cover";
import { formatTileInteger, formatTilePct } from "@/lib/sector-tiles";
import type { SectorWorkstationData } from "@/lib/sector-workstation";

const SECTOR_ICON_MAP: Record<string, LucideIcon> = {
  "10": Flame,
  "15": Layers,
  "20": Factory,
  "25": ShoppingBag,
  "30": ShoppingCart,
  "35": HeartPulse,
  "40": Landmark,
  "45": Cpu,
  "50": Radio,
  "55": Zap,
  "60": Building2,
};

function getSectorIcon(code: string): LucideIcon {
  return SECTOR_ICON_MAP[code] ?? Layers;
}

interface SectorWorkstationHeaderProps {
  sector: SectorWorkstationData["sector"];
  cover: SectorCoverMeta | null;
  allSectors: SectorWorkstationData["allSectors"];
  kpis: SectorWorkstationData["kpis"];
}

export function SectorWorkstationHeader({
  sector,
  cover,
  allSectors,
  kpis,
}: SectorWorkstationHeaderProps) {
  const router = useRouter();
  const [imgFailed, setImgFailed] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSwitcherOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [switcherOpen]);

  const palette = getSectorPlaceholderPalette(sector.code);
  const showPhoto = Boolean(cover?.coverUrl && !imgFailed);
  const ActiveSectorIcon = getSectorIcon(sector.code);
  const activeSectorSummary = allSectors.find((s) => s.code === sector.code);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Breadcrumbs
            items={[
              { label: "Beranda", href: "/" },
              { label: "Sektor", href: "/sectors" },
              { label: sector.name },
            ]}
          />
          {/* Pemilih 11 Sektor dengan ikon simbol per sektor */}
          <div ref={switcherRef} className="relative">
            <button
              type="button"
              id="sector-quick-switcher"
              data-testid="sector-quick-switcher"
              aria-haspopup="listbox"
              aria-expanded={switcherOpen}
              aria-label="Pindah Sektor"
              onClick={() => setSwitcherOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white py-1 pr-2.5 pl-2.5 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs transition-colors hover:border-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <ActiveSectorIcon className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" aria-hidden="true" />
              <span>
                {sector.name}
                {activeSectorSummary ? ` (${activeSectorSummary.issuerCount})` : ""}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-150 ${
                  switcherOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {switcherOpen && (
              <div
                role="listbox"
                aria-label="Daftar 11 Sektor GICS"
                className="absolute left-0 z-40 mt-1.5 w-[256px] overflow-hidden rounded-lg border border-[#CBD5E1] bg-white py-1 shadow-lg"
              >
                {allSectors.map((s) => {
                  const Icon = getSectorIcon(s.code);
                  const isActive = s.code === sector.code;
                  return (
                    <button
                      key={s.code}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setSwitcherOpen(false);
                        if (s.code !== sector.code) {
                          router.push(`/sectors/${encodeURIComponent(s.code)}`);
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                        isActive
                          ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                          : "font-medium text-[#0B1221] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive ? "text-[#2563EB]" : "text-[#64748B]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{s.name}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[#64748B] tabular-nums">
                        <span>({s.issuerCount})</span>
                        {isActive && <Check className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <span className="text-[10.5px] text-[#64748B] tabular-nums">
          {kpis.totalIndustryGroups} Group · {kpis.totalIndustries} Industri · {kpis.totalSubIndustries} Sub-Industri
        </span>
      </div>

      {/* Hero Banner dengan Cover R2 + Fallback */}
      <section className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-xs">
        <div
          className="relative min-h-[104px] w-full overflow-hidden sm:min-h-[118px]"
          style={{
            background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
          }}
        >
          {showPhoto && cover ? (
            <img
              src={cover.coverUrl}
              alt={cover.altText || `Cover sektor ${sector.name}`}
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: focalPointToObjectPosition(cover.focalPoint) }}
            />
          ) : (
            <svg
              viewBox="0 0 1200 220"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full"
            >
              <defs>
                <pattern
                  id={`hero-grid-${sector.code}`}
                  width="28"
                  height="28"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 28 0 L 0 0 0 28"
                    fill="none"
                    stroke="rgba(255,255,255,0.07)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="1200" height="220" fill={`url(#hero-grid-${sector.code})`} />
              <circle cx="1060" cy="40" r="130" fill="rgba(255,255,255,0.07)" />
              <path
                d="M0 190 L160 130 L320 165 L520 96 L740 148 L960 72 L1200 120 L1200 220 L0 220 Z"
                fill="rgba(15,23,42,0.32)"
              />
            </svg>
          )}

          {/* Scrim for guaranteed WCAG AA white text readability */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0F1E38]/90 via-[#0B1221]/75 to-[#0F1E38]/55"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col justify-between gap-1.5 px-4 py-3.5 text-white sm:px-5 sm:py-4">
            <div className="max-w-4xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded border border-white/25 bg-white/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wide text-white backdrop-blur-[2px]">
                  GICS {sector.code}
                </span>
                <h1 className="font-display text-[19px] font-bold tracking-tight text-white sm:text-[22px]">
                  {sector.name}
                </h1>
              </div>
              {sector.definition && (
                <p className="mt-1 max-w-3xl text-[12px] leading-snug text-slate-100/95 line-clamp-2">
                  {sector.definition}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 4 KPI Utama */}
        <div className="grid grid-cols-2 divide-x divide-y divide-[#E6ECF5] border-t border-[#E6ECF5] bg-white lg:grid-cols-4 lg:divide-y-0">
          <div className="px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              <Building2 className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              <span>Emiten Unik</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
              <span
                data-testid="kpi-unique-issuers"
                className="font-mono text-[18px] font-bold leading-none text-[#0B1221]"
              >
                {formatTileInteger(kpis.uniqueIssuers)}
              </span>
              <span className="text-[10.5px] font-medium text-[#2563EB]">
                {formatTilePct(kpis.issuerSharePct)} IDX
              </span>
              <span className="hidden text-[10px] text-[#94A3B8] xl:inline">
                / {formatTileInteger(kpis.totalMappedIdxIssuers)}
              </span>
            </div>
          </div>

          <div className="px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              <Layers className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              <span>Coverage Industri</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="font-mono text-[18px] font-bold leading-none text-[#0B1221]">
                {formatTilePct(kpis.industryCoveragePct)}
              </span>
              <span className="text-[10.5px] font-medium text-[#475569]">
                {kpis.representedIndustries}/{kpis.totalIndustries} ind · {kpis.representedSubIndustries}/{kpis.totalSubIndustries} sub
              </span>
            </div>
          </div>

          <div className="px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              <MapPin className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              <span>Profil Lokal IDX</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="font-mono text-[18px] font-bold leading-none text-[#0B1221]">
                {formatTileInteger(kpis.localProfilesCount)}
              </span>
              <span className="text-[10.5px] text-[#64748B]">profil aktivitas lokal</span>
            </div>
          </div>

          <div className="px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              <FileSpreadsheet className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              <span>Emiten dengan LK</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="font-mono text-[18px] font-bold leading-none text-[#0B1221]">
                {formatTileInteger(kpis.issuersWithFinancials)}
              </span>
              <span className="text-[10.5px] font-medium text-[#059669]">
                {formatTilePct(kpis.financialCoveragePct)}
              </span>
              <span className="text-[10px] text-[#94A3B8]">
                ({kpis.issuersWithFinancials}/{kpis.uniqueIssuers})
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
