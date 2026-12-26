"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText, History, LifeBuoy, Scale, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/UiKit";

interface NoteDto {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  bodyMarkdown: string;
  visibility: string;
  versionNo: number;
  updatedAt: string;
}

interface ThesisSummaryDto {
  id: string;
  primaryTicker: string;
  officialName: string;
  stance: string | null;
  targetPriceIdr: number | null;
  horizonMonths: number | null;
  invalidationConditions: string | null;
  updatedAt: string;
}

interface SavedCompDto {
  id: string;
  name: string;
  comparisonDimension: string;
  entityIds: string[];
  updatedAt: string;
}

interface SnapshotSummaryDto {
  id: string;
  universeScope: string;
  eligibleCount: number;
  ineligibleCount: number;
  createdAt: string;
}

export function WorkspaceClient({
  initialNotes,
  initialTheses,
  initialComparisons,
  initialSnapshots,
  tickers,
}: {
  initialNotes: NoteDto[];
  initialTheses: ThesisSummaryDto[];
  initialComparisons: SavedCompDto[];
  initialSnapshots: SnapshotSummaryDto[];
  tickers: string[];
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<"notes" | "theses" | "saved" | "support">("notes");
  const [notes, setNotes] = useState<NoteDto[]>(initialNotes);
  const [theses, setTheses] = useState<ThesisSummaryDto[]>(initialTheses);
  const [comparisons, setComparisons] = useState<SavedCompDto[]>(initialComparisons);

  // Note editor state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteEntityId, setNoteEntityId] = useState(tickers[0] ?? "BBCA");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [historyData, setHistoryData] = useState<{
    note: { title: string; versionNo: number };
    history: Array<{ versionNo: number; title: string; bodyMarkdown: string; editedAt: string }>;
  } | null>(null);

  // Thesis editor state
  const [thesisTicker, setThesisTicker] = useState(tickers[0] ?? "BBCA");
  const [stance, setStance] = useState<"constructive" | "neutral" | "cautious" | "watch">("constructive");
  const [thesisTarget, setThesisTarget] = useState("");
  const [thesisHorizon, setThesisHorizon] = useState("12");
  const [thesisQuality, setThesisQuality] = useState("");
  const [thesisInvalidation, setThesisInvalidation] = useState("");

  // Support ticket state
  const [ticketType, setTicketType] = useState<"data_issue" | "coverage_request" | "bug_report" | "feedback">("data_issue");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refreshNotes() {
    const res = await fetch("/api/v1/notes");
    if (res.ok) {
      const json = (await res.json()) as { data: NoteDto[] };
      setNotes(json.data);
    }
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const url = editingNoteId ? `/api/v1/notes/${editingNoteId}` : "/api/v1/notes";
      const method = editingNoteId ? "PATCH" : "POST";
      const body = editingNoteId
        ? { title: noteTitle, bodyMarkdown: noteBody }
        : { entityType: "company", entityId: noteEntityId, title: noteTitle, bodyMarkdown: noteBody, visibility: "private" };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const wasEdit = Boolean(editingNoteId);
        setEditingNoteId(null);
        setNoteTitle("");
        setNoteBody("");
        await refreshNotes();
        pushToast({
          tone: "success",
          title: wasEdit ? "Catatan diperbarui" : "Catatan riset tersimpan",
          description: wasEdit
            ? "Versi baru berhasil dicatat di riwayat."
            : "Catatan riset baru (v1) berhasil disimpan.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleInspectHistory(noteId: string) {
    const res = await fetch(`/api/v1/notes/${noteId}/history`);
    if (res.ok) {
      const json = (await res.json()) as {
        data: {
          note: { title: string; versionNo: number };
          history: Array<{ versionNo: number; title: string; bodyMarkdown: string; editedAt: string }>;
        };
      };
      setHistoryData(json.data);
    }
  }

  async function handleDeleteNote(noteId: string) {
    const res = await fetch(`/api/v1/notes/${noteId}`, { method: "DELETE" });
    if (res.ok) {
      await refreshNotes();
      pushToast({ tone: "info", title: "Catatan dihapus" });
    }
  }

  async function handleSaveThesis(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/v1/theses/${thesisTicker}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility: "private",
          stance,
          targetPriceIdr: thesisTarget.trim() ? Number(thesisTarget) : null,
          horizonMonths: thesisHorizon.trim() ? Number(thesisHorizon) : null,
          businessQualityNote: thesisQuality.trim() || null,
          invalidationConditions: thesisInvalidation.trim() || null,
        }),
      });
      if (res.ok) {
        pushToast({
          tone: "success",
          title: `Tesis ${thesisTicker} disimpan`,
          description: `Stance: ${stance.toUpperCase()}${thesisTarget ? ` · Target Rp ${Number(thesisTarget).toLocaleString("en-US")}` : ""}`,
        });
        // Optimistic refresh
        setTheses((prev) => {
          const rest = prev.filter((t) => t.primaryTicker !== thesisTicker);
          return [
            {
              id: `th_${thesisTicker}`,
              primaryTicker: thesisTicker,
              officialName: thesisTicker,
              stance,
              targetPriceIdr: thesisTarget.trim() ? Number(thesisTarget) : null,
              horizonMonths: thesisHorizon.trim() ? Number(thesisHorizon) : null,
              invalidationConditions: thesisInvalidation.trim() || null,
              updatedAt: new Date().toISOString(),
            },
            ...rest,
          ];
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v1/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketType,
          subject: ticketSubject,
          description: ticketDesc,
        }),
      });
      if (res.ok) {
        setTicketSubject("");
        setTicketDesc("");
        pushToast({
          tone: "success",
          title: "Tiket laporan terkirim",
          description: "Laporan data / feedback telah masuk ke antrean tim Governance.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Workspace Tabs */}
      <div className="ieq-seg max-w-full overflow-x-auto no-scrollbar">
        {(
          [
            { id: "notes", label: `Catatan Riset Terversi (${notes.length})` },
            { id: "theses", label: `Investment Theses (${theses.length})` },
            { id: "saved", label: `Saved Screens & Compare (${initialSnapshots.length + comparisons.length})` },
            { id: "support", label: "Lapor Isu Data / Feedback" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
              tab === t.id ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B] hover:text-[#0B1221]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VERSIONED RESEARCH NOTES */}
      {tab === "notes" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="ieq-card p-5">
            <h2 className="flex items-center gap-1.5 font-display text-[15px] font-bold text-[#0B1221]">
              <FileText className="h-4 w-4 text-[#2563EB]" />
              <span>{editingNoteId ? "Edit Catatan (Membuat Versi Baru)" : "Tulis Catatan Riset Baru"}</span>
            </h2>
            <form onSubmit={handleSaveNote} className="mt-3 space-y-3 text-[12px]">
              {!editingNoteId && (
                <select
                  value={noteEntityId}
                  onChange={(e) => setNoteEntityId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6ECF5] bg-white px-3 py-2 text-[16px] sm:text-[12px]"
                >
                  {tickers.map((t) => (
                    <option key={t} value={t}>
                      Emiten: {t}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                placeholder="Judul catatan (mis. Q3 NIM & CASA Update)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="w-full rounded-lg border border-[#E6ECF5] bg-white px-3 py-2 text-[16px] sm:text-[12px]"
              />
              <textarea
                required
                rows={5}
                placeholder="Tulis analisis, bukti laporan keuangan, atau poin rapat analis (Markdown didukung)..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full rounded-lg border border-[#E6ECF5] bg-white p-3 text-[16px] sm:text-[12px]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="ieq-press rounded-[9px] bg-[#2563EB] px-4 py-2 font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {editingNoteId ? "Simpan Versi Baru" : "Simpan Catatan (v1)"}
                </button>
                {editingNoteId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(null);
                      setNoteTitle("");
                      setNoteBody("");
                    }}
                    className="ieq-press rounded-[9px] border border-[#E6ECF5] bg-white px-3.5 py-2 font-semibold text-[#64748B] hover:text-[#0B1221]"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">Daftar Catatan Pribadi</h2>
            {notes.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">Belum ada catatan riset tersimpan.</p>
            ) : (
              <div className="space-y-2.5">
                {notes.map((n) => (
                  <div key={n.id} className="rounded border border-[#E6ECF5] p-3 text-[12px]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded bg-[#F6F8FC] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B1221]">
                          {n.entityId}
                        </span>{" "}
                        <span className="font-semibold text-[#0B1221]">{n.title}</span>
                        <span className="ml-2 font-mono text-[10px] text-[#2563EB]">v{n.versionNo}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setNoteTitle(n.title);
                            setNoteBody(n.bodyMarkdown);
                          }}
                          className="text-[11px] font-medium text-[#2563EB] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInspectHistory(n.id)}
                          className="inline-flex items-center gap-0.5 text-[11px] text-[#1E293B] hover:underline"
                        >
                          <History className="h-3 w-3" /> History
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.id)}
                          className="text-[#64748B] hover:text-[#E11D48]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[12px] text-[#475569]">{n.bodyMarkdown}</p>
                    <div className="mt-1.5 text-[10px] text-[#94A3B8]">
                      Diperbarui: {n.updatedAt.slice(0, 19).replace("T", " ")} UTC
                    </div>
                  </div>
                ))}
              </div>
            )}

            {historyData && (
              <div className="rounded border border-[#2563EB]/40 bg-[#F0F6FC] p-3 text-[11px] space-y-2">
                <div className="flex items-center justify-between font-semibold text-[#0B1221]">
                  <span>Riwayat Versi: {historyData.note.title} (v{historyData.note.versionNo})</span>
                  <button type="button" onClick={() => setHistoryData(null)} className="text-[#64748B]">
                    Tutup
                  </button>
                </div>
                {historyData.history.map((h) => (
                  <div key={h.versionNo} className="rounded bg-white p-2 border border-[#E6ECF5]">
                    <div className="font-mono font-semibold text-[#2563EB]">
                      v{h.versionNo} · {h.editedAt.slice(0, 19).replace("T", " ")} UTC
                    </div>
                    <div className="font-medium text-[#0B1221]">{h.title}</div>
                    <div className="text-[#64748B]">{h.bodyMarkdown}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: INVESTMENT THESES */}
      {tab === "theses" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">Simpan / Perbarui Investment Thesis</h2>
            <form onSubmit={handleSaveThesis} className="mt-3 space-y-2.5 text-[12px]">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={thesisTicker}
                  onChange={(e) => setThesisTicker(e.target.value)}
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                >
                  {tickers.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={stance}
                  onChange={(e) => setStance(e.target.value as typeof stance)}
                  className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
                >
                  <option value="constructive">Stance: Constructive</option>
                  <option value="neutral">Stance: Neutral</option>
                  <option value="cautious">Stance: Cautious</option>
                  <option value="watch">Stance: Watch</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Target Price (IDR)"
                  value={thesisTarget}
                  onChange={(e) => setThesisTarget(e.target.value)}
                  className="rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                />
                <input
                  type="number"
                  placeholder="Horizon (bulan, mis. 12)"
                  value={thesisHorizon}
                  onChange={(e) => setThesisHorizon(e.target.value)}
                  className="rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                />
              </div>
              <textarea
                rows={3}
                placeholder="Inti Tesis (Business Quality, Moat & Valuation Drivers)..."
                value={thesisQuality}
                onChange={(e) => setThesisQuality(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] p-2.5"
              />
              <textarea
                rows={2}
                placeholder="Syarat Invalidation (kapan tesis ini dianggap batal / salah)..."
                value={thesisInvalidation}
                onChange={(e) => setThesisInvalidation(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] p-2.5"
              />
              <button
                type="submit"
                disabled={busy}
                className="ieq-press rounded-[9px] bg-[#2563EB] px-4 py-2 font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                Simpan Investment Thesis
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-2.5">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">Tesis Tersimpan ({theses.length})</h2>
            {theses.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">Belum ada investment thesis tersimpan.</p>
            ) : (
              theses.map((t) => (
                <div key={t.id} className="rounded border border-[#E6ECF5] p-3 text-[12px]">
                  <div className="flex items-center justify-between">
                    <Link href={`/companies/${t.primaryTicker}`} className="font-mono font-bold text-[#0B1221] hover:text-[#2563EB]">
                      {t.primaryTicker}
                    </Link>
                    <span className="rounded bg-[#EBF2FA] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#1E293B]">
                      {t.stance ?? "watch"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                    Target: {t.targetPriceIdr ? `Rp ${t.targetPriceIdr.toLocaleString("en-US")}` : "—"} · Horizon:{" "}
                    {t.horizonMonths ? `${t.horizonMonths} bln` : "—"}
                  </div>
                  {t.invalidationConditions && (
                    <p className="mt-1 text-[11px] text-[#8F6412]">
                      <strong>Invalidation:</strong> {t.invalidationConditions}
                    </p>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SAVED SNAPSHOTS & COMPARISONS */}
      {tab === "saved" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-2">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">Stock Picker Snapshots ({initialSnapshots.length})</h2>
            {initialSnapshots.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">
                Belum ada snapshot ranking tersimpan. Simpan snapshot dari halaman{" "}
                <Link href="/stock-picker" className="text-[#2563EB] hover:underline">
                  Stock Picker
                </Link>
                .
              </p>
            ) : (
              initialSnapshots.map((s) => (
                <div key={s.id} className="rounded border border-[#E6ECF5] p-2.5 text-[12px]">
                  <div className="font-semibold text-[#0B1221]">{s.universeScope}</div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    Eligible: {s.eligibleCount} · Ineligible: {s.ineligibleCount} · {s.createdAt.slice(0, 10)}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-2">
            <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0B1221]">
              <Scale className="h-4 w-4 text-[#2563EB]" />
              <span>Saved Comparisons ({comparisons.length})</span>
            </h2>
            {comparisons.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">Belum ada perbandingan tersimpan.</p>
            ) : (
              comparisons.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border border-[#E6ECF5] p-2.5 text-[12px]">
                  <div>
                    <div className="font-semibold text-[#0B1221]">{c.name}</div>
                    <div className="font-mono text-[11px] text-[#64748B]">{c.entityIds.join(" · ")}</div>
                  </div>
                  <Link
                    href={`/compare?tickers=${encodeURIComponent(c.entityIds.join(","))}`}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    Buka →
                  </Link>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 4: SUPPORT / DATA ISSUE TICKETS */}
      {tab === "support" && (
        <section className="max-w-xl rounded-xl border border-[#E6ECF5] bg-white p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#0B1221]">
            <LifeBuoy className="h-4 w-4 text-[#2563EB]" />
            <span>Lapor Isu Data / Permintaan Cakupan Emiten</span>
          </h2>
          <form onSubmit={handleSubmitTicket} className="mt-3 space-y-3 text-[12px]">
            <select
              value={ticketType}
              onChange={(e) => setTicketType(e.target.value as typeof ticketType)}
              className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5"
            >
              <option value="data_issue">Data Issue / Koreksi Klasifikasi</option>
              <option value="coverage_request">Permintaan Cakupan Emiten IDX</option>
              <option value="bug_report">Bug Report</option>
              <option value="feedback">Product Feedback</option>
            </select>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Subjek laporan (mis. Update segmen ASII FY2025)"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
            />
            <textarea
              required
              minLength={10}
              rows={4}
              placeholder="Jelaskan detail bukti / URL filing resmi IDX atau isu yang ditemukan..."
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] p-2.5"
            />
            <button
              type="submit"
              disabled={busy}
              className="ieq-press rounded-[9px] bg-[#2563EB] px-4 py-2 font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              Kirim Laporan
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
