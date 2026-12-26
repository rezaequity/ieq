"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck, X } from "lucide-react";
import type { GicsCompanyRecord } from "@/services/gics-management-service";

interface GicsBatchReviewModalProps {
  selectedCompanies: GicsCompanyRecord[];
  onClose: () => void;
  onCompleted: (message: string) => void;
}

export function GicsBatchReviewModal({
  selectedCompanies,
  onClose,
  onCompleted,
}: GicsBatchReviewModalProps) {
  const [decision, setDecision] = useState<"verified" | "provisional">("verified");
  const [confidenceLevel, setConfidenceLevel] = useState<"high" | "medium" | "low">("high");
  const [sourceReference, setSourceReference] = useState(
    "IDX Annual Report & MSCI GICS Methodology Apr-2026"
  );
  const [reviewerNotes, setReviewerNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missingSubIndustryCount = selectedCompanies.filter((c) => !c.subIndustryCode).length;
  const readyForVerifyCount = selectedCompanies.length - missingSubIndustryCount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sourceReference.trim().length < 5) {
      setError("Referensi sumber klasifikasi wajib diisi minimal 5 karakter.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/gics/batch-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyIds: selectedCompanies.map((c) => c.companyId),
          decision,
          confidenceLevel,
          sourceReference: sourceReference.trim(),
          reviewerNotes: reviewerNotes.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          updatedCount: number;
          skippedCount: number;
          skipped: Array<{ primaryTicker: string; reason: string }>;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal menyimpan hasil batch review.");
        return;
      }
      const msg =
        json.data.skippedCount > 0
          ? `Batch review selesai: ${json.data.updatedCount} emiten diperbarui ke ${decision.toUpperCase()}, ${json.data.skippedCount} dilewati karena bukti sub-industri GICS belum lengkap.`
          : `Batch review selesai: ${json.data.updatedCount} emiten berhasil diperbarui ke status ${decision.toUpperCase()}.`;
      onCompleted(msg);
    } catch {
      setError("Terjadi kesalahan jaringan saat menjalankan batch review.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-review-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6ECF5] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#059669]" />
            <div>
              <h3 id="batch-review-title" className="text-[15px] font-semibold text-[#0B1221]">
                Batch Review Klasifikasi GICS ({selectedCompanies.length} Emiten Terpilih)
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Preview emiten terpilih, cantumkan referensi sumber resmi, lalu verifikasi atau pertahankan status provisional.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {missingSubIndustryCount > 0 && decision === "verified" && (
            <div className="flex items-start gap-2 rounded-md border border-[#D97706]/40 bg-[#FFFBF0] px-3.5 py-2.5 text-[11px] text-[#7A540E]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
              <span>
                <strong>Perlindungan Integritas Bukti:</strong> {missingSubIndustryCount} dari{" "}
                {selectedCompanies.length} emiten belum memiliki pemetaan Sub-Industri GICS sehingga
                otomatis akan dipertahankan sebagai <strong>Pending / Provisional</strong> (tidak dipaksa Verified).
                Hanya {readyForVerifyCount} emiten siap diverifikasi.
              </span>
            </div>
          )}

          {/* Selected Companies Preview Table */}
          <div className="max-h-52 overflow-y-auto rounded-md border border-[#E6ECF5]">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                <tr className="border-b border-[#E6ECF5]">
                  <th className="px-3 py-2">Ticker</th>
                  <th className="px-3 py-2">Nama Perusahaan</th>
                  <th className="px-3 py-2">Sub-Industri Saat Ini</th>
                  <th className="px-3 py-2">Status Saat Ini</th>
                  <th className="px-3 py-2">Kesiapan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {selectedCompanies.map((c) => {
                  const hasSub = Boolean(c.subIndustryCode);
                  return (
                    <tr key={c.companyId}>
                      <td className="px-3 py-1.5 font-mono font-bold text-[#0B1221]">
                        {c.primaryTicker}
                      </td>
                      <td className="px-3 py-1.5 text-[#0B1221] max-w-[180px] truncate">
                        {c.officialName}
                      </td>
                      <td className="px-3 py-1.5 text-[#475569] max-w-[200px] truncate">
                        {hasSub ? `${c.subIndustryCode} · ${c.subIndustryName ?? ""}` : "Belum terpetakan"}
                      </td>
                      <td className="px-3 py-1.5 uppercase font-mono text-[10px] text-[#64748B]">
                        {c.classificationStatus}
                      </td>
                      <td className="px-3 py-1.5">
                        {hasSub ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#166534]">
                            <CheckCircle2 className="h-3 w-3" /> Siap
                          </span>
                        ) : (
                          <span className="rounded bg-[#FFFBF0] px-1.5 py-0.5 text-[10px] font-semibold text-[#8F6412]">
                            Bukti Kurang
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold text-[#475569]">
              Keputusan Status Klasifikasi *
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value as "verified" | "provisional")}
                className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
              >
                <option value="verified">Verified (Terverifikasi dengan Bukti Resmi)</option>
                <option value="provisional">Provisional (Pertahankan Sementara)</option>
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-[#475569]">
              Tingkat Keyakinan (Confidence) *
              <select
                value={confidenceLevel}
                onChange={(e) => setConfidenceLevel(e.target.value as "high" | "medium" | "low")}
                className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
              >
                <option value="high">High — Bukti Laporan Tahunan / Segmen Pendapatan Jelas</option>
                <option value="medium">Medium — Profil IDX / Sumber Sekunder Valid</option>
                <option value="low">Low — Perlu Verifikasi Lanjutan (otomatis Provisional)</option>
              </select>
            </label>
          </div>

          <label className="block text-[11px] font-semibold text-[#475569]">
            Referensi Sumber Keputusan Klasifikasi (Wajib) *
            <input
              type="text"
              required
              minLength={5}
              value={sourceReference}
              onChange={(e) => setSourceReference(e.target.value)}
              placeholder="Mis. IDX Annual Report FY2025 + MSCI GICS Methodology Apr-2026"
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>

          <label className="block text-[11px] font-semibold text-[#475569]">
            Catatan Reviewer (Opsional)
            <textarea
              rows={2}
              value={reviewerNotes}
              onChange={(e) => setReviewerNotes(e.target.value)}
              placeholder="Mis. Dominasi pendapatan >60% sesuai definisi sub-industri GICS..."
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>

          {error && (
            <div className="rounded border border-[#E11D48]/40 bg-[#FFF5F5] px-3 py-2 text-[12px] text-[#A83838]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E6ECF5] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFD]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-4 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {submitting
                ? "Memproses..."
                : `Terapkan ke ${decision === "verified" ? readyForVerifyCount : selectedCompanies.length} Emiten`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
