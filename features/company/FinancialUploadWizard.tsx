"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import type { DictionaryAccountRow } from "@/services/financial-data-service";
import type { FinancialStatementType, StagedFinancialRow, ValidationIssue } from "@/lib/financial-import-parser";

interface WizardProps {
  defaultTicker?: string;
  defaultArchetype?: string;
  onClose: () => void;
  onCommitted: (ticker: string) => void;
}

const STEPS = [
  "1. Pilih Emiten",
  "2. Upload File",
  "3. Identifikasi",
  "4. Mapping Akun",
  "5. Preview",
  "6. Validasi",
  "7. Konfirmasi",
  "8. Hasil",
];

export function FinancialUploadWizard({
  defaultTicker = "",
  defaultArchetype = "non_financial",
  onClose,
  onCommitted,
}: WizardProps) {
  const [step, setStep] = useState<number>(defaultTicker ? 2 : 1);
  const [ticker, setTicker] = useState(defaultTicker.toUpperCase());
  const [archetype, setArchetype] = useState(defaultArchetype);
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");
  const [statementHint, setStatementHint] = useState<FinancialStatementType>("IS");
  const [reportingFrequency, setReportingFrequency] = useState<"annual" | "quarterly" | "ytd">("quarterly");
  const [periodBasis, setPeriodBasis] = useState<"standalone" | "ytd" | "annual">("standalone");
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear());
  const [fiscalQuarter, setFiscalQuarter] = useState<number | null>(3);
  const [periodEnd, setPeriodEnd] = useState(`${new Date().getFullYear()}-09-30`);
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [sourceUnitScale, setSourceUnitScale] = useState("IDR_BN");
  const [sourceName, setSourceName] = useState("Laporan Keuangan Resmi IDX");
  const [isAudited, setIsAudited] = useState(false);
  const [versionType, setVersionType] = useState<"initial" | "revised" | "restated">("initial");
  const [saveMappings, setSaveMappings] = useState(true);
  const [notes, setNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stagedRows, setStagedRows] = useState<
    Array<StagedFinancialRow & { chosenMetricCode: string | null }>
  >([]);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [conflict, setConflict] = useState<{ exists: boolean; existingVersionNo: number; nextVersionNo: number }>({
    exists: false,
    existingVersionNo: 0,
    nextVersionNo: 1,
  });
  const [dictionary, setDictionary] = useState<DictionaryAccountRow[]>([]);
  const [commitResult, setCommitResult] = useState<{
    versionNo: number;
    qualityStatus: string;
    rowsSaved: number;
    unmappedCount: number;
    savedMappingCount: number;
    computedRatiosCount: number;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleStage = async () => {
    setErrorMsg(null);
    if (!ticker.trim()) {
      setErrorMsg("Ticker emiten wajib diisi.");
      return;
    }
    if (!file && !csvText.trim()) {
      setErrorMsg("Pilih file Excel (.xlsx) / CSV atau tempel isi CSV terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        form.append("ticker", ticker.trim().toUpperCase());
        form.append("statementType", statementHint);
        form.append("reportingFrequency", reportingFrequency);
        form.append("periodBasis", periodBasis);
        form.append("fiscalYear", String(fiscalYear));
        if (fiscalQuarter !== null && reportingFrequency !== "annual") {
          form.append("fiscalQuarter", String(fiscalQuarter));
        }
        form.append("periodEnd", periodEnd);
        form.append("currencyCode", currencyCode);
        form.append("sourceUnitScale", sourceUnitScale);
        res = await fetch("/api/v1/database/financials/stage", { method: "POST", body: form });
      } else {
        res = await fetch("/api/v1/database/financials/stage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: ticker.trim().toUpperCase(),
            filename: `${ticker.trim().toUpperCase()}_${reportingFrequency}_${fiscalYear}.csv`,
            csvText,
            statementType: statementHint,
            reportingFrequency,
            periodBasis,
            fiscalYear,
            fiscalQuarter: reportingFrequency === "annual" ? null : fiscalQuarter,
            periodEnd,
            currencyCode,
            sourceUnitScale,
          }),
        });
      }

      const json = (await res.json()) as {
        error?: { message?: string };
        data?: {
          company: { archetype: string; reportingCurrency: string };
          conflict: { exists: boolean; existingVersionNo: number; nextVersionNo: number };
          staged: { rows: StagedFinancialRow[]; issues: ValidationIssue[] };
          dictionary: DictionaryAccountRow[];
        };
      };
      if (!res.ok || !json.data) throw new Error(json.error?.message ?? "Gagal staging file laporan.");

      setArchetype(json.data.company.archetype);
      setConflict(json.data.conflict);
      if (json.data.conflict.exists) setVersionType("restated");
      setDictionary(json.data.dictionary);
      setStagedRows(
        json.data.staged.rows.map((r) => ({
          ...r,
          chosenMetricCode: r.suggestedMetricCode,
        }))
      );
      setIssues(json.data.staged.issues);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat memproses file.");
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setErrorMsg(null);
    const blockingErrors = issues.filter((i) => i.severity === "error");
    if (blockingErrors.length > 0) {
      setErrorMsg("Masih terdapat Blocking Error pada validasi. Perbaiki file sumber sebelum menyimpan.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/database/financials/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: ticker.trim().toUpperCase(),
          filename: file?.name ?? `${ticker.trim().toUpperCase()}_${fiscalYear}.csv`,
          sourceName: sourceName.trim() || "Manual Upload",
          sourceType: file?.name.toLowerCase().endsWith(".xlsx") ? "manual_excel" : "manual_csv",
          reportingFrequency,
          periodBasis,
          fiscalYear,
          fiscalQuarter: reportingFrequency === "annual" ? null : fiscalQuarter,
          periodEnd,
          currencyCode,
          sourceUnitScale,
          versionType,
          isAudited,
          saveApprovedMappings: saveMappings,
          notes: notes.trim() || null,
          rows: stagedRows.map((r) => ({
            rowIndex: r.rowIndex,
            statementType: r.statementType,
            sourceLabel: r.sourceLabel,
            rawValue: r.rawValue,
            mappedMetricCode: r.chosenMetricCode || null,
            isSubtotal: r.isSubtotal,
          })),
        }),
      });
      const json = (await res.json()) as {
        error?: { message?: string };
        data?: {
          versionNo: number;
          qualityStatus: string;
          rowsSaved: number;
          unmappedCount: number;
          savedMappingCount: number;
          computedRatiosCount: number;
        };
      };
      if (!res.ok || !json.data) throw new Error(json.error?.message ?? "Gagal menyimpan ke database.");
      setCommitResult(json.data);
      setStep(8);
      onCommitted(ticker.trim().toUpperCase());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat commit.");
    } finally {
      setBusy(false);
    }
  };

  const blockingCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const mappedCount = stagedRows.filter((r) => Boolean(r.chosenMetricCode)).length;
  const unmappedCount = stagedRows.length - mappedCount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wizard Unggah Laporan Keuangan"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#172B4D] px-4 py-3 text-white">
          <div>
            <div className="text-[14px] font-semibold">
              Unggah Laporan Keuangan (8-Step Wizard) {ticker ? `— IDX:${ticker}` : ""}
            </div>
            <div className="text-[11px] text-[#CBD5E1]">
              Tersimpan terpusat di D1 (As Reported + Standardized + Auto-Ratio untuk Financials, Valuation &amp; Screener)
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup wizard"
            className="rounded p-1 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 8-Step Indicator */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px]">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const active = step === n;
            const done = step > n;
            return (
              <span
                key={label}
                className={`rounded border px-2 py-0.5 whitespace-nowrap font-semibold ${
                  active
                    ? "border-[#172B4D] bg-[#172B4D] text-white"
                    : done
                      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                      : "border-[#E2E8F0] bg-white text-[#64748B]"
                }`}
              >
                {label}
              </span>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[12px]">
          {errorMsg && (
            <div className="rounded border border-[#C65353]/40 bg-[#FEF2F2] px-3 py-2 text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          {/* STEP 1, 2, 3: Select Company + Upload File + Identify Metadata */}
          {step <= 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Ticker Perusahaan *</label>
                  <input
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    placeholder="mis. BBCA, PTBA, ASII"
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Sumber Laporan *</label>
                  <input
                    value={sourceName}
                    onChange={(e) => setSourceName(e.target.value)}
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div className="flex items-end">
                  <a
                    href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(archetype)}`}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 font-semibold text-[#172B4D] hover:bg-[#EFF6FF]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#3973B9]" />
                    Unduh Template CSV ({archetype})
                  </a>
                </div>
              </div>

              {/* Metadata Identification (Step 3) */}
              <div className="grid grid-cols-2 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-6">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Frekuensi</label>
                  <select
                    value={reportingFrequency}
                    onChange={(e) => {
                      const f = e.target.value as "annual" | "quarterly" | "ytd";
                      setReportingFrequency(f);
                      setPeriodBasis(f === "annual" ? "annual" : f === "ytd" ? "ytd" : "standalone");
                      if (f === "annual") {
                        setFiscalQuarter(null);
                        setPeriodEnd(`${fiscalYear}-12-31`);
                      } else if (!fiscalQuarter) {
                        setFiscalQuarter(3);
                        setPeriodEnd(`${fiscalYear}-09-30`);
                      }
                    }}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="quarterly">Quarterly</option>
                    <option value="annual">Annual</option>
                    <option value="ytd">YTD Kumulatif</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Tahun Fiskal</label>
                  <input
                    type="number"
                    value={fiscalYear}
                    onChange={(e) => setFiscalYear(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Kuartal</label>
                  <select
                    disabled={reportingFrequency === "annual"}
                    value={fiscalQuarter ?? ""}
                    onChange={(e) => {
                      const q = Number(e.target.value);
                      setFiscalQuarter(q);
                      const mapEnd: Record<number, string> = { 1: "03-31", 2: "06-30", 3: "09-30", 4: "12-31" };
                      setPeriodEnd(`${fiscalYear}-${mapEnd[q] ?? "12-31"}`);
                    }}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] disabled:bg-[#F1F5F9]"
                  >
                    <option value="1">Q1</option>
                    <option value="2">Q2</option>
                    <option value="3">Q3</option>
                    <option value="4">Q4</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Akhir Periode</label>
                  <input
                    type="date"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Mata Uang</label>
                  <select
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value)}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="IDR">IDR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B]">Satuan di File</label>
                  <select
                    value={sourceUnitScale}
                    onChange={(e) => setSourceUnitScale(e.target.value)}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="IDR_BN">Miliaran (B)</option>
                    <option value="IDR_MN">Jutaan (M)</option>
                    <option value="IDR_TH">Ribuan (K)</option>
                    <option value="IDR_FULL">Satuan Penuh</option>
                  </select>
                </div>
              </div>

              {/* File Drag & Drop + CSV Paste */}
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center">
                <label className="inline-flex cursor-pointer flex-col items-center gap-1.5">
                  <FileSpreadsheet className="h-7 w-7 text-[#3973B9]" />
                  <span className="font-semibold text-[#172B4D]">
                    {file ? `File siap diproses: ${file.name}` : "Pilih / Drag & Drop File Excel (.xlsx) atau CSV (.csv)"}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    Kolom fleksibel: statement_type (IS/BS/CF), account_label, value
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#475569]">Atau Tempel Data CSV Langsung</label>
                  <select
                    value={statementHint}
                    onChange={(e) => setStatementHint(e.target.value as FinancialStatementType)}
                    className="rounded border border-[#CBD5E1] px-2 py-0.5 text-[11px]"
                  >
                    <option value="IS">Default Statement: Income Statement (IS)</option>
                    <option value="BS">Default Statement: Balance Sheet (BS)</option>
                    <option value="CF">Default Statement: Cash Flow (CF)</option>
                  </select>
                </div>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={"statement_type,account_label,value\nIS,Total Pendapatan,53752\nIS,Total Beban Pokok Penjualan,-49773\nIS,Laba Kotor,3980\nIS,Laba Bersih Tahun Berjalan,1747"}
                  className="mt-1 w-full rounded border border-[#CBD5E1] p-2.5 font-mono text-[11px]"
                />
              </div>
            </div>
          )}

          {/* STEP 4: ACCOUNT MAPPING */}
          {step === 4 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-[13px] text-[#172B4D]">
                    Pemetaan Akun Sumber ke Kamus Akun Standar ({mappedCount}/{stagedRows.length} terpetakan)
                  </strong>
                  <p className="text-[11px] text-[#64748B]">
                    Akun yang belum terpetakan tetap tersimpan sebagai <em>As Reported</em>, atau pilih akun standar agar rasio terhitung otomatis.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#172B4D]">
                  <input
                    type="checkbox"
                    checked={saveMappings}
                    onChange={(e) => setSaveMappings(e.target.checked)}
                  />
                  Simpan aturan mapping untuk unggahan berikutnya
                </label>
              </div>

              <div className="max-h-[340px] overflow-auto rounded border border-[#E2E8F0]">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-2.5 py-2">Lap.</th>
                      <th className="px-2.5 py-2">Akun Sumber</th>
                      <th className="px-2.5 py-2 text-right">Nilai Asli</th>
                      <th className="px-2.5 py-2">Akun Standar (D1)</th>
                      <th className="px-2.5 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {stagedRows.map((row, idx) => (
                      <tr key={idx} className={!row.chosenMetricCode ? "bg-[#FFFBF0]" : ""}>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-[#294765]">{row.statementType}</td>
                        <td className="px-2.5 py-1.5 font-medium text-[#172B4D]">{row.sourceLabel}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {row.rawValue !== null ? row.rawValue.toLocaleString("en-US") : "—"}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <select
                            value={row.chosenMetricCode ?? ""}
                            onChange={(e) =>
                              setStagedRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, chosenMetricCode: e.target.value || null } : r
                                )
                              )
                            }
                            className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                          >
                            <option value="">-- Biarkan As Reported saja --</option>
                            {dictionary
                              .filter((d) => d.statementGroup === row.statementType)
                              .map((d) => (
                                <option key={d.metricCode} value={d.metricCode}>
                                  {d.metricCode} · {d.labelId ?? d.metricName}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-2.5 py-1.5">
                          {row.chosenMetricCode ? (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]">
                              {row.mappingSource === "saved_rule" ? "Tersimpan" : "Terpetakan"}
                            </span>
                          ) : (
                            <span className="rounded border border-[#FDE68A] bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                              Needs Mapping
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 5, 6, 7: PREVIEW + VALIDATION + CONFIRM */}
          {step >= 5 && step <= 7 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Total Baris</div>
                  <div className="mt-1 font-mono text-[18px] font-bold text-[#172B4D]">{stagedRows.length}</div>
                </div>
                <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#065F46]">Terpetakan</div>
                  <div className="mt-1 font-mono text-[18px] font-bold text-[#065F46]">{mappedCount}</div>
                </div>
                <div className="rounded border border-[#FDE68A] bg-[#FFFBF0] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#92400E]">Warning / Unmapped</div>
                  <div className="mt-1 font-mono text-[18px] font-bold text-[#92400E]">
                    {warningCount} / {unmappedCount}
                  </div>
                </div>
                <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#991B1B]">Blocking Error</div>
                  <div className="mt-1 font-mono text-[18px] font-bold text-[#991B1B]">{blockingCount}</div>
                </div>
              </div>

              <div className="space-y-2">
                {issues.length === 0 ? (
                  <div className="flex items-center gap-2 rounded border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-[#065F46]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Seluruh pemeriksaan validasi (format angka, satuan dasar, persamaan neraca, dan konflik versi) lulus sempurna.</span>
                  </div>
                ) : (
                  issues.map((iss, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-2 rounded border p-3 ${
                        iss.severity === "error"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                          : "border-[#FDE68A] bg-[#FFFBF0] text-[#92400E]"
                      }`}
                    >
                      {iss.severity === "error" ? (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <div>
                        <strong className="uppercase">{iss.severity === "error" ? "Blocking Error" : "Warning"}:</strong>{" "}
                        {iss.messageId}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Version & Confirmation Options */}
              <div className="grid grid-cols-1 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Jenis Versi Laporan</label>
                  <select
                    value={versionType}
                    onChange={(e) => setVersionType(e.target.value as "initial" | "revised" | "restated")}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                  >
                    <option value="initial">Initial (Laporan Awal v{conflict.nextVersionNo})</option>
                    <option value="revised">Revised (Revisi v{conflict.nextVersionNo})</option>
                    <option value="restated">Restated (Penyajian Kembali v{conflict.nextVersionNo})</option>
                  </select>
                </div>
                <div className="flex items-center pt-4">
                  <label className="inline-flex items-center gap-2 font-medium text-[#172B4D]">
                    <input type="checkbox" checked={isAudited} onChange={(e) => setIsAudited(e.target.checked)} />
                    Laporan Teraudit (Audited)
                  </label>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Catatan Versi / Restatement</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opsional..."
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 8: IMPORT RESULT */}
          {step === 8 && commitResult && (
            <div className="space-y-4 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-5 text-[#065F46]">
              <div className="flex items-center gap-2 text-[15px] font-semibold">
                <CheckCircle2 className="h-5 w-5" />
                Laporan Keuangan IDX:{ticker} Berhasil Disimpan ke Central Financial Database!
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded bg-white p-3 text-[#172B4D]">
                  <div className="text-[10px] text-[#64748B]">Versi Aktif</div>
                  <div className="font-mono text-[16px] font-bold">v{commitResult.versionNo}</div>
                </div>
                <div className="rounded bg-white p-3 text-[#172B4D]">
                  <div className="text-[10px] text-[#64748B]">Baris Tersimpan</div>
                  <div className="font-mono text-[16px] font-bold">{commitResult.rowsSaved}</div>
                </div>
                <div className="rounded bg-white p-3 text-[#172B4D]">
                  <div className="text-[10px] text-[#64748B]">Aturan Mapping</div>
                  <div className="font-mono text-[16px] font-bold">{commitResult.savedMappingCount}</div>
                </div>
                <div className="rounded bg-white p-3 text-[#172B4D]">
                  <div className="text-[10px] text-[#64748B]">Rasio Terhitung Otomatis</div>
                  <div className="font-mono text-[16px] font-bold text-[#23856D]">{commitResult.computedRatiosCount}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={`/companies/${encodeURIComponent(ticker)}`}
                  onClick={onClose}
                  className="rounded bg-[#172B4D] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#294765]"
                >
                  Buka Financials &amp; Ratios IDX:{ticker} →
                </Link>
                <Link
                  href="/database"
                  onClick={onClose}
                  className="rounded border border-[#065F46]/30 bg-white px-4 py-2 text-[12px] font-semibold text-[#065F46] hover:bg-[#F8FAFC]"
                >
                  Lihat di Central Database
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {step < 8 && (
          <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <button
              type="button"
              onClick={() => (step <= 3 ? onClose() : setStep(step === 4 ? 2 : 4))}
              className="rounded border border-[#CBD5E1] bg-white px-4 py-1.5 text-[12px] font-semibold text-[#172B4D] hover:bg-[#F1F5F9]"
            >
              {step <= 3 ? "Batal" : "← Kembali"}
            </button>

            <div className="flex items-center gap-2">
              {step <= 3 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStage}
                  className="inline-flex items-center gap-1.5 rounded bg-[#172B4D] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#294765] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {busy ? "Memproses File..." : "Lanjut ke Mapping & Validasi →"}
                </button>
              )}
              {step === 4 && (
                <button
                  type="button"
                  onClick={() => setStep(6)}
                  className="rounded bg-[#172B4D] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#294765]"
                >
                  Lanjut ke Preview &amp; Validasi →
                </button>
              )}
              {step >= 5 && step <= 7 && (
                <button
                  type="button"
                  disabled={busy || blockingCount > 0}
                  onClick={handleCommit}
                  className="rounded bg-[#23856D] px-5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1B6B57] disabled:opacity-50"
                >
                  {busy ? "Menyimpan..." : `Setujui & Simpan Versi v${conflict.nextVersionNo}`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
