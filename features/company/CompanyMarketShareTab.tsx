"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Info,
  PieChart,
  Plus,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import {
  measurementBasisLabelId,
  type ComputedMarketShareView,
  type MarketMeasurementBasis,
  type MarketScopeType,
} from "@/lib/market-share";
import type { CompanyMarketSharePayload } from "@/services/market-share-service";
import { HospitalMarketShareView } from "@/features/company/HospitalMarketShareView";
import { buildGenericMarketShareExportSvg } from "@/lib/market-share-export";
import { MarketShareExportButtons } from "@/components/company/MarketShareExportButtons";

interface CompanyMarketShareTabProps {
  initialData: CompanyMarketSharePayload;
  canEdit?: boolean;
}

function formatNumberId(val: number | null, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString("id-ID", {
    minimumFractionDigits: Math.abs(val) >= 100 ? 0 : decimals,
    maximumFractionDigits: decimals,
  });
}

function formatDeltaPp(deltaPp: number | null): string | null {
  if (deltaPp === null || !Number.isFinite(deltaPp)) return null;
  const sign = deltaPp > 0 ? "+" : "";
  return `${sign}${deltaPp.toFixed(2)} pp`;
}

export function CompanyMarketShareTab({
  initialData,
  canEdit = false,
}: CompanyMarketShareTabProps) {
  const [payload, setPayload] = useState<CompanyMarketSharePayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Cascading filter state for active company
  const [selectedProduct, setSelectedProduct] = useState<string>("");
  const [selectedRegion, setSelectedRegion] = useState<string>("");
  const [selectedBasis, setSelectedBasis] = useState<string>("");
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");

  // Add/update verified observation form state
  const [formProductCategory, setFormProductCategory] = useState("");
  const [formProductName, setFormProductName] = useState("");
  const [formRegion, setFormRegion] = useState("Indonesia");
  const [formBasis, setFormBasis] = useState<MarketMeasurementBasis>("volume");
  const [formUnit, setFormUnit] = useState("Mt");
  const [formScope, setFormScope] = useState<MarketScopeType>("full_market");
  const [formDefText, setFormDefText] = useState("");
  const [formPeriodLabel, setFormPeriodLabel] = useState("FY2025");
  const [formPeriodEnd, setFormPeriodEnd] = useState("2025-12-31");
  const [formIsCompetitor, setFormIsCompetitor] = useState(false);
  const [formEntityTicker, setFormEntityTicker] = useState("");
  const [formEntityName, setFormEntityName] = useState("");
  const [formCompanyValue, setFormCompanyValue] = useState("");
  const [formReportedShare, setFormReportedShare] = useState("");
  const [formTotalMarket, setFormTotalMarket] = useState("");
  const [formIsEstimate, setFormIsEstimate] = useState(false);
  const [formEstimateBasis, setFormEstimateBasis] = useState("");
  const [formSourceName, setFormSourceName] = useState("");
  const [formSourceUrl, setFormSourceUrl] = useState("");
  const [formPublishedDate, setFormPublishedDate] = useState("");
  const [formMethodology, setFormMethodology] = useState("");

  // Reset completely whenever active company changes — never leak prior company's data
  useEffect(() => {
    setPayload(initialData);
    setErrorMsg(null);
    setNotice(null);
    setShowAddForm(false);
    setMethodologyOpen(false);
    const first = initialData.slices[0] ?? null;
    setSelectedProduct(first?.definition.productName ?? "");
    setSelectedRegion(first?.definition.region ?? "");
    setSelectedBasis(first?.definition.measurementBasis ?? "");
    setSelectedPeriod(first?.periodLabel ?? "");
  }, [initialData]);

  // Derived cascading filter options
  const productOptions = useMemo(() => {
    return Array.from(new Set(payload.slices.map((s) => s.definition.productName)));
  }, [payload.slices]);

  const regionOptions = useMemo(() => {
    const scoped = payload.slices.filter(
      (s) => !selectedProduct || s.definition.productName === selectedProduct
    );
    return Array.from(new Set(scoped.map((s) => s.definition.region)));
  }, [payload.slices, selectedProduct]);

  const basisOptions = useMemo(() => {
    const scoped = payload.slices.filter(
      (s) =>
        (!selectedProduct || s.definition.productName === selectedProduct) &&
        (!selectedRegion || s.definition.region === selectedRegion)
    );
    return Array.from(new Set(scoped.map((s) => s.definition.measurementBasis)));
  }, [payload.slices, selectedProduct, selectedRegion]);

  const periodOptions = useMemo(() => {
    const scoped = payload.slices.filter(
      (s) =>
        (!selectedProduct || s.definition.productName === selectedProduct) &&
        (!selectedRegion || s.definition.region === selectedRegion) &&
        (!selectedBasis || s.definition.measurementBasis === selectedBasis)
    );
    return Array.from(new Set(scoped.map((s) => s.periodLabel)));
  }, [payload.slices, selectedProduct, selectedRegion, selectedBasis]);

  // Auto-heal cascading selections if any becomes invalid
  useEffect(() => {
    if (productOptions.length > 0 && !productOptions.includes(selectedProduct)) {
      setSelectedProduct(productOptions[0]);
    }
  }, [productOptions, selectedProduct]);

  useEffect(() => {
    if (regionOptions.length > 0 && !regionOptions.includes(selectedRegion)) {
      setSelectedRegion(regionOptions[0]);
    }
  }, [regionOptions, selectedRegion]);

  useEffect(() => {
    if (basisOptions.length > 0 && !basisOptions.includes(selectedBasis as MarketMeasurementBasis)) {
      setSelectedBasis(basisOptions[0]);
    }
  }, [basisOptions, selectedBasis]);

  useEffect(() => {
    if (periodOptions.length > 0 && !periodOptions.includes(selectedPeriod)) {
      setSelectedPeriod(periodOptions[0]);
    }
  }, [periodOptions, selectedPeriod]);

  const activeSlice: ComputedMarketShareView | null = useMemo(() => {
    if (payload.slices.length === 0) return null;
    return (
      payload.slices.find(
        (s) =>
          s.definition.productName === selectedProduct &&
          s.definition.region === selectedRegion &&
          s.definition.measurementBasis === selectedBasis &&
          s.periodLabel === selectedPeriod
      ) ??
      payload.slices.find((s) => s.definition.productName === selectedProduct) ??
      payload.slices[0] ??
      null
    );
  }, [payload.slices, selectedProduct, selectedRegion, selectedBasis, selectedPeriod]);

  const reloadFromApi = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(payload.ticker)}/market-share`);
      const json = (await res.json().catch(() => ({}))) as {
        data?: CompanyMarketSharePayload;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setErrorMsg(json.error?.message || "Gagal memuat data pangsa pasar.");
        return;
      }
      setPayload(json.data);
      if (json.data.slices.length > 0 && !selectedProduct) {
        const first = json.data.slices[0];
        setSelectedProduct(first.definition.productName);
        setSelectedRegion(first.definition.region);
        setSelectedBasis(first.definition.measurementBasis);
        setSelectedPeriod(first.periodLabel);
      }
    } catch {
      setErrorMsg("Koneksi gagal saat memuat data pangsa pasar.");
    } finally {
      setLoading(false);
    }
  };

  const applyTemplateToForm = (
    tpl: CompanyMarketSharePayload["sectorTemplates"]["examples"][number]
  ) => {
    setFormProductCategory(tpl.productCategory);
    setFormProductName(tpl.productName);
    setFormRegion(tpl.region);
    setFormBasis(tpl.measurementBasis);
    setFormUnit(tpl.unit);
    setFormScope("full_market");
    setFormDefText(tpl.marketDefinitionGuide);
    setFormSourceName("");
    setFormIsCompetitor(false);
    setShowAddForm(true);
  };

  const prefillCompetitorForActiveMarket = () => {
    if (!activeSlice) return;
    setFormProductCategory(activeSlice.definition.productCategory);
    setFormProductName(activeSlice.definition.productName);
    setFormRegion(activeSlice.definition.region);
    setFormBasis(activeSlice.definition.measurementBasis);
    setFormUnit(activeSlice.definition.unit);
    setFormScope(activeSlice.definition.marketScope);
    setFormDefText(activeSlice.definition.marketDefinitionText);
    setFormPeriodLabel(activeSlice.periodLabel);
    setFormPeriodEnd(activeSlice.periodEnd || new Date().toISOString().slice(0, 10));
    setFormTotalMarket(
      activeSlice.totalMarketValue !== null ? String(activeSlice.totalMarketValue) : ""
    );
    setFormIsCompetitor(true);
    setFormEntityTicker("");
    setFormEntityName("");
    setFormCompanyValue("");
    setFormReportedShare("");
    setShowAddForm(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const companyValNum = formCompanyValue.trim() ? Number(formCompanyValue) : null;
      const reportedShareNum = formReportedShare.trim() ? Number(formReportedShare) : null;
      const totalMarketNum = formTotalMarket.trim() ? Number(formTotalMarket) : null;

      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(payload.ticker)}/market-share`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "single",
            productCategory: formProductCategory || formProductName,
            productName: formProductName,
            region: formRegion,
            measurementBasis: formBasis,
            unit: formUnit,
            marketScope: formScope,
            marketDefinitionText: formDefText,
            periodLabel: formPeriodLabel,
            periodEnd: formPeriodEnd,
            isCompetitorEntry: formIsCompetitor,
            entityTicker: formIsCompetitor ? formEntityTicker : payload.ticker,
            entityName: formIsCompetitor ? formEntityName : payload.officialName,
            companyValue: Number.isFinite(companyValNum) ? companyValNum : null,
            reportedSharePct: Number.isFinite(reportedShareNum) ? reportedShareNum : null,
            totalMarketValue: Number.isFinite(totalMarketNum) ? totalMarketNum : null,
            isEstimate: formIsEstimate,
            estimateBasis: formIsEstimate ? formEstimateBasis : null,
            sourceName: formSourceName,
            sourceUrl: formSourceUrl || null,
            publishedDate: formPublishedDate || null,
            methodologyNote: formMethodology || null,
          }),
        }
      );

      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setNotice({ ok: false, text: json.error?.message || "Gagal menyimpan observasi." });
        return;
      }

      setNotice({ ok: true, text: "Data pangsa pasar terverifikasi berhasil disimpan." });
      setShowAddForm(false);
      await reloadFromApi();
    } catch {
      setNotice({ ok: false, text: "Terjadi kesalahan jaringan saat menyimpan." });
    } finally {
      setSaving(false);
    }
  };

  const handleCsvUpload = async (file: File | null) => {
    if (!file) return;
    setSaving(true);
    setNotice(null);
    try {
      const csvText = await file.text();
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(payload.ticker)}/market-share`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "csv", csvText }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        data?: { acceptedCount: number; rejectedCount: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setNotice({ ok: false, text: json.error?.message || "Gagal mengimpor CSV pangsa pasar." });
        return;
      }
      setNotice({
        ok: true,
        text: `Impor CSV selesai: ${json.data.acceptedCount} baris diterima, ${json.data.rejectedCount} ditolak.`,
      });
      await reloadFromApi();
    } finally {
      setSaving(false);
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  };

  const maxCompetitorShare = useMemo(() => {
    if (!activeSlice) return 100;
    const vals = activeSlice.competitors
      .map((c) => c.sharePct ?? 0)
      .filter((n) => Number.isFinite(n) && n > 0);
    return vals.length > 0 ? Math.max(...vals, 1) : 100;
  }, [activeSlice]);

  const [showRawDbPanel, setShowRawDbPanel] = useState(false);

  if (payload.hospitalMarketShare && !showRawDbPanel) {
    return (
      <div className="space-y-3" data-testid="market-share-tab-panel">
        <HospitalMarketShareView
          key={payload.companyId}
          view={payload.hospitalMarketShare}
        />
        {canEdit && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowRawDbPanel(true)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F8FAFD]"
            >
              Kelola Observasi D1 / Impor CSV →
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="market-share-tab-panel">
      {payload.hospitalMarketShare && showRawDbPanel && (
        <div className="flex items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-[11.5px] text-[#1E40AF]">
          <span>Mode pengelolaan observasi mentah D1 (Admin / Researcher)</span>
          <button
            type="button"
            onClick={() => setShowRawDbPanel(false)}
            className="rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
          >
            ← Kembali ke Tampilan Market Share RS
          </button>
        </div>
      )}
      {/* Compact Header & Admin Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E6ECF5] bg-white px-4 py-3 shadow-2xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <PieChart className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
            <h2 className="font-display text-[14.5px] font-bold tracking-tight text-[#0B1221]">
              Market Share Produk &amp; Jasa ({payload.ticker})
            </h2>
            {payload.sectorName && (
              <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFD] px-2 py-0.5 text-[10.5px] font-semibold text-[#475569]">
                GICS: {payload.sectorName}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#64748B]">
            Pangsa pasar dihitung per definisi produk/jasa, wilayah, basis ukuran, dan periode yang sebanding. Total pendapatan konsolidasi tidak digunakan sebagai pangsa pasar produk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <MarketShareExportButtons
            buildDocument={() =>
              buildGenericMarketShareExportSvg({ payload, activeSlice })
            }
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void reloadFromApi()}
            aria-label="Muat ulang data market share"
            className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:text-[#0B1221] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          {canEdit && (
            <>
              <a
                href={`/api/v1/companies/${encodeURIComponent(payload.ticker)}/market-share?template=csv`}
                download
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:text-[#0B1221]"
              >
                <Download className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Templat CSV</span>
              </a>
              <button
                type="button"
                disabled={saving}
                onClick={() => csvInputRef.current?.click()}
                className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#475569] hover:text-[#0B1221] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                <span>Impor CSV</span>
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => void handleCsvUpload(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => {
                  setFormIsCompetitor(false);
                  setShowAddForm((prev) => !prev);
                }}
                className="ieq-press inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1D4ED8]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Input Data</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Error / Status Banners */}
      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#991B1B]"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => void reloadFromApi()}
            className="rounded border border-[#FCA5A5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            Coba lagi
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[12px] font-medium ${
            notice.ok
              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup notifikasi"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Admin/Researcher Verified Input Form */}
      {canEdit && showAddForm && (
        <form
          onSubmit={(e) => void handleSaveEntry(e)}
          className="space-y-3 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#DBEAFE] pb-2">
            <div>
              <h3 className="text-[13px] font-bold text-[#0B1221]">
                {formIsCompetitor
                  ? `Tambah Pesaing Sebanding (${formProductName})`
                  : `Tambah / Perbarui Observasi Pasar (${payload.ticker})`}
              </h3>
              <p className="text-[11px] text-[#475569]">
                Wajib menyertakan definisi pasar, satuan yang sebanding, dan sumber yang dapat ditelusuri.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Tutup formulir"
              className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0B1221]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Produk / Jasa *</span>
              <input
                required
                value={formProductName}
                onChange={(e) => setFormProductName(e.target.value)}
                placeholder="mis. Produksi Batu Bara Termal"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Wilayah Pasar *</span>
              <input
                required
                value={formRegion}
                onChange={(e) => setFormRegion(e.target.value)}
                placeholder="mis. Indonesia / Global"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Basis Pengukuran *</span>
              <select
                value={formBasis}
                onChange={(e) => setFormBasis(e.target.value as MarketMeasurementBasis)}
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
              >
                <option value="volume">Volume Produksi / Penjualan</option>
                <option value="revenue">Nilai Penjualan Kategori</option>
                <option value="units">Unit Penjualan / Layanan</option>
                <option value="loans">Saldo Kredit</option>
                <option value="deposits">Saldo DPK</option>
                <option value="premiums">Premi Bruto</option>
                <option value="subscribers">Pelanggan Aktif</option>
                <option value="mwh">Volume Energi (MWh / BBTUD)</option>
                <option value="gla_sqm">Luas Sewa (NLA / GLA)</option>
                <option value="other">Basis Khusus</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Satuan *</span>
              <input
                required
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
                placeholder="mis. Mt, Rp T, unit, juta pelanggan"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Cakupan Penyebut</span>
              <select
                value={formScope}
                onChange={(e) => setFormScope(e.target.value as MarketScopeType)}
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0B1221]"
              >
                <option value="full_market">Seluruh Pasar (Asosiasi/Regulator)</option>
                <option value="covered_peers_only">Pangsa Kelompok Emiten Tercakup</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Periode *</span>
              <input
                required
                value={formPeriodLabel}
                onChange={(e) => setFormPeriodLabel(e.target.value)}
                placeholder="mis. FY2025 atau 9M2026"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Tanggal Akhir Periode</span>
              <input
                type="date"
                value={formPeriodEnd}
                onChange={(e) => setFormPeriodEnd(e.target.value)}
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Nilai Produk/Jasa ({formUnit})</span>
              <input
                type="number"
                step="any"
                value={formCompanyValue}
                onChange={(e) => setFormCompanyValue(e.target.value)}
                placeholder="Kosongkan jika hanya ada % langsung"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0B1221]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Total Ukuran Pasar ({formUnit})</span>
              <input
                type="number"
                step="any"
                value={formTotalMarket}
                onChange={(e) => setFormTotalMarket(e.target.value)}
                placeholder="Wajib untuk pangsa seluruh pasar"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Pangsa Dilaporkan Langsung (%)</span>
              <input
                type="number"
                step="any"
                value={formReportedShare}
                onChange={(e) => setFormReportedShare(e.target.value)}
                placeholder="Opsional jika sumber sebut %"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Sumber Data *</span>
              <input
                required
                value={formSourceName}
                onChange={(e) => setFormSourceName(e.target.value)}
                placeholder="mis. OJK SPI / Annual Report FY2025"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">URL Sumber (Opsional)</span>
              <input
                value={formSourceUrl}
                onChange={(e) => setFormSourceUrl(e.target.value)}
                placeholder="https://..."
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>

            {formIsCompetitor && (
              <>
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[#334155]">Nama Pesaing *</span>
                  <input
                    required
                    value={formEntityName}
                    onChange={(e) => setFormEntityName(e.target.value)}
                    placeholder="mis. PT Bukit Asam Tbk."
                    className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[#334155]">Ticker Pesaing (Opsional)</span>
                  <input
                    value={formEntityTicker}
                    onChange={(e) => setFormEntityTicker(e.target.value)}
                    placeholder="mis. PTBA (kosong jika non-tbk)"
                    className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0B1221]"
                  />
                </label>
              </>
            )}

            <label className="space-y-1 text-[11px] sm:col-span-2">
              <span className="font-semibold text-[#334155]">Definisi Pasar Eksplisit</span>
              <input
                value={formDefText}
                onChange={(e) => setFormDefText(e.target.value)}
                placeholder="Jelaskan batas produk/jasa, wilayah, dan populasi penyebut"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Tanggal Publikasi Sumber</span>
              <input
                type="date"
                value={formPublishedDate}
                onChange={(e) => setFormPublishedDate(e.target.value)}
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="font-semibold text-[#334155]">Catatan Metodologi</span>
              <input
                value={formMethodology}
                onChange={(e) => setFormMethodology(e.target.value)}
                placeholder="Catatan konversi/pengecualian anak usaha"
                className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0B1221]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-[11.5px] text-[#334155]">
              <input
                type="checkbox"
                checked={formIsEstimate}
                onChange={(e) => setFormIsEstimate(e.target.checked)}
                className="rounded border-[#CBD5E1]"
              />
              <span>Tandai sebagai angka estimasi</span>
              {formIsEstimate && (
                <input
                  value={formEstimateBasis}
                  onChange={(e) => setFormEstimateBasis(e.target.value)}
                  placeholder="Dasar estimasi..."
                  className="h-7 rounded border border-[#CBD5E1] bg-white px-2 text-[11px]"
                />
              )}
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#475569]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan Observasi"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* EMPTY STATE: No Verified Product/Service Market Share Observations Yet */}
      {!activeSlice ? (
        <section
          data-testid="market-share-empty-state"
          className="rounded-xl border border-[#E6ECF5] bg-white p-5 shadow-2xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Data belum cukup</span>
              </div>
              <h3 className="mt-2 font-display text-[15px] font-bold text-[#0B1221]">
                Belum ada data pangsa pasar produk/jasa terverifikasi untuk {payload.ticker} ({payload.officialName})
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                IEQ Intelligence tidak mengarang angka pangsa pasar dan tidak memakai pendapatan total konsolidasi sebagai proksi pangsa produk. Untuk menghitung pangsa pasar secara sah, diperlukan <strong>nilai produk/jasa emiten</strong> dan <strong>total pasar yang sebanding</strong> (produk, wilayah, basis ukuran, satuan, dan periode yang sama).
              </p>
            </div>
          </div>

          {/* Adaptive GICS Sector Guidance Cards */}
          <div className="mt-4 border-t border-[#EEF2F7] pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Panduan Definisi Pasar &amp; Kebutuhan Data (Sektor {payload.sectorTemplates.sectorName})
              </span>
              <span className="text-[11px] text-[#64748B]">
                {payload.sectorTemplates.examples.length} templat pasar sebanding
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {payload.sectorTemplates.examples.map((ex) => (
                <div
                  key={`${ex.productName}-${ex.region}`}
                  className="flex flex-col justify-between gap-2.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] p-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[12.5px] font-bold text-[#0B1221]">{ex.productName}</span>
                      <span className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#334155]">
                        {ex.region} · {ex.unit}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug text-[#475569]">
                      {ex.marketDefinitionGuide}
                    </p>
                    <dl className="mt-2.5 space-y-1 text-[11px]">
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 font-semibold text-[#64748B]">Basis:</dt>
                        <dd className="text-[#0B1221]">{ex.measurementBasisLabel}</dd>
                      </div>
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 font-semibold text-[#64748B]">Pembilang:</dt>
                        <dd className="text-[#334155]">{ex.recommendedNumeratorSource}</dd>
                      </div>
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 font-semibold text-[#64748B]">Penyebut:</dt>
                        <dd className="text-[#334155]">{ex.recommendedDenominatorSource}</dd>
                      </div>
                    </dl>
                  </div>

                  {canEdit && (
                    <div className="border-t border-[#E6ECF5] pt-2">
                      <button
                        type="button"
                        onClick={() => applyTemplateToForm(ex)}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Gunakan definisi ini untuk input data {payload.ticker}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        /* POPULATED STATE: Cascading Filters + 3 KPIs + Horizontal Bar Chart + Competitor Table + Methodology */
        <div className="space-y-4" data-testid="market-share-data-view">
          {/* 4 Cascading Filters (Product/Service, Region, Measurement Basis, Period) */}
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-[#64748B]">Produk / Jasa</span>
              <select
                aria-label="Pilih produk atau jasa"
                value={selectedProduct}
                onChange={(e) => setSelectedProduct(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-semibold text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              >
                {productOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-[#64748B]">Wilayah</span>
              <select
                aria-label="Pilih wilayah pasar"
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-semibold text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              >
                {regionOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-[#64748B]">Basis Pengukuran</span>
              <select
                aria-label="Pilih basis pengukuran"
                value={selectedBasis}
                onChange={(e) => setSelectedBasis(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-semibold text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              >
                {basisOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {measurementBasisLabelId(opt)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-[#64748B]">Periode</span>
              <select
                aria-label="Pilih periode data"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] font-semibold text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              >
                {periodOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 3 Compact Summary KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* KPI 1: Pangsa Pasar */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  {activeSlice.definition.marketScope === "covered_peers_only"
                    ? "Pangsa Kelompok Tercakup"
                    : "Pangsa Pasar"}
                </span>
                {activeSlice.activeObservation?.isEstimate && (
                  <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0 text-[9.5px] font-bold text-[#92400E]">
                    Estimasi
                  </span>
                )}
                {activeSlice.status === "reported_direct" && (
                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0 text-[9.5px] font-bold text-[#1D4ED8]">
                    Dilaporkan
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                {activeSlice.sharePct !== null ? (
                  <>
                    <span className="font-mono text-[26px] font-extrabold leading-none text-[#0B1221]">
                      {activeSlice.sharePct.toFixed(2)}%
                    </span>
                    {formatDeltaPp(activeSlice.deltaPp) && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                          (activeSlice.deltaPp ?? 0) > 0
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : (activeSlice.deltaPp ?? 0) < 0
                              ? "bg-[#FEF2F2] text-[#DC2626]"
                              : "bg-[#F1F5F9] text-[#475569]"
                        }`}
                      >
                        {formatDeltaPp(activeSlice.deltaPp)} vs {activeSlice.previousPeriodLabel}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-[16px] font-bold text-[#92400E]">Data belum cukup</span>
                )}
              </div>

              <p className="mt-2 text-[11px] text-[#64748B]">
                {activeSlice.definition.productName} · {activeSlice.definition.region} ·{" "}
                <strong className="font-mono text-[#0B1221]">{activeSlice.periodLabel}</strong>
              </p>
            </div>

            {/* KPI 2: Posisi Pasar* */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                Posisi Pasar*
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-mono text-[26px] font-extrabold leading-none text-[#0B1221]">
                  {activeSlice.rank !== null ? `#${activeSlice.rank}` : "—"}
                </span>
                {activeSlice.rank !== null && (
                  <span className="text-[11.5px] font-medium text-[#64748B]">
                    dari {activeSlice.rankedCompetitorCount} pemain tercatat
                  </span>
                )}
              </div>
              <p className="mt-2 text-[11px] text-[#64748B]">
                {activeSlice.rank === null
                  ? "Peringkat ditampilkan bila tersedia minimal 2 pesaing sebanding."
                  : activeSlice.isPartialCompetitorCoverage
                    ? "*Cakupan pesaing parsial, bukan peringkat seluruh pasar."
                    : "*Berdasarkan pemain utama pada definisi pasar yang sama."}
              </p>
            </div>

            {/* KPI 3: Cakupan & Nilai Pembilang / Penyebut */}
            <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                Cakupan &amp; Basis
              </div>
              <div className="mt-1.5 text-[13px] font-bold text-[#0B1221]">
                {activeSlice.scopeLabel}
              </div>
              <div className="mt-1.5 font-mono text-[11.5px] text-[#334155] tabular-nums">
                <span>
                  {payload.ticker}:{" "}
                  <strong>
                    {formatNumberId(activeSlice.companyValue)} {activeSlice.definition.unit}
                  </strong>
                </span>
                <span className="mx-1.5 text-[#94A3B8]">/</span>
                <span>
                  Pasar:{" "}
                  <strong>
                    {activeSlice.totalMarketValue !== null
                      ? `${formatNumberId(activeSlice.totalMarketValue)} ${activeSlice.definition.unit}`
                      : "N/A"}
                  </strong>
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-[#64748B]">
                {measurementBasisLabelId(activeSlice.definition.measurementBasis)}
              </p>
            </div>
          </div>

          {/* Insufficient Data Notice (if partial slice cannot compute share) */}
          {activeSlice.status === "insufficient_data" && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-[12px] text-[#92400E]">
              <div className="font-bold">Data belum cukup untuk menghitung persentase pangsa:</div>
              <ul className="mt-1 list-disc pl-5 text-[11.5px]">
                {activeSlice.insufficientReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Horizontal Bar Comparison Chart + Competitor Table */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            {/* Horizontal Bar Chart */}
            <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F7] pb-2.5">
                <div>
                  <h3 className="text-[13px] font-bold text-[#0B1221]">
                    Pangsa di Pasar Terpilih ({activeSlice.periodLabel})
                  </h3>
                  <p className="text-[11px] text-[#64748B]">{activeSlice.coverageNote}</p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={prefillCompetitorForActiveMarket}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[10.5px] font-semibold text-[#0B1221] hover:border-[#2563EB] hover:text-[#2563EB]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Pesaing</span>
                  </button>
                )}
              </div>

              {activeSlice.competitors.every((c) => c.sharePct === null) ? (
                <div className="py-8 text-center text-[12px] text-[#64748B]">
                  Grafik perbandingan batang belum dapat ditampilkan karena total pasar atau persentase pangsa pesaing belum tersedia.
                </div>
              ) : (
                <div className="mt-3.5 space-y-3" role="list" aria-label="Grafik batang pangsa pasar">
                  {activeSlice.competitors.map((row) => {
                    const barPct =
                      row.sharePct !== null
                        ? Math.min(100, Math.max(3, (row.sharePct / maxCompetitorShare) * 100))
                        : 0;
                    return (
                      <div key={row.observationId} role="listitem" className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`truncate ${
                                row.isActiveCompany
                                  ? "font-bold text-[#2563EB]"
                                  : "font-medium text-[#0B1221]"
                              }`}
                            >
                              {row.ticker ? `${row.ticker} · ${row.entityName}` : row.entityName}
                            </span>
                            {row.isActiveCompany && (
                              <span className="shrink-0 rounded bg-[#EFF6FF] px-1.5 py-0 text-[9.5px] font-bold text-[#1D4ED8]">
                                Emiten Aktif
                              </span>
                            )}
                            {row.isEstimate && (
                              <span className="shrink-0 rounded bg-[#FFFBEB] px-1.5 py-0 text-[9.5px] font-semibold text-[#92400E]">
                                Est.
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-[12px] font-bold text-[#0B1221] tabular-nums">
                            {row.sharePct !== null ? `${row.sharePct.toFixed(2)}%` : "N/A"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFF4FA]">
                          <div
                            className={`h-full rounded-full ${
                              row.isActiveCompany ? "bg-[#2563EB]" : "bg-[#64748B]"
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Multi-Period History Strip (only if >=2 comparable periods exist) */}
              {activeSlice.history.length >= 2 && (
                <div className="mt-4 border-t border-[#EEF2F7] pt-3">
                  <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                    Riwayat Pangsa Pasar ({payload.ticker})
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {activeSlice.history.map((h) => (
                      <button
                        key={h.periodLabel}
                        type="button"
                        onClick={() => setSelectedPeriod(h.periodLabel)}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors tabular-nums ${
                          h.periodLabel === activeSlice.periodLabel
                            ? "border-[#2563EB] bg-[#EFF6FF]"
                            : "border-[#E6ECF5] bg-[#F8FAFD] hover:border-[#CBD5E1]"
                        }`}
                      >
                        <div className="font-mono text-[10.5px] font-semibold text-[#64748B]">
                          {h.periodLabel}
                        </div>
                        <div className="mt-0.5 font-mono text-[13px] font-bold text-[#0B1221]">
                          {h.sharePct !== null ? `${h.sharePct.toFixed(2)}%` : "N/A"}
                        </div>
                        {formatDeltaPp(h.deltaPp) && (
                          <div
                            className={`font-mono text-[10px] font-semibold ${
                              (h.deltaPp ?? 0) >= 0 ? "text-[#059669]" : "text-[#DC2626]"
                            }`}
                          >
                            {formatDeltaPp(h.deltaPp)}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Detailed Competitor Table */}
            <section className="overflow-hidden rounded-xl border border-[#E6ECF5] bg-white shadow-2xs">
              <div className="border-b border-[#EEF2F7] px-4 py-3">
                <h3 className="text-[13px] font-bold text-[#0B1221]">
                  Tabel Perbandingan Sebanding
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Satuan: <strong className="font-mono text-[#0B1221]">{activeSlice.definition.unit}</strong> · Periode:{" "}
                  <strong className="font-mono text-[#0B1221]">{activeSlice.periodLabel}</strong>
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[#EEF2F7] bg-[#F8FAFD] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                      <th className="px-3.5 py-2.5">Pesaing / Emiten</th>
                      <th className="px-3 py-2.5 text-right">Nilai ({activeSlice.definition.unit})</th>
                      <th className="px-3 py-2.5 text-right">Pangsa</th>
                      <th className="px-3.5 py-2.5">Sumber</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {activeSlice.competitors.map((row) => (
                      <tr
                        key={row.observationId}
                        className={row.isActiveCompany ? "bg-[#EFF6FF]/60" : "hover:bg-[#F8FAFC]"}
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-[#0B1221]">
                            {row.ticker && !row.isActiveCompany ? (
                              <Link
                                href={`/companies/${encodeURIComponent(row.ticker)}?tab=market-share`}
                                className="hover:text-[#2563EB] hover:underline"
                              >
                                {row.ticker} · {row.entityName}
                              </Link>
                            ) : (
                              <span>
                                {row.ticker ? `${row.ticker} · ` : ""}
                                {row.entityName}
                              </span>
                            )}
                          </div>
                          {row.isEstimate && (
                            <div className="text-[10px] text-[#92400E]">
                              Estimasi{row.estimateBasis ? `: ${row.estimateBasis}` : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#0B1221] tabular-nums">
                          {formatNumberId(row.value)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#0B1221] tabular-nums">
                          {row.sharePct !== null ? `${row.sharePct.toFixed(2)}%` : "N/A"}
                        </td>
                        <td className="px-3.5 py-2.5 text-[11px] text-[#475569]">
                          <div>{row.sourceName}</div>
                          {row.publishedDate && (
                            <div className="font-mono text-[10px] text-[#94A3B8]">
                              {row.publishedDate}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Collapsible Market Definition, Source & Methodology Footer */}
          <section className="rounded-xl border border-[#E6ECF5] bg-white shadow-2xs">
            <button
              type="button"
              aria-expanded={methodologyOpen}
              onClick={() => setMethodologyOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-[12px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
            >
              <span className="inline-flex items-center gap-2">
                <Info className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <span>
                  Definisi Pasar · Sumber · Catatan Metodologi ({activeSlice.periodLabel})
                </span>
              </span>
              {methodologyOpen ? (
                <ChevronUp className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
              )}
            </button>

            {methodologyOpen && (
              <div className="space-y-2 border-t border-[#EEF2F7] px-4 py-3 text-[12px] text-[#334155]">
                <div>
                  <strong className="text-[#0B1221]">Definisi Pasar:</strong>{" "}
                  {activeSlice.definition.marketDefinitionText}
                </div>
                <div>
                  <strong className="text-[#0B1221]">Rumus &amp; Cakupan:</strong>{" "}
                  Nilai produk/jasa emiten ({activeSlice.definition.unit}) ÷ Total pasar yang sama ({activeSlice.definition.unit}) × 100%. Status:{" "}
                  <span className="font-semibold text-[#0B1221]">{activeSlice.scopeLabel}</span>.
                </div>
                {activeSlice.activeObservation && (
                  <div>
                    <strong className="text-[#0B1221]">Sumber Emiten:</strong>{" "}
                    {activeSlice.activeObservation.sourceName}
                    {activeSlice.activeObservation.publishedDate
                      ? ` (publikasi ${activeSlice.activeObservation.publishedDate})`
                      : ""}
                    {activeSlice.activeObservation.sourceUrl && (
                      <a
                        href={activeSlice.activeObservation.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1.5 inline-flex items-center gap-0.5 text-[#2563EB] hover:underline"
                      >
                        <span>Tautan</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
                {activeSlice.totalObservation && (
                  <div>
                    <strong className="text-[#0B1221]">Sumber Total Pasar:</strong>{" "}
                    {activeSlice.totalObservation.sourceName}
                    {activeSlice.totalObservation.publishedDate
                      ? ` (publikasi ${activeSlice.totalObservation.publishedDate})`
                      : ""}
                  </div>
                )}
                {(activeSlice.activeObservation?.methodologyNote ||
                  activeSlice.totalObservation?.methodologyNote) && (
                  <div>
                    <strong className="text-[#0B1221]">Catatan Metodologi:</strong>{" "}
                    {activeSlice.activeObservation?.methodologyNote ||
                      activeSlice.totalObservation?.methodologyNote}
                  </div>
                )}
                <p className="text-[11px] text-[#64748B]">
                  Penghindaran double counting: anak perusahaan yang dikonsolidasi atau pencatatan ganda ditandai agar tidak dijumlahkan dua kali dalam penyebut kelompok tercakup.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
