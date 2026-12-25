"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type {
  DriverConnectionStatus,
  DriverUpdatePolicy,
} from "@/lib/driver-update-policy";
import { formatNullableNumber } from "@/lib/utils";

interface PolicyDriverRow {
  driverCode: string;
  driverName: string;
  layer: number;
  category: string;
  unit: string;
  frequency: string;
  sourceName: string | null;
  updatePolicy: DriverUpdatePolicy;
  policyReason: string | null;
  verifiedConnectorId: string | null;
  hasVerifiedConnectorAvailable: boolean;
  syncSchedule: string;
  connectionStatus: DriverConnectionStatus;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  observationCount: number;
  latestDate: string | null;
  latestValue: number | null;
  isStale: boolean;
  isDeprecatedSplit: boolean;
  importance?: string;
  impactDirection?: string;
}

interface SectorPolicySummary {
  sectorCode: string;
  sectorName: string;
  counts: { auto: number; manual: number; unavailable: number; total: number };
  drivers: PolicyDriverRow[];
}

interface ConnectorInfo {
  connectorId: string;
  providerName: string;
  sourceUrl: string;
  publicationSchedule: string;
  accessType: string;
  seriesCount: number;
}

interface PolicyTransitionRecord {
  id: string;
  driverCode: string;
  fromPolicy: DriverUpdatePolicy;
  toPolicy: DriverUpdatePolicy;
  verifiedConnectorId: string | null;
  reason: string;
  verifiedBy: string | null;
  createdAt: string;
}

interface PolicyMatrixPayload {
  summary: {
    totalDrivers: number;
    autoCount: number;
    manualCount: number;
    unavailableCount: number;
    connectedCount: number;
    staleOrErrorAutoCount: number;
    driversWithActualData: number;
  };
  connectors: ConnectorInfo[];
  perSector: SectorPolicySummary[];
  drivers: PolicyDriverRow[];
  transitions: PolicyTransitionRecord[];
}

interface DriverPolicyModalProps {
  isAdmin: boolean;
  canEdit: boolean;
  initialSectorCode?: string;
  onClose: () => void;
  onOpenManualInput: (driverCode: string) => void;
  onUpdated: (message?: string) => void;
}

const POLICY_BADGE: Record<DriverUpdatePolicy, { label: string; cls: string }> = {
  AUTO: {
    label: "AUTO",
    cls: "border-[#23856D]/40 bg-[#ECFDF5] text-[#166534]",
  },
  MANUAL: {
    label: "MANUAL",
    cls: "border-[#3973B9]/35 bg-[#EFF6FF] text-[#1E40AF]",
  },
  UNAVAILABLE: {
    label: "UNAVAILABLE",
    cls: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
  },
};

const CONNECTION_BADGE: Record<DriverConnectionStatus, { label: string; cls: string }> = {
  connected: {
    label: "Terhubung",
    cls: "bg-[#ECFDF5] text-[#166534] border-[#BBF7D0]",
  },
  stale: {
    label: "Kedaluwarsa",
    cls: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
  },
  error: {
    label: "Sync Gagal",
    cls: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  },
  manual_only: {
    label: "Manual / CSV",
    cls: "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]",
  },
  unavailable: {
    label: "Belum Tersedia",
    cls: "bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]",
  },
};

