"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  focalPointToObjectPosition,
  getSectorPlaceholderPalette,
  MAX_SECTOR_COVER_BYTES,
  type SectorCoverMeta,
  type SectorFocalPoint,
} from "@/lib/sector-cover";
import {
  autoCompressSectorCover,
  COVER_MAX_RAW_INPUT_BYTES,
  formatFileSizeShort,
  type CoverCompressionResult,
} from "@/lib/sector-cover-compressor";
import { formatTileInteger, formatTilePct, type SectorTileMetricItem } from "@/lib/sector-tiles";

interface SectorCoverAdminModalProps {
  sector: SectorTileMetricItem;
  currentCover: SectorCoverMeta | null;
  onClose: () => void;
  onSaved: (meta: SectorCoverMeta) => void;
  onDeleted: (sectorCode: string) => void;
}

const FOCAL_OPTIONS: { id: SectorFocalPoint; label: string }[] = [
  { id: "top", label: "Atas" },
  { id: "center", label: "Tengah" },
  { id: "bottom", label: "Bawah" },
  { id: "left", label: "Kiri" },
  { id: "right", label: "Kanan" },
];

export function SectorCoverAdminModal({
  sector,
  currentCover,
  onClose,
  onSaved,
  onDeleted,
}: SectorCoverAdminModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [compressionInfo, setCompressionInfo] = useState<CoverCompressionResult | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentCover?.coverUrl ?? null);
  const [focalPoint, setFocalPoint] = useState<SectorFocalPoint>(
    currentCover?.focalPoint ?? "center"
  );
  const [altText, setAltText] = useState<string>(
    currentCover?.altText ?? `Cover foto sektor ${sector.name}`
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFilePicked = async (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMsg("Format file harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > COVER_MAX_RAW_INPUT_BYTES) {
      setErrorMsg("Ukuran file mentah terlalu besar (maksimal 20 MB sebelum kompresi).");
      return;
    }

    setCompressing(true);
    try {
      const result = await autoCompressSectorCover(file);
      if (result.file.size > MAX_SECTOR_COVER_BYTES) {
        setErrorMsg("Setelah kompresi ukuran file masih melebihi batas 5 MB.");
        return;
      }
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
      setSelectedFile(result.file);
      setCompressionInfo(result);
      setPreviewUrl(URL.createObjectURL(result.file));
    } catch {
      setErrorMsg("Gagal memproses & mengompresi gambar. Pastikan file gambar valid.");
    } finally {
      setCompressing(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!selectedFile && !currentCover) {
      setErrorMsg("Pilih file foto terlebih dahulu (JPG, PNG, atau WebP).");
      return;
    }
    setBusy(true);
    try {
      let res: Response;
      if (selectedFile) {
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("altText", altText.trim());
        form.append("focalPoint", focalPoint);
        res = await fetch(`/api/v1/admin/sectors/${encodeURIComponent(sector.code)}/cover`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/v1/admin/sectors/${encodeURIComponent(sector.code)}/cover`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ altText: altText.trim(), focalPoint }),
        });
      }

      const payload = (await res.json().catch(() => ({}))) as {
        data?: SectorCoverMeta;
        error?: { message?: string };
      };
      if (!res.ok || !payload.data) {
        setErrorMsg(payload.error?.message || "Gagal menyimpan cover foto sektor.");
        return;
      }
      onSaved(payload.data);
      onClose();
    } catch {
      setErrorMsg("Terjadi gangguan jaringan saat menyimpan cover foto.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!currentCover) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/admin/sectors/${encodeURIComponent(sector.code)}/cover`, {
        method: "DELETE",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(payload.error?.message || "Gagal menghapus cover foto sektor.");
        return;
      }
      onDeleted(sector.code);
      onClose();
    } catch {
      setErrorMsg("Terjadi gangguan jaringan saat menghapus cover foto.");
    } finally {
      setBusy(false);
    }
  };

  const palette = getSectorPlaceholderPalette(sector.code);
  const shareWidth =
    sector.issuerSharePct !== null ? Math.min(100, Math.max(3, sector.issuerSharePct)) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sector-cover-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#0B1221] px-4 py-3 text-white">
          <div>
            <h2 id="sector-cover-modal-title" className="text-[14px] font-semibold">
              Kelola Cover Foto Sektor
            </h2>
            <p className="text-[11px] text-slate-300">
              {sector.code} · {sector.name} (Khusus Admin)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup modal"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[80vh] space-y-4 overflow-y-auto p-4 text-[12px]">
          {/* Live Card Preview */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Live Preview Card (object-fit: cover · fokus: {focalPoint})
            </p>
            <div className="mx-auto max-w-[240px] overflow-hidden rounded-[11px] border border-[#CBD5E1] bg-white shadow-xs">
              <div
                className="relative h-[92px] w-full overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
                }}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={altText || sector.name}
                    className="h-full w-full object-cover"
                    style={{ objectPosition: focalPointToObjectPosition(focalPoint) }}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[11px] text-white/75">
                    Belum ada foto (Placeholder aktif)
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-900/15 via-transparent to-slate-900/50" />
                <span className="absolute top-2 left-2 rounded bg-slate-900/75 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white">
                  {sector.code}
                </span>
              </div>
              <div className="p-3">
                <div className="text-[13px] font-semibold text-[#0B1221]">{sector.name}</div>
                <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
                  <span className="text-[14px] font-bold text-[#0B1221]">
                    {formatTileInteger(sector.issuerCount)}{" "}
                    <span className="text-[11px] font-normal text-[#64748B]">emiten</span>
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#2563EB]">
                    {formatTilePct(sector.issuerSharePct)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                  <div
                    className="h-full rounded-full bg-[#2563EB]"
                    style={{ width: `${shareWidth}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dropzone / File input */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePicked(e.dataTransfer.files?.[0] ?? null);
              }}
              className="flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#93C5FD] bg-[#F8FAFD] px-4 py-4 text-center transition-colors hover:border-[#2563EB] hover:bg-[#EEF4FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {compressing ? (
                <>
                  <Sparkles className="h-5 w-5 animate-pulse text-[#2563EB]" />
                  <span className="mt-1 font-semibold text-[#0B1221]">
                    Mengompresi &amp; mengoptimalkan foto...
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    Resize otomatis maks 960×540 px · WebP
                  </span>
                </>
              ) : selectedFile ? (
                <>
                  <Upload className="h-5 w-5 text-[#2563EB]" />
                  <span className="mt-1 font-semibold text-[#0B1221]">{selectedFile.name}</span>
                  <span className="text-[11px] text-[#64748B]">
                    {formatFileSizeShort(selectedFile.size)} · Klik untuk ganti file
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-5 w-5 text-[#2563EB]" />
                  <span className="mt-1 font-semibold text-[#0B1221]">
                    {currentCover ? "Ganti Cover Foto Sektor" : "Unggah Cover Foto Sektor"}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    JPG, PNG, WebP · Auto-compress ke WebP (maks 960×540 px, hasil ≤ 5 MB)
                  </span>
                </>
              )}
            </button>

            {compressionInfo && (
              <div
                data-testid="cover-compression-badge"
                className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-[11px] text-[#166534] tabular-nums"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {compressionInfo.wasCompressed
                    ? `Auto-Compressed (${compressionInfo.mimeType === "image/webp" ? "WebP" : "JPEG"}): ${formatFileSizeShort(
                        compressionInfo.originalBytes
                      )} → ${formatFileSizeShort(compressionInfo.compressedBytes)} (-${
                        compressionInfo.savedPct
                      }%)`
                    : `Sudah optimal: ${formatFileSizeShort(compressionInfo.compressedBytes)}`}
                </span>
                <span className="text-[10.5px] text-[#15803D]">
                  {compressionInfo.width}×{compressionInfo.height} px
                </span>
              </div>
            )}
          </div>

          {/* Focal Point */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Posisi Fokus Foto (object-position)
            </span>
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Posisi fokus foto">
              {FOCAL_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFocalPoint(opt.id)}
                  aria-pressed={focalPoint === opt.id}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    focalPoint === opt.id
                      ? "border-[#2563EB] bg-[#EEF4FB] text-[#0B1221]"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alt Text */}
          <div>
            <label
              htmlFor="sector-cover-alt-input"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#64748B]"
            >
              Alt Text (Aksesibilitas)
            </label>
            <input
              id="sector-cover-alt-input"
              type="text"
              maxLength={240}
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder={`Deskripsi singkat foto sektor ${sector.name}`}
              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11.5px] font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3">
          {currentCover ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#FECACA] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Foto</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#475569] hover:bg-[#F6F8FC] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={busy || compressing || (!selectedFile && !currentCover)}
              className="rounded-md bg-[#0B1221] px-3.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {busy ? "Menyimpan..." : compressing ? "Mengompresi..." : "Simpan Cover Foto"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
