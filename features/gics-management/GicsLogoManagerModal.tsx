"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Sparkles, Trash2, UploadCloud, X } from "lucide-react";
import {
  compressLogoFileInBrowser,
  DEFAULT_MAX_LOGO_DIM,
  formatByteSize,
  inferTickerFromFilename,
  type BrowserLogoCompressionResult,
} from "@/lib/logo-optimizer";
import type { GicsCompanyRecord } from "@/services/gics-management-service";

interface GicsLogoManagerModalProps {
  targetCompany: GicsCompanyRecord | null;
  onClose: () => void;
  onCompleted: (message: string) => void;
}

interface QueuedLogoItem {
  id: string;
  ticker: string;
  originalName: string;
  compressed: BrowserLogoCompressionResult | null;
  status: "processing" | "ready" | "uploading" | "uploaded" | "error";
  errorMessage?: string;
}

export function GicsLogoManagerModal({
  targetCompany,
  onClose,
  onCompleted,
}: GicsLogoManagerModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [maxDim, setMaxDim] = useState(DEFAULT_MAX_LOGO_DIM);
  const [items, setItems] = useState<QueuedLogoItem[]>([]);
  const [uploadingAll, setUploadingAll] = useState(false);
  const [removingExisting, setRemovingExisting] = useState(false);

  async function handleFilesSelected(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const batch: QueuedLogoItem[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      ticker: targetCompany?.primaryTicker ?? inferTickerFromFilename(file.name),
      originalName: file.name,
      compressed: null,
      status: "processing",
    }));

    setItems((prev) => (targetCompany ? batch.slice(0, 1) : [...prev, ...batch]));

    const toProcess = targetCompany ? files.slice(0, 1) : files;
    await Promise.all(
      toProcess.map(async (file, idx) => {
        const itemId = batch[idx].id;
        try {
          const result = await compressLogoFileInBrowser(file, maxDim);
          setItems((prev) =>
            prev.map((it) =>
              it.id === itemId ? { ...it, compressed: result, status: "ready" } : it
            )
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === itemId
                ? {
                    ...it,
                    status: "error",
                    errorMessage: err instanceof Error ? err.message : "Gagal memproses file.",
                  }
                : it
            )
          );
        }
      })
    );
  }

  function updateItemTicker(id: string, ticker: string) {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ticker: ticker.toUpperCase().trim() } : it))
    );
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  async function handleUploadAll() {
    const readyItems = items.filter((it) => it.status === "ready" && it.compressed && it.ticker);
    if (readyItems.length === 0) return;

    setUploadingAll(true);
    let successCount = 0;
    let failCount = 0;

    for (const item of readyItems) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: "uploading", errorMessage: undefined } : it))
      );

      try {
        const fd = new FormData();
        fd.append("ticker", item.ticker);
        fd.append("file", item.compressed!.blob, item.compressed!.filename);
        fd.append("originalBytes", String(item.compressed!.originalBytes));
        if (item.compressed!.width) fd.append("width", String(item.compressed!.width));
        if (item.compressed!.height) fd.append("height", String(item.compressed!.height));

        const res = await fetch("/api/v1/admin/gics/logos", {
          method: "POST",
          body: fd,
        });
        const json = (await res.json()) as { error?: { message?: string } };
        if (!res.ok) {
          failCount++;
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? { ...it, status: "error", errorMessage: json.error?.message || "Gagal upload ke R2." }
                : it
            )
          );
        } else {
          successCount++;
          setItems((prev) =>
            prev.map((it) => (it.id === item.id ? { ...it, status: "uploaded" } : it))
          );
        }
      } catch {
        failCount++;
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, status: "error", errorMessage: "Kesalahan jaringan saat mengunggah logo." }
              : it
          )
        );
      }
    }

    setUploadingAll(false);
    if (successCount > 0 && failCount === 0) {
      onCompleted(`${successCount} logo perusahaan berhasil dikompres & disimpan secara persisten di Cloudflare R2.`);
    }
  }

  async function handleRemoveExistingLogo() {
    if (!targetCompany) return;
    setRemovingExisting(true);
    try {
      const res = await fetch(
        `/api/v1/admin/gics/logos?ticker=${encodeURIComponent(targetCompany.primaryTicker)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onCompleted(`Logo untuk ${targetCompany.primaryTicker} berhasil dihapus dari penyimpanan.`);
      }
    } finally {
      setRemovingExisting(false);
    }
  }

  const readyCount = items.filter((it) => it.status === "ready" && it.ticker.length >= 2).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gics-logo-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <ImagePlus className="h-5 w-5 text-[#3973B9]" />
            <div>
              <h2 id="gics-logo-modal-title" className="text-[15px] font-semibold text-[#172B4D]">
                {targetCompany
                  ? `Kelola Logo Perusahaan — ${targetCompany.primaryTicker} (${targetCompany.officialName})`
                  : "Upload & Optimasi Logo Massal (PNG, JPG, JPEG, SVG, WebP)"}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Kompresi otomatis ke WebP (transparansi terjaga), resize proporsional, dan optimasi SVG aman sebelum disimpan ke R2.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#172B4D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Compression Dimension Option & Current Logo Info */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px]">
            <div className="flex items-center gap-2 text-[#294765]">
              <Sparkles className="h-4 w-4 text-[#3973B9]" />
              <span>
                Batas dimensi maksimum logo raster:
              </span>
              <select
                value={maxDim}
                onChange={(e) => setMaxDim(Number(e.target.value))}
                className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#172B4D]"
              >
                <option value={128}>128 × 128 px</option>
                <option value={256}>256 × 256 px (Rekomendasi)</option>
                <option value={512}>512 × 512 px</option>
              </select>
            </div>

            {targetCompany?.logoUrl && (
              <button
                type="button"
                disabled={removingExisting}
                onClick={handleRemoveExistingLogo}
                className="inline-flex items-center gap-1 rounded border border-[#C65353]/40 bg-white px-2.5 py-1 font-medium text-[#A83838] hover:bg-[#FFF5F5] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {removingExisting ? "Menghapus..." : "Hapus Logo Saat Ini"}
              </button>
            )}
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            onClick={() => inputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-7 text-center transition-colors ${
              dragging
                ? "border-[#3973B9] bg-[#EBF2FA]"
                : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#3973B9]"
            }`}
          >
            <UploadCloud className="h-7 w-7 text-[#3973B9]" />
            <div className="mt-2 text-[13px] font-semibold text-[#172B4D]">
              {targetCompany
                ? `Drag & drop logo baru untuk ${targetCompany.primaryTicker} di sini`
                : "Drag & drop satu atau banyak file logo perusahaan sekaligus"}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B]">
              Format: <strong>PNG, JPG, JPEG, SVG, WebP</strong> (maks 5 MB/file). Nama file seperti <code className="rounded bg-[#E2E8F0] px-1">BBCA.png</code> otomatis dipetakan ke ticker.
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/webp,image/svg+xml"
              multiple={!targetCompany}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesSelected(e.target.files);
                }
                e.target.value = "";
              }}
            />
          </div>

          {/* Preview & Compression Report List */}
          {items.length > 0 && (
            <div className="space-y-2">
              <div className="text-[12px] font-semibold text-[#172B4D]">
                Preview &amp; Hasil Kompresi Otomatis ({items.length} file)
              </div>
              <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 bg-white p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {/* Checkerboard transparency preview box */}
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#CBD5E1] p-1.5"
                        style={{
                          backgroundImage:
                            "linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)",
                          backgroundSize: "10px 10px",
                          backgroundPosition: "0 0, 0 5px, 5px -5px, -5px 0px",
                        }}
                      >
                        {item.compressed?.previewUrl ? (
                          <img
                            src={item.compressed.previewUrl}
                            alt={item.originalName}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-[#64748B]">...</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[12px] font-semibold text-[#172B4D]">
                            {item.originalName}
                          </span>
                          {item.compressed && (
                            <span className="rounded bg-[#EBF2FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#1D4ED8]">
                              {item.compressed.mimeType.replace("image/", "").replace("+xml", "")}
                            </span>
                          )}
                        </div>

                        {item.compressed && (
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-[#475569]">
                            <span>
                              Ukuran: <span className="line-through text-[#94A3B8]">{formatByteSize(item.compressed.originalBytes)}</span>{" "}
                              → <strong className="text-[#172B4D]">{formatByteSize(item.compressed.compressedBytes)}</strong>
                            </span>
                            <span
                              className={`font-semibold ${
                                item.compressed.savingsPct >= 0 ? "text-[#23856D]" : "text-[#64748B]"
                              }`}
                            >
                              ({item.compressed.savingsPct >= 0 ? `-${item.compressed.savingsPct}%` : `+${Math.abs(item.compressed.savingsPct)}%`})
                            </span>
                            {item.compressed.width && item.compressed.height && (
                              <span>
                                Dimensi:{" "}
                                {item.compressed.originalWidth &&
                                (item.compressed.originalWidth !== item.compressed.width ||
                                  item.compressed.originalHeight !== item.compressed.height)
                                  ? `${item.compressed.originalWidth}×${item.compressed.originalHeight} → `
                                  : ""}
                                <strong>
                                  {item.compressed.width}×{item.compressed.height}px
                                </strong>
                              </span>
                            )}
                          </div>
                        )}

                        {item.errorMessage && (
                          <div className="mt-1 text-[11px] text-[#A83838]">{item.errorMessage}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-[#64748B]">
                          Ticker Target
                        </label>
                        <input
                          type="text"
                          value={item.ticker}
                          disabled={Boolean(targetCompany) || item.status === "uploaded"}
                          onChange={(e) => updateItemTicker(item.id, e.target.value)}
                          placeholder="BBCA"
                          className="w-20 rounded border border-[#CBD5E1] px-2 py-1 font-mono text-[11px] font-semibold uppercase text-[#172B4D] disabled:bg-[#F1F5F9]"
                        />
                      </div>

                      {item.status === "uploaded" ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#ECFDF5] px-2 py-1 text-[11px] font-semibold text-[#166534]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tersimpan
                        </span>
                      ) : item.status === "uploading" ? (
                        <span className="text-[11px] text-[#3973B9]">Mengunggah...</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label="Hapus dari antrean"
                          className="rounded p-1.5 text-[#64748B] hover:bg-[#FFF5F5] hover:text-[#A83838]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFC]"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={uploadingAll || readyCount === 0}
            onClick={handleUploadAll}
            className="rounded bg-[#172B4D] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#294765] disabled:opacity-50"
          >
            {uploadingAll ? "Menyimpan ke R2..." : `Simpan ${readyCount} Logo ke Database`}
          </button>
        </div>
      </div>
    </div>
  );
}
