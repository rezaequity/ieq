"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, FileUp, Lock, ShieldCheck, XCircle } from "lucide-react";
import type { RoleCode } from "@/lib/session";

interface ReviewDto {
  id: string;
  primaryTicker: string;
  officialName: string;
  proposedSubIndustryCode: string | null;
  proposedStatus: string;
  proposedConfidence: string;
  evidenceSummary: string;
  reviewDecision: string;
  submittedAt: string;
}

interface IngestionRunDto {
  id: string;
  sourceFilename: string;
  r2ObjectKey: string | null;
  sha256Hash: string;
  pipelineType: string;
  status: string;
  startedAt: string;
}

interface AuditLogDto {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

export function AdminOperationsPanel({
  userRole,
  initialReviews,
  initialRuns,
  initialAuditLogs,
  pendingTickers,
}: {
  userRole: RoleCode | null;
  initialReviews: ReviewDto[];
  initialRuns: IngestionRunDto[];
  initialAuditLogs: AuditLogDto[];
  pendingTickers: string[];
}) {
  const [reviews, setReviews] = useState<ReviewDto[]>(initialReviews);
  const [runs, setRuns] = useState<IngestionRunDto[]>(initialRuns);
  const [ticker, setTicker] = useState(pendingTickers[0] ?? "ASII");
  const [subCode, setSubCode] = useState("20105010");
  const [evidence, setEvidence] = useState("");
  const [pipelineType, setPipelineType] = useState("financial_csv");
  const [file, setFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!userRole || userRole === "viewer") {
    return (
      <section className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-5">
        <div className="flex items-center gap-2 text-[#172B4D]">
          <Lock className="h-4 w-4 text-[#3973B9]" />
          <h2 className="text-[14px] font-semibold">
            Operasi Admin &amp; Governance (RBAC Terproteksi)
          </h2>
        </div>
        <p className="mt-1.5 text-[12px] text-[#64748B]">
          Upload artefak `.xlsx`/`.csv` ke Cloudflare R2, pengajuan &amp; persetujuan transisi klasifikasi GICS, serta log audit hanya tersedia untuk akun ber-role{" "}
          <code className="font-mono text-[#172B4D]">researcher</code> atau{" "}
          <code className="font-mono text-[#172B4D]">admin</code>.
        </p>
        {!userRole && (
          <div className="mt-3">
            <Link
              href="/auth/sign-in"
              className="inline-block rounded bg-[#172B4D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
            >
              Sign In
            </Link>
          </div>
        )}
      </section>
    );
  }

  async function handleProposeReview(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/classification-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker,
          proposedSubIndustryCode: subCode.trim() || null,
          proposedStatus: "verified",
          proposedConfidence: "high",
          evidenceSummary: evidence,
        }),
      });
      const json = (await res.json()) as { data?: { id: string }; error?: { message: string } };
      if (res.ok && json.data) {
        setEvidence("");
        setFeedback(`Usulan klasifikasi ${json.data.id} untuk ${ticker} berhasil diajukan.`);
        const listRes = await fetch("/api/v1/admin/classification-reviews");
        if (listRes.ok) {
          const lj = (await listRes.json()) as { data: ReviewDto[] };
          setReviews(lj.data);
        }
      } else {
        setFeedback(json.error?.message ?? "Gagal mengajukan review.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(reviewId: string, decision: "approved" | "rejected") {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/classification-reviews/${reviewId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewerNotes: `Decided via Admin Center (${decision})` }),
      });
      if (res.ok) {
        setFeedback(`Review ${reviewId} berhasil diputuskan: ${decision.toUpperCase()}.`);
        const listRes = await fetch("/api/v1/admin/classification-reviews");
        if (listRes.ok) {
          const lj = (await listRes.json()) as { data: ReviewDto[] };
          setReviews(lj.data);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleR2Upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("pipelineType", pipelineType);
      const res = await fetch("/api/v1/admin/ingestion-runs/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        data?: { runId: string; r2Key: string; sha256Hex: string };
        error?: { message: string };
      };
      if (res.ok && json.data) {
        setFile(null);
        setFeedback(`Berhasil upload ke R2 (${json.data.r2Key}) · SHA-256: ${json.data.sha256Hex.slice(0, 16)}…`);
        const runsRes = await fetch("/api/v1/admin/ingestion-runs");
        if (runsRes.ok) {
          const rj = (await runsRes.json()) as { data: IngestionRunDto[] };
          setRuns(rj.data);
        }
      } else {
        setFeedback(json.error?.message ?? "Gagal upload ke R2.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="rounded border border-[#3973B9]/40 bg-[#F0F6FC] px-4 py-2.5 text-[12px] text-[#172B4D]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Classification Review Workflow */}
        <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 text-[#172B4D]">
            <ShieldCheck className="h-4 w-4 text-[#3973B9]" />
            <h2 className="text-[14px] font-semibold">Workflow Persetujuan Klasifikasi GICS</h2>
          </div>

          <form onSubmit={handleProposeReview} className="space-y-2 text-[12px]">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                placeholder="Ticker (mis. ASII)"
                className="rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono uppercase"
              />
              <input
                type="text"
                value={subCode}
                onChange={(e) => setSubCode(e.target.value)}
                placeholder="Sub-Industry 8 digit"
                className="rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
              />
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Ringkasan bukti segmen pendapatan & laba teraudit..."
              className="w-full rounded border border-[#CBD5E1] p-2"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765]"
            >
              Ajukan Review Klasifikasi
            </button>
          </form>

          <div className="divide-y divide-[#F1F5F9] border-t border-[#E2E8F0] pt-2 text-[12px]">
            {reviews.slice(0, 6).map((rev) => (
              <div key={rev.id} className="py-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#172B4D]">
                    {rev.primaryTicker} → {rev.proposedSubIndustryCode ?? "Pending"}
                  </span>
                  <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#294765]">
                    {rev.reviewDecision}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{rev.evidenceSummary}</p>
                {userRole === "admin" && rev.reviewDecision === "pending" && (
                  <div className="mt-1.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecision(rev.id, "approved")}
                      className="inline-flex items-center gap-1 rounded bg-[#23856D] px-2 py-0.5 text-[11px] font-medium text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Approve &amp; Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(rev.id, "rejected")}
                      className="inline-flex items-center gap-1 rounded bg-[#C65353] px-2 py-0.5 text-[11px] font-medium text-white"
                    >
                      <XCircle className="h-3 w-3" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* R2 Upload + Audit Logs (Admin Only) */}
        {userRole === "admin" && (
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-[#172B4D]">
              <FileUp className="h-4 w-4 text-[#3973B9]" />
              <h2 className="text-[14px] font-semibold">Upload Artefak Riset ke Cloudflare R2</h2>
            </div>

            <form onSubmit={handleR2Upload} className="space-y-2 text-[12px]">
              <select
                value={pipelineType}
                onChange={(e) => setPipelineType(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
              >
                <option value="financial_csv">Financial Statements CSV</option>
                <option value="segment_csv">Segment Financials CSV</option>
                <option value="fx_csv">USD/IDR FX Rates CSV</option>
                <option value="driver_csv">Driver Observations CSV</option>
                <option value="workbook_xlsx">GICS Universe Workbook (.xlsx)</option>
              </select>
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-[11px] text-[#64748B]"
              />
              <button
                type="submit"
                disabled={busy || !file}
                className="rounded bg-[#3973B9] px-3 py-1.5 font-medium text-white hover:bg-[#294765] disabled:opacity-50"
              >
                Upload &amp; Verifikasi SHA-256 ke R2
              </button>
            </form>

            <div className="border-t border-[#E2E8F0] pt-2 text-[11px]">
              <div className="font-semibold text-[#172B4D]">Recent Ingestion Runs ({runs.length})</div>
              <ul className="mt-1 space-y-1 text-[#64748B]">
                {runs.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex justify-between font-mono">
                    <span className="truncate max-w-[200px]">{r.sourceFilename}</span>
                    <span>{r.status} · {r.sha256Hash.slice(0, 8)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#E2E8F0] pt-2 text-[11px]">
              <div className="font-semibold text-[#172B4D]">Immutable Audit Logs ({initialAuditLogs.length})</div>
              <ul className="mt-1 space-y-1 text-[#64748B]">
                {initialAuditLogs.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex justify-between font-mono">
                    <span className="truncate max-w-[220px]">{a.action}</span>
                    <span>{a.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
