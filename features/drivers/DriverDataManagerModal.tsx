"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  parseLocaleNumber,
  type DecimalFormatMode,
} from "@/lib/driver-analytics";
import {
  buildDriverObservationsCsvTemplate,
  buildImportErrorReportCsv,
  buildPriorityMacroDriversCsvTemplate,
  parseDriverObservationsFile,
} from "@/lib/driver-import-parser";
import type {
  WorkspaceDriverMaster,
  WorkspaceImportBatch,
  WorkspaceSectorDriverLink,
  WorkspaceSectorSummary,
} from "@/services/driver-service";

interface DriverDataManagerModalProps {
  initialTab?: "master" | "observations" | "curation" | "autosync";
  initialDriverCode?: string;
  initialSectorCode?: string;
  isAdmin: boolean;
  drivers: WorkspaceDriverMaster[];
  sectors: WorkspaceSectorSummary[];
  sectorLinks: WorkspaceSectorDriverLink[];
  importBatches: WorkspaceImportBatch[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface InlineObsRow {
  id: string;
  observationDate: string;
  publicationDate: string;
  valueText: string;
  unit: string;
  revisionReason: string;
}

interface BatchPreviewResult {
  mode: "preview" | "commit";
  batchId: string | null;
  summary: {
    totalRows: number;
    insertedRows: number;
    revisedRows: number;
    skippedRows: number;
    failedRows: number;
  };
  previewRows: Array<{
    rowNumber: number;
    driverCode: string;
    observationDate: string;
    value: number | null;
    unit: string;
    existingValue: number | null;
    nextRevisionNo: number;
    action: string;
    errors: string[];
    note: string;
  }>;
  truncated: boolean;
}

export function DriverDataManagerModal({
  initialTab = "observations",
  initialDriverCode,
  initialSectorCode,
  isAdmin,
  drivers,
  sectors,
  sectorLinks,
  importBatches,
  onClose,
  onSaved,
}: DriverDataManagerModalProps) {
  const [activeTab, setActiveTab] = useState<"master" | "observations" | "curation" | "autosync">(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncResults, setSyncResults] = useState<
    Array<{
      provider: string;
      label: string;
      status: string;
      seriesSynced: number;
      insertedRows: number;
      revisedRows: number;
      skippedRows: number;
      message: string;
    }>
  >([]);

  async function handleRunProviderSync(provider: "all" | "frankfurter_fx" | "worldbank_macro" | "worldbank_commodities") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json()) as {
        data?: { summaryText: string; results: typeof syncResults };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Auto-Sync gagal dijalankan.");
        return;
      }
      setSyncResults(json.data.results);
      onSaved(json.data.summaryText);
    } catch {
      setError("Kesalahan jaringan saat menjalankan Auto-Sync.");
    } finally {
      setBusy(false);
    }
  }

  // ---- TAB 1: MASTER VARIABLE ----
  const initialMaster =
    drivers.find((d) => d.driverCode === initialDriverCode) ?? drivers[0] ?? null;
  const [mCode, setMCode] = useState(initialMaster?.driverCode ?? "");
  const [mName, setMName] = useState(initialMaster?.driverName ?? "");
  const [mLayer, setMLayer] = useState(initialMaster?.layer ?? 1);
  const [mCategory, setMCategory] = useState(initialMaster?.category ?? "Macro");
  const [mGeo, setMGeo] = useState(initialMaster?.geography ?? "Indonesia");
  const [mUnit, setMUnit] = useState(initialMaster?.unit ?? "%");
  const [mFreq, setMFreq] = useState(initialMaster?.frequency ?? "monthly");
  const [mChart, setMChart] = useState(initialMaster?.defaultChartType ?? "line");
  const [mSourceName, setMSourceName] = useState(initialMaster?.sourceName ?? "");
  const [mSourceUrl, setMSourceUrl] = useState(initialMaster?.sourceUrl ?? "");
  const [mDesc, setMDesc] = useState(initialMaster?.description ?? "");

  function loadMasterForEdit(code: string) {
    const found = drivers.find((d) => d.driverCode === code);
    if (!found) {
      setMCode("");
      setMName("");
      setMLayer(1);
      setMCategory("Macro");
      setMGeo("Indonesia");
      setMUnit("%");
      setMFreq("monthly");
      setMChart("line");
      setMSourceName("");
      setMSourceUrl("");
      setMDesc("");
      return;
    }
    setMCode(found.driverCode);
    setMName(found.driverName);
    setMLayer(found.layer);
    setMCategory(found.category);
    setMGeo(found.geography);
    setMUnit(found.unit);
    setMFreq(found.frequency);
    setMChart(found.defaultChartType);
    setMSourceName(found.sourceName ?? "");
    setMSourceUrl(found.sourceUrl ?? "");
    setMDesc(found.description ?? "");
  }

  async function handleSaveMaster(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/master", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          driverCode: mCode.trim().toUpperCase(),
          driverName: mName.trim(),
          layer: Number(mLayer),
          category: mCategory.trim(),
          geography: mGeo.trim(),
          unit: mUnit.trim(),
          frequency: mFreq,
          defaultChartType: mChart,
          sourceName: mSourceName.trim() || null,
          sourceUrl: mSourceUrl.trim() || null,
          description: mDesc.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string }; data?: { action: string; driverCode: string } };
      if (!res.ok) {
        setError(json.error?.message || "Gagal menyimpan master variabel.");
        return;
      }
      onSaved(`Master variabel ${json.data?.driverCode} berhasil ${json.data?.action === "created" ? "ditambahkan" : "diperbarui"}.`);
    } catch {
      setError("Kesalahan jaringan saat menyimpan master variabel.");
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveMaster(code: string, nextArchive: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/master", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driverCode: code, isArchived: nextArchive }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setError(json.error?.message || "Gagal memperbarui status arsip.");
        return;
      }
      onSaved(`Variabel ${code} berhasil ${nextArchive ? "diarsipkan" : "dipulihkan"}.`);
    } finally {
      setBusy(false);
    }
  }

  // ---- TAB 2: OBSERVATIONS & BULK CSV/EXCEL ----
  const defaultObsDriver =
    drivers.find((d) => d.driverCode === initialDriverCode) ?? drivers[0] ?? null;
  const [obsDriverCode, setObsDriverCode] = useState(defaultObsDriver?.driverCode ?? "BI_POLICY_RATE");
  const [obsSourceName, setObsSourceName] = useState(defaultObsDriver?.sourceName ?? "Bank Indonesia");
  const [conflictPolicy, setConflictPolicy] = useState<"skip" | "revise">("revise");
  const [decimalMode, setDecimalMode] = useState<DecimalFormatMode>("auto");
  const [inlineRows, setInlineRows] = useState<InlineObsRow[]>([
    {
      id: "row-1",
      observationDate: "",
      publicationDate: "",
      valueText: "",
      unit: defaultObsDriver?.unit ?? "%",
      revisionReason: "",
    },
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [pendingCommitPayload, setPendingCommitPayload] = useState<
    Array<{
      rowNumber: number;
      driverCode: string;
      observationDate: string;
      publicationDate: string | null;
      value: number | null;
      unit: string;
      sourceName: string | null;
      revisionReason: string | null;
      dataType: "reported";
    }>
  >([]);
  const [previewResult, setPreviewResult] = useState<BatchPreviewResult | null>(null);

  function handleSelectObsDriver(code: string) {
    setObsDriverCode(code);
    const found = drivers.find((d) => d.driverCode === code);
    if (found) {
      setObsSourceName(found.sourceName || "Verified Source");
      setInlineRows((prev) => prev.map((r) => ({ ...r, unit: found.unit })));
    }
  }

  function addInlineRow() {
    const found = drivers.find((d) => d.driverCode === obsDriverCode);
    setInlineRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${prev.length + 1}`,
        observationDate: "",
        publicationDate: "",
        valueText: "",
        unit: found?.unit ?? "%",
        revisionReason: "",
      },
    ]);
  }

  async function runServerPreview(
    rows: typeof pendingCommitPayload,
    filename: string | null
  ) {
    setBusy(true);
    setError(null);
    setPreviewResult(null);
    setPendingCommitPayload(rows);
    setUploadedFilename(filename);

    try {
      const res = await fetch("/api/v1/admin/drivers/observations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          conflictPolicy,
          sourceName: obsSourceName.trim() || "Manual Editor Input",
          filename,
          rows,
        }),
      });
      const json = (await res.json()) as {
        data?: BatchPreviewResult;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal memvalidasi observasi di server.");
        return;
      }
      setPreviewResult(json.data);
    } catch {
      setError("Kesalahan jaringan saat memvalidasi preview observasi.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewInlineRows() {
    const filled = inlineRows.filter((r) => r.observationDate.trim() || r.valueText.trim());
    if (filled.length === 0) {
      setError("Isi minimal 1 baris tanggal observasi dan nilai.");
      return;
    }

    const payload: typeof pendingCommitPayload = [];
    for (let i = 0; i < filled.length; i++) {
      const r = filled[i];
      const parsedNum = parseLocaleNumber(r.valueText, decimalMode);
      if (!parsedNum.valid) {
        setError(`Baris ${i + 1}: ${parsedNum.error}`);
        return;
      }
      payload.push({
        rowNumber: i + 1,
        driverCode: obsDriverCode,
        observationDate: r.observationDate.trim(),
        publicationDate: r.publicationDate.trim() || null,
        value: parsedNum.value,
        unit: r.unit.trim(),
        sourceName: obsSourceName.trim() || null,
        revisionReason: r.revisionReason.trim() || null,
        dataType: "reported",
      });
    }
    await runServerPreview(payload, null);
  }

  async function handleFileUpload(file: File) {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseDriverObservationsFile(file.name, buf, decimalMode);
      if (parsed.rows.length === 0) {
        setError("File CSV/Excel tidak memiliki baris observasi yang terbaca.");
        return;
      }
      const rows = parsed.rows.map((r) => ({
        rowNumber: r.rowNumber,
        driverCode: r.driverCode,
        observationDate: r.observationDate,
        publicationDate: r.publicationDate,
        value: r.value,
        unit: r.unit,
        sourceName: r.sourceName || obsSourceName.trim() || null,
        revisionReason: r.revisionReason,
        dataType: "reported" as const,
      }));
      await runServerPreview(rows, file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membaca file import.");
    }
  }

  async function handleCommitObservations() {
    if (!previewResult || pendingCommitPayload.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/observations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "commit",
          conflictPolicy,
          sourceName: obsSourceName.trim() || "Manual Editor Input",
          filename: uploadedFilename,
          rows: pendingCommitPayload,
        }),
      });
      const json = (await res.json()) as {
        data?: BatchPreviewResult;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal menyimpan observasi.");
        return;
      }
      const s = json.data.summary;
      onSaved(
        `Observasi tersimpan: +${s.insertedRows} baru, ~${s.revisedRows} revisi eksplisit, ${s.skippedRows} dilewati, ${s.failedRows} error.`
      );
    } catch {
      setError("Kesalahan jaringan saat menyimpan observasi.");
    } finally {
      setBusy(false);
    }
  }

  function downloadCsvFile(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---- TAB 3: SECTOR CURATION ----
  const [cSector, setCSector] = useState(initialSectorCode || sectors[0]?.code || "40");
  const [cDriver, setCDriver] = useState(initialDriverCode || drivers[0]?.driverCode || "BI_POLICY_RATE");
  const existingLink = sectorLinks.find(
    (l) => l.sectorCode === cSector && l.driverCode === cDriver
  );
  const [cRelevance, setCRelevance] = useState<"primary" | "secondary" | "contextual">(
    existingLink?.importance ?? "primary"
  );
  const [cDirection, setCDirection] = useState<"positive" | "negative" | "mixed">(
    (existingLink?.impactDirection as "positive" | "negative" | "mixed") ?? "mixed"
  );
  const [cScenario, setCScenario] = useState(existingLink?.scenarioText ?? "");
  const [cTarget, setCTarget] = useState(existingLink?.targetMetricText ?? "");
  const [cLag, setCLag] = useState(existingLink?.lagText ?? "");
  const [cNote, setCNote] = useState(existingLink?.analyticalNote ?? "");
  const [cEvidence, setCEvidence] = useState(existingLink?.evidenceNote ?? "");
  const [cStatus, setCStatus] = useState<"draft" | "reviewed">(existingLink?.reviewStatus ?? "draft");

  function syncCurationFields(sec: string, drv: string) {
    setCSector(sec);
    setCDriver(drv);
    const found = sectorLinks.find((l) => l.sectorCode === sec && l.driverCode === drv);
    setCRelevance(found?.importance ?? "primary");
    setCDirection((found?.impactDirection as "positive" | "negative" | "mixed") ?? "mixed");
    setCScenario(found?.scenarioText ?? "");
    setCTarget(found?.targetMetricText ?? "");
    setCLag(found?.lagText ?? "");
    setCNote(found?.analyticalNote ?? "");
    setCEvidence(found?.evidenceNote ?? "");
    setCStatus(found?.reviewStatus ?? "draft");
  }

  async function handleSaveCuration(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/sector-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sectorCode: cSector,
          driverCode: cDriver,
          importance: cRelevance,
          impactDirection: cDirection,
          scenarioText: cScenario.trim() || null,
          targetMetricText: cTarget.trim() || null,
          lagText: cLag.trim() || null,
          analyticalNote: cNote.trim() || null,
          evidenceNote: cEvidence.trim() || null,
          reviewStatus: cStatus,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setError(json.error?.message || "Gagal menyimpan kurasi sektor.");
        return;
      }
      onSaved(`Kurasi ${cDriver} pada sektor ${cSector} berhasil disimpan (${cStatus === "reviewed" ? "Ditinjau" : "Draft"}).`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="driver-manager-modal-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#0B1221] px-5 py-3.5 text-white">
          <div>
            <h2 id="driver-manager-modal-title" className="text-[15px] font-semibold">
              Kelola Data Economic Drivers (Editor &amp; Admin)
            </h2>
            <p className="text-[11px] text-slate-300">
              Validasi server, deteksi ketidakcocokan satuan, kebijakan revisi eksplisit (tanpa menimpa histori), dan audit log otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Kelola Data"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Editor Area Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#E6ECF5] bg-[#F8FAFD] px-5 py-2">
          {(
            [
              { id: "master", label: `1. Master Variabel (${drivers.length})` },
              { id: "observations", label: "2. Observasi & Import Massal" },
              { id: "curation", label: `3. Kurasi Hubungan Sektor (${sectorLinks.length})` },
              { id: "autosync", label: "4. Auto-Sync Resmi (21 Seri)" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setError(null);
              }}
              className={`rounded px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-[#0B1221] text-white"
                  : "text-[#475569] hover:bg-[#E6ECF5]/60"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-start gap-2 rounded border border-[#E11D48]/40 bg-[#FFF5F5] px-3 py-2 text-[12px] text-[#A83838]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB 1: MASTER VARIABEL */}
          {activeTab === "master" && (
            <form onSubmit={handleSaveMaster} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <span className="font-semibold text-[#0B1221]">Pilih Variabel untuk Edit atau Buat Baru:</span>
                  <select
                    value={drivers.some((d) => d.driverCode === mCode) ? mCode : ""}
                    onChange={(e) => loadMasterForEdit(e.target.value)}
                    className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px]"
                  >
                    <option value="">+ Buat Variabel Baru</option>
                    {drivers.map((d) => (
                      <option key={d.driverCode} value={d.driverCode}>
                        {d.driverCode} — {d.driverName} {d.isArchived ? "(Arsip)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {isAdmin && drivers.some((d) => d.driverCode === mCode) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const current = drivers.find((d) => d.driverCode === mCode);
                      if (current) void handleArchiveMaster(current.driverCode, !current.isArchived);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#FFFBF0]"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {drivers.find((d) => d.driverCode === mCode)?.isArchived ? "Pulihkan" : "Arsipkan"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Kode Variabel *</label>
                  <input
                    required
                    value={mCode}
                    onChange={(e) => setMCode(e.target.value.toUpperCase())}
                    placeholder="BI_POLICY_RATE"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[12px] uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Nama Variabel *</label>
                  <input
                    required
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="Bank Indonesia Policy Rate (BI-Rate)"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Layer (L1–L4)</label>
                  <select
                    value={mLayer}
                    onChange={(e) => setMLayer(Number(e.target.value))}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value={1}>L1 · Makro &amp; Global</option>
                    <option value={2}>L2 · Sektor &amp; Regulasi</option>
                    <option value={3}>L3 · Ekonomi Industri</option>
                    <option value={4}>L4 · KPI Operasional</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Kategori *</label>
                  <input
                    required
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value)}
                    placeholder="Monetary Policy / Commodity / Policy"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Geografi</label>
                  <input
                    value={mGeo}
                    onChange={(e) => setMGeo(e.target.value)}
                    placeholder="Indonesia / Global"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Satuan (Unit) *</label>
                  <input
                    required
                    value={mUnit}
                    onChange={(e) => setMUnit(e.target.value)}
                    placeholder="% / IDR/USD / USD/tonne"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Frekuensi *</label>
                  <select
                    value={mFreq}
                    onChange={(e) => setMFreq(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="daily">Harian (daily)</option>
                    <option value="weekly">Mingguan (weekly)</option>
                    <option value="monthly">Bulanan (monthly)</option>
                    <option value="quarterly">Kuartalan (quarterly)</option>
                    <option value="annual">Tahunan (annual)</option>
                    <option value="event">Peristiwa (event)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Grafik Default</label>
                  <select
                    value={mChart}
                    onChange={(e) => setMChart(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="line">Line</option>
                    <option value="bar">Bar</option>
                    <option value="step">Step</option>
                    <option value="area">Area</option>
                    <option value="timeline">Timeline (Event)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Nama Sumber Resmi</label>
                  <input
                    value={mSourceName}
                    onChange={(e) => setMSourceName(e.target.value)}
                    placeholder="Bank Indonesia / BPS / ICE Newcastle"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">URL Sumber</label>
                  <input
                    type="url"
                    value={mSourceUrl}
                    onChange={(e) => setMSourceUrl(e.target.value)}
                    placeholder="https://www.bi.go.id"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Definisi &amp; Cakupan</label>
                  <textarea
                    rows={2}
                    value={mDesc}
                    onChange={(e) => setMDesc(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-[#0B1221] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {busy ? "Menyimpan..." : "Simpan Master Variabel"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: OBSERVATIONS & BULK IMPORT */}
          {activeTab === "observations" && (
            <div className="space-y-4">
              {/* Shared Controls */}
              <div className="grid grid-cols-1 gap-3 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3 md:grid-cols-4">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[#475569]">
                    Variabel Target (Untuk Input Tabel Langsung)
                  </label>
                  <select
                    value={obsDriverCode}
                    onChange={(e) => handleSelectObsDriver(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    {drivers
                      .filter((d) => !d.isArchived)
                      .map((d) => (
                        <option key={d.driverCode} value={d.driverCode}>
                          {d.driverCode} — {d.driverName} ({d.unit})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[#475569]">
                    Sumber Data
                  </label>
                  <input
                    value={obsSourceName}
                    onChange={(e) => setObsSourceName(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[#475569]">
                    Kebijakan Konflik Tanggal
                  </label>
                  <select
                    value={conflictPolicy}
                    onChange={(e) => setConflictPolicy(e.target.value as "skip" | "revise")}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="skip">Lewati Konflik (Skip)</option>
                    <option value="revise">Buat Revisi Baru (v+1)</option>
                  </select>
                </div>
              </div>

              {/* Multi-Row Inline Editable Grid */}
              <div className="rounded-md border border-[#E6ECF5]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2">
                  <span className="text-[12px] font-semibold text-[#0B1221]">
                    Input Cepat / Tabel Edit Multi-Baris
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[#64748B]">Format Desimal:</span>
                    <select
                      value={decimalMode}
                      onChange={(e) => setDecimalMode(e.target.value as DecimalFormatMode)}
                      className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px]"
                    >
                      <option value="auto">Otomatis</option>
                      <option value="dot">Titik (5.75)</option>
                      <option value="comma">Koma ID (5,75)</option>
                    </select>
                    <button
                      type="button"
                      onClick={addInlineRow}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-medium text-[#0B1221] hover:bg-[#EBF2FA]"
                    >
                      <Plus className="h-3 w-3" /> Baris
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-[#E6ECF5] bg-white text-[10px] font-semibold uppercase text-[#64748B]">
                        <th className="px-2.5 py-2">Tanggal Observasi *</th>
                        <th className="px-2.5 py-2">Tanggal Publikasi</th>
                        <th className="px-2.5 py-2">Nilai Aktual *</th>
                        <th className="px-2.5 py-2">Satuan *</th>
                        <th className="px-2.5 py-2">Alasan / Catatan Revisi</th>
                        <th className="px-2.5 py-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF5]">
                      {inlineRows.map((row) => (
                        <tr key={row.id}>
                          <td className="p-1.5">
                            <input
                              type="date"
                              value={row.observationDate}
                              onChange={(e) =>
                                setInlineRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, observationDate: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-[11px]"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="date"
                              value={row.publicationDate}
                              onChange={(e) =>
                                setInlineRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, publicationDate: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-[11px]"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.valueText}
                              placeholder="5.75"
                              onChange={(e) =>
                                setInlineRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, valueText: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-[#CBD5E1] px-2 py-1 font-mono text-[11px]"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) =>
                                setInlineRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, unit: e.target.value } : r))
                                )
                              }
                              className="w-24 rounded border border-[#CBD5E1] px-2 py-1 font-mono text-[11px]"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.revisionReason}
                              placeholder="Rilis resmi / koreksi revisi..."
                              onChange={(e) =>
                                setInlineRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, revisionReason: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-[#CBD5E1] px-2 py-1 text-[11px]"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            {inlineRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setInlineRows((prev) => prev.filter((r) => r.id !== row.id))}
                                className="text-[#94A3B8] hover:text-[#A83838]"
                                aria-label="Hapus baris"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end border-t border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePreviewInlineRows}
                    className="rounded bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                  >
                    Validasi &amp; Preview Tabel
                  </button>
                </div>
              </div>

              {/* Bulk CSV / Excel Upload */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center hover:border-[#2563EB]"
                >
                  <Upload className="h-6 w-6 text-[#2563EB]" />
                  <div className="mt-1.5 text-[12px] font-semibold text-[#0B1221]">
                    Import Massal CSV atau Excel (.xlsx)
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    Klik untuk pilih file observasi (kolom: variable_code, observation_date, value, unit, source).
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = "";
                    }}
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadCsvFile(
                          "driver_observations_template.csv",
                          buildDriverObservationsCsvTemplate()
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:bg-[#EBF2FA]"
                    >
                      <Download className="h-3 w-3 text-[#2563EB]" /> Template Umum CSV
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadCsvFile(
                          "ieq_priority_8_macro_drivers_template.csv",
                          buildPriorityMacroDriversCsvTemplate()
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#059669]/50 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#166534] hover:bg-[#D1FAE5]"
                    >
                      <Download className="h-3 w-3 text-[#059669]" /> Template 8 Driver Prioritas
                    </button>
                  </div>
                </div>

                {/* Recent Batch History */}
                <div className="rounded-md border border-[#E6ECF5] p-3">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0B1221]">
                    <FileSpreadsheet className="h-4 w-4 text-[#059669]" />
                    Riwayat Batch Import ({importBatches.length})
                  </div>
                  <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto text-[11px]">
                    {importBatches.length === 0 ? (
                      <p className="text-[#64748B]">Belum ada riwayat batch import.</p>
                    ) : (
                      importBatches.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#0B1221]">
                              {b.filename || b.sourceName}
                            </div>
                            <div className="text-[10px] text-[#64748B]">{b.createdAt.slice(0, 16).replace("T", " ")}</div>
                          </div>
                          <div className="font-mono text-[10px] tabular-nums whitespace-nowrap">
                            <span className="text-[#059669]">+{b.insertedRows}</span>{" "}
                            <span className="text-[#2563EB]">~{b.revisedRows}</span>{" "}
                            <span className="text-[#A83838]">!{b.failedRows}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Server Validation Preview Table */}
              {previewResult && (
                <div className="space-y-2 rounded-md border border-[#2563EB]/40 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="rounded bg-[#ECFDF5] px-2 py-0.5 text-[#166534]">
                        Baru: +{previewResult.summary.insertedRows}
                      </span>
                      <span className="rounded bg-[#EBF2FA] px-2 py-0.5 text-[#1D4ED8]">
                        Revisi (v+1): ~{previewResult.summary.revisedRows}
                      </span>
                      <span className="rounded bg-[#FFFBF0] px-2 py-0.5 text-[#8F6412]">
                        Dilewati: {previewResult.summary.skippedRows}
                      </span>
                      <span className="rounded bg-[#FFF5F5] px-2 py-0.5 text-[#A83838]">
                        Invalid: {previewResult.summary.failedRows}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {previewResult.summary.failedRows > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsvFile(
                              "driver_import_errors.csv",
                              buildImportErrorReportCsv(previewResult.previewRows)
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#E11D48]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#A83838] hover:bg-[#FFF5F5]"
                        >
                          <Download className="h-3 w-3" /> Laporan Error
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          busy ||
                          previewResult.summary.insertedRows + previewResult.summary.revisedRows === 0
                        }
                        onClick={handleCommitObservations}
                        className="ieq-press inline-flex items-center gap-1 rounded-[9px] bg-[#059669] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {busy
                          ? "Menyimpan..."
                          : `Simpan ${previewResult.summary.insertedRows + previewResult.summary.revisedRows} Baris Valid`}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-auto rounded border border-[#E6ECF5]">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead className="sticky top-0 bg-[#F8FAFD] text-[10px] uppercase text-[#64748B]">
                        <tr className="border-b border-[#E6ECF5]">
                          <th className="px-2 py-1.5">#</th>
                          <th className="px-2 py-1.5">Variabel</th>
                          <th className="px-2 py-1.5">Tanggal</th>
                          <th className="px-2 py-1.5">Nilai &amp; Unit</th>
                          <th className="px-2 py-1.5">Status / Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECF5]">
                        {previewResult.previewRows.map((r) => (
                          <tr key={`${r.rowNumber}-${r.driverCode}-${r.observationDate}`}>
                            <td className="px-2 py-1 font-mono text-[#64748B]">{r.rowNumber}</td>
                            <td className="px-2 py-1 font-mono font-semibold text-[#0B1221]">{r.driverCode}</td>
                            <td className="px-2 py-1 font-mono">{r.observationDate}</td>
                            <td className="px-2 py-1 font-mono tabular-nums">
                              {r.value ?? "NULL"} {r.unit}
                            </td>
                            <td className="px-2 py-1">
                              {r.errors.length > 0 ? (
                                <span className="text-[#A83838]">{r.errors.join("; ")}</span>
                              ) : (
                                <span className="text-[#166534]">{r.note}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: KURASI HUBUNGAN SEKTOR */}
          {activeTab === "curation" && (
            <form onSubmit={handleSaveCuration} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Sektor GICS *</label>
                  <select
                    value={cSector}
                    onChange={(e) => syncCurationFields(e.target.value, cDriver)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    {sectors.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Variabel Driver *</label>
                  <select
                    value={cDriver}
                    onChange={(e) => syncCurationFields(cSector, e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    {drivers
                      .filter((d) => !d.isArchived)
                      .map((d) => (
                        <option key={d.driverCode} value={d.driverCode}>
                          {d.driverName} ({d.driverCode})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Tingkat Relevansi *</label>
                  <select
                    value={cRelevance}
                    onChange={(e) => setCRelevance(e.target.value as "primary" | "secondary" | "contextual")}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="primary">Utama (Primary)</option>
                    <option value="secondary">Pendukung (Secondary)</option>
                    <option value="contextual">Kondisional (Contextual)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Arah Dampak (Terhadap Target)</label>
                  <select
                    value={cDirection}
                    onChange={(e) => setCDirection(e.target.value as "positive" | "negative" | "mixed")}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="positive">Positif</option>
                    <option value="negative">Negatif</option>
                    <option value="mixed">Campuran</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Skenario</label>
                  <input
                    value={cScenario}
                    onChange={(e) => setCScenario(e.target.value)}
                    placeholder="Contoh: Kenaikan BI-Rate"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Target Metrik</label>
                  <input
                    value={cTarget}
                    onChange={(e) => setCTarget(e.target.value)}
                    placeholder="Contoh: Cost of Funds & NIM"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Estimasi Lag (Opsional — Kosongkan Jika Belum Ada Dasar)</label>
                  <input
                    value={cLag}
                    onChange={(e) => setCLag(e.target.value)}
                    placeholder="Contoh: 1Q atau kosong"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Status Peninjauan</label>
                  <select
                    value={cStatus}
                    onChange={(e) => setCStatus(e.target.value as "draft" | "reviewed")}
                    className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="draft">Draft (Kandidat Analitis)</option>
                    <option value="reviewed">Ditinjau (Reviewed)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Penjelasan Mekanisme Ekonomi</label>
                  <textarea
                    rows={2}
                    value={cNote}
                    onChange={(e) => setCNote(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-[#475569]">Bukti / Sumber Catatan (Opsional)</label>
                  <input
                    value={cEvidence}
                    onChange={(e) => setCEvidence(e.target.value)}
                    placeholder="Referensi riset, rilis BI/BPS, atau laporan emiten"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-[#0B1221] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {busy ? "Menyimpan..." : "Simpan Kurasi Sektor"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: AUTO-SYNC OFFICIAL SOURCES */}
          {activeTab === "autosync" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#059669]/30 bg-[#ECFDF5] p-4">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#166534]">
                    Sinkronisasi Otomatis Sumber Resmi (Tanpa API Key Berbayar)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#166534]/90">
                    Menarik data aktual langsung dari ECB/Frankfurter FX, World Bank Open Data (Indonesia), dan World Bank Commodity Pink Sheet (15 komoditas global) melalui pipeline validasi &amp; revisi permanen.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRunProviderSync("all")}
                  className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
                  {busy ? "Menarik Data Aktual..." : "Sync Semua Sekarang (21 Seri)"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {[
                  {
                    id: "frankfurter_fx" as const,
                    title: "ECB / Frankfurter Official FX",
                    desc: "Kurs USD/IDR resmi harian & akhir bulan (2021–terbaru).",
                    count: "1 seri (USD_IDR_RATE)",
                  },
                  {
                    id: "worldbank_macro" as const,
                    title: "World Bank Open Data (IDN)",
                    desc: "PDB Riil, Inflasi IHK, M2, Penetrasi Internet, Demografi 65+.",
                    count: "5 seri makro Indonesia",
                  },
                  {
                    id: "worldbank_commodities" as const,
                    title: "World Bank Commodity Pink Sheet",
                    desc: "Brent, WTI, Newcastle Coal, LNG, Nickel, Copper, Gold, Tin, CPO, Wheat, Corn, Soymeal, Sugar, Cocoa, Coffee.",
                    count: "15 seri komoditas (2021–terbaru)",
                  },
                ].map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3.5"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-[#0B1221]">{p.title}</div>
                      <div className="mt-1 text-[11px] text-[#475569]">{p.desc}</div>
                      <div className="mt-2 font-mono text-[10px] font-semibold text-[#2563EB]">{p.count}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRunProviderSync(p.id)}
                      className="mt-3 inline-flex items-center justify-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:bg-[#EBF2FA] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" /> Sync Provider Ini
                    </button>
                  </div>
                ))}
              </div>

              {syncResults.length > 0 && (
                <div className="space-y-1.5 rounded border border-[#E6ECF5] p-3 text-[11px]">
                  <div className="font-semibold text-[#0B1221]">Hasil Sinkronisasi Terakhir:</div>
                  {syncResults.map((r) => (
                    <div key={r.provider} className="flex items-center justify-between border-t border-[#F1F5F9] pt-1.5">
                      <span className="font-medium text-[#0B1221]">{r.label}</span>
                      <span className={r.status === "succeeded" ? "text-[#166534]" : "text-[#A83838]"}>
                        {r.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
