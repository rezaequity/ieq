"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Scale, Trash2 } from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";

interface WatchlistItemDto {
  id: string;
  watchlistId: string;
  entityType: string;
  entityId: string;
  targetPriceIdr: number | null;
  convictionTag: string | null;
  note: string | null;
  addedAt: string;
  companyName: string | null;
  sectorCode: string | null;
  sectorName: string | null;
  latestFairValue?: number | null;
  latestFairValueMethod?: string | null;
  latestFairValueCurrency?: string | null;
  latestFairValueAt?: string | null;
}

interface WatchlistDto {
  id: string;
  name: string;
  description: string | null;
  items: WatchlistItemDto[];
}

export function WatchlistClient({
  initialLists,
  tickers,
}: {
  initialLists: WatchlistDto[];
  tickers: { ticker: string; name: string }[];
}) {
  const [lists, setLists] = useState<WatchlistDto[]>(initialLists);
  const [activeId, setActiveId] = useState<string>(initialLists[0]?.id ?? "");
  const [newListName, setNewListName] = useState("");
  const [newListDesc, setNewListDesc] = useState("");
  const [addTicker, setAddTicker] = useState(tickers[0]?.ticker ?? "BBCA");
  const [targetPrice, setTargetPrice] = useState("");
  const [conviction, setConviction] = useState("Core Compounder");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const activeList = lists.find((l) => l.id === activeId) ?? lists[0] ?? null;

  async function refresh() {
    const res = await fetch("/api/v1/watchlists");
    if (res.ok) {
      const json = (await res.json()) as { data: WatchlistDto[] };
      setLists(json.data);
      if (!activeId && json.data[0]) setActiveId(json.data[0].id);
    }
  }

  async function handleCreateList(e: React.FormEvent) {
    e.preventDefault();
    if (!newListName.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/v1/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newListName.trim(), description: newListDesc.trim() || undefined }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data: { id: string } };
        setNewListName("");
        setNewListDesc("");
        await refresh();
        setActiveId(json.data.id);
        setMsg("Watchlist baru berhasil dibuat.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeList || !addTicker) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/v1/watchlists/${activeList.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: "company",
          entityId: addTicker,
          targetPriceIdr: targetPrice.trim() ? Number(targetPrice) : null,
          convictionTag: conviction || null,
          note: note.trim() || null,
        }),
      });
      if (res.ok) {
        setTargetPrice("");
        setNote("");
        await refresh();
        setMsg(`${addTicker} ditambahkan ke ${activeList.name}.`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveItem(itemId: string) {
    if (!activeList) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/watchlists/${activeList.id}/items?itemId=${encodeURIComponent(itemId)}`, {
        method: "DELETE",
      });
      if (res.ok) await refresh();
    } finally {
      setBusy(false);
    }
  }

  const companyTickersInActive =
    activeList?.items.filter((i) => i.entityType === "company").map((i) => i.entityId) ?? [];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
      {/* Left Sidebar: Watchlist Selector + Create Form */}
      <aside className="space-y-4">
        <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <h2 className="text-[14px] font-semibold text-[#172B4D]">Daftar Watchlist Saya ({lists.length})</h2>
          <div className="mt-3 space-y-1.5">
            {lists.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">Belum ada watchlist. Buat watchlist pertama Anda di bawah.</p>
            ) : (
              lists.map((wl) => (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => setActiveId(wl.id)}
                  className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-[12px] transition-colors ${
                    activeList?.id === wl.id
                      ? "border-[#172B4D] bg-[#172B4D] text-white"
                      : "border-[#E2E8F0] bg-white text-[#17202D] hover:bg-[#F5F7FA]"
                  }`}
                >
                  <span className="font-semibold truncate">{wl.name}</span>
                  <span className="font-mono text-[11px] opacity-80">{wl.items.length}</span>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <h3 className="text-[13px] font-semibold text-[#172B4D]">Buat Watchlist Baru</h3>
          <form onSubmit={handleCreateList} className="mt-3 space-y-2.5 text-[12px]">
            <input
              type="text"
              required
              placeholder="Nama watchlist (mis. IDX Core Banks)"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Deskripsi singkat (opsional)"
              value={newListDesc}
              onChange={(e) => setNewListDesc(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Watchlist</span>
            </button>
          </form>
        </section>
      </aside>

      {/* Main Panel: Active Watchlist Items */}
      <section className="space-y-4">
        {msg && (
          <div className="rounded border border-[#23856D]/40 bg-[#23856D]/10 px-3.5 py-2 text-[12px] text-[#1B6B56]">
            {msg}
          </div>
        )}

        {!activeList ? (
          <div className="rounded-md border border-[#E2E8F0] bg-white p-8 text-center text-[13px] text-[#64748B]">
            Buat watchlist pertama Anda di panel kiri untuk mulai melacak ticker IDX, target price, dan tag conviction pribadi.
          </div>
        ) : (
          <>
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#172B4D]">{activeList.name}</h2>
                  {activeList.description && (
                    <p className="text-[12px] text-[#64748B]">{activeList.description}</p>
                  )}
                </div>
                {companyTickersInActive.length >= 2 && (
                  <Link
                    href={`/compare?tickers=${encodeURIComponent(companyTickersInActive.slice(0, 8).join(","))}`}
                    className="inline-flex items-center gap-1.5 rounded bg-[#3973B9] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>Bandingkan di /compare ({Math.min(8, companyTickersInActive.length)})</span>
                  </Link>
                )}
              </div>

              {/* Add Ticker Form */}
              <form onSubmit={handleAddItem} className="grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-3 sm:grid-cols-5 text-[12px]">
                <select
                  value={addTicker}
                  onChange={(e) => setAddTicker(e.target.value)}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5"
                >
                  {tickers.map((t) => (
                    <option key={t.ticker} value={t.ticker}>
                      {t.ticker} — {t.name.slice(0, 22)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Target IDR (opsional)"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="rounded border border-[#CBD5E1] px-2 py-1.5 tabular-nums"
                />
                <select
                  value={conviction}
                  onChange={(e) => setConviction(e.target.value)}
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1.5"
                >
                  <option value="High Conviction">High Conviction</option>
                  <option value="Core Compounder">Core Compounder</option>
                  <option value="Value Watch">Value Watch</option>
                  <option value="Catalyst Play">Catalyst Play</option>
                </select>
                <input
                  type="text"
                  placeholder="Catatan singkat..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="rounded border border-[#CBD5E1] px-2 py-1.5"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765] disabled:opacity-50"
                >
                  + Tambah
                </button>
              </form>
            </div>

            <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2.5">Emiten</th>
                    <th className="px-3 py-2.5">Conviction</th>
                    <th className="px-3 py-2.5 text-right">Target Price</th>
                    <th className="px-3 py-2.5 text-right">Saved Fair Value</th>
                    <th className="px-3 py-2.5">Catatan</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {activeList.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                        Watchlist ini masih kosong. Tambahkan emiten IDX di form atas.
                      </td>
                    </tr>
                  ) : (
                    activeList.items.map((it) => (
                      <tr key={it.id} className="hover:bg-[#F5F7FA]">
                        <td className="px-3 py-2.5">
                          <Link
                            href={`/companies/${it.entityId}`}
                            className="inline-flex items-center gap-2 font-mono font-bold text-[#172B4D] hover:text-[#3973B9]"
                          >
                            <CompanyLogo ticker={it.entityId} sectorCode={it.sectorCode} size="xs" />
                            <span>{it.entityId}</span>
                            {it.companyName && (
                              <span className="font-sans font-normal text-[#64748B] truncate max-w-[160px]">
                                {it.companyName}
                              </span>
                            )}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          {it.convictionTag ? (
                            <span className="rounded border border-[#3973B9]/30 bg-[#EBF2FA] px-2 py-0.5 text-[10px] font-medium text-[#172B4D]">
                              {it.convictionTag}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#17202D]">
                          {it.targetPriceIdr ? `Rp ${it.targetPriceIdr.toLocaleString("en-US")}` : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {it.latestFairValue !== null && it.latestFairValue !== undefined ? (
                            <div>
                              <span className="font-semibold text-[#23856D]">
                                {it.latestFairValueCurrency ?? "IDR"}{" "}
                                {Math.round(it.latestFairValue).toLocaleString("en-US")}
                              </span>
                              <div className="text-[10px] font-sans text-[#64748B]">
                                {it.latestFairValueMethod?.replace("_", "/")} ·{" "}
                                {it.latestFairValueAt ? it.latestFairValueAt.slice(0, 10) : ""}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#94A3B8]">Belum ada model</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 max-w-[220px] truncate text-[#64748B]">
                          {it.note ?? "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.id)}
                            aria-label={`Hapus ${it.entityId}`}
                            className="rounded p-1 text-[#64748B] hover:bg-[#FEE2E2] hover:text-[#C65353]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
