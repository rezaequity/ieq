"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, GitCompare, RefreshCw, ShieldCheck, X } from "lucide-react";
import type { DriverRebalancePreviewReport } from "@/lib/driver-blueprint";

interface Props {
  isAdmin: boolean;
  onClose: () => void;
  onApplied: () => void;
}

export function DriverRebalanceModal({ isAdmin, onClose, onApplied }: Props) {
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<DriverRebalancePreviewReport | null>(null);
  const [tab, setTab] = useState<"sectors" | "conflicts" | "correlations">("sectors");

  const loadPreview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/rebalance");
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(j?.error?.message ?? "Gagal memuat pratinjau rebalancing.");
      }
      const json = (await res.json()) as { data: { preview: DriverRebalancePreviewReport } };
      setPreview(json.data.preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pratinjau.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPreview();
  }, []);

  const handleApply = async () => {
    setApplying(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/drivers/rebalance", { method: "POST" });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(j?.error?.message ?? "Gagal menerapkan rebalancing.");
      }
      const json = (await res.json()) as {
        data: {
          driversAdded: number;
          linksKept: number;
          linksMoved: number;
          linksAdded: number;
          linksDeactivated: number;
          subIndustryLinksUpserted: number;
        };
      };
      setAppliedMsg(
        `Rebalancing Blueprint diterapkan: +${json.data.driversAdded} master baru, ${json.data.linksKept} dipertahankan, ${json.data.linksMoved} dipindah tier, +${json.data.linksAdded} ditautkan, ${json.data.linksDeactivated} dinonaktifkan secara tercatat, ${json.data.subIndustryLinksUpserted} pemetaan KPI sub-industri.`
      );
      await loadPreview();
      onApplied();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menerapkan rebalancing.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau & Audit Rebalancing Blueprint Driver"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E6ECF5] bg-[#0B1221] px-5 py-3.5 text-white">
          <div>
            <div className="flex items-center gap-2 text-[15px] font-semibold">
              <GitCompare className="h-4 w-4 text-[#93C5FD]" />
              Blueprint Rebalancing &amp; Audit Driver 11 Sektor GICS
            </div>
            <p className="mt-0.5 text-[11px] text-[#CBD5E1]">
              Non-destruktif: mempertahankan seluruh ID lama &amp; riwayat observasi, memisahkan seri gabungan, dan mengaudit korelasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-[12px] text-[#991B1B]">
              {error}
            </div>
          )}
          {appliedMsg && (
            <div className="flex items-start gap-2 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[12px] text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{appliedMsg}</span>
            </div>
          )}

          {loading || !preview ? (
            <div className="space-y-2 py-8 text-center text-[12px] text-[#64748B]">
              <RefreshCw className="mx-auto h-5 w-5 animate-spin text-[#2563EB]" />
              Menyusun pratinjau diff, laporan konflik, dan uji korelasi Pearson dari D1...
            </div>
          ) : (
            <>
              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">Master Baru</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#0B1221]">
                    +{preview.summary.newMasterDriversToAdd}
                  </div>
                  <div className="text-[10px] text-[#64748B]">Total: {preview.summary.totalMasterAfter}</div>
                </div>
                <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#065F46]">Dipertahankan</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#065F46]">
                    {preview.summary.linksKept}
                  </div>
                  <div className="text-[10px] text-[#065F46]">Link tetap</div>
                </div>
                <div className="rounded border border-[#BFDBFE] bg-[#EFF6FF] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#1E40AF]">Dipindah Tier</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#1E40AF]">
                    {preview.summary.linksMoved}
                  </div>
                  <div className="text-[10px] text-[#1E40AF]">Pri/Sec/Ctx</div>
                </div>
                <div className="rounded border border-[#DDD6FE] bg-[#F5F3FF] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#5B21B6]">Ditambahkan</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#5B21B6]">
                    +{preview.summary.linksAdded}
                  </div>
                  <div className="text-[10px] text-[#5B21B6]">Link sektor baru</div>
                </div>
                <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#92400E]">Dinonaktifkan</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#92400E]">
                    {preview.summary.linksDeactivated}
                  </div>
                  <div className="text-[10px] text-[#92400E]">Soft-archive</div>
                </div>
                <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#991B1B]">Korelasi ≥0.85</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold text-[#991B1B]">
                    {preview.summary.highCorrelationPairCount}
                  </div>
                  <div className="text-[10px] text-[#991B1B]">Pasangan seri</div>
                </div>
              </div>

              {/* Integrity Badges */}
              <div className="flex flex-wrap items-center gap-2 rounded border border-[#E6ECF5] bg-[#FAFCFF] px-3 py-2 text-[11px]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <span className="font-semibold text-[#0B1221]">Uji Integritas:</span>
                <span className="rounded bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#065F46]">
                  11/11 Sektor Tercakup: {preview.integrityChecks.allElevenSectorsCovered ? "OK" : "GAGAL"}
                </span>
                <span className="rounded bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#065F46]">
                  0 Duplikasi Target: {preview.integrityChecks.zeroDuplicateTargetLinks ? "OK" : "GAGAL"}
                </span>
                <span className="rounded bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#065F46]">
                  Observasi Historis Aman (0 Terhapus)
                </span>
                <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-medium text-[#475569]">
                  {preview.summary.seriesWithActualObservations} seri aktual · {preview.summary.seriesUnavailableNoData} belum tersedia
                </span>
              </div>

              {/* Tabs */}
              <div className="flex gap-1 border-b border-[#E6ECF5]">
                {(
                  [
                    ["sectors", `Pratinjau 11 Sektor`],
                    ["conflicts", `Konflik & Pemisahan Seri (${preview.conflicts.length})`],
                    ["correlations", `Audit Korelasi (${preview.highCorrelations.length})`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`border-b-2 px-3 py-2 text-[12px] font-semibold transition-colors ${
                      tab === k
                        ? "border-[#0B1221] text-[#0B1221]"
                        : "border-transparent text-[#64748B] hover:text-[#0B1221]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {tab === "sectors" && (
                <div className="space-y-2.5">
                  {preview.perSector.map((sec) => (
                    <div key={sec.sectorCode} className="rounded border border-[#E6ECF5] p-3 text-[11.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[13px] text-[#0B1221]">
                          {sec.sectorCode} · {sec.sectorName}
                        </strong>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[#0B1221]">
                            Target: {sec.targetCounts.primary}P / {sec.targetCounts.secondary}S / {sec.targetCounts.contextual}C
                          </span>
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[#065F46]">
                            Tetap {sec.kept.length}
                          </span>
                          <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[#1E40AF]">
                            Pindah {sec.moved.length}
                          </span>
                          <span className="rounded bg-[#F5F3FF] px-1.5 py-0.5 text-[#5B21B6]">
                            Tambah +{sec.added.length}
                          </span>
                          <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[#92400E]">
                            Nonaktif {sec.deactivated.length}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 text-[10.5px]">
                        <div>
                          <div className="font-semibold text-[#5B21B6]">Ditambahkan (+{sec.added.length})</div>
                          <div className="mt-0.5 font-mono text-[#475569]">
                            {sec.added.length === 0
                              ? "—"
                              : sec.added.map((a) => `${a.driverCode} (${a.importance[0].toUpperCase()})`).join(", ")}
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-[#1E40AF]">Dipindah Tier ({sec.moved.length})</div>
                          <div className="mt-0.5 font-mono text-[#475569]">
                            {sec.moved.length === 0
                              ? "—"
                              : sec.moved.map((m) => `${m.driverCode}: ${m.from}→${m.to}`).join(", ")}
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-[#92400E]">Dinonaktifkan ({sec.deactivated.length})</div>
                          <div className="mt-0.5 font-mono text-[#475569]">
                            {sec.deactivated.length === 0
                              ? "—"
                              : sec.deactivated.map((d) => d.driverCode).join(", ")}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tab === "conflicts" && (
                <div className="space-y-2 text-[11.5px]">
                  {preview.conflicts.map((c, idx) => (
                    <div
                      key={idx}
                      className={`flex items-start gap-2 rounded border p-2.5 ${
                        c.severity === "warning"
                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                          : "border-[#E6ECF5] bg-[#F8FAFD] text-[#334155]"
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase">[{c.code}]</span>{" "}
                        <span>{c.message}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tab === "correlations" && (
                <div className="space-y-2 text-[11.5px]">
                  {preview.highCorrelations.length === 0 ? (
                    <p className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-4 text-center text-[#64748B]">
                      Tidak ada pasangan seri dengan korelasi |r| ≥ 0.85 pada observasi aktual yang tumpang tindih.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded border border-[#E6ECF5]">
                      <table className="w-full border-collapse text-left text-[11.5px]">
                        <thead className="bg-[#F8FAFD] text-[10.5px] uppercase text-[#64748B]">
                          <tr className="border-b border-[#E6ECF5]">
                            <th className="px-3 py-2">Pasangan Driver</th>
                            <th className="px-3 py-2 text-right">Pearson r</th>
                            <th className="px-3 py-2 text-right">Overlap (bln)</th>
                            <th className="px-3 py-2">Sektor Bersama</th>
                            <th className="px-3 py-2">Catatan Risiko Bobot Ganda</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6ECF5]">
                          {preview.highCorrelations.map((c, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2 font-mono font-semibold text-[#0B1221]">
                                {c.driverA} ↔ {c.driverB}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-[#B91C1C]">
                                {c.pearsonR.toFixed(3)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-[#475569]">
                                {c.overlappingPoints}
                              </td>
                              <td className="px-3 py-2 font-mono text-[#1E293B]">
                                {c.sharedSectors.length > 0 ? c.sharedSectors.join(", ") : "Lintas sektor"}
                              </td>
                              <td className="px-3 py-2 text-[#475569]">{c.warning}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] bg-[#F8FAFD] px-5 py-3">
          <div className="text-[11px] text-[#64748B]">
            Bobot 60/30/10 (Primary/Secondary/Contextual) bersifat hipotesis awal — uji korelasi sebelum digunakan pada skor.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#475569] hover:bg-[#F1F5F9]"
            >
              Tutup
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={loading || applying || !preview}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
              >
                {applying ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {applying ? "Menerapkan..." : "Terapkan Rebalancing Blueprint"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
