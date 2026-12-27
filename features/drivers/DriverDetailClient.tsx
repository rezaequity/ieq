"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Scale,
  Search,
} from "lucide-react";
import {
  InteractiveDriverChart,
  type ComparableDriverSeries,
} from "@/components/charts/InteractiveDriverChart";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import {
  computeFreshnessStatus,
  DIRECTION_META,
  RELEVANCE_META,
  type DriverRangePreset,
  type DriverRelevanceCode,
  type DriverSeriesPoint,
} from "@/lib/driver-analytics";
import type { RoleCode } from "@/lib/rbac";
import { formatNullableNumber } from "@/lib/utils";
import type {
  WorkspaceDriverMaster,
  WorkspaceImportBatch,
  WorkspaceSectorDriverLink,
  WorkspaceSectorSummary,
} from "@/services/driver-service";
import { DriverDataManagerModal } from "./DriverDataManagerModal";

interface DriverDetailClientProps {
  userRole: RoleCode | null;
  fromSector?: string;
  driver: {
    driverCode: string;
    driverName: string;
    layer: number;
    category: string;
    geography: string;
    unit: string;
    frequency: string;
    defaultChartType: string;
    description: string | null;
    sourceId: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
  };
  observations: DriverSeriesPoint[];
  revisions: Array<{
    id: string;
    observationDate: string;
    revisionNo: number;
    value: number | null;
    unit: string;
    sourceName: string | null;
    publicationDate: string | null;
    revisionReason: string | null;
    createdAt: string;
  }>;
  linkedSectors: Array<{
    id: string;
    sectorCode: string;
    sectorName: string;
    importance: string;
    impactDirection: string;
    analyticalNote: string | null;
    scenarioText: string | null;
    targetMetricText: string | null;
    lagText: string | null;
    reviewStatus: string;
  }>;
  linkedSubIndustries: Array<{
    subIndustryCode: string;
    subIndustryName: string;
    importance: string;
    impactDirection: string;
    kpiLinkMetricCode: string | null;
    analyticalNote: string | null;
  }>;
  incomingTransmissions: Array<Record<string, string | number | null>>;
  outgoingTransmissions: Array<Record<string, string | number | null>>;
  affectedCompanies: Array<{
    primaryTicker: string;
    officialName: string;
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryCode: string | null;
    subIndustryName: string | null;
    listingBoard: string | null;
    logoUrl: string | null;
    linkBasis: "sub_industry" | "sector";
  }>;
  comparableSeries: ComparableDriverSeries[];
  workspaceDrivers: WorkspaceDriverMaster[];
  workspaceSectors: WorkspaceSectorSummary[];
  workspaceSectorLinks: WorkspaceSectorDriverLink[];
  importBatches: WorkspaceImportBatch[];
}

