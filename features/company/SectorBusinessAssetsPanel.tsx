"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  Database,
  FileCheck2,
  MapPin,
  Package,
  Plus,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  SECTOR_MODULE_CONFIGS,
  type SectorModuleKey,
} from "@/lib/company-research";
import {
  computeResponsiveAxisDomain,
  formatResponsiveAxisTick,
} from "@/lib/driver-analytics";
import { IndonesiaAssetMap, type MapAssetItem } from "@/features/company/IndonesiaAssetMap";
import { ResearchTemplateDownloadControl } from "@/components/company/ResearchTemplateDownloadControl";

export interface CompanyResearchWorkspacePayload {
  primaryModule: SectorModuleKey;
  activeModules: SectorModuleKey[];
  assets: Array<
    MapAssetItem & {
      sectorModule: string;
      sourceUrl: string | null;
      notes: string | null;
      version: number;
    }
  >;
  permits: Array<{
    id: string;
    assetId: string | null;
    permitType: string;
    permitNumber: string;
    issuingAuthority: string | null;
    holderEntity: string | null;
    areaValue: number | null;
    areaUnit: string | null;
    issueDate: string | null;
    expiryDate: string | null;
    status: string;
    sourceName: string | null;
    asOfDate: string | null;
    version: number;
  }>;
  products: Array<{
    id: string;
    productCode: string;
    productName: string;
    brandName: string | null;
    category: string;
    subCategory: string | null;
    targetMarket: string | null;
    revenueSharePct: number | null;
    status: string;
    primaryMediaId: string | null;
    sourceName: string | null;
    asOfDate: string | null;
    description: string | null;
    version: number;
  }>;
  observations: Array<{
    id: string;
    assetId: string | null;
    productId: string | null;
    sectorModule: string;
    metricCode: string;
    metricLabel: string;
    category: string;
    periodDate: string;
    periodLabel: string;
    periodType: string;
    value: number | null;
    unit: string;
    dataType: string;
    sourceName: string;
    asOfDate: string | null;
    revisionNo: number;
  }>;
  linkedMacros: Array<{
    driverCode: string;
    driverName: string;
    unit: string;
    latestValue: number | null;
    latestDate: string | null;
    sourceName: string | null;
  }>;
  importBatches: Array<{
    id: string;
    datasetType: string;
    filename: string | null;
    totalRows: number;
    insertedRows: number;
    revisedRows: number;
    failedRows: number;
    createdAt: string;
  }>;
}

interface Props {
  ticker: string;
  data: CompanyResearchWorkspacePayload;
  canEdit: boolean;
  onOpenManager: (tab: "assets" | "permits" | "products" | "kpis" | "import") => void;
  onRefresh: () => void;
}

function statusPillClass(status: string): string {
  if (status === "operating" || status === "active") {
    return "border-[#059669]/30 bg-[#ECFDF5] text-[#065F46]";
  }
  if (status === "development" || status === "renewal" || status === "pilot" || status === "pending") {
    return "border-[#D97706]/40 bg-[#FFFBF0] text-[#92400E]";
  }
  if (status === "expired" || status === "suspended" || status === "inactive" || status === "discontinued") {
    return "border-[#E11D48]/30 bg-[#FEF2F2] text-[#991B1B]";
  }
  return "border-[#CBD5E1] bg-[#F8FAFD] text-[#475569]";
}

