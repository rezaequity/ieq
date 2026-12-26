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
  if (pct >= 80) return "bg-[#23856D]";
  if (pct >= 60) return "bg-[#D69B32]";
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
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-center text-[12px] text-[#64748B]"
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
          <span className="font-semibold text-[#172B4D]">11 Sektor GICS</span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            •
          </span>
          <span className="text-[#64748B] tabular-nums">
            Populasi terpetakan:{" "}
            <strong className="font-semibold text-[#17202D]">
              {formatTileInteger(summary.totalMappedIssuers)} emiten unik
            </strong>
          </span>
          {isAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EEF4FB] px-2 py-0.5 text-[10.5px] font-semibold text-[#172B4D]">
              Mode Admin: Kelola Cover Foto
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Pilihan tampilan kartu sektor"
          className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs"
        >
          <button
            type="button"
            onClick={() => handleModeChange("cards")}
            aria-pressed={displayMode === "cards"}
            data-testid="sector-view-cards"
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-1 ${
              displayMode === "cards"
                ? "bg-[#172B4D] text-white shadow-2xs"
                : "text-[#475569] hover:bg-[#F5F7FA] hover:text-[#172B4D]"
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
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-1 ${
              displayMode === "list"
                ? "bg-[#172B4D] text-white shadow-2xs"
                : "text-[#475569] hover:bg-[#F5F7FA] hover:text-[#172B4D]"
            }`}
          >
            <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Compact List</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Photo Cards (balanced 4-col on 1440px desktop = 4+4+3 with zero 1-card orphan, 6-col on 2xl) */}
      {displayMode === "cards" && (
        <div
          data-testid="sector-grid-cards"
          className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 2xl:grid-cols-6"
        >
          {summary.items.map((sector) => {
            const cover = covers[sector.code] ?? null;
            const showPhoto = Boolean(cover?.coverUrl && !failedCoverUrls[cover.coverUrl]);
            const palette = getSectorPlaceholderPalette(sector.code);
            const shareWidth =
              sector.issuerSharePct !== null
                ? Math.min(100, Math.max(3, sector.issuerSharePct))
                : 0;

            return (
              <article
                key={sector.code}
                className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-[11px] border border-[#D8E2EE] bg-white shadow-2xs transition-all duration-150 hover:border-[#3973B9] hover:shadow-md focus-within:border-[#3973B9] focus-within:ring-2 focus-within:ring-[#3973B9]/30 motion-reduce:transition-none"
              >
                <Link
                  href={`/sectors/${sector.code}`}
                  aria-label={`Buka detail sektor ${sector.code} ${sector.name}`}
                  className="flex h-full flex-col focus:outline-none"
                >
                  {/* Cover Photo 92px */}
                  <div
                    className="relative h-[86px] w-full shrink-0 overflow-hidden sm:h-[94px]"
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
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        style={{ objectPosition: focalPointToObjectPosition(cover.focalPoint) }}
                      />
                    ) : (
                      <SectorCoverPlaceholderSvg code={sector.code} />
                    )}

                    {/* Contrast scrim */}
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/20 via-transparent to-slate-950/50"
                      aria-hidden="true"
                    />

                    {/* Top overlay: Badge GICS + Subtle hover arrow */}
                    <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                      <span className="inline-flex items-center rounded-md border border-white/25 bg-[#0F172A]/80 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white backdrop-blur-[2px]">
                        {sector.code}
                      </span>
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/85 text-[#172B4D] opacity-85 shadow-2xs transition-all duration-150 group-hover:bg-[#3973B9] group-hover:text-white group-hover:opacity-100 motion-reduce:transition-none"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
                    <h2 className="break-words text-[12.5px] font-semibold leading-snug text-[#172B4D] transition-colors duration-150 group-hover:text-[#3973B9] motion-reduce:transition-none sm:text-[13px]">
                      {sector.name}
                    </h2>

                    <div className="mt-2.5">
                      {/* Jumlah emiten sejajar persentase distribusi */}
                      <div className="flex items-baseline justify-between gap-1.5 tabular-nums">
                        <span className="text-[14px] font-bold leading-none text-[#17202D] sm:text-[15px]">
                          {formatTileInteger(sector.issuerCount)}{" "}
                          <span className="text-[10.5px] font-normal text-[#64748B]">emiten</span>
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#3973B9]">
                          {formatTilePct(sector.issuerSharePct)}
                        </span>
                      </div>

                      {/* Progress bar tipis proporsi sektor */}
                      <div
                        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
                        role="progressbar"
                        aria-label={`Distribusi emiten sektor ${sector.name}`}
                        aria-valuenow={
                          sector.issuerSharePct !== null
                            ? Math.round(sector.issuerSharePct)
                            : undefined
                        }
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-[#3973B9] transition-all duration-200 motion-reduce:transition-none"
                          style={{ width: `${shareWidth}%` }}
                        />
                      </div>

                      {/* Footer: Industri rep/total & Coverage (zero truncation on 390px mobile) */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#F1F5F9] pt-2 text-[10px] text-[#64748B] tabular-nums sm:text-[10.5px]">
                        <span className="whitespace-nowrap">
                          {formatTileInteger(sector.representedIndustries)}/
                          {formatTileInteger(sector.totalIndustries)}{" "}
                          <span className="sm:hidden">ind.</span>
                          <span className="hidden sm:inline">industri</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#172B4D] whitespace-nowrap">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${getCoverageDotClass(
                              sector.industryCoveragePct
                            )}`}
                            aria-hidden="true"
                          />
                          {sector.industryCoveragePct !== null
                            ? `${Math.round(sector.industryCoveragePct)}% cover`
                            : "N/A"}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>

                {/* Admin-only Edit Foto trigger positioned cleanly on cover photo */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingSector(sector)}
                    data-testid={`edit-cover-${sector.code}`}
                    aria-label={`Edit cover foto sektor ${sector.name}`}
                    className="absolute top-[56px] right-2 z-10 inline-flex items-center gap-1 rounded border border-white/25 bg-[#172B4D]/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs transition-colors hover:bg-[#3973B9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:top-[64px]"
                  >
                    <Camera className="h-3 w-3" aria-hidden="true" />
                    <span>Edit Foto</span>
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
                className="group flex items-center gap-2.5 rounded-[10px] border border-[#D8E2EE] bg-white px-3 py-2 transition-all duration-150 hover:border-[#3973B9] hover:shadow-xs focus-within:border-[#3973B9] focus-within:ring-2 focus-within:ring-[#3973B9]/30 motion-reduce:transition-none"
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
                      <span className="inline-flex shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#3973B9]">
                        {sector.code}
                      </span>
                      <span className="break-words text-[12.5px] font-semibold text-[#172B4D] group-hover:text-[#3973B9] sm:text-[13px]">
                        {sector.name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div
                          className="h-full rounded-full bg-[#3973B9]"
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
                    <div className="text-[13px] font-bold text-[#17202D]">
                      {formatTileInteger(sector.issuerCount)}{" "}
                      <span className="text-[10.5px] font-normal text-[#64748B]">emiten</span>
                    </div>
                    <div className="text-[10.5px] font-semibold text-[#3973B9]">
                      {formatTilePct(sector.issuerSharePct)} share
                    </div>
                  </div>

                  {/* Industry Coverage */}
                  <div className="hidden shrink-0 text-right text-[11px] text-[#64748B] tabular-nums md:block md:min-w-[108px]">
                    <div>
                      {formatTileInteger(sector.representedIndustries)}/
                      {formatTileInteger(sector.totalIndustries)} industri
                    </div>
                    <div className="inline-flex items-center gap-1 font-semibold text-[#172B4D]">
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
                    className="h-4 w-4 shrink-0 text-[#64748B] transition-colors group-hover:text-[#3973B9]"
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
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1 text-[10.5px] font-medium text-[#475569] hover:border-[#3973B9] hover:bg-[#EEF4FB] hover:text-[#172B4D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9]"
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