export function DriverDetailClient({
  userRole,
  fromSector,
  driver,
  observations,
  revisions,
  linkedSectors,
  linkedSubIndustries,
  incomingTransmissions,
  outgoingTransmissions,
  affectedCompanies,
  comparableSeries,
  workspaceDrivers,
  workspaceSectors,
  workspaceSectorLinks,
  importBatches,
}: DriverDetailClientProps) {
  const router = useRouter();
  const canEdit = userRole === "researcher" || userRole === "admin";
  const isAdmin = userRole === "admin";

  const [chartTab, setChartTab] = useState<"chart" | "table" | "revisions">("chart");
  const [range, setRange] = useState<DriverRangePreset>("3Y");
  const [copied, setCopied] = useState(false);
  const [companyQ, setCompanyQ] = useState("");
  const [companyPage, setCompanyPage] = useState(1);
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const validObs = observations.filter((o) => o.value !== null);
  const latestObs = validObs.length > 0 ? validObs[validObs.length - 1] : null;
  const freshness = computeFreshnessStatus(latestObs?.observationDate ?? null, driver.frequency);

  const filteredCompanies = useMemo(() => {
    const q = companyQ.trim().toLowerCase();
    if (!q) return affectedCompanies;
    return affectedCompanies.filter(
      (c) =>
        c.primaryTicker.toLowerCase().includes(q) ||
        c.officialName.toLowerCase().includes(q) ||
        (c.subIndustryName ?? "").toLowerCase().includes(q)
    );
  }, [affectedCompanies, companyQ]);

  const companyPageSize = 10;
  const totalCompanyPages = Math.max(1, Math.ceil(filteredCompanies.length / companyPageSize));
  const safeCompPage = Math.min(companyPage, totalCompanyPages);
  const visibleCompanies = filteredCompanies.slice(
    (safeCompPage - 1) * companyPageSize,
    safeCompPage * companyPageSize
  );

  function handleCopyLink() {
    if (typeof window !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  function toggleTicker(ticker: string) {
    setSelectedTickers((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker);
      if (prev.length >= 8) return prev;
      return [...prev, ticker];
    });
  }

  const backHref = fromSector ? `/drivers?sector=${fromSector}&driver=${driver.driverCode}` : `/drivers?driver=${driver.driverCode}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Economic Drivers", href: backHref },
            { label: driver.driverName },
          ]}
        />
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0B1221] hover:bg-[#F8FAFD]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Daftar Driver
        </Link>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-[#059669]/40 bg-[#ECFDF5] px-4 py-2.5 text-[12px] text-[#166534]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="text-[11px] font-semibold underline">
            Tutup
          </button>
        </div>
      )}

      {/* Header Card */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#0B1221] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                LAYER {driver.layer}
              </span>
              <span className="text-[12px] font-medium text-[#2563EB]">{driver.category}</span>
              <span className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                {driver.driverCode}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  freshness.status === "fresh"
                    ? "bg-[#ECFDF5] text-[#166534]"
                    : freshness.status === "stale"
                      ? "bg-[#FFFBF0] text-[#8F6412]"
                      : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {freshness.label}
              </span>
            </div>
            <h1 className="mt-2 text-[22px] font-semibold tracking-tight text-[#0B1221]">
              {driver.driverName}
            </h1>
            {driver.description && (
              <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[#64748B]">
                {driver.description}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-2 text-right text-[11px]">
              <div className="text-[#64748B]">
                Satuan &amp; Frekuensi:{" "}
                <strong className="text-[#0B1221]">
                  {driver.unit} · {driver.frequency}
                </strong>
              </div>
              <div className="mt-0.5 text-[#64748B]">
                Geografi: <strong className="text-[#0B1221]">{driver.geography}</strong> · Sumber:{" "}
                <strong className="text-[#0B1221]">{driver.sourceName || driver.sourceId || "Tier 1/2"}</strong>
              </div>
              <div className="mt-0.5 text-[#64748B] tabular-nums">
                Observasi Terakhir: <strong className="text-[#0B1221]">{latestObs?.observationDate ?? "Belum ada"}</strong>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Database className="h-3.5 w-3.5" />
                  Edit / Input Observasi
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0B1221] hover:bg-[#F8FAFD]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Tersalin" : "Salin Tautan"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Chart, Observation Table & Revision History */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 sm:p-5 lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] pb-2.5">
          <div className="flex gap-1.5">
            {(
              [
                { id: "chart", label: "Grafik Historis" },
                { id: "table", label: `Tabel Observasi (${validObs.length})` },
                { id: "revisions", label: `Riwayat Revisi (${revisions.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setChartTab(t.id)}
                className={`rounded px-3 py-1 text-[12px] font-semibold transition-colors ${
                  chartTab === t.id
                    ? "bg-[#0B1221] text-white"
                    : "bg-[#F8FAFD] text-[#475569] hover:bg-[#E6ECF5]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {driver.sourceUrl && (
            <a
              href={driver.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-medium text-[#2563EB] hover:underline"
            >
              Sumber Resmi ↗
            </a>
          )}
        </div>

        {chartTab === "chart" && (
          <InteractiveDriverChart
            driverCode={driver.driverCode}
            driverName={driver.driverName}
            unit={driver.unit}
            frequency={driver.frequency}
            defaultChartType={driver.defaultChartType}
            sourceLabel={driver.sourceName}
            observations={observations}
            range={range}
            onRangeChange={setRange}
            canEdit={canEdit}
            onOpenInput={() => setModalOpen(true)}
            comparableSeries={comparableSeries}
          />
        )}

        {chartTab === "table" && (
          <div className="overflow-x-auto">
            {observations.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-[#64748B]">
                Belum ada observasi historis yang tercatat untuk {driver.driverCode}.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2">Tanggal Observasi</th>
                    <th className="px-3 py-2">Tanggal Publikasi</th>
                    <th className="px-3 py-2 text-right">Nilai ({driver.unit})</th>
                    <th className="px-3 py-2">Revisi</th>
                    <th className="px-3 py-2">Sumber &amp; Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5]">
                  {[...observations].reverse().map((o) => (
                    <tr key={`${o.observationDate}-${o.revisionNo ?? 1}`}>
                      <td className="px-3 py-2 font-mono font-semibold text-[#0B1221]">{o.observationDate}</td>
                      <td className="px-3 py-2 font-mono text-[#64748B]">{o.publicationDate || "—"}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                        {o.value !== null ? formatNullableNumber(o.value, { decimals: 2 }) : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#475569]">v{o.revisionNo ?? 1}</td>
                      <td className="px-3 py-2 text-[11px] text-[#64748B]">
                        {o.sourceName || driver.sourceName || "—"}
                        {o.revisionReason ? ` · ${o.revisionReason}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {chartTab === "revisions" && (
          <div className="overflow-x-auto">
            {revisions.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-[#64748B]">
                Belum ada jejak revisi observasi. Setiap penambahan atau revisi eksplisit dicatat permanen di sini.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Versi</th>
                    <th className="px-3 py-2 text-right">Nilai</th>
                    <th className="px-3 py-2">Alasan Revisi</th>
                    <th className="px-3 py-2">Waktu Dicatat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5]">
                  {revisions.map((rev) => (
                    <tr key={rev.id}>
                      <td className="px-3 py-2 font-mono text-[#0B1221]">{rev.observationDate}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#2563EB]">v{rev.revisionNo}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {rev.value !== null ? `${formatNullableNumber(rev.value, { decimals: 2 })} ${rev.unit}` : "NULL"}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[#475569]">{rev.revisionReason || "—"}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#64748B]">
                        {rev.createdAt.slice(0, 16).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      {/* 3-Column Causal Transmission Explorer: Incoming -> Current Driver -> Outgoing */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
        <h2 className="text-[14px] font-semibold text-[#0B1221]">
          Transmission Explorer — Alur Transmisi 5-Layer ({incomingTransmissions.length + outgoingTransmissions.length} Jalur Aktual)
        </h2>
        <p className="mt-0.5 text-[11px] text-[#64748B]">
          Memisahkan pendorong masuk (Upstream) dan dampak keluar (Downstream) berdasarkan relasi aktual di database tanpa mengarang perantara.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
          {/* Column 1: Incoming */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              1. Incoming Drivers ({incomingTransmissions.length})
            </div>
            {incomingTransmissions.length === 0 ? (
              <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-3 text-[11px] text-[#64748B]">
                Variabel pendorong primer (tidak ada incoming driver yang tercatat).
              </div>
            ) : (
              incomingTransmissions.map((t) => {
                const dm = DIRECTION_META[String(t.direction ?? "unknown")] ?? DIRECTION_META.unknown;
                return (
                  <div key={String(t.id)} className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <Link
                        href={`/drivers/${String(t.sourceDriverCode)}`}
                        className="font-semibold text-[#2563EB] hover:underline"
                      >
                        {String(t.sourceDriverName)}
                      </Link>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}>
                        {dm.symbol} {dm.label} · {t.typicalLagQuarters != null ? `${t.typicalLagQuarters}Q` : "lag —"}
                      </span>
                    </div>
                    {t.mechanismDescription && (
                      <p className="mt-1 text-[11px] text-[#475569]">{String(t.mechanismDescription)}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Column 2: Current Driver Focus */}
          <div className="flex flex-col items-center justify-center rounded-md border-2 border-[#0B1221] bg-[#0B1221] p-4 text-center text-white">
            <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-[10px] font-semibold">
              LAYER {driver.layer} · DRIVER AKTIF
            </span>
            <div className="mt-2 text-[16px] font-bold">{driver.driverName}</div>
            <div className="mt-1 font-mono text-[11px] text-slate-300">
              {driver.driverCode} · {driver.unit}
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-200">
              <span>{incomingTransmissions.length} masuk</span>
              <ArrowRight className="h-3.5 w-3.5" />
              <span>{outgoingTransmissions.length} keluar</span>
            </div>
          </div>

          {/* Column 3: Outgoing */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              3. Outgoing Effects ({outgoingTransmissions.length})
            </div>
            {outgoingTransmissions.length === 0 ? (
              <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-3 text-[11px] text-[#64748B]">
                Belum ada jalur transmisi keluar yang tercatat secara formal di tabel transmisi.
              </div>
            ) : (
              outgoingTransmissions.map((t) => {
                const dm = DIRECTION_META[String(t.direction ?? "unknown")] ?? DIRECTION_META.unknown;
                return (
                  <div key={String(t.id)} className="rounded border border-[#E6ECF5] bg-white p-3 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      {t.targetDriverCode ? (
                        <Link
                          href={`/drivers/${String(t.targetDriverCode)}`}
                          className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                        >
                          → {String(t.targetDriverName ?? t.targetDriverCode)}
                        </Link>
                      ) : (
                        <span className="font-semibold text-[#166534]">
                          → L5: {String(t.targetMetricName ?? t.targetMetricCode)}
                        </span>
                      )}
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${dm.badgeClass}`}>
                        {dm.symbol} {dm.label} · {t.typicalLagQuarters != null ? `${t.typicalLagQuarters}Q` : "lag —"}
                      </span>
                    </div>
                    {t.sectorCode && (
                      <div className="mt-1 text-[10px] font-medium text-[#2563EB]">
                        Sektor {String(t.sectorCode)} · {String(t.sectorName ?? "")}
                      </div>
                    )}
                    {t.mechanismDescription && (
                      <p className="mt-1 text-[11px] text-[#475569]">{String(t.mechanismDescription)}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Section: Sector/Sub-Industry Exposure + Affected IDX Issuers */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Linked Sectors & Sub-Industries */}
        <section className="space-y-4 rounded-xl border border-[#E6ECF5] bg-white p-4 lg:col-span-5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#0B1221]">
              Paparan Sektor GICS ({linkedSectors.length})
            </h2>
            <div className="mt-2 space-y-2 text-[12px]">
              {linkedSectors.map((s) => {
                const rel = RELEVANCE_META[s.importance as DriverRelevanceCode] ?? RELEVANCE_META.contextual;
                const dir = DIRECTION_META[s.impactDirection] ?? DIRECTION_META.unknown;
                return (
                  <Link
                    key={s.id}
                    href={`/sectors/${s.sectorCode}`}
                    className="block rounded border border-[#E6ECF5] p-3 hover:border-[#2563EB]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-[#0B1221]">
                        {s.sectorCode} · {s.sectorName}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${rel.badgeClass}`}>
                          {rel.label}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${dir.badgeClass}`}>
                          {dir.label}
                        </span>
                      </div>
                    </div>
                    {(s.scenarioText || s.targetMetricText) && (
                      <div className="mt-1 text-[11px] text-[#1E293B]">
                        {s.scenarioText} {s.targetMetricText ? `→ ${s.targetMetricText}` : ""} · Lag:{" "}
                        {s.lagText || "Belum diketahui"}
                      </div>
                    )}
                    {s.analyticalNote && (
                      <p className="mt-1 text-[11px] text-[#64748B]">{s.analyticalNote}</p>
                    )}
                  </Link>
                );
              })}
              {linkedSectors.length === 0 && (
                <p className="text-[12px] text-[#64748B]">Terhubung pada level sub-industri / operasional.</p>
              )}
            </div>
          </div>

          {linkedSubIndustries.length > 0 && (
            <div>
              <h2 className="text-[14px] font-semibold text-[#0B1221]">
                Sub-Industri Terhubung ({linkedSubIndustries.length})
              </h2>
              <div className="mt-2 space-y-2 text-[12px]">
                {linkedSubIndustries.map((sub) => (
                  <Link
                    key={sub.subIndustryCode}
                    href={`/industries/${sub.subIndustryCode}`}
                    className="block rounded border border-[#E6ECF5] p-2.5 hover:border-[#2563EB]"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#0B1221]">
                      <span>
                        {sub.subIndustryCode} · {sub.subIndustryName}
                      </span>
                      <span className="font-mono text-[10px] text-[#2563EB]">{sub.kpiLinkMetricCode ?? "—"}</span>
                    </div>
                    {sub.analyticalNote && (
                      <p className="mt-1 text-[11px] text-[#64748B]">{sub.analyticalNote}</p>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Emiten IDX Terkait */}
        <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0B1221]">
                Emiten IDX Terkait ({affectedCompanies.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Keterkaitan berbasis klasifikasi sektor/sub-industri — sensitivitas spesifik tiap emiten tetap memerlukan verifikasi fundamental.
              </p>
            </div>
            {selectedTickers.length >= 2 && (
              <Link
                href={`/compare?tickers=${encodeURIComponent(selectedTickers.join(","))}`}
                className="inline-flex items-center gap-1.5 rounded bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
              >
                <Scale className="h-3.5 w-3.5" />
                Bandingkan {selectedTickers.length} Emiten →
              </Link>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="search"
                value={companyQ}
                onChange={(e) => {
                  setCompanyQ(e.target.value);
                  setCompanyPage(1);
                }}
                placeholder="Cari ticker atau nama emiten..."
                className="w-full rounded border border-[#CBD5E1] py-1.5 pl-8 pr-2.5 text-[12px]"
              />
            </div>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              Dipilih untuk Compare: <strong>{selectedTickers.length}/8</strong>
            </span>
          </div>

          <div className="mt-3 overflow-x-auto rounded border border-[#E6ECF5]">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                  <th className="w-8 px-2.5 py-2"></th>
                  <th className="px-2.5 py-2">Emiten</th>
                  <th className="px-2.5 py-2">Sektor / Sub-Industri</th>
                  <th className="px-2.5 py-2">Dasar Keterkaitan</th>
                  <th className="px-2.5 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {visibleCompanies.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-[#64748B]">
                      Tidak ada emiten terkait yang cocok.
                    </td>
                  </tr>
                ) : (
                  visibleCompanies.map((c) => {
                    const checked = selectedTickers.includes(c.primaryTicker);
                    return (
                      <tr key={c.primaryTicker} className="hover:bg-[#F8FAFD]">
                        <td className="px-2.5 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${c.primaryTicker} untuk perbandingan`}
                            checked={checked}
                            disabled={!checked && selectedTickers.length >= 8}
                            onChange={() => toggleTicker(c.primaryTicker)}
                          />
                        </td>
                        <td className="px-2.5 py-2">
                          <Link
                            href={`/companies/${c.primaryTicker}`}
                            className="flex items-center gap-2 hover:text-[#2563EB]"
                          >
                            <CompanyLogo
                              ticker={c.primaryTicker}
                              name={c.officialName}
                              sectorCode={c.sectorCode}
                              logoUrl={c.logoUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#0B1221]">{c.primaryTicker}</div>
                              <div className="truncate max-w-[180px] text-[11px] text-[#64748B]">
                                {c.officialName}
                              </div>
                            </div>
                          </Link>
                        </td>
                        <td className="px-2.5 py-2 text-[11px]">
                          <div className="font-medium text-[#0B1221]">
                            {c.sectorCode} · {c.sectorName}
                          </div>
                          <div className="truncate max-w-[190px] text-[#64748B]">
                            {c.subIndustryName || "—"}
                          </div>
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              c.linkBasis === "sub_industry"
                                ? "border-[#059669]/30 bg-[#ECFDF5] text-[#166534]"
                                : "border-[#CBD5E1] bg-[#F8FAFD] text-[#475569]"
                            }`}
                          >
                            {c.linkBasis === "sub_industry" ? "Sub-Industri" : "Sektor GICS"}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/companies/${c.primaryTicker}`}
                              className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0B1221] hover:bg-[#F1F5F9]"
                            >
                              Lihat
                            </Link>
                            <Link
                              href={`/compare?ticker=${c.primaryTicker}`}
                              className="rounded border border-[#2563EB]/40 bg-[#EBF2FA] px-2 py-0.5 text-[11px] font-medium text-[#0B1221] hover:bg-[#DBEAFE]"
                            >
                              Compare
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalCompanyPages > 1 && (
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#64748B]">
              <span>
                Halaman {safeCompPage} / {totalCompanyPages} ({filteredCompanies.length} emiten)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={safeCompPage <= 1}
                  onClick={() => setCompanyPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[#0B1221] disabled:opacity-45"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safeCompPage >= totalCompanyPages}
                  onClick={() => setCompanyPage((p) => Math.min(totalCompanyPages, p + 1))}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[#0B1221] disabled:opacity-45"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {modalOpen && (
        <DriverDataManagerModal
          initialTab="observations"
          initialDriverCode={driver.driverCode}
          initialSectorCode={fromSector}
          isAdmin={isAdmin}
          drivers={workspaceDrivers}
          sectors={workspaceSectors}
          sectorLinks={workspaceSectorLinks}
          importBatches={importBatches}
          onClose={() => setModalOpen(false)}
          onSaved={(msg) => {
            setModalOpen(false);
            setBanner(msg);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
