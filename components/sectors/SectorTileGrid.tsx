"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Flame, LayoutGrid, Rows3, X } from "lucide-react";
import {
  computeSectorTileSummary,
  formatTileInteger,
  formatTilePct,
  getHeatmapVisualStyle,
  HEATMAP_LEGEND_STEPS,
  HEATMAP_NA_STYLE,
  type HeatmapMetricMode,
  type SectorTileInput,
  type SectorTileMetricItem,
  type SectorTileViewMode,
} from "@/lib/sector-tiles";

const STORAGE_KEY = "ieq_sectors_tile_view_v1";

interface SectorTileGridProps {
  sectors: SectorTileInput[];
}

const VIEW_OPTIONS: {
  id: SectorTileViewMode;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}[] = [
  { id: "premium", label: "Premium Cards", shortLabel: "Premium", icon: LayoutGrid },
  { id: "compact", label: "Compact View", shortLabel: "Compact", icon: Rows3 },
  { id: "heatmap", label: "Heatmap View", shortLabel: "Heatmap", icon: Flame },
];

export function SectorTileGrid({ sectors }: SectorTileGridProps) {
  const [viewMode, setViewMode] = useState<SectorTileViewMode>("premium");
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetricMode>("issuers");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [activeTooltipCode, setActiveTooltipCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "premium" || saved === "compact" || saved === "heatmap") {
        setViewMode(saved);
      }
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSelectedCode(null);
        setActiveTooltipCode(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleViewChange = (next: SectorTileViewMode) => {
    setViewMode(next);
    setActiveTooltipCode(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  };

  const summary = useMemo(() => computeSectorTileSummary(sectors), [sectors]);
  const selectedSector = useMemo(
    () => summary.items.find((s) => s.code === selectedCode) ?? null,
    [summary.items, selectedCode]
  );

  const handleTileToggle = (code: string) => {
    setSelectedCode((prev) => (prev === code ? null : code));
  };

  if (summary.items.length === 0) {
    return (
      <section
        aria-label="Ringkasan Tile Sektor GICS"
        className="rounded-md border border-[#E2E8F0] bg-white p-5 text-center text-[12px] text-[#64748B]"
      >
        Data sektor GICS belum tersedia.
      </section>
    );
  }

  return (
    <section aria-label="Ringkasan Tile Sektor GICS" className="space-y-3">
      {/* Kontrol kecil di atas grid */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-semibold text-[#172B4D]">
            11 Sektor GICS
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            •
          </span>
          <span className="text-[#64748B] tabular-nums">
            Total terpetakan:{" "}
            <strong className="font-semibold text-[#17202D]">
              {formatTileInteger(summary.totalMappedIssuers)} emiten
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === "heatmap" && (
            <div
              role="group"
              aria-label="Metrik Heatmap"
              className="inline-flex items-center rounded-md border border-[#CBD5E1] bg-white p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setHeatmapMetric("issuers")}
                aria-pressed={heatmapMetric === "issuers"}
                className={`rounded px-2 py-1 font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] ${
                  heatmapMetric === "issuers"
                    ? "bg-[#EEF4FB] text-[#172B4D]"
                    : "text-[#64748B] hover:text-[#172B4D]"
                }`}
              >
                Jumlah Emiten
              </button>
              <button
                type="button"
                onClick={() => setHeatmapMetric("coverage")}
                aria-pressed={heatmapMetric === "coverage"}
                className={`rounded px-2 py-1 font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] ${
                  heatmapMetric === "coverage"
                    ? "bg-[#EEF4FB] text-[#172B4D]"
                    : "text-[#64748B] hover:text-[#172B4D]"
                }`}
              >
                Coverage Industri
              </button>
            </div>
          )}

          <div
            role="group"
            aria-label="Pilihan tampilan tile sektor"
            className="inline-flex items-center rounded-md border border-[#CBD5E1] bg-white p-0.5 shadow-xs"
          >
            {VIEW_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isActive = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleViewChange(opt.id)}
                  aria-pressed={isActive}
                  data-testid={`sector-view-${opt.id}`}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-1 ${
                    isActive
                      ? "bg-[#172B4D] text-white shadow-xs"
                      : "text-[#475569] hover:bg-[#F5F7FA] hover:text-[#172B4D]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{opt.label}</span>
                  <span className="sm:hidden">{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bar aksi cepat saat ada sektor dipilih */}
      {selectedSector && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3973B9]/40 bg-[#EEF4FB] px-3.5 py-2 text-[12px] text-[#172B4D]"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="rounded bg-[#172B4D] px-1.5 py-0.5 font-mono text-[10px] text-white">
                {selectedSector.code}
              </span>
              <span>{selectedSector.name}</span>
            </span>
            <span className="text-[#475569] tabular-nums">
              {formatTileInteger(selectedSector.issuerCount)} emiten (
              {formatTilePct(selectedSector.issuerSharePct)} share) · Industri{" "}
              {formatTileInteger(selectedSector.representedIndustries)}/
              {formatTileInteger(selectedSector.totalIndustries)} (
              {formatTilePct(selectedSector.industryCoveragePct)} coverage)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/sectors/${selectedSector.code}`}
              className="inline-flex items-center gap-1 rounded bg-[#172B4D] px-2.5 py-1 text-[11px] font-medium text-white transition-colors duration-150 hover:bg-[#294765] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9]"
            >
              <span>Buka Detail Sektor</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setSelectedCode(null)}
              aria-label="Batalkan pilihan sektor"
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#172B4D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9]"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}

      {/* A. Premium Cards */}
      {viewMode === "premium" && (
        <div
          data-testid="sector-grid-premium"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]"
        >
          {summary.items.map((sector) => (
            <PremiumSectorCard
              key={sector.code}
              sector={sector}
              totalMappedIssuers={summary.totalMappedIssuers}
              isSelected={selectedCode === sector.code}
              onSelect={() => handleTileToggle(sector.code)}
            />
          ))}
        </div>
      )}

      {/* B. Compact View */}
      {viewMode === "compact" && (
        <div
          data-testid="sector-grid-compact"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]"
        >
          {summary.items.map((sector) => (
            <CompactSectorTile
              key={sector.code}
              sector={sector}
              isSelected={selectedCode === sector.code}
              onSelect={() => handleTileToggle(sector.code)}
            />
          ))}
        </div>
      )}

      {/* C. Heatmap View */}
      {viewMode === "heatmap" && (
        <div className="space-y-2.5">
          {/* Legenda warna Heatmap */}
          <div
            aria-label="Legenda intensitas warna heatmap"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-[#475569]"
          >
            <span className="font-medium text-[#172B4D]">
              Legenda Intensitas (
              {heatmapMetric === "issuers" ? "Jumlah Emiten" : "Coverage Industri %"}):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] text-[#64748B]">Rendah</span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {HEATMAP_LEGEND_STEPS.map((step) => (
                  <span
                    key={step.level}
                    title={step.label}
                    className={`h-3 w-6 rounded-xs border ${step.bgClass} ${step.borderClass}`}
                  />
                ))}
              </div>
              <span className="text-[10px] text-[#64748B]">
                Tinggi (
                {heatmapMetric === "issuers"
                  ? `${formatTileInteger(summary.maxIssuers)} emiten`
                  : formatTilePct(summary.maxIndustryCoveragePct)}
                )
              </span>
              <span className="ml-1 inline-flex items-center gap-1 border-l border-[#E2E8F0] pl-2 text-[10px] text-[#64748B]">
                <span
                  className={`inline-block h-3 w-3 rounded-xs border ${HEATMAP_NA_STYLE.bgClass} ${HEATMAP_NA_STYLE.borderClass}`}
                  aria-hidden="true"
                />
                N/A
              </span>
            </div>
          </div>

          <div
            data-testid="sector-grid-heatmap"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(195px,1fr))]"
          >
            {summary.items.map((sector, idx) => (
              <HeatmapSectorTile
                key={sector.code}
                sector={sector}
                tileIndex={idx}
                metricMode={heatmapMetric}
                maxValue={
                  heatmapMetric === "issuers"
                    ? summary.maxIssuers
                    : summary.maxIndustryCoveragePct
                }
                isSelected={selectedCode === sector.code}
                isTooltipVisible={activeTooltipCode === sector.code}
                onTooltipChange={(open) =>
                  setActiveTooltipCode(open ? sector.code : null)
                }
                onSelect={() => handleTileToggle(sector.code)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

interface TileCardProps {
  sector: SectorTileMetricItem;
  isSelected: boolean;
  onSelect: () => void;
}

function PremiumSectorCard({
  sector,
  totalMappedIssuers,
  isSelected,
  onSelect,
}: TileCardProps & { totalMappedIssuers: number }) {
  const shareWidth =
    sector.issuerSharePct !== null ? Math.min(100, Math.max(2, sector.issuerSharePct)) : 0;

  return (
    <article
      className={`group relative flex h-full min-w-0 flex-col justify-between rounded-lg border bg-white p-4 transition-all duration-150 motion-reduce:transition-none ${
        isSelected
          ? "border-[#3973B9] ring-2 ring-[#3973B9]/30 shadow-sm"
          : "border-[#CBD5E1] hover:border-[#3973B9] hover:shadow-md"
      }`}
    >
      {/* Tombol pilih sektor membungkus area utama */}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        aria-label={`Pilih sektor ${sector.code} ${sector.name}, ${formatTileInteger(sector.issuerCount)} emiten`}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-2 rounded"
      >
        {/* Header: Badge GICS + Nama Sektor */}
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center rounded border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#3973B9]">
                {sector.code}
              </span>
              {isSelected && (
                <span className="inline-flex shrink-0 items-center rounded bg-[#3973B9] px-1.5 py-0.5 text-[10px] font-medium text-white">
                  Dipilih
                </span>
              )}
            </div>
            <h2 className="mt-1.5 break-words text-[14px] font-semibold leading-snug text-[#172B4D] group-hover:text-[#3973B9] transition-colors duration-150 motion-reduce:transition-none">
              {sector.name}
            </h2>
          </div>
        </div>

        {/* Angka utama 32–36px */}
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-[34px] font-bold leading-none tracking-tight text-[#172B4D] tabular-nums">
            {formatTileInteger(sector.issuerCount)}
          </span>
          <span className="text-[12px] font-medium text-[#64748B]">emiten</span>
        </div>

        {/* Progress bar proporsi emiten (Share) */}
        <div className="mt-3 w-full">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#64748B]">
              Share emiten
              {totalMappedIssuers > 0 ? ` (dr ${formatTileInteger(totalMappedIssuers)})` : ""}
            </span>
            <span className="font-semibold text-[#17202D] tabular-nums">
              {formatTilePct(sector.issuerSharePct)}
            </span>
          </div>
          <div
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
            role="progressbar"
            aria-label={`Proporsi emiten ${sector.name}`}
            aria-valuenow={
              sector.issuerSharePct !== null ? Math.round(sector.issuerSharePct) : undefined
            }
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[#3973B9] transition-all duration-200 motion-reduce:transition-none"
              style={{ width: `${shareWidth}%` }}
            />
          </div>
        </div>
      </button>

      {/* Footer: Industri rep/total & Coverage + Link Detail */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#E2E8F0] pt-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#475569] tabular-nums">
          <span>
            Industri:{" "}
            <strong className="font-semibold text-[#17202D]">
              {formatTileInteger(sector.representedIndustries)} /{" "}
              {formatTileInteger(sector.totalIndustries)}
            </strong>
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            •
          </span>
          <span>
            Coverage:{" "}
            <strong className="font-semibold text-[#172B4D]">
              {formatTilePct(sector.industryCoveragePct)}
            </strong>
          </span>
        </div>
        <Link
          href={`/sectors/${sector.code}`}
          aria-label={`Buka detail sektor ${sector.name}`}
          className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#3973B9] hover:text-[#172B4D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] rounded"
        >
          <span>Detail</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function CompactSectorTile({ sector, isSelected, onSelect }: TileCardProps) {
  const shareWidth =
    sector.issuerSharePct !== null ? Math.min(100, Math.max(2, sector.issuerSharePct)) : 0;

  return (
    <article
      className={`group flex h-full min-w-0 flex-col justify-between rounded-md border bg-white px-3 py-2.5 transition-all duration-150 motion-reduce:transition-none ${
        isSelected
          ? "border-[#3973B9] ring-2 ring-[#3973B9]/30 shadow-xs"
          : "border-[#CBD5E1] hover:border-[#3973B9] hover:shadow-xs"
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        aria-label={`Pilih sektor ${sector.code} ${sector.name}`}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-1 rounded"
      >
        {/* Baris 1: Kode GICS + Nama Sektor */}
        <div className="flex w-full items-start gap-1.5">
          <span className="mt-0.5 inline-flex shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#3973B9]">
            {sector.code}
          </span>
          <h2 className="min-w-0 flex-1 break-words text-[12px] font-semibold leading-snug text-[#172B4D] group-hover:text-[#3973B9]">
            {sector.name}
          </h2>
        </div>

        {/* Baris 2: Jumlah emiten & persentase sejajar */}
        <div className="mt-2 flex w-full items-baseline justify-between gap-2 tabular-nums">
          <span className="text-[16px] font-bold leading-none text-[#172B4D]">
            {formatTileInteger(sector.issuerCount)}{" "}
            <span className="text-[11px] font-normal text-[#64748B]">emiten</span>
          </span>
          <span className="text-[11px] font-semibold text-[#3973B9]">
            {formatTilePct(sector.issuerSharePct)}
          </span>
        </div>

        {/* Progress bar tipis */}
        <div
          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
          role="progressbar"
          aria-label={`Proporsi emiten ${sector.name}`}
          aria-valuenow={
            sector.issuerSharePct !== null ? Math.round(sector.issuerSharePct) : undefined
          }
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-[#3973B9] transition-all duration-200 motion-reduce:transition-none"
            style={{ width: `${shareWidth}%` }}
          />
        </div>
      </button>

      {/* Baris 3: Coverage dalam satu baris + Link */}
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-1.5 text-[10.5px] text-[#64748B] tabular-nums">
        <span className="min-w-0 truncate">
          Ind {formatTileInteger(sector.representedIndustries)}/
          {formatTileInteger(sector.totalIndustries)} · Cov{" "}
          <strong className="font-semibold text-[#17202D]">
            {formatTilePct(sector.industryCoveragePct)}
          </strong>
        </span>
        <Link
          href={`/sectors/${sector.code}`}
          aria-label={`Buka detail sektor ${sector.name}`}
          className="shrink-0 font-medium text-[#3973B9] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] rounded"
        >
          Buka →
        </Link>
      </div>
    </article>
  );
}

function HeatmapSectorTile({
  sector,
  tileIndex,
  metricMode,
  maxValue,
  isSelected,
  isTooltipVisible,
  onTooltipChange,
  onSelect,
}: TileCardProps & {
  tileIndex: number;
  metricMode: HeatmapMetricMode;
  maxValue: number;
  isTooltipVisible: boolean;
  onTooltipChange: (open: boolean) => void;
}) {
  const metricValue =
    metricMode === "issuers" ? sector.issuerCount : sector.industryCoveragePct;
  const visual = getHeatmapVisualStyle(metricValue, maxValue);

  return (
    <div
      className="relative"
      onMouseEnter={() => onTooltipChange(true)}
      onMouseLeave={() => onTooltipChange(false)}
    >
      <article
        className={`flex h-full min-w-0 flex-col justify-between rounded-md border p-3 transition-all duration-150 motion-reduce:transition-none ${visual.bgClass} ${visual.borderClass} ${visual.textClass} ${
          isSelected
            ? "ring-2 ring-[#172B4D] ring-offset-2 shadow-md"
            : "hover:brightness-[0.97] hover:shadow-sm"
        }`}
      >
        <button
          type="button"
          onClick={onSelect}
          onFocus={() => onTooltipChange(true)}
          onBlur={() => onTooltipChange(false)}
          aria-pressed={isSelected}
          aria-describedby={isTooltipVisible ? `heatmap-tip-${sector.code}` : undefined}
          className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9] focus-visible:ring-offset-1 rounded"
        >
          <div className="flex w-full items-start justify-between gap-1.5">
            <span
              className={`inline-flex shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${visual.badgeClass}`}
            >
              {sector.code}
            </span>
            {isSelected && (
              <span className="rounded bg-white/90 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#172B4D]">
                Dipilih
              </span>
            )}
          </div>

          <h2 className="mt-1.5 break-words text-[12.5px] font-semibold leading-snug">
            {sector.name}
          </h2>

          <div className="mt-2.5 flex items-baseline gap-1 tabular-nums">
            <span className="text-[24px] font-bold leading-none">
              {metricMode === "issuers"
                ? formatTileInteger(sector.issuerCount)
                : formatTilePct(sector.industryCoveragePct)}
            </span>
            <span className={`text-[11px] font-medium ${visual.mutedTextClass}`}>
              {metricMode === "issuers" ? "emiten" : "cov."}
            </span>
          </div>

          <p className={`mt-1 text-[10.5px] tabular-nums ${visual.mutedTextClass}`}>
            {metricMode === "issuers"
              ? `Share ${formatTilePct(sector.issuerSharePct)} · Ind ${formatTileInteger(
                  sector.representedIndustries
                )}/${formatTileInteger(sector.totalIndustries)}`
              : `${formatTileInteger(sector.issuerCount)} emiten · Ind ${formatTileInteger(
                  sector.representedIndustries
                )}/${formatTileInteger(sector.totalIndustries)}`}
          </p>
        </button>

        <div className="mt-2 flex items-center justify-end border-t border-current/15 pt-1.5">
          <Link
            href={`/sectors/${sector.code}`}
            aria-label={`Buka detail sektor ${sector.name}`}
            className="inline-flex items-center gap-0.5 text-[10.5px] font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
          >
            <span>Detail</span>
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </article>

      {/* Accessible Tooltip Rincian Sektor (only mounted when active to prevent mobile overflow) */}
      {isTooltipVisible && (
        <div
          id={`heatmap-tip-${sector.code}`}
          role="tooltip"
          className={`pointer-events-none absolute bottom-full z-50 mb-2 w-56 max-w-[calc(100vw-2rem)] rounded-md border border-[#172B4D] bg-[#0F1E38] p-2.5 text-[11px] text-white shadow-xl sm:left-1/2 sm:right-auto sm:-translate-x-1/2 ${
            tileIndex % 2 === 1 ? "right-0" : "left-0"
          }`}
        >
          <div className="font-semibold">
            {sector.code} · {sector.name}
          </div>
          <dl className="mt-1.5 space-y-0.5 text-[10.5px] text-slate-200 tabular-nums">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Emiten Terpetakan:</dt>
              <dd className="font-semibold text-white">
                {formatTileInteger(sector.issuerCount)} ({formatTilePct(sector.issuerSharePct)})
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Industri (Rep/Total):</dt>
              <dd className="font-medium text-white">
                {formatTileInteger(sector.representedIndustries)} /{" "}
                {formatTileInteger(sector.totalIndustries)} (
                {formatTilePct(sector.industryCoveragePct)})
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Sub-Industri:</dt>
              <dd className="font-medium text-white">
                {formatTileInteger(sector.representedSubIndustries)} /{" "}
                {formatTileInteger(sector.totalSubIndustries)} (
                {formatTilePct(sector.subIndustryCoveragePct)})
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Confidence (Med/Low):</dt>
              <dd className="font-medium text-white">
                {formatTileInteger(sector.mediumConfidenceCount)} /{" "}
                {formatTileInteger(sector.lowConfidenceCount)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
