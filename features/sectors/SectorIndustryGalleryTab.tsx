"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Camera,
  CheckSquare,
  Filter,
  Info,
  Layers,
  LayoutGrid,
  List,
  Scale,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { ArchetypeBadge } from "@/components/ui/Badges";
import { focalPointToObjectPosition } from "@/lib/sector-cover";
import { autoCompressSectorCover } from "@/lib/sector-cover-compressor";
import { formatTileInteger, formatTilePct } from "@/lib/sector-tiles";
import {
  formatRatioMetricValue,
  getIndustryFallbackTheme,
  toggleBoundedSelection,
  type WorkstationIndustryItem,
} from "@/lib/sector-workstation";

interface SectorIndustryGalleryTabProps {
  sectorCode: string;
  sectorName: string;
  subIndustries: WorkstationIndustryItem[];
  industries: WorkstationIndustryItem[];
  selectedCompareCodes: string[];
  onChangeSelectedCompare: (next: string[]) => void;
  onViewIssuersForTaxonomy: (item: WorkstationIndustryItem) => void;
  isAdmin?: boolean;
}

const GALLERY_VIEW_STORAGE_KEY = "ieq_industry_gallery_view_v1";

export function SectorIndustryGalleryTab({
  sectorCode,
  sectorName,
  subIndustries,
  industries,
  selectedCompareCodes,
  onChangeSelectedCompare,
  onViewIssuersForTaxonomy,
  isAdmin = false,
}: SectorIndustryGalleryTabProps) {
  const [taxonomyView, setTaxonomyView] = useState<"sub_industry" | "industry">("sub_industry");
  const [displayMode, setDisplayMode] = useState<"cards" | "list">("cards");
  const [touchedCode, setTouchedCode] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState(false);
  const [showComparePanel, setShowComparePanel] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [coverOverrides, setCoverOverrides] = useState<Record<string, string | null>>({});
  const [uploadingCode, setUploadingCode] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<WorkstationIndustryItem | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(GALLERY_VIEW_STORAGE_KEY);
      if (saved === "cards" || saved === "list") {
        setDisplayMode(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleDisplayModeChange = (next: "cards" | "list") => {
    setDisplayMode(next);
    setTouchedCode(null);
    try {
      window.localStorage.setItem(GALLERY_VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  };

  const handleTriggerUpload = (item: WorkstationIndustryItem) => {
    uploadTargetRef.current = item;
    setUploadNotice(null);
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (file: File | null) => {
    const target = uploadTargetRef.current;
    if (!file || !target) return;
    setUploadingCode(target.code);
    setUploadNotice(null);
    try {
      const compressed = await autoCompressSectorCover(file);
      const form = new FormData();
      form.append("file", compressed.file);
      form.append("altText", `Ilustrasi bisnis ${target.name}`);
      form.append("focalPoint", "center");
      const res = await fetch(`/api/v1/admin/industries/${encodeURIComponent(target.code)}/cover`, {
        method: "POST",
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { coverUrl: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setUploadNotice(json.error?.message || "Gagal mengunggah foto industri.");
        return;
      }
      setCoverOverrides((prev) => ({ ...prev, [target.code]: json.data!.coverUrl }));
      setFailedImages((prev) => {
        const next = { ...prev };
        delete next[target.code];
        return next;
      });
    } catch {
      setUploadNotice("Gagal memproses atau mengunggah foto industri.");
    } finally {
      setUploadingCode(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteCover = async (code: string) => {
    setUploadingCode(code);
    setUploadNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/industries/${encodeURIComponent(code)}/cover`, {
        method: "DELETE",
      });
      if (res.ok) {
        setCoverOverrides((prev) => ({ ...prev, [code]: null }));
      }
    } finally {
      setUploadingCode(null);
    }
  };

  const activeItems = taxonomyView === "sub_industry" ? subIndustries : industries;

  const { totalIssuers, maxIssuers } = useMemo(() => {
    let total = 0;
    let max = 0;
    for (const it of activeItems) {
      total += it.issuerCount;
      if (it.issuerCount > max) max = it.issuerCount;
    }
    return { totalIssuers: total, maxIssuers: max };
  }, [activeItems]);

  // Keep selected compare items aligned with current taxonomy level
  const selectedItems = activeItems.filter((item) =>
    selectedCompareCodes.includes(item.code)
  );

  const handleToggleCompare = (code: string) => {
    const res = toggleBoundedSelection(selectedCompareCodes, code, 4);
    setLimitNotice(res.limitReached);
    onChangeSelectedCompare(res.next);
    if (res.next.length < 2) {
      setShowComparePanel(false);
    }
  };

  const handleTaxonomySwitch = (nextLevel: "sub_industry" | "industry") => {
    if (nextLevel === taxonomyView) return;
    setTaxonomyView(nextLevel);
    setLimitNotice(false);
    setShowComparePanel(false);
    onChangeSelectedCompare([]);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Level Taksonomi + Status Perbandingan */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6ECF5] bg-white px-4 py-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            Galeri {taxonomyView === "sub_industry" ? "Sub-Industri" : "Industri"} — {sectorName}
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[#64748B]">
            {taxonomyView === "sub_industry"
              ? `Menampilkan ${subIndustries.length} Sub-Industri (8-digit GICS) terwakili beserta profil lokal IDX.`
              : `Menampilkan ${industries.length} Industri (6-digit GICS) sebagai agregasi sub-industri di bawah ${sectorName}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tingkat taksonomi GICS"
            className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFD] p-0.5 text-[11px]"
          >
            <button
              type="button"
              data-testid="taxonomy-toggle-sub"
              onClick={() => handleTaxonomySwitch("sub_industry")}
              aria-pressed={taxonomyView === "sub_industry"}
              className={`rounded px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                taxonomyView === "sub_industry"
                  ? "bg-[#0B1221] text-white"
                  : "text-[#475569] hover:text-[#0B1221]"
              }`}
            >
              Sub-Industri ({subIndustries.length})
            </button>
            <button
              type="button"
              data-testid="taxonomy-toggle-ind"
              onClick={() => handleTaxonomySwitch("industry")}
              aria-pressed={taxonomyView === "industry"}
              className={`rounded px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                taxonomyView === "industry"
                  ? "bg-[#0B1221] text-white"
                  : "text-[#475569] hover:text-[#0B1221]"
              }`}
            >
              Industri ({industries.length})
            </button>
          </div>

          <div
            role="group"
            aria-label="Pilihan tampilan galeri industri"
            className="ieq-seg"
          >
            <button
              type="button"
              onClick={() => handleDisplayModeChange("cards")}
              aria-pressed={displayMode === "cards"}
              data-testid="industry-view-cards"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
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
              onClick={() => handleDisplayModeChange("list")}
              aria-pressed={displayMode === "list"}
              data-testid="industry-view-list"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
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
      </div>

      {/* Bar Perbandingan 2-4 Industri */}
      {selectedItems.length > 0 && (
        <div
          role="region"
          aria-label="Pilihan perbandingan industri"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#2563EB]/40 bg-[#EEF4FB] px-4 py-2.5 text-[12px]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0B1221]">
              Dipilih untuk dibandingkan ({selectedItems.length}/4):
            </span>
            {selectedItems.map((item) => (
              <span
                key={item.code}
                className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0B1221]"
              >
                <span className="font-mono text-[10px] text-[#2563EB]">{item.code}</span>
                <span className="max-w-[140px] truncate">{item.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleCompare(item.code)}
                  aria-label={`Hapus ${item.name} dari perbandingan`}
                  className="text-[#64748B] hover:text-[#0B1221]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="open-industry-compare-btn"
              disabled={selectedItems.length < 2}
              onClick={() => setShowComparePanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1221] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showComparePanel
                  ? "Tutup Perbandingan"
                  : `Bandingkan ${selectedItems.length} ${
                      taxonomyView === "sub_industry" ? "Sub-Industri" : "Industri"
                    }`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeSelectedCompare([]);
                setShowComparePanel(false);
                setLimitNotice(false);
              }}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#F6F8FC]"
            >
              Hapus Pilihan
            </button>
          </div>
        </div>
      )}

      {limitNotice && (
        <div
          role="alert"
          className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-[11.5px] font-medium text-[#92400E]"
        >
          Batas maksimal perbandingan industri adalah 4 item sekaligus. Hapus salah satu pilihan untuk menambah yang lain.
        </div>
      )}

      {/* Panel Perbandingan 2–4 Industri Berdampingan */}
      {showComparePanel && selectedItems.length >= 2 && (
        <IndustryComparisonPanel
          items={selectedItems}
          isFinancialSector={sectorCode === "40"}
          onClose={() => setShowComparePanel(false)}
        />
      )}

      {/* Hidden admin file input for 16:9 industry cover uploads */}
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
        />
      )}

      {uploadNotice && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-[11.5px] font-medium text-[#B91C1C]"
        >
          {uploadNotice}
        </div>
      )}

      {/* Galeri Kartu Industri / Sub-Industri (Mode 1: Full-Bleed Photo Cards 4/baris · Mode 2: Compact List) */}
      {activeItems.length === 0 ? (
        <div className="rounded-lg border border-[#E6ECF5] bg-white p-8 text-center text-[12px] text-[#64748B]">
          Belum ada data industri terwakili pada sektor ini.
        </div>
      ) : displayMode === "cards" ? (
        <div
          data-testid="industry-gallery-grid"
          className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 2xl:grid-cols-5"
        >
          {activeItems.map((item) => {
            const isSelected = selectedCompareCodes.includes(item.code);
            const isTouched = touchedCode === item.code;
            const theme = getIndustryFallbackTheme(item.code, sectorCode);
            const resolvedCover =
              item.code in coverOverrides ? coverOverrides[item.code] : item.coverUrl;
            const showPhoto = Boolean(resolvedCover && !failedImages[item.code]);

            const sharePct =
              totalIssuers > 0 ? (item.issuerCount / totalIssuers) * 100 : null;
            const lkPct = item.financialCoveragePct;
            const lkRounded = lkPct !== null ? Math.round(lkPct) : null;
            const donutRadius = 26;
            const donutCircumference = 2 * Math.PI * donutRadius;
            const donutDash =
              lkPct !== null
                ? (Math.min(100, Math.max(0, lkPct)) / 100) * donutCircumference
                : 0;
            const donutColor =
              lkPct === null
                ? "#64748B"
                : lkPct >= 80
                  ? "#10B981"
                  : lkPct >= 40
                    ? "#F59E0B"
                    : "#60A5FA";
            const relativeIssuerWidth =
              maxIssuers > 0
                ? Math.min(100, Math.max(4, (item.issuerCount / maxIssuers) * 100))
                : 0;
            const lkBarWidth = lkPct !== null ? Math.min(100, Math.max(4, lkPct)) : 0;

            return (
              <article
                key={item.code}
                className={`group relative h-[172px] min-w-0 overflow-hidden rounded-[12px] border bg-[#0B1221] shadow-2xs transition-[border-color,box-shadow] duration-200 focus-within:ring-2 focus-within:ring-[#2563EB]/30 motion-reduce:transition-none sm:h-[188px] ${
                  isSelected
                    ? "border-[#2563EB] ring-2 ring-[#2563EB]/35 shadow-sm"
                    : "border-[#D8E2EE] hover:border-[#2563EB] hover:shadow-md focus-within:border-[#2563EB]"
                }`}
              >
                <Link
                  href={`/industries/${item.code}`}
                  aria-label={`Buka profil ${item.name}`}
                  onClick={(e) => {
                    if (
                      typeof window !== "undefined" &&
                      window.matchMedia("(hover: none)").matches &&
                      touchedCode !== item.code
                    ) {
                      e.preventDefault();
                      setTouchedCode(item.code);
                    }
                  }}
                  className="relative block h-full w-full focus:outline-none"
                >
                  {/* 100% Full-Bleed Cover Photo */}
                  <div
                    className="absolute inset-0 h-full w-full"
                    style={{
                      background: `linear-gradient(135deg, ${theme.from}, ${theme.to})`,
                    }}
                  >
                    {showPhoto && resolvedCover ? (
                      <img
                        src={resolvedCover}
                        alt={item.coverAltText || `Ilustrasi aktivitas bisnis ${item.name}`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.code]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        style={{
                          objectPosition: focalPointToObjectPosition(
                            item.coverFocalPoint ?? "center"
                          ),
                        }}
                      />
                    ) : (
                      <svg
                        viewBox="0 0 320 180"
                        preserveAspectRatio="xMidYMid slice"
                        aria-hidden="true"
                        className="h-full w-full"
                      >
                        <defs>
                          <pattern
                            id={`ind-grid-${item.code}`}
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
                        <rect width="320" height="180" fill={`url(#ind-grid-${item.code})`} />
                        <circle cx="272" cy="34" r="54" fill="rgba(255,255,255,0.09)" />
                        <path
                          d="M0 150 L62 102 L124 128 L188 72 L254 114 L320 62 L320 180 L0 180 Z"
                          fill="rgba(15,23,42,0.32)"
                        />
                      </svg>
                    )}
                  </div>

                  {/* State 1: 100% Full-Bleed Photo + Floating Name only */}
                  <div
                    className={`pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#0B1221]/85 via-[#0B1221]/20 to-transparent p-3.5 transition-opacity duration-200 motion-reduce:transition-none ${
                      isTouched
                        ? "opacity-0"
                        : "opacity-100 group-hover:opacity-0 group-focus-within:opacity-0"
                    }`}
                  >
                    <h3 className="line-clamp-2 break-words font-display text-[15px] font-bold leading-snug tracking-[-0.02em] text-white drop-shadow-xs sm:text-[16px]">
                      {item.name}
                    </h3>
                  </div>

                  {/* State 2 (Versi 1): Dark Glass Donut + Proportional Bars on Hover/Touch */}
                  <div
                    className={`absolute inset-0 flex flex-col justify-between bg-[#0B1221]/85 p-3.5 text-white backdrop-blur-md transition-opacity duration-200 motion-reduce:transition-none ${
                      isTouched
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                  >
                    {/* Header: Name + Arrow */}
                    <div className="flex items-center justify-between gap-2 pr-8">
                      <span className="truncate font-display text-[12.5px] font-bold tracking-[-0.015em] text-white">
                        {item.name}
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Middle: SVG LK Donut + 2 Proportional Metric Bars */}
                    <div className="flex items-center gap-3">
                      <svg
                        width="62"
                        height="62"
                        viewBox="0 0 64 64"
                        className="shrink-0"
                        aria-label={`Coverage LK ${lkRounded !== null ? `${lkRounded}%` : "N/A"}`}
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
                          {lkRounded !== null ? `${lkRounded}%` : "N/A"}
                        </text>
                        <text
                          x="32"
                          y="42"
                          textAnchor="middle"
                          fill="#94A3B8"
                          className="text-[7.5px] font-semibold tracking-wider"
                        >
                          LK
                        </text>
                      </svg>

                      <div className="min-w-0 flex-1 space-y-2 tabular-nums">
                        <div>
                          <div className="flex items-baseline justify-between gap-1 text-[10.5px]">
                            <span className="text-[#CBD5E1]">Emiten</span>
                            <span className="font-mono font-bold text-white">
                              {formatTileInteger(item.issuerCount)}{" "}
                              <span className="font-medium text-[#93C5FD]">
                                ({formatTilePct(sharePct)})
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
                            <span className="text-[#CBD5E1]">Ber-LK</span>
                            <span className="font-mono font-bold text-white">
                              {item.issuersWithFinancials}/{item.issuerCount}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-[#10B981]"
                              style={{ width: `${lkBarWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Footer spacer reserved for interactive compare/filter controls */}
                    <div className="h-[22px]" aria-hidden="true" />
                  </div>
                </Link>

                {/* Interactive Footer Controls overlaid cleanly in State 2 */}
                <div
                  className={`absolute inset-x-3 bottom-2.5 z-20 flex items-center justify-between gap-1.5 border-t border-white/12 pt-1.5 text-[10px] transition-opacity duration-200 motion-reduce:transition-none ${
                    isTouched
                      ? "opacity-100"
                      : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`compare-ind-${item.code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleCompare(item.code);
                    }}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                      isSelected
                        ? "bg-[#2563EB] text-white"
                        : "text-[#CBD5E1] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Square className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{isSelected ? "Dipilih" : "Bandingkan"}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`view-issuers-ind-${item.code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewIssuersForTaxonomy(item);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-medium text-white hover:bg-[#2563EB] hover:border-[#2563EB] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                  >
                    <Filter className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Emiten</span>
                  </button>
                </div>

                {/* Admin-only subtle camera/trash icons on hover/focus */}
                {isAdmin && (
                  <div
                    className={`absolute top-2.5 right-2.5 z-20 flex items-center gap-1 transition-opacity duration-150 ${
                      isTouched
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={uploadingCode === item.code}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTriggerUpload(item);
                      }}
                      aria-label={`Unggah foto cover 16:9 untuk ${item.name}`}
                      title={`Edit foto ${item.name}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/25 bg-[#0B1221]/85 text-white shadow-xs hover:bg-[#2563EB] disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {showPhoto && (
                      <button
                        type="button"
                        disabled={uploadingCode === item.code}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteCover(item.code);
                        }}
                        aria-label={`Hapus foto cover ${item.name}`}
                        title={`Hapus foto ${item.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/25 bg-[#991B1B]/90 text-white shadow-xs hover:bg-[#DC2626] disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        /* Mode 2: Compact List */
        <div data-testid="industry-gallery-list" className="space-y-2">
          {activeItems.map((item) => {
            const isSelected = selectedCompareCodes.includes(item.code);
            const theme = getIndustryFallbackTheme(item.code, sectorCode);
            const resolvedCover =
              item.code in coverOverrides ? coverOverrides[item.code] : item.coverUrl;
            const showPhoto = Boolean(resolvedCover && !failedImages[item.code]);
            const sharePct =
              totalIssuers > 0 ? (item.issuerCount / totalIssuers) * 100 : null;
            const shareWidth =
              maxIssuers > 0
                ? Math.min(100, Math.max(4, (item.issuerCount / maxIssuers) * 100))
                : 0;

            return (
              <div
                key={item.code}
                className={`group flex items-center gap-2.5 rounded-[10px] border bg-white px-3 py-2 transition-colors duration-150 ${
                  isSelected
                    ? "border-[#2563EB] ring-1 ring-[#2563EB]/25"
                    : "border-[#D8E2EE] hover:border-[#2563EB] hover:shadow-xs"
                }`}
              >
                <button
                  type="button"
                  data-testid={`compare-ind-${item.code}`}
                  onClick={() => handleToggleCompare(item.code)}
                  aria-pressed={isSelected}
                  aria-label={`Bandingkan ${item.name}`}
                  className="shrink-0 rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#2563EB]"
                >
                  {isSelected ? (
                    <CheckSquare className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                  )}
                </button>

                <Link
                  href={`/industries/${item.code}`}
                  className="flex min-w-0 flex-1 items-center gap-3 focus:outline-none"
                >
                  <div
                    className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#CBD5E1]"
                    style={{
                      background: `linear-gradient(135deg, ${theme.from}, ${theme.to})`,
                    }}
                  >
                    {showPhoto && resolvedCover ? (
                      <img
                        src={resolvedCover}
                        alt={item.coverAltText || `Thumbnail ${item.name}`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.code]: true }))
                        }
                        className="h-full w-full object-cover"
                        style={{
                          objectPosition: focalPointToObjectPosition(
                            item.coverFocalPoint ?? "center"
                          ),
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-[10px] font-bold text-white/90">
                        {item.code.slice(-4)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-semibold text-[#0B1221] group-hover:text-[#2563EB] sm:text-[13px]">
                        {item.name}
                      </span>
                      <div className="hidden shrink-0 sm:block">
                        <ArchetypeBadge archetype={item.accountingArchetype} />
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-[#E6ECF5]">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${shareWidth}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] text-[#64748B] tabular-nums sm:hidden">
                        {formatTileInteger(item.issuerCount)} ({formatTilePct(sharePct)})
                      </span>
                    </div>
                  </div>

                  <div className="hidden shrink-0 text-right tabular-nums sm:block sm:min-w-[92px]">
                    <div className="text-[13px] font-bold text-[#0B1221]">
                      {formatTileInteger(item.issuerCount)}{" "}
                      <span className="text-[10.5px] font-normal text-[#64748B]">emiten</span>
                    </div>
                    <div className="text-[10.5px] font-semibold text-[#2563EB]">
                      {formatTilePct(sharePct)} share
                    </div>
                  </div>

                  <div className="hidden shrink-0 text-right text-[11px] text-[#64748B] tabular-nums md:block md:min-w-[96px]">
                    <div className="font-semibold text-[#0B1221]">
                      {item.issuersWithFinancials}/{item.issuerCount} LK
                    </div>
                    <div>{formatTilePct(item.financialCoveragePct, 0)} cover</div>
                  </div>

                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-[#64748B] transition-colors group-hover:text-[#2563EB]"
                    aria-hidden="true"
                  />
                </Link>

                <button
                  type="button"
                  data-testid={`view-issuers-ind-${item.code}`}
                  onClick={() => onViewIssuersForTaxonomy(item)}
                  className="hidden shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[10.5px] font-medium text-[#0B1221] hover:border-[#2563EB] hover:bg-[#EEF4FB] sm:inline-flex"
                >
                  <Filter className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
                  <span>Emiten</span>
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={uploadingCode === item.code}
                    onClick={() => handleTriggerUpload(item)}
                    aria-label={`Unggah foto cover 16:9 untuk ${item.name}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[10.5px] font-medium text-[#475569] hover:border-[#2563EB] hover:bg-[#EEF4FB] hover:text-[#0B1221]"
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
    </div>
  );
}

function IndustryComparisonPanel({
  items,
  isFinancialSector,
  onClose,
}: {
  items: WorkstationIndustryItem[];
  isFinancialSector: boolean;
  onClose: () => void;
}) {
  const distinctArchetypes = new Set(items.map((i) => i.accountingArchetype));
  const distinctPeriods = new Set(
    items.map((i) => i.fundamentalPeriodLabel).filter(Boolean)
  );

  // Collect union of ratio codes shown across selected items
  const ratioSpecs = items[0]?.ratios ?? [];

  return (
    <section
      data-testid="industry-comparison-panel"
      aria-label="Perbandingan Industri Berdampingan"
      className="overflow-hidden rounded-xl border border-[#2563EB]/40 bg-white shadow-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1221] px-4 py-3 text-white">
        <div>
          <h3 className="text-[14px] font-semibold">
            Perbandingan {items.length} Industri Berdampingan
          </h3>
          <p className="text-[11px] text-slate-300">
            Struktur bisnis, cakupan emiten &amp; LK, median rasio valid, driver, katalis, dan risiko.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel perbandingan industri"
          className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Peringatan kesebandingan bila archetype atau periode berbeda */}
      {(distinctArchetypes.size > 1 || distinctPeriods.size > 1 || isFinancialSector) && (
        <div className="flex items-start gap-2 border-b border-[#E6ECF5] bg-[#FFFBEB] px-4 py-2.5 text-[11.5px] text-[#92400E]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            {isFinancialSector && (
              <p>
                <strong>Catatan Sektor Financials:</strong> DER dan EV/EBITDA ditandai{" "}
                <em>Disupresi</em> karena tidak relevan untuk lembaga keuangan/perbankan.
              </p>
            )}
            {distinctArchetypes.size > 1 && (
              <p>
                <strong>Arketipe Akuntansi Berbeda:</strong> Berhati-hatilah saat membandingkan
                margin dan leverage antar industri dengan struktur bisnis berbeda.
              </p>
            )}
            {distinctPeriods.size > 1 && (
              <p>
                <strong>Periode Laporan Berbeda:</strong> Data rasio berasal dari periode terbaru
                yang tersedia pada masing-masing industri ({Array.from(distinctPeriods).join(", ")}).
              </p>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold text-[#0B1221]">
              <th className="w-[180px] px-4 py-2.5 text-[#64748B] uppercase">Dimensi</th>
              {items.map((item) => (
                <th key={item.code} className="px-4 py-2.5">
                  <div className="font-mono text-[10px] text-[#2563EB]">{item.code}</div>
                  <Link href={`/industries/${item.code}`} className="hover:underline">
                    {item.name}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF5]">
            <tr>
              <td className="px-4 py-2.5 font-medium text-[#64748B]">Struktur Bisnis</td>
              {items.map((item) => (
                <td key={item.code} className="px-4 py-2.5 align-top text-[11.5px] text-[#0B1221]">
                  <div className="mb-1">
                    <ArchetypeBadge archetype={item.accountingArchetype} />
                  </div>
                  <p className="line-clamp-3 text-[#475569]">
                    {item.principalActivities ?? "Belum tersedia profil lokal."}
                  </p>
                </td>
              ))}
            </tr>
            <tr className="bg-[#FAFBFD]">
              <td className="px-4 py-2.5 font-medium text-[#64748B]">Emiten Unik &amp; Coverage LK</td>
              {items.map((item) => (
                <td key={item.code} className="px-4 py-2.5 tabular-nums">
                  <div className="font-semibold text-[#0B1221]">
                    {formatTileInteger(item.issuerCount)} emiten
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    LK: {item.issuersWithFinancials}/{item.issuerCount} (
                    {formatTilePct(item.financialCoveragePct, 0)})
                  </div>
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-2.5 font-medium text-[#64748B]">Periode Acuan Rasio</td>
              {items.map((item) => (
                <td key={item.code} className="px-4 py-2.5 text-[11.5px] text-[#475569]">
                  {item.fundamentalPeriodLabel ?? "Belum ada LK"}
                </td>
              ))}
            </tr>
            {ratioSpecs.slice(0, 8).map((spec) => (
              <tr key={spec.metricCode}>
                <td className="px-4 py-2 font-medium text-[#64748B]">{spec.label}</td>
                {items.map((item) => {
                  const r = item.ratios.find((x) => x.metricCode === spec.metricCode);
                  if (!r) {
                    return (
                      <td key={item.code} className="px-4 py-2 text-[#94A3B8]">
                        N/A
                      </td>
                    );
                  }
                  if (r.suppressed) {
                    return (
                      <td key={item.code} className="px-4 py-2">
                        <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E]">
                          Tidak Sebanding / Disupresi
                        </span>
                      </td>
                    );
                  }
                  return (
                    <td key={item.code} className="px-4 py-2 tabular-nums">
                      <span className="font-semibold text-[#0B1221]">
                        {formatRatioMetricValue(r.median, r.format)}
                      </span>
                      <span className="ml-1.5 text-[10.5px] text-[#64748B]">
                        (n={r.validCount}/{r.totalIssuers})
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="bg-[#FAFBFD]">
              <td className="px-4 py-2.5 font-medium text-[#64748B]">Driver Utama</td>
              {items.map((item) => (
                <td key={item.code} className="px-4 py-2.5 align-top text-[11px] text-[#475569]">
                  {item.driverNames.length > 0 ? (
                    <ul className="list-disc space-y-0.5 pl-4">
                      {item.driverNames.slice(0, 3).map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  ) : (
                    <span>Belum dipetakan</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-2.5 font-medium text-[#64748B]">Katalis &amp; Risiko</td>
              {items.map((item) => (
                <td key={item.code} className="px-4 py-2.5 align-top text-[11px] text-[#475569]">
                  {item.catalysts.length === 0 && item.risks.length === 0 ? (
                    <span className="text-[#94A3B8]">
                      Lihat katalis &amp; risiko tingkat sektor di tab Ringkasan
                    </span>
                  ) : (
                    <div className="space-y-1">
                      {item.catalysts.slice(0, 2).map((c) => (
                        <div key={c} className="text-[#059669]">
                          + {c}
                        </div>
                      ))}
                      {item.risks.slice(0, 2).map((rk) => (
                        <div key={rk} className="text-[#B91C1C]">
                          − {rk}
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
