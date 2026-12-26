"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, FileSpreadsheet, Layers, MapPin } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  focalPointToObjectPosition,
  getSectorPlaceholderPalette,
  type SectorCoverMeta,
} from "@/lib/sector-cover";
import { formatTileInteger, formatTilePct } from "@/lib/sector-tiles";
import type { SectorWorkstationData } from "@/lib/sector-workstation";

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

  const palette = getSectorPlaceholderPalette(sector.code);
  const showPhoto = Boolean(cover?.coverUrl && !imgFailed);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs
          items={[
            { label: "Beranda", href: "/" },
            { label: "Sektor", href: "/sectors" },
            { label: `${sector.code} · ${sector.name}` },
          ]}
        />

        {/* Pemilih 11 Sektor */}
        <div className="flex items-center gap-2">
          <label
            htmlFor="sector-quick-switcher"
            className="text-[11px] font-medium text-[#64748B]"
          >
            Pindah Sektor:
          </label>
          <div className="relative">
            <select
              id="sector-quick-switcher"
              data-testid="sector-quick-switcher"
              value={sector.code}
              onChange={(e) => {
                const target = e.target.value;
                if (target && target !== sector.code) {
                  router.push(`/sectors/${encodeURIComponent(target)}`);
                }
              }}
              className="appearance-none rounded-md border border-[#CBD5E1] bg-white py-1.5 pr-8 pl-2.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs transition-colors hover:border-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {allSectors.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} · {s.name} ({s.issuerCount})
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Hero Banner dengan Cover R2 + Fallback */}
      <section className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-xs">
        <div
          className="relative min-h-[144px] w-full overflow-hidden sm:min-h-[164px]"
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

          <div className="relative z-10 flex flex-col justify-between gap-3 p-5 text-white sm:p-6">
            <div className="max-w-4xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded border border-white/25 bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-white backdrop-blur-[2px]">
                  GICS SEKTOR {sector.code}
                </span>
                <span className="text-[11px] text-slate-200 tabular-nums">
                  {kpis.totalIndustryGroups} Industry Group · {kpis.totalIndustries} Industri ·{" "}
                  {kpis.totalSubIndustries} Sub-Industri
                </span>
              </div>
              <h1 className="mt-2 text-[22px] font-bold tracking-tight text-white sm:text-[26px]">
                {sector.name}
              </h1>
              {sector.definition && (
                <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-slate-100/95">
                  {sector.definition}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 4 KPI Utama */}
        <div className="grid grid-cols-2 divide-x divide-y divide-[#E6ECF5] border-t border-[#E6ECF5] bg-white lg:grid-cols-4 lg:divide-y-0">
          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              <Building2 className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Emiten Unik</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span
                data-testid="kpi-unique-issuers"
                className="text-[22px] font-bold leading-none text-[#0B1221]"
              >
                {formatTileInteger(kpis.uniqueIssuers)}
              </span>
              <span className="text-[11px] font-medium text-[#2563EB]">
                {formatTilePct(kpis.issuerSharePct)} IDX
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-[#64748B] tabular-nums">
              Dari {formatTileInteger(kpis.totalMappedIdxIssuers)} emiten terpetakan
            </p>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              <Layers className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Coverage Industri</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-[22px] font-bold leading-none text-[#0B1221]">
                {formatTilePct(kpis.industryCoveragePct)}
              </span>
              <span className="text-[11px] font-medium text-[#475569]">
                ({kpis.representedIndustries}/{kpis.totalIndustries})
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-[#64748B] tabular-nums">
              Sub-industri: {kpis.representedSubIndustries}/{kpis.totalSubIndustries} terwakili
            </p>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Profil Lokal IDX</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-[22px] font-bold leading-none text-[#0B1221]">
                {formatTileInteger(kpis.localProfilesCount)}
              </span>
              <span className="text-[11px] text-[#64748B]">profil</span>
            </div>
            <p className="mt-1 text-[10.5px] text-[#64748B]">
              Dokumentasi aktivitas bisnis lokal
            </p>
          </div>

          <div className="p-3.5 sm:px-5 sm:py-4">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>Emiten dengan LK</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-[22px] font-bold leading-none text-[#0B1221]">
                {formatTileInteger(kpis.issuersWithFinancials)}
              </span>
              <span className="text-[11px] font-medium text-[#059669]">
                {formatTilePct(kpis.financialCoveragePct)}
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-[#64748B] tabular-nums">
              {kpis.issuersWithFinancials}/{kpis.uniqueIssuers} emiten punya data LK
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