export function SectorBusinessAssetsPanel({
  ticker,
  data,
  canEdit,
  onOpenManager,
  onRefresh,
}: Props) {
  const [selectedModule, setSelectedModule] = useState<SectorModuleKey>(data.primaryModule);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(data.assets[0]?.id ?? null);
  const [selectedMetricCode, setSelectedMetricCode] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const cfg = SECTOR_MODULE_CONFIGS[selectedModule] ?? SECTOR_MODULE_CONFIGS[data.primaryModule];

  // Group observations by metricCode for KPI cards & trend chart
  const metricGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        metricCode: string;
        metricLabel: string;
        unit: string;
        points: Array<{ periodDate: string; periodLabel: string; value: number; sourceName: string; revisionNo: number }>;
      }
    >();
    for (const obs of data.observations) {
      if (obs.value === null) continue;
      if (!map.has(obs.metricCode)) {
        map.set(obs.metricCode, {
          metricCode: obs.metricCode,
          metricLabel: obs.metricLabel,
          unit: obs.unit,
          points: [],
        });
      }
      map.get(obs.metricCode)!.points.push({
        periodDate: obs.periodDate,
        periodLabel: obs.periodLabel,
        value: obs.value,
        sourceName: obs.sourceName,
        revisionNo: obs.revisionNo,
      });
    }
    for (const grp of map.values()) {
      grp.points.sort((a, b) => a.periodDate.localeCompare(b.periodDate));
    }
    return Array.from(map.values());
  }, [data.observations]);

  const activeMetric =
    metricGroups.find((g) => g.metricCode === selectedMetricCode) ?? metricGroups[0] ?? null;

  const yDomain = useMemo(() => {
    if (!activeMetric) return [0, 1] as [number, number];
    return computeResponsiveAxisDomain(
      activeMetric.points.map((p) => p.value),
      { paddingRatio: 0.14 }
    );
  }, [activeMetric]);

  const archiveItem = async (endpoint: "assets" | "permits" | "products", id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(ticker)}/${endpoint}?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sector Module Banner + Multi-Module Switcher */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                style={{ backgroundColor: cfg.badgeColor }}
              >
                GICS {cfg.sectorCode} · {cfg.shortLabel}
              </span>
              <h2 className="text-[15px] font-semibold text-[#0B1221]">{cfg.titleId}</h2>
            </div>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Workstation bisnis adaptif sektor — menampilkan aset fisik, perizinan, produk/brand, KPI operasional, dan
              keterkaitan driver makro aktual dari D1 tanpa angka fabrikasi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data.activeModules.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded border border-[#E6ECF5] bg-[#F8FAFD] p-1">
                {data.activeModules.map((modKey) => {
                  const m = SECTOR_MODULE_CONFIGS[modKey];
                  if (!m) return null;
                  const active = modKey === selectedModule;
                  return (
                    <button
                      key={modKey}
                      type="button"
                      onClick={() => setSelectedModule(modKey)}
                      className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                        active ? "bg-[#0B1221] text-white" : "text-[#475569] hover:text-[#0B1221]"
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}

            <ResearchTemplateDownloadControl
              defaultSector={selectedModule}
              ticker={ticker}
              variant="inline-buttons"
            />

            {canEdit && (
              <button
                type="button"
                onClick={() => onOpenManager("assets")}
                className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#0B1221] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
              >
                <Database className="h-3.5 w-3.5" />
                Kelola Data Perusahaan
              </button>
            )}
          </div>
        </div>

        {/* Live Linked Macro Driver Strip (Actual D1 Observations Only) */}
        {data.linkedMacros.length > 0 && (
          <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-[#F1F5F9] pt-3 sm:grid-cols-3 lg:grid-cols-5">
            {data.linkedMacros.map((macro) => (
              <Link
                key={macro.driverCode}
                href={`/drivers/${encodeURIComponent(macro.driverCode)}`}
                className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5 transition-colors hover:border-[#2563EB]"
              >
                <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {macro.driverName}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <span className="font-mono text-[14px] font-bold text-[#0B1221] tabular-nums">
                    {macro.latestValue !== null
                      ? `${macro.latestValue.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`
                      : "Belum ada"}
                  </span>
                  <span className="font-mono text-[10px] text-[#64748B]">{macro.unit}</span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-[#64748B]">
                  {macro.latestDate ? `Aktual ${macro.latestDate}` : "Menunggu observasi D1"}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 1: INTERACTIVE ASSET MAP & SYNCHRONIZED LIST */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-[14px] font-semibold text-[#0B1221]">
              {cfg.assetSectionTitle} ({data.assets.length})
            </h3>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onOpenManager("assets")}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
            >
              <Plus className="h-3 w-3" /> Tambah Aset
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <IndonesiaAssetMap
              assets={data.assets}
              selectedAssetId={selectedAssetId}
              onSelectAsset={(id) => setSelectedAssetId(id)}
            />
          </div>

          <div className="lg:col-span-5 flex flex-col">
            {data.assets.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center text-[12px] text-[#64748B]">
                <Building2 className="h-6 w-6 text-[#94A3B8]" />
                <div className="mt-2 font-semibold text-[#0B1221]">Belum ada data aset tercatat</div>
                <p className="mt-1 max-w-xs text-[11px] leading-relaxed">{cfg.emptyHint}</p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onOpenManager("assets")}
                    className="mt-3 rounded bg-[#0B1221] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                  >
                    + Tambah Aset Pertama
                  </button>
                )}
              </div>
            ) : (
              <div className="max-h-[340px] divide-y divide-[#E6ECF5] overflow-y-auto rounded-md border border-[#E6ECF5]">
                {data.assets.map((asset) => {
                  const active = asset.id === selectedAssetId;
                  return (
                    <div
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className={`cursor-pointer p-3 text-[12px] transition-colors ${
                        active ? "bg-[#EFF6FF]" : "bg-white hover:bg-[#F8FAFD]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0B1221]">{asset.assetName}</div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {asset.assetType}
                            {asset.commodityOrFocus ? ` · ${asset.commodityOrFocus}` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusPillClass(asset.status)}`}>
                            {asset.status}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              disabled={busyId === asset.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                archiveItem("assets", asset.id);
                              }}
                              className="text-[#94A3B8] hover:text-[#E11D48]"
                              aria-label="Arsipkan aset"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#475569]">
                        {asset.province && (
                          <span>
                            {asset.regencyCity ? `${asset.regencyCity}, ` : ""}
                            {asset.province}
                          </span>
                        )}
                        {asset.capacityValue !== null && (
                          <span className="font-mono">
                            Kap: {asset.capacityValue.toLocaleString("id-ID")} {asset.capacityUnit ?? ""}
                          </span>
                        )}
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] text-[#475569]">
                          {asset.coordinatePrecision === "verified"
                            ? "GPS Terverifikasi"
                            : asset.coordinatePrecision === "approximate"
                              ? "GPS Perkiraan"
                              : "Administratif"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 2: PERMITS & LICENSES REGISTER */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#059669]" />
            <h3 className="text-[14px] font-semibold text-[#0B1221]">
              {cfg.permitSectionTitle} ({data.permits.length})
            </h3>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onOpenManager("permits")}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
            >
              <Plus className="h-3 w-3" /> Tambah Izin
            </button>
          )}
        </div>

        {data.permits.length === 0 ? (
          <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[12px] text-[#64748B]">
            Belum ada data perizinan / lisensi regulasi tercatat untuk IDX:{ticker}. Semua data izin hanya ditampilkan
            dari sumber resmi terverifikasi (zero-fabrication).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase text-[#64748B]">
                  <th className="px-3 py-2">Jenis Izin</th>
                  <th className="px-3 py-2">Nomor SK / Lisensi</th>
                  <th className="px-3 py-2">Instansi / Pemegang</th>
                  <th className="px-3 py-2 text-right">Luas / Cakupan</th>
                  <th className="px-3 py-2">Berlaku Hingga</th>
                  <th className="px-3 py-2">Status</th>
                  {canEdit && <th className="px-2 py-2 w-8" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {data.permits.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-medium text-[#0B1221]">{p.permitType}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#1E293B]">{p.permitNumber}</td>
                    <td className="px-3 py-2 text-[#475569]">
                      <div>{p.issuingAuthority ?? "—"}</div>
                      {p.holderEntity && <div className="text-[10px] text-[#64748B]">{p.holderEntity}</div>}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.areaValue !== null ? `${p.areaValue.toLocaleString("id-ID")} ${p.areaUnit ?? ""}` : "—"}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] tabular-nums">{p.expiryDate ?? "—"}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusPillClass(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => archiveItem("permits", p.id)}
                          className="text-[#94A3B8] hover:text-[#E11D48]"
                          aria-label="Arsipkan izin"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION 3: PRODUCTS, BRANDS & SERVICES GALLERY */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[#D97706]" />
            <h3 className="text-[14px] font-semibold text-[#0B1221]">
              {cfg.productSectionTitle} ({data.products.length})
            </h3>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onOpenManager("products")}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
            >
              <Plus className="h-3 w-3" /> Tambah Produk / Brand
            </button>
          )}
        </div>

        {data.products.length === 0 ? (
          <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[12px] text-[#64748B]">
            Belum ada katalog produk, brand, atau lini layanan tercatat untuk IDX:{ticker}.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.products.map((prod) => (
              <div
                key={prod.id}
                className="flex flex-col overflow-hidden rounded-md border border-[#E6ECF5] bg-[#F8FAFD]"
              >
                {prod.primaryMediaId ? (
                  <div className="flex h-28 items-center justify-center bg-white border-b border-[#E6ECF5] p-2">
                    <img
                      src={`/api/v1/media/${encodeURIComponent(prod.primaryMediaId)}`}
                      alt={prod.productName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 items-center justify-between border-b border-[#E6ECF5] bg-white px-3">
                    <span className="rounded bg-[#EFF6FF] px-2 py-1 text-[10px] font-semibold text-[#0B1221]">
                      {prod.category}
                    </span>
                    <Package className="h-5 w-5 text-[#94A3B8]" />
                  </div>
                )}
                <div className="flex flex-1 flex-col justify-between p-3 text-[12px]">
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <div className="font-semibold text-[#0B1221]">{prod.productName}</div>
                      {canEdit && (
                        <button
                          type="button"
                          disabled={busyId === prod.id}
                          onClick={() => archiveItem("products", prod.id)}
                          className="text-[#94A3B8] hover:text-[#E11D48]"
                          aria-label="Arsipkan produk"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {prod.brandName && (
                      <div className="text-[11px] font-medium text-[#2563EB]">{prod.brandName}</div>
                    )}
                    {prod.description && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">{prod.description}</p>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#E6ECF5] pt-2 text-[10px] text-[#64748B]">
                    <span>{prod.targetMarket ?? prod.category}</span>
                    {prod.revenueSharePct !== null && (
                      <span className="font-mono font-semibold text-[#0B1221]">
                        {prod.revenueSharePct.toFixed(1)}% rev
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 4: SECTOR OPERATING KPIs & RESPONSIVE TREND CHART */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#0B1221]" />
            <h3 className="text-[14px] font-semibold text-[#0B1221]">
              {cfg.kpiSectionTitle} ({metricGroups.length} seri)
            </h3>
          </div>
          {canEdit && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenManager("kpis")}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
              >
                <Plus className="h-3 w-3" /> Input KPI
              </button>
              <button
                type="button"
                onClick={() => onOpenManager("import")}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#F8FAFD]"
              >
                Import CSV/Excel
              </button>
            </div>
          )}
        </div>

        {metricGroups.length === 0 ? (
          <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 space-y-2 text-[12px] text-[#64748B]">
            <div>
              Belum ada observasi KPI operasional tercatat untuk IDX:{ticker}. KPI yang direkomendasikan untuk sektor{" "}
              <strong className="text-[#0B1221]">{cfg.shortLabel}</strong>:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {cfg.recommendedKpis.map((k) => (
                <span
                  key={k.code}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[10px] text-[#1E293B]"
                >
                  {k.label} ({k.unit})
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* KPI Selector Cards */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-2 content-start">
              {metricGroups.map((grp) => {
                const latest = grp.points[grp.points.length - 1];
                const isSelected = activeMetric?.metricCode === grp.metricCode;
                return (
                  <button
                    key={grp.metricCode}
                    type="button"
                    onClick={() => setSelectedMetricCode(grp.metricCode)}
                    className={`rounded-md border p-3 text-left transition-colors ${
                      isSelected
                        ? "border-[#0B1221] bg-[#EFF6FF]"
                        : "border-[#E6ECF5] bg-[#F8FAFD] hover:border-[#94A3B8]"
                    }`}
                  >
                    <div className="truncate text-[11px] font-semibold text-[#475569]">{grp.metricLabel}</div>
                    <div className="mt-1 flex items-baseline gap-1">
                      <span className="font-mono text-[16px] font-bold text-[#0B1221] tabular-nums">
                        {latest.value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B]">{grp.unit}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-[#64748B]">
                      <span>{latest.periodLabel}</span>
                      <span>rev #{latest.revisionNo}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Responsive Recharts Trend Chart */}
            <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3 lg:col-span-7">
              {activeMetric && (
                <>
                  <div className="mb-2 flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#0B1221]">
                      {activeMetric.metricLabel} ({activeMetric.unit})
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {activeMetric.points.length} periode · Sumber: {activeMetric.points[activeMetric.points.length - 1]?.sourceName}
                    </span>
                  </div>
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={activeMetric.points} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" />
                        <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: "#64748B" }} />
                        <YAxis
                          domain={yDomain}
                          tick={{ fontSize: 11, fill: "#64748B" }}
                          tickFormatter={(v: number) => formatResponsiveAxisTick(v)}
                          width={56}
                        />
                        <Tooltip
                          formatter={(val: unknown) => [
                            `${Number(val).toLocaleString("id-ID", { maximumFractionDigits: 2 })} ${activeMetric.unit}`,
                            activeMetric.metricLabel,
                          ]}
                        />
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke="#0B1221"
                          strokeWidth={2.2}
                          dot={{ r: 4, fill: "#2563EB", strokeWidth: 1.5, stroke: "#FFFFFF" }}
                          activeDot={{ r: 6 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
