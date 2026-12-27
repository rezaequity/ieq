"use client";

import { useState } from "react";
import { CheckCircle2, FileSpreadsheet, ImagePlus, Plus, Trash2, Upload, X } from "lucide-react";
import {
  ALL_SECTOR_MODULES,
  INDONESIA_PROVINCE_CENTROIDS,
  SECTOR_MODULE_CONFIGS,
  type CoordinatePrecision,
  type ResearchDatasetType,
  type SectorModuleKey,
} from "@/lib/company-research";
import { compressLogoFileInBrowser } from "@/lib/logo-optimizer";
import { IndonesiaAssetMap } from "@/features/company/IndonesiaAssetMap";
import { ResearchTemplateDownloadControl } from "@/components/company/ResearchTemplateDownloadControl";

interface ManagerModalProps {
  ticker: string;
  companyName: string;
  primaryModule: SectorModuleKey;
  initialTab?: "assets" | "permits" | "products" | "kpis" | "import";
  existingAssets: Array<{ id: string; assetCode: string; assetName: string; version: number }>;
  existingProducts: Array<{ id: string; productCode: string; productName: string; version: number }>;
  onClose: () => void;
  onSaved: () => void;
}

type ManagerTab = "assets" | "permits" | "products" | "kpis" | "import";

interface KpiDraftRow {
  metricCode: string;
  metricLabel: string;
  periodDate: string;
  periodLabel: string;
  periodType: "annual" | "quarterly" | "monthly" | "point_in_time";
  value: string;
  unit: string;
  sourceName: string;
}

