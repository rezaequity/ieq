"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Camera, LayoutGrid, List } from "lucide-react";
import {
  focalPointToObjectPosition,
  getSectorPlaceholderPalette,
  type SectorCoverMeta,
} from "@/lib/sector-cover";
import {
  computeSectorTileSummary,
  formatTileInteger,
  formatTilePct,
  type SectorTileInput,
  type SectorTileMetricItem,
} from "@/lib/sector-tiles";
import { SectorCoverAdminModal } from "@/components/sectors/SectorCoverAdminModal";

const STORAGE_KEY = "ieq_sectors_card_view_v2";

export type SectorCardDisplayMode = "cards" | "list";

interface SectorTileGridProps {
  sectors: SectorTileInput[];
  initialCovers?: Record<string, SectorCoverMeta>;
  isAdmin?: boolean;
}

function getCoverageDotClass(pct: number | null): string {
  if (pct === null) return "bg-[#94A3B8]";
  if (pct >= 80) return "bg-[#059669]";
  if (pct >= 60) return "bg-[#D97706]";
  return "bg-[#64748B]";
}

export function SectorTileGrid({
  sectors,
  initialCovers = {},
  isAdmin = false,
}: SectorTileGridProps) {
  const [displayMode, setDisplayMode] = useState<SectorCardDisplayMode>("cards");
  const [covers, setCovers] = useState<Record<string, SectorCoverMeta>>(initialCovers);
  const [failedCoverUrls, setFailedCoverUrls] = useState<Record<string, boolean>>({});
  const [editingSector, setEditingSector] = useState<SectorTileMetricItem | null>(null);
  const [touchedCode, setTouchedCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "cards" || saved === "list") {
        setDisplayMode(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleModeChange = (next: SectorCardDisplayMode) => {
    setDisplayMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  };

  const summary = useMemo(() => computeSectorTileSummary(sectors), [sectors]);

  const markImageFailed = (url: string) => {
    setFailedCoverUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  if (summary.items.length === 0) {
    return (
      <section
        aria-label="Kartu Sektor GICS"
        className="rounded-xl border border-[#E6ECF5] bg-white p-5 text-center text-[12px] text-[#64748B]"
      >
        Data sektor GICS belum tersedia.
      </section>
    );
  }

  return (
    <section aria-label="Kartu Sektor GICS" className="space-y-3">
      {/* Bar kontrol kecil di atas grid */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-semibold text-[#0B1221]">11 Sektor GICS</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            •
          </span>
          <span className="text-[#64748B] tabular-nums">
            Populasi terpetakan:{" "}
            <strong className="font-semibold text-[#0B1221]">
              {formatTileInteger(summary.totalMappedIssuers)} emiten unik
            </strong>
          </span>
          {isAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EEF4FB] px-2 py-0.5 text-[10.5px] font-semibold text-[#0B1221]">
              Mode Admin: Kelola Cover Foto
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Pilihan tampilan kartu sektor"
          className="ieq-seg"
        >
          <button
            type="button"
            onClick={() => handleModeChange("cards")}
            aria-pressed={displayMode === "cards"}
            data-testid="sector-view-cards"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-colors duration-100 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              displayMode === "cards"
                ? "bg-white text-[#0B1221] shadow-xs"
                : "text-[#64748B] hover:text-[#0B1221]"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Photo Cards</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("list")}
            aria-pressed={displayMode === "list"}
            data-testid="sector-view-list"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-colors duration-100 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              displayMode === "list"
                ? "bg-white text-[#0B1221] shadow-xs"
                : "text-[#64748B] hover:text-[#0B1221]"
            }`}
          >
            <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Compact List</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Full-Bleed Photo Cards (State 1: 100% Photo + Sector Name -> State 2 Hover/Touch: Dark Glass Donut & Bars) */}
      {displayMode === "cards" && (
        <div
          data-testid="sector-grid-cards"
          className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 2xl:grid-cols-6"
        >
          {summary.items.map((sector) => {
            const cover = covers[sector.code] ?? null;
            const showPhoto = Boolean(cover?.coverUrl && !failedCoverUrls[cover.coverUrl]);
            const palette = getSectorPlaceholderPalette(sector.code);
            const isTouched = touchedCode === sector.code;
            const covPct = sector.industryCoveragePct;
            const covRounded = covPct !== null ? Math.round(covPct) : null;
            const donutRadius = 26;
            const donutCircumference = 2 * Math.PI * donutRadius;
            const donutDash =
              covPct !== null ? (Math.min(100, Math.max(0, covPct)) / 100) * donutCircumference : 0;
            const donutColor =
              covPct === null
                ? "#64748B"
                : covPct >= 80
                  ? "#10B981"
                  : covPct >= 60
                    ? "#F59E0B"
                    : "#60A5FA";
            const relativeIssuerWidth =
              sector.issuerCount !== null && summary.maxIssuers > 0
                ? Math.min(100, Math.max(4, (sector.issuerCount / summary.maxIssuers) * 100))
                : 0;
            const industryBarWidth = covPct !== null ? Math.min(100, Math.max(4, covPct)) : 0;

            return (
              <article
                key={sector.code}
                className="group relative h-[168px] min-w-0 overflow-hidden rounded-[12px] border border-[#D8E2EE] bg-[#0B1221] shadow-2xs transition-[border-color,box-shadow] duration-200 hover:border-[#2563EB] hover:shadow-md focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/30 motion-reduce:transition-none sm:h-[186px]"
              >
                <Link
                  href={`/sectors/${sector.code}`}
                  aria-label={`Buka detail sektor ${sector.code} ${sector.name}`}
                  onClick={(e) => {
                    if (
                      typeof window !== "undefined" &&
                      window.matchMedia("(hover: none)").matches &&
                      touchedCode !== sector.code
                    ) {
                      e.preventDefault();
                      setTouchedCode(sector.code);
                    }
                  }}
                  className="relative block h-full w-full focus:outline-none"
                >
                  {/* 100% Full-Bleed Cover Photo */}
                  <div
                    className="absolute inset-0 h-full w-full"
                    style={{
                      background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
                    }}
                  >
                    {showPhoto && cover ? (
                      <img
                        src={cover.coverUrl}
                        alt={cover.altText || `Cover foto sektor ${sector.name}`}
                        loading="lazy"
                        decoding="async"
                        onError={() => markImageFailed(cover.coverUrl)}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        style={{ objectPosition: focalPointToObjectPosition(cover.focalPoint) }}
                      />
                    ) : (
                      <SectorCoverPlaceholderSvg code={sector.code} />
                    )}
                  </div>

                  {/* State 1: Clean Full-Photo + Floating Sector Name only */}
                  <div
                    className={`pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#0B1221]/85 via-[#0B1221]/20 to-transparent p-3.5 transition-opacity duration-200 motion-reduce:transition-none ${
                      isTouched
                        ? "opacity-0"
                        : "opacity-100 group-hover:opacity-0 group-focus-within:opacity-0"
                    }`}
                  >
                    <h2 className="break-words font-display text-[16px] font-bold leading-tight tracking-[-0.02em] text-white drop-shadow-xs sm:text-[17px]">
                      {sector.name}
                    </h2>
                  </div>

                  {/* State 2 (Versi 1): Dark Glass Donut + Proportional Bars on Hover/Touch */}
                  <div
                    className={`absolute inset-0 flex flex-col justify-between bg-[#0B1221]/84 p-3.5 text-white backdrop-blur-md transition-opacity duration-200 motion-reduce:transition-none ${
                      isTouched
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                  >
                    {/* Header: Code · Name + subtle arrow */}
                    <div className="flex items-center justify-between gap-2 pr-7">
                      <span className="truncate font-display text-[13px] font-bold tracking-[-0.015em] text-white">
                        <span className="font-mono text-[#93C5FD]">{sector.code}</span> · {sector.name}
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Middle: SVG Coverage Donut + 2 Proportional Metric Bars */}
                    <div className="flex items-center gap-3">
                      <svg
                        width="64"
                        height="64"
                        viewBox="0 0 64 64"
                        className="shrink-0"
                        aria-label={`Coverage industri ${covRounded !== null ? `${covRounded}%` : "N/A"}`}
                      >
                        <circle
                          cx="32"
                          cy="32"
                          r={donutRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.14)"
                          strokeWidth="6"
                        />
                        <circle
                          cx="32"
                          cy="32"
                          r={donutRadius}
                          fill="none"
                          stroke={donutColor}
                          strokeWidth="6"
                          strokeDasharray={`${donutDash} ${donutCircumference}`}
                          strokeLinecap="round"
                          transform="rotate(-90 32 32)"
                        />
                        <text
                          x="32"
                          y="31"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          className="font-mono text-[12px] font-bold"
                        >
                          {covRounded !== null ? `${covRounded}%` : "N/A"}
                        </text>
                        <text
                          x="32"
                          y="42"
                          textAnchor="middle"
                          fill="#94A3B8"
                          className="text-[7.5px] font-semibold tracking-wider"
                        >
                          COVER
                        </text>
                      </svg>

                      <div className="min-w-0 flex-1 space-y-2 tabular-nums">
                        <div>
                          <div className="flex items-baseline justify-between gap-1 text-[10.5px]">
                            <span className="text-[#CBD5E1]">Emiten</span>
                            <span className="font-mono font-bold text-white">
                              {formatTileInteger(sector.issuerCount)}{" "}
                              <span className="font-medium text-[#93C5FD]">
                                ({formatTilePct(sector.issuerSharePct)})
                              </span>
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-[#3B82F6]"
                              style={{ width: `${relativeIssuerWidth}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-1 text-[10.5px]">
                            <span className="text-[#CBD5E1]">Industri</span>
                            <span className="font-mono font-bold text-white">
                              {formatTileInteger(sector.representedIndustries)}/
                              {formatTileInteger(sector.totalIndustries)}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-[#10B981]"
                              style={{ width: `${industryBarWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Footer: Factual Sub-Industry count only */}
                    <div className="flex items-center justify-between border-t border-white/12 pt-1.5 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                      <span>
                        Sub-industri:{" "}
                        <strong className="text-[#E2E8F0]">
                          {formatTileInteger(sector.representedSubIndustries)}/
                          {formatTileInteger(sector.totalSubIndustries)}
                        </strong>
                      </span>
                      <span>GICS {sector.code}</span>
                    </div>
                  </div>
                </Link>

                {/* Admin-only subtle camera icon (visible on hover/focus so State 1 stays 100% clean photo) */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingSector(sector);
                    }}
                    data-testid={`edit-cover-${sector.code}`}
                    aria-label={`Edit cover foto sektor ${sector.name}`}
                    title={`Edit cover foto ${sector.name}`}
                    className={`absolute top-2.5 right-2.5 z-20 inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/25 bg-[#0B1221]/85 text-white shadow-xs transition-opacity duration-150 hover:bg-[#2563EB] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isTouched
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Mode 2: Compact List (thumbnail 44x44px + 1 baris informatif) */}
      {displayMode === "list" && (
        <div data-testid="sector-grid-list" className="space-y-2">
          {summary.items.map((sector) => {
            const cover = covers[sector.code] ?? null;
            const showPhoto = Boolean(cover?.coverUrl && !failedCoverUrls[cover.coverUrl]);
            const palette = getSectorPlaceholderPalette(sector.code);
            const shareWidth =
              sector.issuerSharePct !== null
                ? Math.min(100, Math.max(3, sector.issuerSharePct))
                : 0;

            return (
              <div
                key={sector.code}
                className="group flex items-center gap-2.5 rounded-[10px] border border-[#D8E2EE] bg-white px-3 py-2 transition-colors duration-150 hover:border-[#2563EB] hover:shadow-xs focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/30 motion-reduce:transition-none"
              >
                <Link
                  href={`/sectors/${sector.code}`}
                  aria-label={`Buka detail sektor ${sector.code} ${sector.name}`}
                  className="flex min-w-0 flex-1 items-center gap-3 focus:outline-none"
                >
                  {/* Thumbnail 44x44 px */}
                  <div
                    className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#CBD5E1]"
                    style={{
                      background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
                    }}
                  >
                    {showPhoto && cover ? (
                      <img
                        src={cover.coverUrl}
                        alt={cover.altText || `Thumbnail sektor ${sector.name}`}
                        loading="lazy"
                        decoding="async"
                        onError={() => markImageFailed(cover.coverUrl)}
                        className="h-full w-full object-cover"
                        style={{ objectPosition: focalPointToObjectPosition(cover.focalPoint) }}
                      />
                    ) : (
                      <SectorCoverPlaceholderSvg code={sector.code} compact />
                    )}
                  </div>

                  {/* Sector Name + Code + Thin Share Bar */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#2563EB]">
                        {sector.code}
                      </span>
                      <span className="break-words text-[12.5px] font-semibold text-[#0B1221] group-hover:text-[#2563EB] sm:text-[13px]">
                        {sector.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-[#E6ECF5]">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${shareWidth}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] text-[#64748B] tabular-nums sm:hidden">
                        {formatTileInteger(sector.issuerCount)} ({formatTilePct(sector.issuerSharePct)})
                      </span>
                    </div>
                  </div>

                  {/* Issuers + Share (Desktop/Tablet) */}
                  <div className="hidden shrink-0 text-right tabular-nums sm:block sm:min-w-[92px]">
                    <div className="text-[13px] font-bold text-[#0B1221]">
                      {formatTileInteger(sector.issuerCount)}{" "}
                      <span className="text-[10.5px] font-normal text-[#64748B]">emiten</span>
                    </div>
                    <div className="text-[10.5px] font-semibold text-[#2563EB]">
                      {formatTilePct(sector.issuerSharePct)} share
                    </div>
                  </div>

                  {/* Industry Coverage */}
                  <div className="hidden shrink-0 text-right text-[11px] text-[#64748B] tabular-nums md:block md:min-w-[108px]">
                    <div>
                      {formatTileInteger(sector.representedIndustries)}/
                      {formatTileInteger(sector.totalIndustries)} industri
                    </div>
                    <div className="inline-flex items-center gap-1 font-semibold text-[#0B1221]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${getCoverageDotClass(
                          sector.industryCoveragePct
                        )}`}
                        aria-hidden="true"
                      />
                      {sector.industryCoveragePct !== null
                        ? `${Math.round(sector.industryCoveragePct)}% cover`
                        : "N/A"}
                    </div>
                  </div>

                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-[#64748B] transition-colors group-hover:text-[#2563EB]"
                    aria-hidden="true"
                  />
                </Link>

                {/* Admin-only Edit Foto button */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingSector(sector)}
                    data-testid={`edit-cover-${sector.code}`}
                    aria-label={`Edit cover foto sektor ${sector.name}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[10.5px] font-medium text-[#475569] hover:border-[#2563EB] hover:bg-[#EEF4FB] hover:text-[#0B1221] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    <Camera className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Foto</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Cover Photo Modal */}
      {isAdmin && editingSector && (
        <SectorCoverAdminModal
          sector={editingSector}
          currentCover={covers[editingSector.code] ?? null}
          onClose={() => setEditingSector(null)}
          onSaved={(meta) => {
            setCovers((prev) => ({ ...prev, [meta.sectorCode]: meta }));
            setFailedCoverUrls((prev) => {
              const next = { ...prev };
              delete next[meta.coverUrl];
              return next;
            });
          }}
          onDeleted={(sectorCode) => {
            setCovers((prev) => {
              const next = { ...prev };
              delete next[sectorCode];
              return next;
            });
          }}
        />
      )}
    </section>
  );
}

function SectorCoverPlaceholderSvg({
  code,
  compact = false,
}: {
  code: string;
  compact?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 320 110"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      <defs>
        <pattern
          id={`grid-${code}-${compact ? "c" : "f"}`}
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="320" height="110" fill={`url(#grid-${code}-${compact ? "c" : "f"})`} />
      <circle cx="272" cy="22" r="46" fill="rgba(255,255,255,0.08)" />
      <path
        d="M0 90 L55 58 L108 76 L166 42 L228 66 L278 34 L320 56 L320 110 L0 110 Z"
        fill="rgba(15,23,42,0.28)"
      />
    </svg>
  );
}
