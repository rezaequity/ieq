"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Globe2, Upload, X } from "lucide-react";
import {
  EXCHANGE_BY_CODE,
  SUPPORTED_EXCHANGES,
  type SupportedExchangeCode,
} from "@/lib/exchange-registry";
import {
  buildGicsCsvTemplate,
  parseGicsImportFile,
  type NormalizedGicsImportRow,
} from "@/lib/gics-import-parser";
import type { GicsBulkPreviewRow } from "@/services/gics-management-service";

interface GicsBulkImportModalProps {
  onClose: () => void;
  onCommitted: (message: string) => void;
}

interface PreviewResponseData {
  mode: "preview" | "commit";
  runId: string | null;
  summary: {
    totalRows: number;
    newCount: number;
    updateCount: number;
    duplicateInFileCount: number;
    errorCount: number;
    inserted: number;
    updated: number;
    failed: number;
  };
  previewRows: GicsBulkPreviewRow[];
  truncated: boolean;
  commitErrors: string[];
}

export function GicsBulkImportModal({ onClose, onCommitted }: GicsBulkImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [targetExchange, setTargetExchange] = useState<SupportedExchangeCode>("NSE");
  const [targetIndex, setTargetIndex] = useState<string>("NIFTY50");
  const [fileName, setFileName] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState("Bulk CSV/Excel Import");
  const [parsedRows, setParsedRows] = useState<NormalizedGicsImportRow[]>([]);
  const [preview, setPreview] = useState<PreviewResponseData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeExchangeCfg = EXCHANGE_BY_CODE[targetExchange] ?? SUPPORTED_EXCHANGES[0];

  function handleExchangeChange(nextEx: SupportedExchangeCode) {
    setTargetExchange(nextEx);
    const cfg = EXCHANGE_BY_CODE[nextEx];
    setTargetIndex(cfg?.defaultIndices[0]?.code ?? "");
  }

  function handleDownloadTemplate(exCode: SupportedExchangeCode = targetExchange) {
    const csv = buildGicsCsvTemplate(exCode);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gics-template-${exCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function processFile(file: File) {
    setError(null);
    setPreview(null);
    setLoadingPreview(true);
    setFileName(file.name);
    setSourceName(`Import ${targetExchange}${targetIndex ? ` (${targetIndex})` : ""}: ${file.name}`);

    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseGicsImportFile(file.name, buffer, {
        exchangeCode: targetExchange,
        indexCode: targetIndex || undefined,
      });
      if (parsed.rows.length === 0) {
        setError("File tidak berisi baris data perusahaan yang dapat dibaca.");
        setParsedRows([]);
        return;
      }
      setParsedRows(parsed.rows);

      const res = await fetch("/api/v1/admin/gics/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          sourceName: `Import ${targetExchange}${targetIndex ? ` (${targetIndex})` : ""}: ${file.name}`,
          defaultExchangeCode: targetExchange,
          defaultIndexCode: targetIndex || null,
          rows: parsed.rows.map((r) => ({
            rowNumber: r.rowNumber,
            ticker: r.ticker,
            officialName: r.officialName,
            exchangeCode: r.exchangeCode,
            countryName: r.countryName,
            isin: r.isin,
            indexCode: r.indexCode,
            localIndustryName: r.localIndustryName,
            subIndustryCode: r.subIndustryCode,
            officialWebsite: r.officialWebsite,
            listingBoard: r.listingBoard,
            dataSourceLabel: r.dataSourceLabel,
            isActive: r.isActive,
          })),
        }),
      });
      const json = (await res.json()) as {
        data?: PreviewResponseData;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal memvalidasi preview import di server.");
        return;
      }
      setPreview(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membaca file CSV/Excel.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommitImport() {
    if (parsedRows.length === 0 || !preview) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/gics/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "commit",
          sourceName: sourceName.trim() || `Import File: ${fileName ?? "Spreadsheet"}`,
          defaultExchangeCode: targetExchange,
          defaultIndexCode: targetIndex || null,
          rows: parsedRows.map((r) => ({
            rowNumber: r.rowNumber,
            ticker: r.ticker,
            officialName: r.officialName,
            exchangeCode: r.exchangeCode,
            countryName: r.countryName,
            isin: r.isin,
            indexCode: r.indexCode,
            localIndustryName: r.localIndustryName,
            subIndustryCode: r.subIndustryCode,
            officialWebsite: r.officialWebsite,
            listingBoard: r.listingBoard,
            dataSourceLabel: r.dataSourceLabel,
            isActive: r.isActive,
          })),
        }),
      });
      const json = (await res.json()) as {
        data?: PreviewResponseData;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal menerapkan import data.");
        return;
      }
      const s = json.data.summary;
      onCommitted(
        `Import massal selesai: ${s.inserted} perusahaan baru ditambahkan, ${s.updated} diperbarui secara non-destruktif, ${s.failed} dilewati/error.`
      );
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan import.");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gics-import-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#059669]" />
            <div>
              <h2 id="gics-import-modal-title" className="text-[15px] font-semibold text-[#0B1221]">
                Import Massal Database GICS (CSV &amp; Excel .xlsx)
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Validasi taksonomi otomatis, deteksi duplikasi berdasarkan Ticker &amp; Bursa, dan preview perubahan sebelum disimpan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded p-1 text-[#64748B] hover:bg-[#E6ECF5] hover:text-[#0B1221]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-start gap-2 rounded border border-[#E11D48]/40 bg-[#FFF5F5] px-3 py-2 text-[12px] text-[#A83838]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Multi-Exchange Target & Index Selector + Official Templates */}
          <div className="rounded-lg border border-[#BFDBFE] bg-[#EEF4FB]/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#0B1221]">
                <Globe2 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <span>Target Bursa &amp; Indeks Utama (Auto-ISIN Dedup + Crosswalk GICS)</span>
              </div>
              <span className="text-[10.5px] text-[#475569]">
                Mata Uang: <strong>{activeExchangeCfg.currencyCode}</strong> · Standar:{" "}
                <strong>{activeExchangeCfg.accountingStandard}</strong> · FY Akhir Bulan{" "}
                <strong>{activeExchangeCfg.fiscalYearEndMonth}</strong>
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10.5px] font-semibold uppercase text-[#475569]">
                  Bursa Default (jika kolom CSV kosong)
                </label>
                <select
                  data-testid="import-target-exchange"
                  value={targetExchange}
                  onChange={(e) => handleExchangeChange(e.target.value as SupportedExchangeCode)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  {SUPPORTED_EXCHANGES.map((ex) => (
                    <option key={ex.code} value={ex.code}>
                      {ex.code} — {ex.countryName} ({ex.currencyCode})
                      {ex.code === "NSE" || ex.code === "NASDAQ" ? " ★ PRIO" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10.5px] font-semibold uppercase text-[#475569]">
                  Tag Indeks Utama (Opsional)
                </label>
                <select
                  data-testid="import-target-index"
                  value={targetIndex}
                  onChange={(e) => setTargetIndex(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">Tanpa Tag Indeks Default</option>
                  {activeExchangeCfg.defaultIndices.map((idx) => (
                    <option key={idx.code} value={idx.code}>
                      {idx.code} — {idx.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  data-testid="download-exchange-template-btn"
                  onClick={() => handleDownloadTemplate(targetExchange)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0B1221] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unduh Template CSV {targetExchange}</span>
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#475569]">
              <span>Template cepat:</span>
              {SUPPORTED_EXCHANGES.map((ex) => (
                <button
                  key={ex.code}
                  type="button"
                  onClick={() => handleDownloadTemplate(ex.code)}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:bg-[#EBF2FA]"
                >
                  {ex.code}.csv
                </button>
              ))}
            </div>
          </div>

          {/* Upload Dropzone */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void processFile(file);
              }}
              onClick={() => inputRef.current?.click()}
              className={`md:col-span-2 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
                dragging
                  ? "border-[#2563EB] bg-[#EBF2FA]"
                  : "border-[#CBD5E1] bg-[#F8FAFD] hover:border-[#2563EB]"
              }`}
            >
              <Upload className="h-6 w-6 text-[#2563EB]" />
              <div className="mt-2 text-[12px] font-semibold text-[#0B1221]">
                {fileName ? `File dipilih: ${fileName}` : "Drag & drop file CSV atau Excel (.xlsx) di sini"}
              </div>
              <div className="mt-0.5 text-[11px] text-[#64748B]">
                Atau klik untuk memilih file dari komputer Anda (mendukung header Bahasa Indonesia &amp; Inggris).
              </div>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                }}
              />
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                  Label Sumber Import
                </div>
                <input
                  type="text"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="mt-1.5 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                />
                <p className="mt-2 text-[11px] text-[#64748B]">
                  Import bersifat <strong>non-destruktif</strong>: logo &amp; data finansial yang sudah ada tetap aman.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadTemplate(targetExchange)}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11px] font-medium text-[#0B1221] hover:bg-[#EBF2FA]"
              >
                <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                Unduh Template {targetExchange}
              </button>
            </div>
          </div>

          {loadingPreview && (
            <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-4 text-center text-[12px] text-[#475569]">
              Memvalidasi baris data &amp; mendeteksi duplikasi terhadap database GICS...
            </div>
          )}

          {/* Server Preview Summary & Diff Table */}
          {preview && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded border border-[#E6ECF5] bg-white p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Total Baris</div>
                  <div className="text-[18px] font-bold text-[#0B1221] tabular-nums">
                    {preview.summary.totalRows}
                  </div>
                </div>
                <div className="rounded border border-[#059669]/30 bg-[#ECFDF5] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#166534]">Perusahaan Baru</div>
                  <div className="text-[18px] font-bold text-[#166534] tabular-nums">
                    +{preview.summary.newCount}
                  </div>
                </div>
                <div className="rounded border border-[#2563EB]/30 bg-[#EBF2FA] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#1D4ED8]">Update (Duplikat DB)</div>
                  <div className="text-[18px] font-bold text-[#1D4ED8] tabular-nums">
                    {preview.summary.updateCount}
                  </div>
                </div>
                <div className="rounded border border-[#D97706]/30 bg-[#FFFBF0] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#8F6412]">Duplikat File</div>
                  <div className="text-[18px] font-bold text-[#8F6412] tabular-nums">
                    {preview.summary.duplicateInFileCount}
                  </div>
                </div>
                <div className="rounded border border-[#E11D48]/30 bg-[#FFF5F5] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#A83838]">Error Validasi</div>
                  <div className="text-[18px] font-bold text-[#A83838] tabular-nums">
                    {preview.summary.errorCount}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-md border border-[#E6ECF5]">
                <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px] font-semibold text-[#0B1221]">
                  <span>Preview Perubahan Sebelum Disimpan</span>
                  {preview.truncated && (
                    <span className="font-normal text-[#64748B]">
                      Menampilkan 200 baris pertama dari {preview.summary.totalRows} baris
                    </span>
                  )}
                </div>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                      <tr className="border-b border-[#E6ECF5]">
                        <th className="px-2.5 py-2">#</th>
                        <th className="px-2.5 py-2">Aksi</th>
                        <th className="px-2.5 py-2">Ticker / Bursa</th>
                        <th className="px-2.5 py-2">Nama Perusahaan</th>
                        <th className="px-2.5 py-2">GICS Sub-Industry</th>
                        <th className="px-2.5 py-2">Detail / Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {preview.previewRows.map((row) => (
                        <tr key={`${row.rowNumber}-${row.ticker}`} className="align-top hover:bg-[#F8FAFD]">
                          <td className="px-2.5 py-1.5 font-mono text-[#64748B]">{row.rowNumber}</td>
                          <td className="px-2.5 py-1.5 whitespace-nowrap">
                            {row.action === "create" && (
                              <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#166534]">
                                Baru
                              </span>
                            )}
                            {row.action === "update" && (
                              <span className="rounded bg-[#EBF2FA] px-1.5 py-0.5 font-semibold text-[#1D4ED8]">
                                Update
                              </span>
                            )}
                            {row.action === "duplicate_in_file" && (
                              <span className="rounded bg-[#FFFBF0] px-1.5 py-0.5 font-semibold text-[#8F6412]">
                                Duplikat
                              </span>
                            )}
                            {row.action === "error" && (
                              <span className="rounded bg-[#FFF5F5] px-1.5 py-0.5 font-semibold text-[#A83838]">
                                Error
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono font-semibold text-[#0B1221]">
                            {row.ticker || "—"} <span className="font-normal text-[#64748B]">({row.exchangeCode})</span>
                          </td>
                          <td className="px-2.5 py-1.5 text-[#0B1221]">{row.officialName || "—"}</td>
                          <td className="px-2.5 py-1.5 font-mono text-[#475569]">
                            {row.subIndustryCode ?? "Pending"}
                            {row.sectorLabel && (
                              <div className="font-sans text-[10px] text-[#64748B]">{row.sectorLabel}</div>
                            )}
                          </td>
                          <td className="px-2.5 py-1.5">
                            {row.errors.length > 0 ? (
                              <div className="text-[#A83838]">{row.errors.join("; ")}</div>
                            ) : (
                              <div className="text-[#475569]">{row.changes.join(" · ")}</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#E6ECF5] bg-[#F8FAFD] px-5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
            <span>Baris dengan error atau duplikat file otomatis dilewati agar integritas database terjaga.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFD]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                committing ||
                !preview ||
                preview.summary.newCount + preview.summary.updateCount === 0
              }
              onClick={handleCommitImport}
              className="ieq-press rounded-[9px] bg-[#059669] px-4 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-50"
            >
              {committing
                ? "Menyimpan ke Database..."
                : preview
                  ? `Simpan & Terapkan (${preview.summary.newCount + preview.summary.updateCount} Data)`
                  : "Simpan & Terapkan Import"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