export function DriverPolicyModal({
  isAdmin,
  canEdit,
  initialSectorCode,
  onClose,
  onOpenManualInput,
  onUpdated,
}: DriverPolicyModalProps) {
  const [data, setData] = useState<PolicyMatrixPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);

  const [viewMode, setViewMode] = useState<"sector" | "master" | "history">("sector");
  const [sectorFilter, setSectorFilter] = useState<string>(
    initialSectorCode && initialSectorCode !== "ALL" ? initialSectorCode : "ALL"
  );
  const [policyFilter, setPolicyFilter] = useState<"ALL" | DriverUpdatePolicy>("ALL");
  const [search, setSearch] = useState("");

  // Active transition dialog
  const [transitionTarget, setTransitionTarget] = useState<{
    driver: PolicyDriverRow;
    toPolicy: DriverUpdatePolicy;
    reason: string;
  } | null>(null);
  const [submittingTransition, setSubmittingTransition] = useState(false);

  async function fetchMatrix() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/policy", { cache: "no-store" });
      const json = (await res.json()) as {
        data?: PolicyMatrixPayload;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal memuat matriks kebijakan pembaruan driver.");
        return;
      }
      setData(json.data);
    } catch {
      setError("Kesalahan jaringan saat memuat kebijakan pembaruan driver.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchMatrix();
  }, []);

  async function handleReconcile() {
    setReconciling(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reconcile" }),
      });
      const json = (await res.json()) as {
        data?: { autoCount: number; manualCount: number; unavailableCount: number; total: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal merekonsiliasi kebijakan pembaruan.");
        return;
      }
      const msg = `Kebijakan pembaruan direkonsiliasi (${json.data.total} driver): ${json.data.autoCount} AUTO, ${json.data.manualCount} MANUAL, ${json.data.unavailableCount} UNAVAILABLE.`;
      setNotice(msg);
      await fetchMatrix();
      onUpdated(msg);
    } catch {
      setError("Kesalahan jaringan saat merekonsiliasi kebijakan pembaruan.");
    } finally {
      setReconciling(false);
    }
  }

  async function handleConfirmTransition() {
    if (!transitionTarget) return;
    setSubmittingTransition(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transition",
          driverCode: transitionTarget.driver.driverCode,
          toPolicy: transitionTarget.toPolicy,
          verifiedConnectorId: transitionTarget.driver.verifiedConnectorId,
          reason: transitionTarget.reason,
        }),
      });
      const json = (await res.json()) as {
        data?: { driverCode: string; fromPolicy: string; toPolicy: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Transisi kebijakan ditolak.");
        return;
      }
      const msg = `Mode pembaruan ${json.data.driverCode} diubah dari ${json.data.fromPolicy} → ${json.data.toPolicy} (riwayat observasi tetap utuh).`;
      setNotice(msg);
      setTransitionTarget(null);
      await fetchMatrix();
      onUpdated(msg);
    } catch {
      setError("Kesalahan jaringan saat mengubah mode pembaruan.");
    } finally {
      setSubmittingTransition(false);
    }
  }

  const q = search.trim().toLowerCase();

  const filteredMasterRows = useMemo(() => {
    if (!data) return [];
    return data.drivers.filter((d) => {
      if (policyFilter !== "ALL" && d.updatePolicy !== policyFilter) return false;
      if (q) {
        const hay = `${d.driverCode} ${d.driverName} ${d.sourceName ?? ""} ${d.policyReason ?? ""} ${d.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, policyFilter, q]);

  const filteredSectors = useMemo(() => {
    if (!data) return [];
    return data.perSector
      .filter((s) => sectorFilter === "ALL" || s.sectorCode === sectorFilter)
      .map((s) => ({
        ...s,
        drivers: s.drivers.filter((d) => {
          if (policyFilter !== "ALL" && d.updatePolicy !== policyFilter) return false;
          if (q) {
            const hay = `${d.driverCode} ${d.driverName} ${d.sourceName ?? ""} ${d.policyReason ?? ""} ${s.sectorName}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }),
      }))
      .filter((s) => s.drivers.length > 0 || (policyFilter === "ALL" && !q));
  }, [data, sectorFilter, policyFilter, q]);

  function renderPolicyTableRows(rows: PolicyDriverRow[], showImportance: boolean) {
    if (rows.length === 0) {
      return (
        <tr>
          <td colSpan={6} className="px-4 py-6 text-center text-[12px] text-[#64748B]">
            Tidak ada driver yang sesuai filter.
          </td>
        </tr>
      );
    }
    return rows.map((d) => {
      const pBadge = POLICY_BADGE[d.updatePolicy] ?? POLICY_BADGE.MANUAL;
      const cBadge = CONNECTION_BADGE[d.connectionStatus] ?? CONNECTION_BADGE.manual_only;
      return (
        <tr key={`${d.driverCode}-${d.importance ?? "m"}`} className="align-top hover:bg-[#F8FAFC]">
          <td className="px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-[#172B4D] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-white">
                L{d.layer}
              </span>
              <span className="font-mono text-[10.5px] font-semibold text-[#3973B9]">
                {d.driverCode}
              </span>
              {showImportance && d.importance && (
                <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1 py-0.5 text-[9.5px] font-medium text-[#475569]">
                  {d.importance === "primary" ? "Utama" : d.importance === "secondary" ? "Pendukung" : "Kondisional"}
                </span>
              )}
            </div>
            <div className="mt-0.5 font-semibold text-[#172B4D]">{d.driverName}</div>
            <div className="mt-0.5 text-[10px] text-[#64748B] tabular-nums">
              {d.observationCount > 0 ? (
                <>
                  Aktual: <strong className="text-[#17202D]">{formatNullableNumber(d.latestValue, { decimals: 2 })} {d.unit}</strong>{" "}
                  ({d.latestDate} · {d.observationCount} obs)
                </>
              ) : (
                <span>Belum ada observasi aktual ({d.unit})</span>
              )}
            </div>
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap">
            <span className={`inline-flex rounded border px-2 py-0.5 font-mono text-[10.5px] font-bold ${pBadge.cls}`}>
              {pBadge.label}
            </span>
            <div className="mt-1 font-mono text-[10px] text-[#64748B]">
              Jadwal: {d.syncSchedule}
            </div>
            {d.verifiedConnectorId && (
              <div className="mt-0.5 font-mono text-[9.5px] text-[#23856D]">
                {d.verifiedConnectorId}
              </div>
            )}
          </td>
          <td className="px-3 py-2.5 text-[11px] text-[#334155]">
            <div className="font-medium text-[#172B4D]">{d.sourceName || "Tier 1 / 2 Referensi"}</div>
            <div className="text-[10px] text-[#64748B]">Frekuensi: {d.frequency}</div>
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap">
            <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold ${cBadge.cls}`}>
              {d.connectionStatus === "connected" ? (
                <Wifi className="h-3 w-3" />
              ) : d.connectionStatus === "stale" ? (
                <Clock className="h-3 w-3" />
              ) : d.connectionStatus === "error" ? (
                <AlertTriangle className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {cBadge.label}
            </span>
            {d.lastSyncAt && (
              <div className="mt-1 font-mono text-[9.5px] text-[#64748B]">
                Sync: {d.lastSyncAt.slice(0, 16).replace("T", " ")}Z
              </div>
            )}
            {d.lastSyncError && (
              <div className="mt-0.5 max-w-[180px] truncate text-[9.5px] text-[#B91C1C]" title={d.lastSyncError}>
                {d.lastSyncError}
              </div>
            )}
          </td>
          <td className="px-3 py-2.5 text-[11px] leading-relaxed text-[#475569] max-w-[300px]">
            {d.policyReason || "—"}
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap text-right">
            <div className="flex flex-col items-end gap-1">
              {canEdit && !d.isDeprecatedSplit && (
                <button
                  type="button"
                  onClick={() => onOpenManualInput(d.driverCode)}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#172B4D] hover:border-[#3973B9] hover:text-[#3973B9]"
                >
                  <Pencil className="h-3 w-3" />
                  Input Manual
                </button>
              )}
              {isAdmin && !d.isDeprecatedSplit && d.updatePolicy === "AUTO" && (
                <button
                  type="button"
                  onClick={() =>
                    setTransitionTarget({
                      driver: d,
                      toPolicy: "MANUAL",
                      reason: "Dialihkan sementara ke mode MANUAL oleh admin untuk kontrol kurasi manual.",
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-[10px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  <ArrowRightLeft className="h-3 w-3" />
                  Alihkan ke MANUAL
                </button>
              )}
              {isAdmin && !d.isDeprecatedSplit && d.updatePolicy !== "AUTO" && (
                <button
                  type="button"
                  onClick={() =>
                    setTransitionTarget({
                      driver: d,
                      toPolicy: "AUTO",
                      reason: d.hasVerifiedConnectorAvailable
                        ? `Mengaktifkan kembali konektor terverifikasi untuk ${d.driverCode}.`
                        : `Mencoba promosi ${d.driverCode} ke AUTO.`,
                    })
                  }
                  title={
                    d.hasVerifiedConnectorAvailable
                      ? "Konektor terverifikasi tersedia — klik untuk promosi ke AUTO"
                      : "Belum memiliki konektor API terverifikasi (akan divalidasi & ditolak otomatis oleh policy guard)"
                  }
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold ${
                    d.hasVerifiedConnectorAvailable
                      ? "border-[#23856D]/40 bg-[#ECFDF5] text-[#166534] hover:bg-[#D1FAE5]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1]"
                  }`}
                >
                  <ArrowRightLeft className="h-3 w-3" />
                  {d.hasVerifiedConnectorAvailable ? "Promosi ke AUTO" : "Cek Syarat AUTO"}
                </button>
              )}
            </div>
          </td>
        </tr>
      );
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/65 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Kebijakan Pembaruan Data Driver Equity"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#172B4D] px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-[#6EE7B7]" />
              <h2 className="text-[16px] font-semibold">
                Kebijakan Pembaruan Data Driver Equity (AUTO · MANUAL · UNAVAILABLE)
              </h2>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#CBD5E1]">
              AUTO hanya aktif untuk konektor API/dataset resmi yang benar-benar terverifikasi. Data manual terverifikasi dilindungi dari overwrite otomatis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                disabled={reconciling}
                onClick={handleReconcile}
                className="inline-flex items-center gap-1.5 rounded border border-white/25 bg-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-white/20 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? "animate-spin" : ""}`} />
                {reconciling ? "Merekonsiliasi..." : "Rekonsiliasi Kebijakan"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal kebijakan pembaruan"
              className="rounded p-1.5 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {error && (
            <div className="flex items-start justify-between gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#B91C1C]">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button type="button" onClick={() => setError(null)} className="text-[11px] font-semibold underline">
                Tutup
              </button>
            </div>
          )}

          {notice && (
            <div className="flex items-start justify-between gap-2 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[12px] text-[#166534]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
              <button type="button" onClick={() => setNotice(null)} className="text-[11px] font-semibold underline">
                Tutup
              </button>
            </div>
          )}

          {/* Inline Transition Confirmation Box */}
          {transitionTarget && (
            <div className="rounded-md border border-[#3973B9] bg-[#EFF6FF] p-3.5 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[#172B4D]">
                  Konfirmasi Perpindahan Mode: <span className="font-mono">{transitionTarget.driver.driverCode}</span>{" "}
                  ({transitionTarget.driver.updatePolicy} → {transitionTarget.toPolicy})
                </div>
                <button
                  type="button"
                  onClick={() => setTransitionTarget(null)}
                  className="text-[11px] font-medium text-[#475569] underline"
                >
                  Batal
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#475569]">
                Riwayat observasi historis tetap dipertahankan penuh. Promosi ke <strong>AUTO</strong> hanya diizinkan jika konektor terverifikasi aktif untuk driver ini.
              </p>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={transitionTarget.reason}
                  onChange={(e) =>
                    setTransitionTarget({ ...transitionTarget, reason: e.target.value })
                  }
                  placeholder="Alasan perubahan mode (minimal 5 karakter)..."
                  className="flex-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#17202D]"
                />
                <button
                  type="button"
                  disabled={submittingTransition || transitionTarget.reason.trim().length < 5}
                  onClick={handleConfirmTransition}
                  className="rounded bg-[#172B4D] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#294765] disabled:opacity-50"
                >
                  {submittingTransition ? "Memproses..." : `Terapkan ${transitionTarget.toPolicy}`}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-[12px] text-[#64748B]">
              Memuat matriks kebijakan pembaruan driver 11 sektor...
            </div>
          ) : data ? (
            <>
              {/* 5 Summary KPI Cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Total Driver</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#172B4D] tabular-nums">
                    {data.summary.totalDrivers}
                  </div>
                  <div className="text-[10px] text-[#64748B]">
                    {data.summary.driversWithActualData} memiliki data aktual
                  </div>
                </div>
                <div className="rounded-md border border-[#BBF7D0] bg-[#ECFDF5]/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#166534]">AUTO (Terverifikasi)</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#166534] tabular-nums">
                    {data.summary.autoCount}
                  </div>
                  <div className="text-[10px] text-[#166534]/85">
                    {data.summary.connectedCount} terhubung mutakhir
                  </div>
                </div>
                <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#1E40AF]">MANUAL</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#1E40AF] tabular-nums">
                    {data.summary.manualCount}
                  </div>
                  <div className="text-[10px] text-[#1E40AF]/85">Input manual &amp; impor CSV/Excel</div>
                </div>
                <div className="rounded-md border border-[#CBD5E1] bg-[#F1F5F9] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#475569]">UNAVAILABLE</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#475569] tabular-nums">
                    {data.summary.unavailableCount}
                  </div>
                  <div className="text-[10px] text-[#64748B]">Feed berlisensi / seri lama</div>
                </div>
                <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3">
                  <div className="text-[10px] font-semibold uppercase text-[#92400E]">AUTO Kedaluwarsa/Error</div>
                  <div className="mt-0.5 text-[20px] font-bold text-[#92400E] tabular-nums">
                    {data.summary.staleOrErrorAutoCount}
                  </div>
                  <div className="text-[10px] text-[#92400E]/85">Fallback manual tersedia</div>
                </div>
              </div>

              {/* Verified Connectors Registry Strip */}
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#475569]">
                  Konektor Otomatis Terverifikasi Aktif ({data.connectors.length} Sumber Resmi)
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-3">
                  {data.connectors.map((c) => (
                    <div
                      key={c.connectorId}
                      className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#172B4D]">{c.providerName}</span>
                        <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#166534]">
                          {c.seriesCount} seri
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#64748B]">
                        <span className="font-mono">{c.connectorId}</span>
                        <span>Jadwal: <strong>{c.publicationSchedule}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* View Tabs & Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "sector", label: "Per Sektor (11 GICS)" },
                      { id: "master", label: `Semua Master (${data.drivers.length})` },
                      { id: "history", label: `Riwayat Transisi (${data.transitions.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setViewMode(t.id)}
                      className={`rounded-md px-3 py-1.5 text-[11.5px] font-semibold ${
                        viewMode === t.id
                          ? "bg-[#172B4D] text-white"
                          : "border border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {viewMode !== "history" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {viewMode === "sector" && (
                      <select
                        aria-label="Filter sektor"
                        value={sectorFilter}
                        onChange={(e) => setSectorFilter(e.target.value)}
                        className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#172B4D]"
                      >
                        <option value="ALL">Semua 11 Sektor</option>
                        {data.perSector.map((s) => (
                          <option key={s.sectorCode} value={s.sectorCode}>
                            {s.sectorCode} · {s.sectorName} ({s.counts.auto}A / {s.counts.manual}M / {s.counts.unavailable}U)
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label="Filter mode pembaruan"
                      value={policyFilter}
                      onChange={(e) => setPolicyFilter(e.target.value as "ALL" | DriverUpdatePolicy)}
                      className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#172B4D]"
                    >
                      <option value="ALL">Semua Mode</option>
                      <option value="AUTO">AUTO saja</option>
                      <option value="MANUAL">MANUAL saja</option>
                      <option value="UNAVAILABLE">UNAVAILABLE saja</option>
                    </select>

                    <div className="relative w-48">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Cari driver / sumber..."
                        className="w-full rounded border border-[#CBD5E1] bg-white py-1.5 pl-8 pr-2.5 text-[11.5px]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* View 1: Per-Sector Matrix */}
              {viewMode === "sector" && (
                <div className="space-y-4">
                  {filteredSectors.map((sec) => (
                    <div key={sec.sectorCode} className="overflow-hidden rounded-md border border-[#E2E8F0]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2">
                        <div className="font-semibold text-[13px] text-[#172B4D]">
                          <span className="font-mono text-[#3973B9]">{sec.sectorCode}</span> · {sec.sectorName}
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#166534]">
                            {sec.counts.auto} AUTO
                          </span>
                          <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-semibold text-[#1E40AF]">
                            {sec.counts.manual} MANUAL
                          </span>
                          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-semibold text-[#475569]">
                            {sec.counts.unavailable} UNAVAILABLE
                          </span>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[11.5px]">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] bg-white text-[10px] font-semibold uppercase text-[#64748B]">
                              <th className="px-3 py-2">Driver &amp; Data Aktual</th>
                              <th className="px-3 py-2">Mode &amp; Jadwal</th>
                              <th className="px-3 py-2">Sumber &amp; Frekuensi</th>
                              <th className="px-3 py-2">Status Koneksi</th>
                              <th className="px-3 py-2">Alasan Pemilihan Mode</th>
                              <th className="px-3 py-2 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {renderPolicyTableRows(sec.drivers, true)}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* View 2: All Master Drivers */}
              {viewMode === "master" && (
                <div className="overflow-x-auto rounded-md border border-[#E2E8F0]">
                  <table className="w-full border-collapse text-left text-[11.5px]">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold uppercase text-[#64748B]">
                        <th className="px-3 py-2">Driver &amp; Data Aktual</th>
                        <th className="px-3 py-2">Mode &amp; Jadwal</th>
                        <th className="px-3 py-2">Sumber &amp; Frekuensi</th>
                        <th className="px-3 py-2">Status Koneksi</th>
                        <th className="px-3 py-2">Alasan Pemilihan Mode</th>
                        <th className="px-3 py-2 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {renderPolicyTableRows(filteredMasterRows, false)}
                    </tbody>
                  </table>
                </div>
              )}

              {/* View 3: Transition Audit History */}
              {viewMode === "history" && (
                <div className="overflow-x-auto rounded-md border border-[#E2E8F0]">
                  <table className="w-full border-collapse text-left text-[11.5px]">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold uppercase text-[#64748B]">
                        <th className="px-3 py-2">Waktu</th>
                        <th className="px-3 py-2">Driver</th>
                        <th className="px-3 py-2">Perpindahan</th>
                        <th className="px-3 py-2">Konektor</th>
                        <th className="px-3 py-2">Alasan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {data.transitions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                            Belum ada perpindahan mode manual ↔ otomatis yang tercatat.
                          </td>
                        </tr>
                      ) : (
                        data.transitions.map((t) => (
                          <tr key={t.id}>
                            <td className="px-3 py-2 font-mono text-[10.5px] text-[#64748B] whitespace-nowrap">
                              {t.createdAt.slice(0, 19).replace("T", " ")}Z
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#172B4D]">
                              {t.driverCode}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className="font-mono text-[10.5px] font-semibold">
                                {t.fromPolicy} → {t.toPolicy}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-[10.5px] text-[#23856D]">
                              {t.verifiedConnectorId || "—"}
                            </td>
                            <td className="px-3 py-2 text-[#475569]">{t.reason}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
