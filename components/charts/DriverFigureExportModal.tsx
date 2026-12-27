"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, FileImage, Sparkles, X } from "lucide-react";
import {
  buildDefaultFigureCaption,
  buildDriverFigureSvg,
  renderSvgToPngBlob,
  resolveFigureDateSpan,
  type DriverFigureExportInput,
  type FigureExportBackground,
  type FigureExportMode,
  type FigureExportResolution,
} from "@/lib/driver-figure-export";

interface DriverFigureExportModalProps {
  open: boolean;
  initialMode: FigureExportMode;
  onClose: () => void;
  figureBase: Omit<
    DriverFigureExportInput,
    "mode" | "resolution" | "background" | "caption"
  >;
}

export function DriverFigureExportModal({
  open,
  initialMode,
  onClose,
  figureBase,
}: DriverFigureExportModalProps) {
  const [mode, setMode] = useState<FigureExportMode>(initialMode);
  const [resolution, setResolution] = useState<FigureExportResolution>("high");
  const [background, setBackground] = useState<FigureExportBackground>("white");
  const [downloading, setDownloading] = useState(false);
  const [downloadedOk, setDownloadedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const span = useMemo(() => resolveFigureDateSpan(figureBase), [figureBase]);

  const defaultCaption = useMemo(
    () =>
      buildDefaultFigureCaption({
        driverName: figureBase.driverName,
        driverCode: figureBase.driverCode,
        unit: figureBase.unit,
        frequency: figureBase.frequency,
        startDate: span.startDate,
        endDate: span.endDate,
        sourceLabel: figureBase.sourceLabel,
        compareMode: figureBase.compareMode,
        compareName:
          figureBase.compareMode === "multiline"
            ? figureBase.multiLine?.compareName
            : figureBase.compareMode === "scatter"
              ? figureBase.scatter?.compareName
              : null,
        normalized: figureBase.multiLine?.normalized,
      }),
    [figureBase, span.startDate, span.endDate]
  );

  const [caption, setCaption] = useState(defaultCaption);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setCaption(defaultCaption);
      setDownloadedOk(false);
      setErrorMsg(null);
    }
  }, [open, initialMode, defaultCaption]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const rendered = useMemo(
    () =>
      buildDriverFigureSvg({
        ...figureBase,
        mode,
        resolution,
        background,
        caption: mode === "annotated" ? caption : undefined,
      }),
    [figureBase, mode, resolution, background, caption]
  );

  if (!open || typeof document === "undefined") return null;

  async function handleDownload() {
    if (!rendered) return;
    setDownloading(true);
    setErrorMsg(null);
    try {
      const blob = await renderSvgToPngBlob(
        rendered.svg,
        rendered.dimensions.outputWidth,
        rendered.dimensions.outputHeight
      );
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = rendered.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      setDownloadedOk(true);
      window.setTimeout(() => setDownloadedOk(false), 2600);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengekspor figure ke PNG."
      );
    } finally {
      setDownloading(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preview & Export Figure Grafik Driver"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B1221]/55 p-3 backdrop-blur-[2px] sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] bg-[#FAFAFB] px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileImage className="h-4 w-4 shrink-0 text-[#2563EB]" />
              <h2 className="font-display text-[15px] font-extrabold text-[#0B1221] sm:text-[16px]">
                Preview &amp; Export Figure (PNG)
              </h2>
              <span className="ieq-mono-pill text-[#2563EB]">
                {figureBase.driverCode}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              Rendering vektor bersih sesuai tipe grafik, rentang waktu, dan seri pembanding yang sedang aktif.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog ekspor figure"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0B1221]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Mode, Resolution & Background Controls */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* Mode Pilihan A vs B */}
            <div className="space-y-1.5">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                1. Jenis Figure
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode("annotated")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    mode === "annotated"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold">A. Dengan Keterangan</div>
                  <div className="mt-0.5 text-[10px] opacity-80">Judul, metadata &amp; caption</div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("plain")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    mode === "plain"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold">B. Figure Polos</div>
                  <div className="mt-0.5 text-[10px] opacity-80">Grafik, sumbu &amp; legend saja</div>
                </button>
              </div>
            </div>

            {/* Resolusi */}
            <div className="space-y-1.5">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                2. Resolusi PNG
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setResolution("standard")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    resolution === "standard"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold">Standard</div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">1200 px (1×)</div>
                </button>
                <button
                  type="button"
                  onClick={() => setResolution("high")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    resolution === "high"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="inline-flex items-center gap-1 font-semibold">
                    <Sparkles className="h-3 w-3" /> High Res
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">2400 px (2×)</div>
                </button>
              </div>
            </div>

            {/* Background */}
            <div className="space-y-1.5">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                3. Latar Belakang
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBackground("white")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    background === "white"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold">Putih</div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">#FFFFFF solid</div>
                </button>
                <button
                  type="button"
                  onClick={() => setBackground("transparent")}
                  className={`ieq-press rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-colors ${
                    background === "transparent"
                      ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="font-semibold">Transparan</div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-80">Alpha PNG</div>
                </button>
              </div>
            </div>
          </div>

          {/* Editable Caption (only shown in Annotated Mode) */}
          {mode === "annotated" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="driver-figure-caption-input"
                  className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]"
                >
                  Caption Figure (dapat diedit sebelum diunduh)
                </label>
                <button
                  type="button"
                  onClick={() => setCaption(defaultCaption)}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline"
                >
                  Reset default
                </button>
              </div>
              <textarea
                id="driver-figure-caption-input"
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tambahkan keterangan atau catatan analitis figure..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          )}

          {/* Live Vector Preview Box */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
              <span className="font-semibold uppercase tracking-wide">
                Preview Hasil Ekspor
              </span>
              {rendered && (
                <span className="font-mono tabular-nums">
                  {rendered.dimensions.outputWidth} × {rendered.dimensions.outputHeight} px ·{" "}
                  {rendered.pointCount} titik aktual
                </span>
              )}
            </div>

            {rendered ? (
              <div
                className="overflow-hidden rounded-xl border border-[#CBD5E1] p-2 sm:p-3"
                style={
                  background === "transparent"
                    ? {
                        backgroundImage:
                          "linear-gradient(45deg, #F1F5F9 25%, transparent 25%), linear-gradient(-45deg, #F1F5F9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F1F5F9 75%), linear-gradient(-45deg, transparent 75%, #F1F5F9 75%)",
                        backgroundSize: "16px 16px",
                        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                        backgroundColor: "#FFFFFF",
                      }
                    : { backgroundColor: "#F8FAFD" }
                }
              >
                <div
                  className="mx-auto w-full [&>svg]:block [&>svg]:h-auto [&>svg]:w-full [&>svg]:rounded-lg [&>svg]:shadow-xs"
                  dangerouslySetInnerHTML={{ __html: rendered.svg }}
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-8 text-center text-[12.5px] text-[#64748B]">
                Data observasi aktual belum tersedia untuk diekspor.
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#B91C1C]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer with Auto Filename + Download CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#FAFAFB] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              Nama File Otomatis
            </div>
            <div className="truncate font-mono text-[11.5px] font-semibold text-[#0B1221]">
              {rendered?.filename ?? "—"}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="ieq-press rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#475569] hover:bg-[#F8FAFD]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!rendered || downloading}
              onClick={handleDownload}
              className="ieq-press inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {downloadedOk ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Tersimpan!</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>{downloading ? "Menyiapkan PNG..." : "Unduh PNG"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
