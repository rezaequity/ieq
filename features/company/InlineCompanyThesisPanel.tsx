"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, Save, TrendingUp } from "lucide-react";

interface ThesisData {
  visibility: "private" | "team" | "published";
  stance: string | null;
  businessQualityNote: string | null;
  growthDriversNote: string | null;
  competitiveAdvantagesNote: string | null;
  valuationAttractivenessNote: string | null;
  invalidationConditions: string | null;
  targetPriceIdr: number | null;
  horizonMonths: number | null;
  updatedAt?: string;
}

interface LatestValDto {
  methodCode: string;
  currencyCode: string;
  output: {
    baseFairValuePerShare: number | null;
    computedAt: string;
  } | null;
}

export function InlineCompanyThesisPanel({
  ticker,
  isAuthenticated,
}: {
  ticker: string;
  isAuthenticated: boolean;
}) {
  const [loading, setLoading] = useState(isAuthenticated);
  const [saving, setSaving] = useState(false);
  const [stance, setStance] = useState("constructive");
  const [targetPrice, setTargetPrice] = useState("");
  const [horizonMonths, setHorizonMonths] = useState("12");
  const [businessNote, setBusinessNote] = useState("");
  const [valuationNote, setValuationNote] = useState("");
  const [invalidation, setInvalidation] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [latestVal, setLatestVal] = useState<LatestValDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    Promise.all([
      fetch(`/api/v1/theses/${encodeURIComponent(ticker)}`).then(async (r) =>
        r.ok ? ((await r.json()) as { data?: { thesis: ThesisData | null } }) : null
      ),
      fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/valuations`).then(async (r) =>
        r.ok ? ((await r.json()) as { data?: { models?: LatestValDto[] } }) : null
      ),
    ])
      .then(([thesisJson, valJson]) => {
        if (!active) return;
        const th = thesisJson?.data?.thesis;
        if (th) {
          setStance(th.stance ?? "constructive");
          setTargetPrice(th.targetPriceIdr ? String(th.targetPriceIdr) : "");
          setHorizonMonths(th.horizonMonths ? String(th.horizonMonths) : "12");
          setBusinessNote(th.businessQualityNote ?? "");
          setValuationNote(th.valuationAttractivenessNote ?? "");
          setInvalidation(th.invalidationConditions ?? "");
          setUpdatedAt(th.updatedAt ?? null);
        }
        const topVal = valJson?.data?.models?.[0] ?? null;
        if (topVal) setLatestVal(topVal);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ticker, isAuthenticated]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/theses/${encodeURIComponent(ticker)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility: "private",
          stance: stance || null,
          targetPriceIdr: targetPrice.trim() ? Number(targetPrice) : null,
          horizonMonths: horizonMonths.trim() ? Number(horizonMonths) : null,
          businessQualityNote: businessNote.trim() || null,
          valuationAttractivenessNote: valuationNote.trim() || null,
          invalidationConditions: invalidation.trim() || null,
        }),
      });
      const json = (await res.json()) as { data?: { updatedAt: string }; error?: { message?: string } };
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error?.message ?? "Gagal menyimpan tesis." });
        return;
      }
      setUpdatedAt(json.data?.updatedAt ?? new Date().toISOString());
      setFeedback({ type: "ok", text: "Investment Thesis berhasil disimpan ke workspace pribadi Anda." });
    } catch {
      setFeedback({ type: "err", text: "Kesalahan jaringan saat menyimpan tesis." });
    } finally {
      setSaving(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
        <div className="flex items-center gap-2 text-[#0B1221]">
          <Lock className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-[14px] font-semibold">
            Private Investment Thesis &amp; Versioned Research Notes
          </h2>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-[#64748B]">
          Personal investment theses, invalidation triggers, and timestamped research notes are
          strictly isolated per authenticated user and never exposed publicly.
        </p>
        <div className="mt-4">
          <Link
            href="/auth/sign-in"
            className="inline-block rounded bg-[#0B1221] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1E293B]"
          >
            Sign In to Access Research Notes
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            Investment Thesis — {ticker}
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Terhubung otomatis dengan hasil Valuation Fair Value &amp; Workspace pribadi Anda.
          </p>
        </div>
        {latestVal?.output?.baseFairValuePerShare && (
          <div className="flex items-center gap-2 rounded border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] text-[#065F46]">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>
              Latest {latestVal.methodCode}:{" "}
              <strong className="font-mono">
                {latestVal.currencyCode} {Math.round(latestVal.output.baseFairValuePerShare).toLocaleString("en-US")}
              </strong>
            </span>
            <button
              type="button"
              onClick={() =>
                setTargetPrice(String(Math.round(latestVal.output!.baseFairValuePerShare!)))
              }
              className="ieq-press rounded-md bg-[#059669] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#047857]"
            >
              Pakai Target
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-6 text-center text-[12px] text-[#64748B]">Memuat tesis...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-3 text-[12px]">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="block text-[11px] font-medium text-[#64748B]">
              Stance
              <select
                value={stance}
                onChange={(e) => setStance(e.target.value)}
                className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221]"
              >
                <option value="constructive">Constructive / Bullish</option>
                <option value="neutral">Neutral / Hold</option>
                <option value="cautious">Cautious / Underweight</option>
                <option value="watchlist">Watchlist Monitoring</option>
              </select>
            </label>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Target Price (IDR / CCY)
              <input
                type="number"
                step="any"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Mis. 9500"
                className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
              />
            </label>
            <label className="block text-[11px] font-medium text-[#64748B]">
              Horizon (Bulan)
              <input
                type="number"
                value={horizonMonths}
                onChange={(e) => setHorizonMonths(e.target.value)}
                className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
              />
            </label>
          </div>

          <label className="block text-[11px] font-medium text-[#64748B]">
            Kualitas Bisnis &amp; Keunggulan Kompetitif
            <textarea
              rows={2}
              value={businessNote}
              onChange={(e) => setBusinessNote(e.target.value)}
              placeholder="Ringkasan moat, margin structure, dan eksekusi manajemen..."
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>

          <label className="block text-[11px] font-medium text-[#64748B]">
            Catatan Valuasi &amp; Fair Value
            <textarea
              rows={2}
              value={valuationNote}
              onChange={(e) => setValuationNote(e.target.value)}
              placeholder="Ringkasan hasil DCF / PB-ROE / EV-EBITDA dan margin of safety..."
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>

          <label className="block text-[11px] font-medium text-[#64748B]">
            Kondisi Invalidasi Tesis (Risk Triggers)
            <textarea
              rows={2}
              value={invalidation}
              onChange={(e) => setInvalidation(e.target.value)}
              placeholder="Kondisi spesifik yang membatalkan tesis investasi ini..."
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>

          {feedback && (
            <div
              className={`flex items-center gap-1.5 rounded border px-3 py-1.5 text-[11px] ${
                feedback.type === "ok"
                  ? "border-[#059669]/40 bg-[#ECFDF5] text-[#166534]"
                  : "border-[#E11D48]/40 bg-[#FFF5F5] text-[#A83838]"
              }`}
            >
              {feedback.type === "ok" && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Menyimpan..." : "Simpan Investment Thesis"}
            </button>
            <div className="text-[10px] text-[#64748B]">
              {updatedAt ? `Terakhir diperbarui: ${updatedAt.slice(0, 10)}` : "Belum disimpan"} ·{" "}
              <Link href="/workspace/theses" className="text-[#2563EB] hover:underline">
                Semua Tesis →
              </Link>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