export function CompanyResearchManagerModal({
  ticker,
  companyName,
  primaryModule,
  initialTab = "assets",
  existingAssets,
  existingProducts,
  onClose,
  onSaved,
}: ManagerModalProps) {
  const [tab, setTab] = useState<ManagerTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const sectorCfg = SECTOR_MODULE_CONFIGS[primaryModule];

  // 1. Asset form state
  const [assetCode, setAssetCode] = useState("");
  const [assetName, setAssetName] = useState("");
  const [assetType, setAssetType] = useState(sectorCfg.assetTypes[0] ?? "Fasilitas Operasi");
  const [assetSectorMod, setAssetSectorMod] = useState<SectorModuleKey>(primaryModule);
  const [commodityOrFocus, setCommodityOrFocus] = useState("");
  const [assetStatus, setAssetStatus] = useState("operating");
  const [province, setProvince] = useState("");
  const [regencyCity, setRegencyCity] = useState("");
  const [coordPrecision, setCoordPrecision] = useState<CoordinatePrecision>("approximate");
  const [latStr, setLatStr] = useState("");
  const [lngStr, setLngStr] = useState("");
  const [capacityStr, setCapacityStr] = useState("");
  const [capacityUnit, setCapacityUnit] = useState("");
  const [ownershipStr, setOwnershipStr] = useState("");
  const [assetSource, setAssetSource] = useState("Laporan Tahunan / Public Expose");
  const [assetAsOf, setAssetAsOf] = useState(new Date().toISOString().slice(0, 10));

  // 2. Permit form state
  const [permitType, setPermitType] = useState(sectorCfg.permitTypes[0] ?? "Izin Usaha");
  const [permitNumber, setPermitNumber] = useState("");
  const [permitAssetId, setPermitAssetId] = useState("");
  const [issuingAuthority, setIssuingAuthority] = useState("");
  const [holderEntity, setHolderEntity] = useState(companyName);
  const [areaStr, setAreaStr] = useState("");
  const [areaUnit, setAreaUnit] = useState("ha");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [permitStatus, setPermitStatus] = useState("active");
  const [permitSource, setPermitSource] = useState("Laporan Tahunan / MODI / OJK");

  // 3. Product form state + optional R2 photo
  const [productCode, setProductCode] = useState("");
  const [productName, setProductName] = useState("");
  const [brandName, setBrandName] = useState("");
  const [productCategory, setProductCategory] = useState(sectorCfg.productCategories[0] ?? "Produk Utama");
  const [targetMarket, setTargetMarket] = useState("");
  const [revShareStr, setRevShareStr] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [productSource, setProductSource] = useState("Website Resmi / Laporan Tahunan");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [usageRights, setUsageRights] = useState("official_press_kit");

  // 4. Multi-row Operating KPI state
  const [kpiSource, setKpiSource] = useState("Laporan Tahunan / Paparan Publik");
  const [kpiPolicy, setKpiPolicy] = useState<"revise" | "skip">("revise");
  const [kpiRows, setKpiRows] = useState<KpiDraftRow[]>(() =>
    sectorCfg.recommendedKpis.slice(0, 3).map((k) => ({
      metricCode: k.code,
      metricLabel: k.label,
      periodDate: `${new Date().getFullYear() - 1}-12-31`,
      periodLabel: `FY${new Date().getFullYear() - 1}`,
      periodType: "annual",
      value: "",
      unit: k.unit,
      sourceName: "Laporan Tahunan",
    }))
  );

  // 5. Bulk Import CSV/Excel state
  const [importDataset, setImportDataset] = useState<ResearchDatasetType>("operating_kpis");
  const [importPolicy, setImportPolicy] = useState<"revise" | "skip">("revise");
  const [importSource, setImportSource] = useState("Bulk Import Riset");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importCsvText, setImportCsvText] = useState("");
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    insertedRows: number;
    revisedRows: number;
    skippedRows: number;
    failedRows: number;
    parseErrors?: Array<{ rowNumber: number; message: string }>;
  } | null>(null);

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSaving(true);
    try {
      const lat = coordPrecision === "administrative_only" || !latStr.trim() ? null : Number(latStr);
      const lng = coordPrecision === "administrative_only" || !lngStr.trim() ? null : Number(lngStr);
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/assets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetCode: assetCode.trim() || assetName.trim(),
          assetName: assetName.trim(),
          assetType,
          sectorModule: assetSectorMod,
          commodityOrFocus: commodityOrFocus.trim() || null,
          status: assetStatus,
          province: province.trim() || null,
          regencyCity: regencyCity.trim() || null,
          latitude: lat,
          longitude: lng,
          coordinatePrecision: coordPrecision,
          capacityValue: capacityStr.trim() ? Number(capacityStr) : null,
          capacityUnit: capacityUnit.trim() || null,
          ownershipPct: ownershipStr.trim() ? Number(ownershipStr) : null,
          sourceName: assetSource.trim() || null,
          asOfDate: assetAsOf || null,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string }; data?: { mode?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Gagal menyimpan aset.");
      setSuccessMsg(`Aset "${assetName}" berhasil disimpan (${json.data?.mode ?? "saved"}).`);
      setAssetCode("");
      setAssetName("");
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/permits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: permitAssetId || null,
          permitType,
          permitNumber: permitNumber.trim(),
          issuingAuthority: issuingAuthority.trim() || null,
          holderEntity: holderEntity.trim() || null,
          areaValue: areaStr.trim() ? Number(areaStr) : null,
          areaUnit: areaUnit.trim() || null,
          issueDate: issueDate || null,
          expiryDate: expiryDate || null,
          status: permitStatus,
          sourceName: permitSource.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Gagal menyimpan izin.");
      setSuccessMsg(`Izin "${permitNumber}" berhasil disimpan.`);
      setPermitNumber("");
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productCode: productCode.trim() || productName.trim(),
          productName: productName.trim(),
          brandName: brandName.trim() || null,
          category: productCategory,
          targetMarket: targetMarket.trim() || null,
          revenueSharePct: revShareStr.trim() ? Number(revShareStr) : null,
          description: productDesc.trim() || null,
          sourceName: productSource.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string }; data?: { id?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Gagal menyimpan produk.");

      if (mediaFile && json.data?.id) {
        const compressed = await compressLogoFileInBrowser(mediaFile, 640);
        const form = new FormData();
        form.append("file", new File([compressed.blob], compressed.filename, { type: compressed.mimeType }));
        form.append("entityType", "product");
        form.append("entityId", json.data.id);
        form.append("usageRights", usageRights);
        form.append("caption", productName.trim());
        if (compressed.width) form.append("width", String(compressed.width));
        if (compressed.height) form.append("height", String(compressed.height));
        const upRes = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/media`, {
          method: "POST",
          body: form,
        });
        if (!upRes.ok) {
          const upJson = (await upRes.json()) as { error?: { message?: string } };
          throw new Error(`Produk tersimpan, namun upload foto gagal: ${upJson.error?.message ?? "error"}`);
        }
      }

      setSuccessMsg(`Produk "${productName}" berhasil disimpan${mediaFile ? " beserta foto R2" : ""}.`);
      setProductCode("");
      setProductName("");
      setMediaFile(null);
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKpis = async (mode: "dry_run" | "commit") => {
    resetMessages();
    const filled = kpiRows.filter((r) => r.metricCode.trim() && r.value.trim() !== "");
    if (filled.length === 0) {
      setErrorMsg("Isi minimal 1 baris nilai KPI sebelum menyimpan.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/operating-kpis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          conflictPolicy: kpiPolicy,
          sourceName: kpiSource.trim() || "Input Manual",
          rows: filled.map((r) => ({
            sectorModule: primaryModule,
            metricCode: r.metricCode.trim(),
            metricLabel: r.metricLabel.trim() || r.metricCode.trim(),
            periodDate: r.periodDate.trim(),
            periodLabel: r.periodLabel.trim() || r.periodDate.trim(),
            periodType: r.periodType,
            value: Number(r.value),
            unit: r.unit.trim(),
            sourceName: r.sourceName.trim() || kpiSource.trim() || "Input Manual",
          })),
        }),
      });
      const json = (await res.json()) as {
        error?: { message?: string };
        data?: { insertedRows: number; revisedRows: number; skippedRows: number };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Gagal memproses KPI.");
      setSuccessMsg(
        `${mode === "dry_run" ? "[Dry-Run] " : ""}Selesai: ${json.data?.insertedRows ?? 0} baru, ${json.data?.revisedRows ?? 0} revisi, ${json.data?.skippedRows ?? 0} dilewati.`
      );
      if (mode === "commit") onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async (mode: "dry_run" | "commit") => {
    resetMessages();
    if (!importFile && !importCsvText.trim()) {
      setErrorMsg("Pilih file CSV/Excel (.xlsx) atau tempel teks CSV terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      let res: Response;
      if (importFile) {
        const form = new FormData();
        form.append("file", importFile);
        form.append("datasetType", importDataset);
        form.append("mode", mode);
        form.append("conflictPolicy", importPolicy);
        form.append("sourceName", importSource.trim() || "Bulk File Import");
        res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/import`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            datasetType: importDataset,
            mode,
            conflictPolicy: importPolicy,
            sourceName: importSource.trim() || "Paste CSV Import",
            filename: `${ticker}_${importDataset}.csv`,
            csvText: importCsvText,
          }),
        });
      }
      const json = (await res.json()) as {
        error?: { message?: string };
        data?: {
          totalRows: number;
          insertedRows: number;
          revisedRows: number;
          skippedRows: number;
          failedRows: number;
          parseErrors?: Array<{ rowNumber: number; message: string }>;
        };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Bulk import gagal.");
      setImportPreview(json.data ?? null);
      setSuccessMsg(
        mode === "dry_run"
          ? `Dry-Run selesai: ${json.data?.totalRows ?? 0} baris dicek (${json.data?.failedRows ?? 0} error).`
          : `Import tersimpan: ${json.data?.insertedRows ?? 0} baru, ${json.data?.revisedRows ?? 0} diperbarui.`
      );
      if (mode === "commit") onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan import.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#0B1221] px-4 py-3 text-white">
          <div>
            <div className="text-[14px] font-semibold">
              Kelola Data Riset Perusahaan — IDX:{ticker} ({companyName})
            </div>
            <div className="text-[11px] text-[#CBD5E1]">
              Modul utama: {sectorCfg.titleId} · Setiap perubahan dicatat pada jejak audit &amp; revisi
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 5-Step Workflow Strip */}
        <div className="hidden sm:flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2 text-[11px] text-[#475569]">
          {["1. Emiten Terpilih", "2. Pilih Dataset", "3. Input / Upload", "4. Validasi & Preview", "5. Simpan & Audit"].map(
            (step, i) => (
              <span key={step} className={`font-medium ${i <= 2 ? "text-[#0B1221]" : "text-[#64748B]"}`}>
                {step}
              </span>
            )
          )}
        </div>

        {/* Dataset Tabs + Quick Template Download Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] bg-white px-4 pt-1.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                ["assets", "Aset & Lokasi"],
                ["permits", "Izin & Lisensi"],
                ["products", "Produk & Brand"],
                ["kpis", "KPI Operasional"],
                ["import", "Import CSV / Excel"],
              ] as Array<[ManagerTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  resetMessages();
                }}
                className={`border-b-2 px-3 py-2 text-[12px] font-semibold whitespace-nowrap ${
                  tab === id
                    ? "border-[#0B1221] text-[#0B1221]"
                    : "border-transparent text-[#64748B] hover:text-[#0B1221]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="pb-1.5">
            <ResearchTemplateDownloadControl
              defaultSector={primaryModule}
              ticker={ticker}
              companyName={companyName}
              variant="inline-buttons"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {errorMsg && (
            <div className="rounded border border-[#E11D48]/40 bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 rounded border border-[#059669]/40 bg-[#ECFDF5] px-3 py-2 text-[12px] text-[#065F46]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: ASSETS */}
          {tab === "assets" && (
            <form onSubmit={handleSaveAsset} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3 text-[12px]">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Nama Aset *</label>
                    <input
                      required
                      value={assetName}
                      onChange={(e) => setAssetName(e.target.value)}
                      placeholder="mis. Tambang Tanjung Enim / Pabrik Cikupa"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Kode Aset</label>
                    <input
                      value={assetCode}
                      onChange={(e) => setAssetCode(e.target.value)}
                      placeholder="Otomatis jika kosong"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Tipe Aset *</label>
                    <select
                      value={assetType}
                      onChange={(e) => setAssetType(e.target.value)}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    >
                      {sectorCfg.assetTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                      <option value="Fasilitas Operasi Lainnya">Fasilitas Operasi Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Modul Sektor</label>
                    <select
                      value={assetSectorMod}
                      onChange={(e) => setAssetSectorMod(e.target.value as SectorModuleKey)}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    >
                      {ALL_SECTOR_MODULES.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.sectorCode} · {m.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Komoditas / Fokus</label>
                    <input
                      value={commodityOrFocus}
                      onChange={(e) => setCommodityOrFocus(e.target.value)}
                      placeholder="mis. Batu Bara / Mi Instan / Cabang Utama"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Status Operasi</label>
                    <select
                      value={assetStatus}
                      onChange={(e) => setAssetStatus(e.target.value)}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    >
                      <option value="operating">Beroperasi (Operating)</option>
                      <option value="development">Pengembangan (Development)</option>
                      <option value="exploration">Eksplorasi</option>
                      <option value="planned">Rencana (Planned)</option>
                      <option value="care_and_maintenance">Care &amp; Maintenance</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Provinsi</label>
                    <select
                      value={province}
                      onChange={(e) => {
                        const p = e.target.value;
                        setProvince(p);
                        const match = INDONESIA_PROVINCE_CENTROIDS.find((c) => c.province === p);
                        if (match && coordPrecision === "approximate" && !latStr) {
                          setLatStr(String(match.lat));
                          setLngStr(String(match.lng));
                        }
                      }}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    >
                      <option value="">-- Pilih Provinsi --</option>
                      {INDONESIA_PROVINCE_CENTROIDS.map((c) => (
                        <option key={c.province} value={c.province}>
                          {c.province}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Kabupaten / Kota</label>
                    <input
                      value={regencyCity}
                      onChange={(e) => setRegencyCity(e.target.value)}
                      placeholder="mis. Muara Enim"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Kapasitas</label>
                    <input
                      type="number"
                      step="any"
                      value={capacityStr}
                      onChange={(e) => setCapacityStr(e.target.value)}
                      placeholder="mis. 35"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Satuan</label>
                    <input
                      value={capacityUnit}
                      onChange={(e) => setCapacityUnit(e.target.value)}
                      placeholder="Mt/yr, MW, beds"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Kepemilikan (%)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={ownershipStr}
                      onChange={(e) => setOwnershipStr(e.target.value)}
                      placeholder="100"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Sumber Data *</label>
                    <input
                      required
                      value={assetSource}
                      onChange={(e) => setAssetSource(e.target.value)}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Tanggal Data</label>
                    <input
                      type="date"
                      value={assetAsOf}
                      onChange={(e) => setAssetAsOf(e.target.value)}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded bg-[#0B1221] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Aset Perusahaan"}
                </button>
              </div>

              {/* Right Column: Coordinate Precision + Interactive Map Picker */}
              <div className="space-y-3 text-[12px]">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Presisi Lokasi</label>
                    <select
                      value={coordPrecision}
                      onChange={(e) => {
                        const p = e.target.value as CoordinatePrecision;
                        setCoordPrecision(p);
                        if (p === "administrative_only") {
                          setLatStr("");
                          setLngStr("");
                        }
                      }}
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                    >
                      <option value="verified">Terverifikasi</option>
                      <option value="approximate">Perkiraan</option>
                      <option value="administrative_only">Administratif Saja</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      disabled={coordPrecision === "administrative_only"}
                      value={latStr}
                      onChange={(e) => setLatStr(e.target.value)}
                      placeholder="-3.7440"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono disabled:bg-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#475569]">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      disabled={coordPrecision === "administrative_only"}
                      value={lngStr}
                      onChange={(e) => setLngStr(e.target.value)}
                      placeholder="103.7920"
                      className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono disabled:bg-[#F1F5F9]"
                    />
                  </div>
                </div>

                <IndonesiaAssetMap
                  assets={[]}
                  pickMode
                  compact
                  pickedLat={latStr ? Number(latStr) : null}
                  pickedLng={lngStr ? Number(lngStr) : null}
                  pickedPrecision={coordPrecision}
                  onPickCoordinate={(lat, lng) => {
                    if (coordPrecision === "administrative_only") {
                      setCoordPrecision("approximate");
                    }
                    setLatStr(String(lat));
                    setLngStr(String(lng));
                  }}
                />
                <p className="text-[11px] text-[#64748B]">
                  Aturan Zero-Fabrication: Jika koordinat GPS belum diverifikasi dari peta resmi/MODI, gunakan status{" "}
                  <strong>Perkiraan</strong> atau <strong>Administratif Saja</strong>.
                </p>
              </div>
            </form>
          )}

          {/* TAB 2: PERMITS */}
          {tab === "permits" && (
            <form onSubmit={handleSavePermit} className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Jenis Izin / Lisensi *</label>
                <select
                  value={permitType}
                  onChange={(e) => setPermitType(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  {sectorCfg.permitTypes.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="Izin Usaha Lainnya">Izin Usaha Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Nomor SK / Lisensi *</label>
                <input
                  required
                  value={permitNumber}
                  onChange={(e) => setPermitNumber(e.target.value)}
                  placeholder="mis. SK 107/1/IUP/PMDN/2020"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Terkait Aset (Opsional)</label>
                <select
                  value={permitAssetId}
                  onChange={(e) => setPermitAssetId(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  <option value="">-- Tingkat Perusahaan --</option>
                  {existingAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetName} ({a.assetCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Instansi Penerbit</label>
                <input
                  value={issuingAuthority}
                  onChange={(e) => setIssuingAuthority(e.target.value)}
                  placeholder="mis. Kementerian ESDM / OJK / BPOM / Komdigi"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Entitas Pemegang Izin</label>
                <input
                  value={holderEntity}
                  onChange={(e) => setHolderEntity(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Luas / Cakupan</label>
                  <input
                    type="number"
                    step="any"
                    value={areaStr}
                    onChange={(e) => setAreaStr(e.target.value)}
                    placeholder="mis. 15420"
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Satuan</label>
                  <input
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value)}
                    placeholder="ha / MHz / km"
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Tanggal Terbit</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Berlaku Hingga</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Status Izin</label>
                <select
                  value={permitStatus}
                  onChange={(e) => setPermitStatus(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  <option value="active">Aktif</option>
                  <option value="renewal">Dalam Perpanjangan</option>
                  <option value="pending">Pending</option>
                  <option value="expired">Kedaluwarsa</option>
                  <option value="suspended">Ditangguhkan</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Sumber Data *</label>
                <input
                  required
                  value={permitSource}
                  onChange={(e) => setPermitSource(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded bg-[#0B1221] px-5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Izin / Lisensi"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: PRODUCTS & MEDIA */}
          {tab === "products" && (
            <form onSubmit={handleSaveProduct} className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Nama Produk / Layanan *</label>
                <input
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="mis. KPR BCA / Indomie / Layanan FTTH"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Kode Produk</label>
                <input
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder="Otomatis jika kosong"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Kategori *</label>
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  {sectorCfg.productCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="Produk / Layanan Lainnya">Produk / Layanan Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Nama Brand / Merek</label>
                <input
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="mis. Indomie, myBCA, Halo"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Target Pasar / Segmen</label>
                <input
                  value={targetMarket}
                  onChange={(e) => setTargetMarket(e.target.value)}
                  placeholder="mis. Ritel Massal / Korporasi / B2B"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Kontribusi Pendapatan (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  value={revShareStr}
                  onChange={(e) => setRevShareStr(e.target.value)}
                  placeholder="Opsional, mis. 42.5"
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#475569]">Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  value={productDesc}
                  onChange={(e) => setProductDesc(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-3 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-[#0B1221]">
                    <ImagePlus className="h-4 w-4 text-[#2563EB]" />
                    <span>Upload Foto Produk / Brand ke R2 (PNG/JPG/WebP/SVG, otomatis dikompresi)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <select
                    value={usageRights}
                    onChange={(e) => setUsageRights(e.target.value)}
                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="official_press_kit">Official Press Kit</option>
                    <option value="public_filing">Laporan Publik / IDX</option>
                    <option value="licensed">Berlisensi</option>
                    <option value="internal_research">Riset Internal</option>
                  </select>
                </div>
                {mediaFile && (
                  <div className="mt-1.5 text-[11px] text-[#059669]">
                    File terpilih: <strong>{mediaFile.name}</strong> ({(mediaFile.size / 1024).toFixed(1)} KB)
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569]">Sumber Data *</label>
                <input
                  required
                  value={productSource}
                  onChange={(e) => setProductSource(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="flex items-end justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded bg-[#0B1221] px-5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Produk / Brand"}
                </button>
              </div>
              {existingProducts.length > 0 && (
                <div className="sm:col-span-2 text-[11px] text-[#64748B]">
                  Saat ini tercatat <strong>{existingProducts.length}</strong> produk/brand untuk IDX:{ticker}.
                </div>
              )}
            </form>
          )}

          {/* TAB 4: MULTI-ROW KPI EDITOR */}
          {tab === "kpis" && (
            <div className="space-y-3 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={kpiSource}
                    onChange={(e) => setKpiSource(e.target.value)}
                    placeholder="Sumber Default (mis. AR 2025)"
                    className="rounded border border-[#CBD5E1] px-2.5 py-1 text-[12px]"
                  />
                  <select
                    value={kpiPolicy}
                    onChange={(e) => setKpiPolicy(e.target.value as "revise" | "skip")}
                    className="rounded border border-[#CBD5E1] px-2 py-1 text-[12px]"
                  >
                    <option value="revise">Jika duplikat: Buat Revisi Baru</option>
                    <option value="skip">Jika duplikat: Lewati (Skip)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setKpiRows((prev) => [
                      ...prev,
                      {
                        metricCode: "",
                        metricLabel: "",
                        periodDate: `${new Date().getFullYear() - 1}-12-31`,
                        periodLabel: `FY${new Date().getFullYear() - 1}`,
                        periodType: "annual",
                        value: "",
                        unit: "%",
                        sourceName: kpiSource,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Baris KPI
                </button>
              </div>

              <div className="overflow-x-auto rounded border border-[#E6ECF5]">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#F8FAFD] text-[#475569]">
                    <tr>
                      <th className="px-2 py-2">Kode KPI</th>
                      <th className="px-2 py-2">Label KPI</th>
                      <th className="px-2 py-2">Tanggal Periode</th>
                      <th className="px-2 py-2">Label</th>
                      <th className="px-2 py-2">Nilai</th>
                      <th className="px-2 py-2">Satuan</th>
                      <th className="px-2 py-2 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    {kpiRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5">
                          <input
                            value={row.metricCode}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, metricCode: e.target.value } : r))
                              )
                            }
                            className="w-32 rounded border border-[#CBD5E1] px-1.5 py-1 font-mono"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={row.metricLabel}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, metricLabel: e.target.value } : r))
                              )
                            }
                            className="w-40 rounded border border-[#CBD5E1] px-1.5 py-1"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="date"
                            value={row.periodDate}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, periodDate: e.target.value } : r))
                              )
                            }
                            className="rounded border border-[#CBD5E1] px-1.5 py-1 font-mono"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={row.periodLabel}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, periodLabel: e.target.value } : r))
                              )
                            }
                            className="w-20 rounded border border-[#CBD5E1] px-1.5 py-1"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            value={row.value}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                              )
                            }
                            placeholder="0.0"
                            className="w-24 rounded border border-[#CBD5E1] px-1.5 py-1 font-mono"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={row.unit}
                            onChange={(e) =>
                              setKpiRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                              )
                            }
                            className="w-20 rounded border border-[#CBD5E1] px-1.5 py-1 font-mono"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setKpiRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#94A3B8] hover:text-[#E11D48]"
                            aria-label="Hapus baris"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveKpis("dry_run")}
                  className="rounded border border-[#CBD5E1] bg-white px-4 py-1.5 text-[12px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
                >
                  Dry-Run Validasi
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveKpis("commit")}
                  className="rounded bg-[#0B1221] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  {saving ? "Menyimpan..." : "Simpan Observasi KPI"}
                </button>
              </div>
            </div>
          )}

          {/* TAB 5: BULK IMPORT CSV / EXCEL */}
          {tab === "import" && (
            <div className="space-y-3 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/70 px-3 py-2 text-[11px] text-[#1E3A8A]">
                <div>
                  <strong className="text-[#0B1221]">Unduh Template Siap Isi ({sectorCfg.shortLabel}):</strong>{" "}
                  Gunakan <strong>DOCX</strong> untuk mengisi teks + tabel + tempel foto/screenshot lalu unggah ke Antigravity, atau <strong>Excel (.XLSX)</strong> 5-sheet untuk import langsung di bawah.
                </div>
                <ResearchTemplateDownloadControl
                  defaultSector={primaryModule}
                  ticker={ticker}
                  companyName={companyName}
                  variant="inline-buttons"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Jenis Dataset</label>
                  <select
                    value={importDataset}
                    onChange={(e) => {
                      setImportDataset(e.target.value as ResearchDatasetType);
                      setImportPreview(null);
                    }}
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    <option value="operating_kpis">KPI Operasional (operating_kpis)</option>
                    <option value="assets">Aset &amp; Lokasi (assets)</option>
                    <option value="permits">Izin &amp; Lisensi (permits)</option>
                    <option value="products">Produk &amp; Brand (products)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Kebijakan Konflik</label>
                  <select
                    value={importPolicy}
                    onChange={(e) => setImportPolicy(e.target.value as "revise" | "skip")}
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    <option value="revise">Perbarui / Buat Revisi</option>
                    <option value="skip">Lewati Data Existing (Skip)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569]">Sumber Default</label>
                  <input
                    value={importSource}
                    onChange={(e) => setImportSource(e.target.value)}
                    className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-center">
                <label className="inline-flex cursor-pointer flex-col items-center gap-1.5">
                  <FileSpreadsheet className="h-6 w-6 text-[#2563EB]" />
                  <span className="font-semibold text-[#0B1221]">
                    {importFile ? `File terpilih: ${importFile.name}` : "Pilih File .CSV atau .XLSX (Excel)"}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    Atau tempel langsung isi CSV pada kotak di bawah
                  </span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <textarea
                rows={4}
                value={importCsvText}
                onChange={(e) => setImportCsvText(e.target.value)}
                placeholder={
                  importDataset === "operating_kpis"
                    ? "metric_code,metric_label,period_date,period_label,period_type,value,unit,source_name\nNIM_PCT,Net Interest Margin,2025-12-31,FY2025,annual,5.8,%,AR 2025"
                    : importDataset === "assets"
                      ? "asset_code,asset_name,asset_type,province,latitude,longitude,coordinate_precision,source_name\nSITE_1,Tambang Utama,Tambang Terbuka,Sumatera Selatan,-3.744,103.792,verified,AR 2025"
                      : "Tempel CSV dengan header kolom sesuai dataset..."
                }
                className="w-full rounded border border-[#CBD5E1] p-2.5 font-mono text-[11px]"
              />

              {importPreview && (
                <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[11px] space-y-2">
                  <div className="flex flex-wrap gap-4 font-semibold text-[#0B1221]">
                    <span>Total Baris: {importPreview.totalRows}</span>
                    <span className="text-[#059669]">Baru: {importPreview.insertedRows}</span>
                    <span className="text-[#2563EB]">Revisi: {importPreview.revisedRows}</span>
                    <span className="text-[#64748B]">Skip: {importPreview.skippedRows}</span>
                    <span className="text-[#E11D48]">Error: {importPreview.failedRows}</span>
                  </div>
                  {importPreview.parseErrors && importPreview.parseErrors.length > 0 && (
                    <ul className="list-disc pl-4 text-[#991B1B]">
                      {importPreview.parseErrors.slice(0, 8).map((err, i) => (
                        <li key={i}>
                          Baris {err.rowNumber}: {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleBulkImport("dry_run")}
                  className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-4 py-1.5 font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
                >
                  Dry-Run Preview
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleBulkImport("commit")}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-4 py-1.5 font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {saving ? "Mengimpor..." : "Commit Import ke D1"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
