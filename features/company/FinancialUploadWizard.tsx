"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import type { DictionaryAccountRow } from "@/lib/financial-workstation-types";
import type {
  DetectedCsvFormat,
  FinancialStatementType,
  PeriodBasisType,
  StagedPeriodGroup,
  ValidationIssue,
} from "@/lib/financial-import-parser";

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

interface MultiCommitResult {
  totalPeriods: number;
  insertedPeriods: number;
  updatedPeriods: number;
  skippedPeriods: number;
  failedPeriods: number;
  totalRowsSaved: number;
  totalRatiosComputed: number;
  perPeriodResults: Array<{
    periodKey: string;
    ticker: string;
    periodLabel: string;
    status: "inserted" | "updated" | "skipped" | "failed";
    versionNo: number | null;
    rowsSaved: number;
    computedRatiosCount: number;
    message?: string;
  }>;
}

export function FinancialUploadWizard({
  defaultTicker = "",
  defaultArchetype = "non_financial",
  onClose,
  onCommitted,
}: WizardProps) {
  const [step, setStep] = useState<number>(defaultTicker ? 2 : 1);
  const [ticker, setTicker] = useState(defaultTicker.toUpperCase());
  const [archetype, setArchetype] = useState(defaultArchetype);
  const [files, setFiles] = useState<File[]>([]);
  const [csvText, setCsvText] = useState("");
  const [statementHint, setStatementHint] = useState<FinancialStatementType>("IS");

  // Default fallback period metadata (used only when CSV/Excel omits period columns)
  const [reportingFrequency, setReportingFrequency] = useState<"annual" | "quarterly" | "ytd">("quarterly");
  const [periodBasis, setPeriodBasis] = useState<"standalone" | "ytd" | "annual">("standalone");
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear());
  const [fiscalQuarter, setFiscalQuarter] = useState<number | null>(3);
  const [periodEnd, setPeriodEnd] = useState(`${new Date().getFullYear()}-09-30`);
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [sourceUnitScale, setSourceUnitScale] = useState("IDR_BN");
  const [sourceName, setSourceName] = useState("Laporan Keuangan Resmi IDX");
  const [isAudited, setIsAudited] = useState(false);
  const [saveMappings, setSaveMappings] = useState(true);
  const [conflictPolicy, setConflictPolicy] = useState<"skip" | "update" | "replace">("skip");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [notes, setNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Staged multi-period state
  const [detectedFormat, setDetectedFormat] = useState<DetectedCsvFormat>("legacy");
  const [multiPeriodDetected, setMultiPeriodDetected] = useState(false);
  const [detectedTickers, setDetectedTickers] = useState<string[]>([]);
  const [detectedYears, setDetectedYears] = useState<number[]>([]);
  const [detectedQuarters, setDetectedQuarters] = useState<string[]>([]);
  const [detectedStatements, setDetectedStatements] = useState<FinancialStatementType[]>([]);
  const [periodGroups, setPeriodGroups] = useState<StagedPeriodGroup[]>([]);
  const [selectedPeriods, setSelectedPeriods] = useState<Record<string, boolean>>({});
  const [basisOverrides, setBasisOverrides] = useState<Record<string, PeriodBasisType>>({});
  const [accountMappings, setAccountMappings] = useState<Record<string, string | null>>({});
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [conflictsByPeriod, setConflictsByPeriod] = useState<
    Record<string, { exists: boolean; existingVersionNo: number; nextVersionNo: number; companyFound: boolean }>
  >({});
  const [dictionary, setDictionary] = useState<DictionaryAccountRow[]>([]);
  const [commitResult, setCommitResult] = useState<MultiCommitResult | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const next = Array.from(incoming);
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}|${f.size}`));
      const merged = [...prev];
      for (const f of next) {
        if (!seen.has(`${f.name}|${f.size}`)) {
          merged.push(f);
          seen.add(`${f.name}|${f.size}`);
        }
      }
      return merged;
    });
  };

  // Unique accounts across all staged period groups for clean 1-time mapping in Step 4
  const uniqueAccounts = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        statementType: FinancialStatementType;
        sourceLabel: string;
        occurrences: number;
        sampleValue: number | null;
        mappingSource: string;
      }
    >();
    for (const grp of periodGroups) {
      for (const r of grp.rows) {
        const key = `${r.statementType}|${r.sourceLabelNormalized}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            statementType: r.statementType,
            sourceLabel: r.sourceLabel,
            occurrences: 1,
            sampleValue: r.rawValue,
            mappingSource: r.mappingSource,
          });
        } else {
          map.get(key)!.occurrences++;
        }
      }
    }
    return Array.from(map.values());
  }, [periodGroups]);

  const activeGroups = useMemo(
    () => periodGroups.filter((g) => selectedPeriods[g.periodKey]),
    [periodGroups, selectedPeriods]
  );

  const anySelectedConflict = useMemo(
    () => activeGroups.some((g) => conflictsByPeriod[g.periodKey]?.exists),
    [activeGroups, conflictsByPeriod]
  );

  const selectedBlockingErrors = useMemo(() => {
    const activeKeys = new Set(activeGroups.map((g) => g.periodKey));
    return issues.filter(
      (i) => i.severity === "error" && (!i.periodKey || activeKeys.has(i.periodKey))
    );
  }, [issues, activeGroups]);

  const handleStage = async () => {
    setErrorMsg(null);
    if (files.length === 0 && !csvText.trim()) {
      setErrorMsg("Pilih 1 atau lebih file Excel (.xlsx) / CSV atau tempel teks CSV terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      let res: Response;
      if (files.length > 0) {
        const form = new FormData();
        for (const f of files) form.append("files", f);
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
            filename: `${ticker.trim().toUpperCase() || "multi"}_${reportingFrequency}_${fiscalYear}.csv`,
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
          company: { primaryTicker: string; archetype: string };
          conflictsByPeriod: Record<
            string,
            { exists: boolean; existingVersionNo: number; nextVersionNo: number; companyFound: boolean }
          >;
          staged: {
            detectedFormat: DetectedCsvFormat;
            multiPeriodDetected: boolean;
            detectedTickers: string[];
            detectedYears: number[];
            detectedQuarters: string[];
            detectedStatements: FinancialStatementType[];
            periodGroups: StagedPeriodGroup[];
            issues: ValidationIssue[];
          };
          dictionary: DictionaryAccountRow[];
        };
      };
      if (!res.ok || !json.data) throw new Error(json.error?.message ?? "Gagal memproses file laporan.");

      const s = json.data.staged;
      if (!ticker && json.data.company.primaryTicker) {
        setTicker(json.data.company.primaryTicker);
      }
      setArchetype(json.data.company.archetype);
      setDetectedFormat(s.detectedFormat);
      setMultiPeriodDetected(s.multiPeriodDetected);
      setDetectedTickers(s.detectedTickers);
      setDetectedYears(s.detectedYears);
      setDetectedQuarters(s.detectedQuarters);
      setDetectedStatements(s.detectedStatements);
      setPeriodGroups(s.periodGroups);
      setConflictsByPeriod(json.data.conflictsByPeriod ?? {});
      setIssues(s.issues);
      setDictionary(json.data.dictionary);

      const sel: Record<string, boolean> = {};
      const basisInit: Record<string, PeriodBasisType> = {};
      const mapInit: Record<string, string | null> = {};
      for (const grp of s.periodGroups) {
        sel[grp.periodKey] = true;
        basisInit[grp.periodKey] = grp.periodBasis;
        for (const r of grp.rows) {
          const key = `${r.statementType}|${r.sourceLabelNormalized}`;
          if (!(key in mapInit)) mapInit[key] = r.suggestedMetricCode;
        }
      }
      setSelectedPeriods(sel);
      setBasisOverrides(basisInit);
      setAccountMappings(mapInit);
      setConfirmReplace(false);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat memproses file.");
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setErrorMsg(null);
    if (activeGroups.length === 0) {
      setErrorMsg("Pilih minimal 1 periode untuk diimpor.");
      return;
    }
    if (anySelectedConflict && conflictPolicy === "replace" && !confirmReplace) {
      setErrorMsg("Centang konfirmasi penggantian data sebelum menimpa laporan yang sudah ada.");
      return;
    }

    setBusy(true);
    try {
      const payloadGroups = activeGroups.map((grp) => {
        const chosenBasis = basisOverrides[grp.periodKey] ?? grp.periodBasis;
        const safeBasis =
          chosenBasis === "unclear" ? "standalone" : chosenBasis;
        const safeFreq =
          safeBasis === "ytd"
            ? "ytd"
            : safeBasis === "annual"
              ? "annual"
              : safeBasis === "ttm"
                ? "ttm"
                : "quarterly";
        // Only commit valid (non-error) rows while preserving user mappings
        const validRows = grp.rows
          .filter((r) => !r.hasError)
          .map((r) => ({
            rowIndex: r.rowIndex,
            statementType: r.statementType,
            sourceLabel: r.sourceLabel,
            rawValue: r.rawValue,
            mappedMetricCode: accountMappings[`${r.statementType}|${r.sourceLabelNormalized}`] ?? null,
            isSubtotal: r.isSubtotal,
          }));

        return {
          periodKey: grp.periodKey,
          ticker: grp.ticker,
          filename: grp.rows[0]?.sourceFile ?? `${grp.ticker}_${grp.periodLabel}.csv`,
          periodLabel: grp.periodLabel,
          reportingFrequency: safeFreq,
          periodBasis: safeBasis,
          fiscalYear: grp.fiscalYear,
          fiscalQuarter: safeFreq === "annual" || safeFreq === "ttm" ? null : grp.fiscalQuarter,
          periodEnd: grp.periodEnd,
          currencyCode: grp.currencyCode,
          sourceUnitScale: grp.sourceUnitScale,
          rows: validRows,
        };
      });

      const res = await fetch("/api/v1/database/financials/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceName: sourceName.trim() || "Manual Upload",
          sourceType: files.some((f) => f.name.toLowerCase().endsWith(".xlsx")) ? "manual_excel" : "manual_csv",
          conflictPolicy,
          isAudited,
          saveApprovedMappings: saveMappings,
          notes: notes.trim() || null,
          periodGroups: payloadGroups,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string }; data?: MultiCommitResult };
      if (!res.ok || !json.data) throw new Error(json.error?.message ?? "Gagal menyimpan laporan.");

      setCommitResult(json.data);
      setStep(8);
      onCommitted(detectedTickers[0] || ticker);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.");
    } finally {
      setBusy(false);
    }
  };

  const mappedUniqueCount = uniqueAccounts.filter((a) => Boolean(accountMappings[a.key])).length;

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
            <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
              <span>Unggah Laporan Keuangan (8-Step Wizard)</span>
              {ticker && <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">IDX:{ticker}</span>}
              {multiPeriodDetected && (
                <span className="inline-flex items-center gap-1 rounded bg-[#23856D] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  <Layers className="h-3 w-3" /> Multi-Periode Terdeteksi ({periodGroups.length} periode)
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#CBD5E1]">
              Mendukung 1 atau multi-kuartal (Long, Wide, Legacy CSV &amp; Excel) · Tersimpan terpusat di D1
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

          {/* STEP 1, 2, 3: Select Company + Multi-File Upload + Fallback Metadata */}
          {step <= 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">
                    Ticker Default (opsional jika sudah ada kolom <code>ticker</code> di CSV)
                  </label>
                  <input
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    placeholder="mis. ASII, BBCA, PTBA"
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
              </div>

              {/* Template Downloads (Single Quarter + Multi-Quarter Long + Multi-Quarter Wide) */}
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]">
                <span className="font-semibold text-[#172B4D]">Unduh Template CSV ({archetype}):</span>
                <a
                  href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(archetype)}&mode=single`}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#172B4D] hover:bg-[#EFF6FF]"
                >
                  <Download className="h-3 w-3 text-[#3973B9]" /> 1 Kuartal
                </a>
                <a
                  href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(archetype)}&mode=multi_long`}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#23856D] hover:bg-[#ECFDF5]"
                >
                  <Download className="h-3 w-3" /> Multi-Kuartal (Long)
                </a>
                <a
                  href={`/api/v1/database/financials/template?archetype=${encodeURIComponent(archetype)}&mode=multi_wide`}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#3973B9] hover:bg-[#EFF6FF]"
                >
                  <Download className="h-3 w-3" /> Multi-Kuartal (Wide)
                </a>
              </div>

              {/* Fallback Period Metadata (auto-overridden when CSV contains period columns) */}
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                <div className="text-[11px] font-semibold text-[#475569]">
                  Pengaturan Default Periode &amp; Satuan{" "}
                  <span className="font-normal text-[#64748B]">
                    (otomatis digantikan jika file CSV/Excel sudah mencantumkan tahun/kuartal atau kolom <code>2026-Q1</code>)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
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
                      <option value="quarterly">Quarterly (Standalone)</option>
                      <option value="ytd">YTD Kumulatif</option>
                      <option value="annual">Annual (FY)</option>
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
              </div>

              {/* Multi-File Drag & Drop */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
                className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center"
              >
                <label className="inline-flex cursor-pointer flex-col items-center gap-1.5">
                  <FileSpreadsheet className="h-7 w-7 text-[#3973B9]" />
                  <span className="font-semibold text-[#172B4D]">
                    Pilih / Drag &amp; Drop 1 atau Beberapa File Excel (.xlsx) / CSV (.csv)
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    Otomatis deteksi format Long (<code>ticker,year,quarter,...</code>), Wide (<code>2026-Q1,2026-Q2,2026-Q3</code>), atau format lama · Delimiter koma / titik koma / tab
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => addFiles(e.target.files)}
                  />
                </label>

                {files.length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {files.map((f, idx) => (
                      <span
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-medium text-[#1E40AF]"
                      >
                        {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Hapus ${f.name}`}
                          className="text-[#1E40AF] hover:text-[#C65353]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Paste Multi-Period CSV */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-[#475569]">
                    Atau Tempel Data CSV Multi-Periode Langsung (Long / Wide / Legacy)
                  </label>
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
                  placeholder={"statement_type,account_label,2026-Q1,2026-Q2,2026-Q3\nIS,Total Pendapatan,43330,54664,53752\nIS,Laba Bersih Tahun Berjalan,4566,4344,1747"}
                  className="mt-1 w-full rounded border border-[#CBD5E1] p-2.5 font-mono text-[11px]"
                />
              </div>
            </div>
          )}

          {/* STEP 4: MULTI-PERIOD DETECTION SUMMARY + ACCOUNT MAPPING */}
          {step === 4 && (
            <div className="space-y-4">
              {/* Multi-Period Detection Banner */}
              <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[#172B4D]">
                    <Layers className="h-4 w-4 text-[#3973B9]" />
                    <span>
                      {multiPeriodDetected ? "Multi-Periode Terdeteksi" : "1 Periode Terdeteksi"} · Format{" "}
                      <span className="uppercase font-mono">{detectedFormat}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-[#172B4D] border border-[#BFDBFE]">
                      Emiten: {detectedTickers.join(", ")}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-[#172B4D] border border-[#BFDBFE]">
                      Tahun: {detectedYears.join(", ")}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-[#172B4D] border border-[#BFDBFE]">
                      Laporan: {detectedStatements.join(" / ")}
                    </span>
                  </div>
                </div>

                {/* Period Selector Checkboxes + Basis Override */}
                <div className="flex flex-wrap gap-2">
                  {periodGroups.map((grp) => {
                    const checked = Boolean(selectedPeriods[grp.periodKey]);
                    const conf = conflictsByPeriod[grp.periodKey];
                    return (
                      <div
                        key={grp.periodKey}
                        className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-[11px] ${
                          checked ? "border-[#3973B9] bg-white" : "border-[#E2E8F0] bg-[#F8FAFC] opacity-60"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedPeriods((prev) => ({ ...prev, [grp.periodKey]: e.target.checked }))
                          }
                        />
                        <span className="font-mono font-bold text-[#172B4D]">{grp.ticker}</span>
                        <span className="font-semibold text-[#294765]">{grp.periodLabel}</span>
                        <span className="text-[#64748B]">({grp.rows.length} baris)</span>
                        <select
                          value={basisOverrides[grp.periodKey] ?? grp.periodBasis}
                          onChange={(e) =>
                            setBasisOverrides((prev) => ({
                              ...prev,
                              [grp.periodKey]: e.target.value as PeriodBasisType,
                            }))
                          }
                          aria-label={`Basis periode ${grp.periodLabel}`}
                          className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px]"
                        >
                          <option value="standalone">Standalone</option>
                          <option value="ytd">YTD</option>
                          <option value="annual">Annual</option>
                          <option value="ttm">TTM</option>
                        </select>
                        {conf?.exists && (
                          <span className="rounded bg-[#FFFBF0] border border-[#FDE68A] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#92400E]">
                            Ada v{conf.existingVersionNo}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Deduplicated Account Mapping Table */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-[13px] text-[#172B4D]">
                    Pemetaan Akun Unik ({mappedUniqueCount}/{uniqueAccounts.length} terpetakan — berlaku untuk semua periode)
                  </strong>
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

              <div className="max-h-[300px] overflow-auto rounded border border-[#E2E8F0]">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-2.5 py-2">Lap.</th>
                      <th className="px-2.5 py-2">Akun Sumber</th>
                      <th className="px-2.5 py-2 text-right">Kemunculan</th>
                      <th className="px-2.5 py-2">Akun Standar (D1)</th>
                      <th className="px-2.5 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {uniqueAccounts.map((acct) => {
                      const chosen = accountMappings[acct.key] ?? "";
                      return (
                        <tr key={acct.key} className={!chosen ? "bg-[#FFFBF0]" : ""}>
                          <td className="px-2.5 py-1.5 font-mono font-semibold text-[#294765]">{acct.statementType}</td>
                          <td className="px-2.5 py-1.5 font-medium text-[#172B4D]">{acct.sourceLabel}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-[#64748B]">{acct.occurrences}×</td>
                          <td className="px-2.5 py-1.5">
                            <select
                              value={chosen}
                              onChange={(e) =>
                                setAccountMappings((prev) => ({ ...prev, [acct.key]: e.target.value || null }))
                              }
                              className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                            >
                              <option value="">-- Biarkan As Reported saja --</option>
                              {dictionary
                                .filter((d) => d.statementGroup === acct.statementType)
                                .map((d) => (
                                  <option key={d.metricCode} value={d.metricCode}>
                                    {d.metricCode} · {d.labelId ?? d.metricName}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-2.5 py-1.5">
                            {chosen ? (
                              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]">
                                {acct.mappingSource === "saved_rule" ? "Tersimpan" : "Terpetakan"}
                              </span>
                            ) : (
                              <span className="rounded border border-[#FDE68A] bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                Needs Mapping
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 5, 6, 7: GROUPED PREVIEW + VALIDATION + CONFLICT POLICY */}
          {step >= 5 && step <= 7 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Periode Dipilih</div>
                  <div className="mt-1 font-mono text-[17px] font-bold text-[#172B4D]">
                    {activeGroups.length} / {periodGroups.length}
                  </div>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Emiten / Tahun</div>
                  <div className="mt-1 font-mono text-[14px] font-bold text-[#172B4D]">
                    {detectedTickers.length} emiten · {detectedYears.length} thn
                  </div>
                </div>
                <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#065F46]">Baris Valid</div>
                  <div className="mt-1 font-mono text-[17px] font-bold text-[#065F46]">
                    {activeGroups.reduce((a, g) => a + g.rows.filter((r) => !r.hasError).length, 0)}
                  </div>
                </div>
                <div className="rounded border border-[#FDE68A] bg-[#FFFBF0] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#92400E]">Warning</div>
                  <div className="mt-1 font-mono text-[17px] font-bold text-[#92400E]">
                    {issues.filter((i) => i.severity === "warning").length}
                  </div>
                </div>
                <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#991B1B]">Error Baris</div>
                  <div className="mt-1 font-mono text-[17px] font-bold text-[#991B1B]">
                    {selectedBlockingErrors.length}
                  </div>
                </div>
              </div>

              {/* Grouped Preview Table by Ticker & Period */}
              <div className="overflow-x-auto rounded border border-[#E2E8F0]">
                <table className="w-full text-left text-[11.5px]">
                  <thead className="bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Emiten</th>
                      <th className="px-3 py-2">Periode</th>
                      <th className="px-3 py-2">Basis</th>
                      <th className="px-3 py-2">Laporan</th>
                      <th className="px-3 py-2 text-right">Baris Valid</th>
                      <th className="px-3 py-2">Status D1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {activeGroups.map((g) => {
                      const conf = conflictsByPeriod[g.periodKey];
                      const validCnt = g.rows.filter((r) => !r.hasError).length;
                      return (
                        <tr key={g.periodKey}>
                          <td className="px-3 py-1.5 font-mono font-bold text-[#172B4D]">{g.ticker}</td>
                          <td className="px-3 py-1.5 font-semibold">{g.periodLabel}</td>
                          <td className="px-3 py-1.5">{basisOverrides[g.periodKey] ?? g.periodBasis}</td>
                          <td className="px-3 py-1.5 font-mono text-[10.5px]">{g.statementTypes.join(", ")}</td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {validCnt}/{g.rows.length}
                          </td>
                          <td className="px-3 py-1.5">
                            {conf?.exists ? (
                              <span className="rounded border border-[#FDE68A] bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                Sudah ada v{conf.existingVersionNo}
                              </span>
                            ) : (
                              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]">
                                Periode Baru (v1)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Validation Messages (Errors + Warnings) */}
              {issues.length > 0 && (
                <div className="max-h-[160px] overflow-y-auto space-y-1.5">
                  {issues.map((iss, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-2 rounded border p-2.5 text-[11.5px] ${
                        iss.severity === "error"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                          : "border-[#FDE68A] bg-[#FFFBF0] text-[#92400E]"
                      }`}
                    >
                      {iss.severity === "error" ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{iss.messageId}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Conflict Policy (Skip / Update / Replace) + Audit Options */}
              <div className="grid grid-cols-1 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">
                    Kebijakan Jika Periode Sudah Ada
                  </label>
                  <select
                    value={conflictPolicy}
                    onChange={(e) => {
                      setConflictPolicy(e.target.value as "skip" | "update" | "replace");
                      setConfirmReplace(false);
                    }}
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                  >
                    <option value="skip">Skip — Lewati periode yang sudah ada (cegah duplikat)</option>
                    <option value="update">Update — Perbarui sebagai revisi baru (v+1 revised)</option>
                    <option value="replace">Replace — Ganti sebagai penyajian kembali (v+1 restated)</option>
                  </select>
                </div>
                <div className="flex items-center pt-4">
                  <label className="inline-flex items-center gap-2 font-medium text-[#172B4D]">
                    <input type="checkbox" checked={isAudited} onChange={(e) => setIsAudited(e.target.checked)} />
                    Laporan Teraudit (Audited)
                  </label>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Catatan Impor</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opsional..."
                    className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                  />
                </div>
                {anySelectedConflict && conflictPolicy === "replace" && (
                  <div className="sm:col-span-3 rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[#991B1B]">
                    <label className="inline-flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={confirmReplace}
                        onChange={(e) => setConfirmReplace(e.target.checked)}
                      />
                      Saya mengonfirmasi penggantian versi aktif (versi lama tetap diarsipkan di riwayat D1).
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 8: PER-PERIOD IMPORT RESULT */}
          {step === 8 && commitResult && (
            <div className="space-y-4">
              <div className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-[#065F46]">
                <div className="flex items-center gap-2 text-[14px] font-semibold">
                  <CheckCircle2 className="h-5 w-5" />
                  Impor Multi-Periode Selesai ({commitResult.totalPeriods} periode diproses)
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded bg-white p-2.5 text-[#172B4D]">
                    <div className="text-[10px] text-[#64748B]">Berhasil Baru</div>
                    <div className="font-mono text-[16px] font-bold text-[#23856D]">{commitResult.insertedPeriods}</div>
                  </div>
                  <div className="rounded bg-white p-2.5 text-[#172B4D]">
                    <div className="text-[10px] text-[#64748B]">Diperbarui</div>
                    <div className="font-mono text-[16px] font-bold text-[#3973B9]">{commitResult.updatedPeriods}</div>
                  </div>
                  <div className="rounded bg-white p-2.5 text-[#172B4D]">
                    <div className="text-[10px] text-[#64748B]">Dilewati (Skip)</div>
                    <div className="font-mono text-[16px] font-bold text-[#64748B]">{commitResult.skippedPeriods}</div>
                  </div>
                  <div className="rounded bg-white p-2.5 text-[#172B4D]">
                    <div className="text-[10px] text-[#64748B]">Gagal</div>
                    <div className="font-mono text-[16px] font-bold text-[#C65353]">{commitResult.failedPeriods}</div>
                  </div>
                  <div className="rounded bg-white p-2.5 text-[#172B4D]">
                    <div className="text-[10px] text-[#64748B]">Total Rasio</div>
                    <div className="font-mono text-[16px] font-bold text-[#172B4D]">{commitResult.totalRatiosComputed}</div>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[#E2E8F0]">
                <table className="w-full text-left text-[11.5px]">
                  <thead className="bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Emiten</th>
                      <th className="px-3 py-2">Periode</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Baris</th>
                      <th className="px-3 py-2 text-right">Rasio</th>
                      <th className="px-3 py-2">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {commitResult.perPeriodResults.map((r) => (
                      <tr key={r.periodKey}>
                        <td className="px-3 py-1.5 font-mono font-bold text-[#172B4D]">{r.ticker}</td>
                        <td className="px-3 py-1.5 font-semibold">{r.periodLabel}</td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              r.status === "inserted"
                                ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                : r.status === "updated"
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                                  : r.status === "skipped"
                                    ? "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]"
                                    : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                            }`}
                          >
                            {r.status}
                            {r.versionNo ? ` · v${r.versionNo}` : ""}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono">{r.rowsSaved}</td>
                        <td className="px-3 py-1.5 text-right font-mono">{r.computedRatiosCount}</td>
                        <td className="px-3 py-1.5 text-[#64748B]">{r.message ?? "Tersimpan & tersinkronisasi"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap gap-2">
                {detectedTickers[0] && (
                  <Link
                    href={`/companies/${encodeURIComponent(detectedTickers[0])}`}
                    onClick={onClose}
                    className="rounded bg-[#172B4D] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#294765]"
                  >
                    Buka Financials IDX:{detectedTickers[0]} →
                  </Link>
                )}
                <Link
                  href="/financial-database"
                  onClick={onClose}
                  className="rounded border border-[#CBD5E1] bg-white px-4 py-2 text-[12px] font-semibold text-[#172B4D] hover:bg-[#F8FAFC]"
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
                  {busy ? "Mendeteksi Periode..." : "Lanjut ke Mapping & Validasi →"}
                </button>
              )}
              {step === 4 && (
                <button
                  type="button"
                  disabled={activeGroups.length === 0}
                  onClick={() => setStep(6)}
                  className="rounded bg-[#172B4D] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#294765] disabled:opacity-50"
                >
                  Lanjut ke Preview &amp; Validasi ({activeGroups.length} periode) →
                </button>
              )}
              {step >= 5 && step <= 7 && (
                <button
                  type="button"
                  disabled={busy || activeGroups.length === 0}
                  onClick={handleCommit}
                  className="rounded bg-[#23856D] px-5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1B6B57] disabled:opacity-50"
                >
                  {busy ? "Menyimpan..." : `Setujui & Simpan ${activeGroups.length} Periode`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
