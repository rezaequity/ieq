"use client";

import { useState } from "react";
import { ExternalLink, Globe, MapPin } from "lucide-react";
import { projectIndonesiaCoord, unprojectIndonesiaSvg } from "@/lib/company-research";

export interface MapAssetItem {
  id: string;
  assetCode: string;
  assetName: string;
  assetType: string;
  commodityOrFocus: string | null;
  status: string;
  province: string | null;
  regencyCity: string | null;
  latitude: number | null;
  longitude: number | null;
  coordinatePrecision: string;
  capacityValue: number | null;
  capacityUnit: string | null;
  ownershipPct: number | null;
  sourceName: string | null;
  asOfDate: string | null;
}

interface IndonesiaAssetMapProps {
  assets: MapAssetItem[];
  selectedAssetId?: string | null;
  onSelectAsset?: (id: string) => void;
  pickMode?: boolean;
  pickedLat?: number | null;
  pickedLng?: number | null;
  pickedPrecision?: string;
  onPickCoordinate?: (lat: number, lng: number) => void;
  compact?: boolean;
}

export function IndonesiaAssetMap({
  assets,
  selectedAssetId,
  onSelectAsset,
  pickMode = false,
  pickedLat = null,
  pickedLng = null,
  pickedPrecision = "approximate",
  onPickCoordinate,
  compact = false,
}: IndonesiaAssetMapProps) {
  const [mapMode, setMapMode] = useState<"vector" | "osm">("vector");

  const plottedAssets = assets.filter(
    (a) =>
      a.coordinatePrecision !== "administrative_only" &&
      a.latitude !== null &&
      a.longitude !== null
  );
  const adminOnlyAssets = assets.filter(
    (a) =>
      a.coordinatePrecision === "administrative_only" ||
      a.latitude === null ||
      a.longitude === null
  );

  const selected =
    assets.find((a) => a.id === selectedAssetId) ?? plottedAssets[0] ?? null;

  const osmLat = pickMode ? pickedLat : selected?.latitude ?? null;
  const osmLng = pickMode ? pickedLng : selected?.longitude ?? null;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pickMode || !onPickCoordinate) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 800;
    const y = ((e.clientY - rect.top) / rect.height) * 320;
    const { lat, lng } = unprojectIndonesiaSvg(x, y);
    onPickCoordinate(lat, lng);
  };

  return (
    <div className="rounded-md border border-[#E2E8F0] bg-white overflow-hidden">
      {/* Map Header & Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-[#475569]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#172B4D]">
            <MapPin className="h-3.5 w-3.5 text-[#3973B9]" />
            {pickMode ? "Klik Peta untuk Pilih Koordinat Indonesia" : "Peta Sebaran Aset Indonesia"}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#23856D]" />
            Terverifikasi
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#D69B32] bg-[#D69B32]/30" />
            Perkiraan
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#94A3B8] bg-[#E2E8F0]" />
            Administratif ({adminOnlyAssets.length})
          </span>
        </div>

        {!pickMode && (
          <div className="inline-flex rounded border border-[#CBD5E1] bg-white p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setMapMode("vector")}
              className={`rounded px-2 py-0.5 transition-colors ${
                mapMode === "vector" ? "bg-[#172B4D] text-white" : "text-[#64748B] hover:text-[#172B4D]"
              }`}
            >
              Vektor IDN
            </button>
            <button
              type="button"
              onClick={() => setMapMode("osm")}
              className={`rounded px-2 py-0.5 transition-colors ${
                mapMode === "osm" ? "bg-[#172B4D] text-white" : "text-[#64748B] hover:text-[#172B4D]"
              }`}
            >
              OpenStreetMap
            </button>
          </div>
        )}
      </div>

      {/* Vector Map View */}
      {mapMode === "vector" || pickMode ? (
        <div className="relative bg-[#EFF4FA]">
          <svg
            viewBox="0 0 800 320"
            className={`w-full ${compact ? "h-[200px]" : "h-[240px] sm:h-[280px]"} select-none ${
              pickMode ? "cursor-crosshair" : ""
            }`}
            onClick={handleSvgClick}
            role="img"
            aria-label="Peta sebaran aset perusahaan di Indonesia"
          >
            {/* Subtle ocean grid */}
            {[80, 160, 240].map((y) => (
              <line key={`h-${y}`} x1="0" y1={y} x2="800" y2={y} stroke="#CBD5E1" strokeWidth="0.6" strokeDasharray="3 4" />
            ))}
            {[160, 320, 480, 640].map((x) => (
              <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="320" stroke="#CBD5E1" strokeWidth="0.6" strokeDasharray="3 4" />
            ))}
            {/* Equator line (lat = 0 -> y = 120.5) */}
            <line x1="0" y1="120.5" x2="800" y2="120.5" stroke="#94A3B8" strokeWidth="0.8" strokeDasharray="6 4" />
            <text x="10" y="116" fontSize="9" fill="#64748B" fontFamily="monospace">0° Equator</text>

            {/* Stylized Indonesian Archipelago Silhouettes (accurate lat/lng bounding projection) */}
            <g fill="#D8E3EE" stroke="#94A3B8" strokeWidth="1.1" strokeLinejoin="round">
              {/* Sumatra */}
              <path d="M 30 35 L 55 52 L 96 94 L 138 128 L 166 158 L 188 192 L 197 210 L 178 214 L 154 190 L 122 154 L 84 114 L 46 72 L 24 44 Z" />
              {/* Bangka Belitung */}
              <ellipse cx="204" cy="166" rx="10" ry="6" />
              {/* Java */}
              <path d="M 196 222 L 236 225 L 284 232 L 336 240 L 368 245 L 364 256 L 312 252 L 254 244 L 202 234 Z" />
              {/* Bali & Nusa Tenggara */}
              <path d="M 374 249 L 392 251 L 390 259 L 372 256 Z" />
              <path d="M 398 252 L 424 254 L 422 262 L 397 260 Z" />
              <path d="M 432 255 L 486 257 L 484 265 L 430 263 Z" />
              <path d="M 494 260 L 538 256 L 534 269 L 492 271 Z" />
              {/* Kalimantan */}
              <path d="M 256 116 L 298 92 L 348 72 L 386 78 L 398 112 L 390 148 L 366 178 L 318 176 L 274 166 L 254 142 Z" />
              {/* Sulawesi */}
              <path d="M 426 116 L 466 108 L 512 104 L 516 114 L 474 122 L 456 146 L 482 154 L 474 164 L 452 158 L 462 192 L 448 198 L 436 164 L 426 194 L 414 190 L 420 144 Z" />
              {/* Maluku / Halmahera / Seram */}
              <path d="M 552 94 L 566 96 L 562 128 L 548 126 Z" />
              <path d="M 564 164 L 604 162 L 602 174 L 564 174 Z" />
              {/* Papua */}
              <path d="M 616 130 L 656 128 L 690 146 L 764 156 L 774 202 L 758 228 L 716 206 L 670 184 L 634 168 L 614 146 Z" />
            </g>

            {/* Island Labels */}
            <g fontSize="9" fill="#64748B" fontWeight="600" opacity="0.75">
              <text x="86" y="156">SUMATRA</text>
              <text x="262" y="268">JAWA</text>
              <text x="304" y="138">KALIMANTAN</text>
              <text x="412" y="210">SULAWESI</text>
              <text x="688" y="182">PAPUA</text>
            </g>

            {/* Plotted Asset Pins */}
            {plottedAssets.map((asset) => {
              const { x, y } = projectIndonesiaCoord(asset.latitude!, asset.longitude!);
              const isSelected = selected?.id === asset.id;
              const isVerified = asset.coordinatePrecision === "verified";
              return (
                <g
                  key={asset.id}
                  transform={`translate(${x}, ${y})`}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAsset?.(asset.id);
                  }}
                >
                  {!isVerified && (
                    <circle
                      r={isSelected ? 15 : 11}
                      fill="#D69B32"
                      fillOpacity="0.18"
                      stroke="#D69B32"
                      strokeWidth="1.4"
                      strokeDasharray="3 2"
                    />
                  )}
                  {isSelected && (
                    <circle
                      r={isVerified ? 12 : 18}
                      fill="none"
                      stroke="#172B4D"
                      strokeWidth="1.8"
                      opacity="0.7"
                    />
                  )}
                  <circle
                    r={isSelected ? 6.5 : 5}
                    fill={isVerified ? "#23856D" : "#D69B32"}
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                  />
                  <title>
                    {`${asset.assetName} (${asset.assetType}) · ${
                      isVerified ? "Terverifikasi" : "Perkiraan"
                    } · ${asset.latitude?.toFixed(4)}, ${asset.longitude?.toFixed(4)}`}
                  </title>
                </g>
              );
            })}

            {/* Picked Coordinate Marker (in Kelola Data pickMode) */}
            {pickMode && pickedLat !== null && pickedLng !== null && (
              (() => {
                const { x, y } = projectIndonesiaCoord(pickedLat, pickedLng);
                const isVer = pickedPrecision === "verified";
                return (
                  <g transform={`translate(${x}, ${y})`}>
                    <circle r="14" fill={isVer ? "#23856D" : "#D69B32"} fillOpacity="0.22" stroke={isVer ? "#23856D" : "#D69B32"} strokeWidth="1.5" strokeDasharray={isVer ? undefined : "3 2"} />
                    <circle r="5.5" fill="#172B4D" stroke="#FFFFFF" strokeWidth="2" />
                  </g>
                );
              })()
            )}
          </svg>

          {!pickMode && plottedAssets.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3.5 py-2 text-center text-[11px] text-[#475569] shadow-xs">
                Belum ada aset berkoordinat GPS terverifikasi/perkiraan untuk emiten ini.
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Optional OpenStreetMap View for Selected Coordinate */
        <div className="relative bg-[#F8FAFC]">
          {osmLat !== null && osmLng !== null ? (
            <>
              <iframe
                title="OpenStreetMap Asset View"
                className={`w-full ${compact ? "h-[200px]" : "h-[240px] sm:h-[280px]"} border-0`}
                loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${(osmLng - 0.6).toFixed(4)}%2C${(osmLat - 0.4).toFixed(4)}%2C${(osmLng + 0.6).toFixed(4)}%2C${(osmLat + 0.4).toFixed(4)}&layer=mapnik&marker=${osmLat.toFixed(5)}%2C${osmLng.toFixed(5)}`}
              />
              <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] text-[#475569]">
                <span>
                  Menampilkan: <strong className="text-[#172B4D]">{selected?.assetName}</strong> ({osmLat.toFixed(4)}, {osmLng.toFixed(4)})
                </span>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${osmLat}&mlon=${osmLng}#map=11/${osmLat}/${osmLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#3973B9] hover:underline"
                >
                  Buka OSM <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </>
          ) : (
            <div className="flex h-[240px] flex-col items-center justify-center gap-2 p-4 text-center text-[12px] text-[#64748B]">
              <Globe className="h-6 w-6 text-[#94A3B8]" />
              <p>Pilih aset yang memiliki koordinat GPS terverifikasi atau perkiraan untuk melihat tampilan OpenStreetMap.</p>
            </div>
          )}
        </div>
      )}

      {/* Selected Asset Footer Summary */}
      {!pickMode && selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-white px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#172B4D]">{selected.assetName}</span>
            <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[#475569]">{selected.assetType}</span>
            {selected.province && <span className="text-[#64748B]">{selected.regencyCity ? `${selected.regencyCity}, ` : ""}{selected.province}</span>}
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px] text-[#64748B]">
            {selected.latitude !== null && selected.longitude !== null ? (
              <span>{selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)}</span>
            ) : (
              <span>Lokasi administratif saja</span>
            )}
            {selected.sourceName && <span>· Sumber: {selected.sourceName}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
