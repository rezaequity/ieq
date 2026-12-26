"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useToast } from "@/components/ui/UiKit";

interface EodOverviewData {
  summary: {
    totalRows: number;
    coveredCompanies: number;
    latestDate: string | null;
  };
  recentPrices: Array<{
    id: number;
    ticker: string;
    officialName: string;
    asOfDate: string;
    closePrice: number | null;
    sharesOutstanding: number | null;
    marketCap: number | null;
    currency: string;
    sourceName: string | null;
    peX: number | null;
    pbX: number | null;
    evEbitdaX: number | null;
    fcfYieldPct: number | null;
    dividendYieldPct: number | null;
  }>;
}

interface EodPreviewRow {
  rowNumber: number;
  tickerNormalized: string;
  asOfDate: string;
  closePrice: number | null;
  sharesOutstanding: number | null;
  marketCap: number | null;
  currencyNormalized: string;
  derivedMarketCap: boolean;
  status: "accepted" | "rejected";
  errors: string[];
  warnings: string[];
}

interface EodImportResponse {
  mode: "preview" | "commit";
  summary: {
    totalRows: number;
    acceptedRows: number;
    rejectedRows: number;
    insertedOrUpdatedRows: number;
    recomputedCompaniesCount: number;
    missingHeaders: string[];
  };
  rows: EodPreviewRow[];
  recomputedTickers: string[];
}

export function EodMarketPricesPanel({
  canEdit,
  onCommitted,
}: {
  canEdit: boolean;
  onCommitted?: () => void;
}) {
  const { pushToast } = useToast();
  const [overview, setOverview] = useState<EodOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [entryMode, setEntryMode] = useState<"csv" | "manual">("csv");
  const [csvText, setCsvText] = useState("");
  const [defaultSource, setDefaultSource] = useState("IDX Official EOD Market Data");

  // Manual row form
  const [mTicker, setMTicker] = useState("AADI");
  const [mDate, setMDate] = useState(new Date().toISOString().slice(0, 10));
  const [mPrice, setMPrice] = useState("");
  const [mShares, setMShares] = useState("");
  const [mCap, setMCap] = useState("");
  const [mCurrency, setMCurrency] = useState("IDR");

  const [preview, setPreview] = useState<EodImportResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/database/market-prices", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { data: EodOverviewData };
        setOverview(json.data);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
    setError(null);
  }

  function buildPayload(mode: "preview" | "commit") {
    if (entryMode === "csv") {
      return { mode, csvText, defaultSourceName: defaultSource };
    }
    return {
      mode,
      defaultSourceName: defaultSource,
      manualRows: [
        {
          rowNumber: 1,
          ticker: mTicker.trim().toUpperCase(),
          asOfDate: mDate.trim(),
          closePrice: mPrice.trim() ? Number(mPrice) : null,
          sharesOutstanding: mShares.trim() ? Number(mShares) : null,
          marketCap: mCap.trim() ? Number(mCap) : null,
          currency: mCurrency,
          sourceName: defaultSource,
        },
      ],
    };
  }

  async function runStage(mode: "preview" | "commit") {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/database/market-prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(mode)),
      });
      const json = (await res.json()) as {
        data?: EodImportResponse;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setError(json.error?.message || "Gagal memproses data EOD.");
        return;
      }
      setPreview(json.data);
      if (json.data.summary.missingHeaders.length > 0) {
        setError(`Header CSV wajib belum lengkap: ${json.data.summary.missingHeaders.join(", ")}.`);
        return;
      }
      if (mode === "commit") {
        const msg = `Berhasil menyimpan ${json.data.summary.insertedOrUpdatedRows} baris harga EOD (${json.data.summary.rejectedRows} ditolak). Rasio valuasi & snapshot dihitung ulang untuk ${json.data.summary.recomputedCompaniesCount} emiten${json.data.recomputedTickers.length > 0 ? ` (${json.data.recomputedTickers.join(", ")})` : ""}.`;
        setNotice(msg);
        pushToast({ tone: "success", title: "Harga EOD & rasio diperbarui", description: msg });
        await loadOverview();
        onCommitted?.();
      }
    } catch {
      setError("Kesalahan jaringan saat menghubungi API harga pasar EOD.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
          <div className="text-[10.5px] font-semibold uppercase text-[#64748B]">Total Observasi EOD</div>
          <div className="mt-0.5 font-mono text-[20px] font-bold text-[#0B1221] tabular-nums">
            {overview?.summary.totalRows ?? 0}
          </div>
          <div className="text-[11px] text-[#64748B]">Tersimpan di market_capitalization</div>
        </div>
        <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
          <div className="text-[10.5px] font-semibold uppercase text-[#64748B]">Emiten Tercakup Harga</div>
          <div className="mt-0.5 font-mono text-[20px] font-bold text-[#059669] tabular-nums">
            {overview?.summary.coveredCompanies ?? 0}
          </div>
          <div className="text-[11px] text-[#64748B]">Menghidupkan P/E, P/B, EV/EBITDA, Div &amp; FCF Yield</div>
        </div>
        <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
          <div className="text-[10.5px] font-semibold uppercase text-[#64748B]">Tanggal Harga Terakhir</div>
          <div className="mt-0.5 font-mono text-[20px] font-bold text-[#0B1221] tabular-nums">
            {overview?.summary.latestDate ?? "Belum ada"}
          </div>
          <div className="text-[11px] text-[#64748B]">Diperlukan &ge;2 tanggal untuk return sektor</div>
        </div>
      </div>

      {/* Import Form (Editors/Admins) */}
      {canEdit ? (
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#2563EB]" />
              <h3 className="font-display text-[14px] font-bold text-[#0B1221]">
                Impor Harga Pasar EOD (CSV / Input Manual)
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="ieq-seg text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setEntryMode("csv");
                    setPreview(null);
                  }}
                  className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                    entryMode === "csv" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"
                  }`}
                >
                  Impor CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryMode("manual");
                    setPreview(null);
                  }}
                  className={`rounded-[7px] px-2.5 py-1 font-semibold transition-colors ${
                    entryMode === "manual" ? "bg-white text-[#0B1221] shadow-2xs" : "text-[#64748B]"
                  }`}
                >
                  Input Manual
                </button>
              </div>
              <a
                href="/api/v1/database/market-prices?template=1"
                className="ieq-press inline-flex items-center gap-1 rounded-[9px] border border-[#E6ECF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
              >
                <Download className="h-3 w-3 text-[#2563EB]" /> Unduh Template CSV
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[12px]">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[#475569]">Referensi Sumber Harga</span>
              <input
                type="text"
                value={defaultSource}
                onChange={(e) => setDefaultSource(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px]"
              />
            </label>
            {entryMode === "csv" && (
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#475569]">Pilih File CSV EOD (.csv)</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileSelect}
                  className="w-full rounded border border-[#CBD5E1] bg-[#F8FAFD] px-2 py-1 text-[11.5px]"
                />
              </label>
            )}
          </div>

          {entryMode === "csv" ? (
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreview(null);
              }}
              placeholder={
                "ticker,as_of_date,close_price,shares_outstanding,market_cap,currency,source_name\nAADI,2026-12-24,8450,7786891760,65799235372000,IDR,IDX Official EOD"
              }
              className="w-full rounded border border-[#CBD5E1] bg-[#FAFCFF] p-2.5 font-mono text-[11px] text-[#0B1221]"
            />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6 text-[12px]">
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Ticker *</span>
                <input
                  value={mTicker}
                  onChange={(e) => setMTicker(e.target.value)}
                  placeholder="AADI / NASDAQ:AAPL"
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Tanggal (YYYY-MM-DD) *</span>
                <input
                  type="date"
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Close Price *</span>
                <input
                  type="number"
                  step="any"
                  value={mPrice}
                  onChange={(e) => setMPrice(e.target.value)}
                  placeholder="8450"
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Shares Out.</span>
                <input
                  type="number"
                  step="any"
                  value={mShares}
                  onChange={(e) => setMShares(e.target.value)}
                  placeholder="7786891760"
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Market Cap (Full)</span>
                <input
                  type="number"
                  step="any"
                  value={mCap}
                  onChange={(e) => setMCap(e.target.value)}
                  placeholder="Otomatis jika kosong"
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] font-semibold text-[#475569]">Mata Uang *</span>
                <select
                  value={mCurrency}
                  onChange={(e) => setMCurrency(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2 py-1.5 font-mono"
                >
                  {["IDR", "USD", "INR", "THB", "MYR", "SGD", "EUR"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runStage("preview")}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] border border-[#E6ECF5] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/45 hover:text-[#2563EB] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              Preview &amp; Validasi
            </button>
            <button
              type="button"
              disabled={busy || !preview || preview.summary.acceptedRows === 0}
              onClick={() => void runStage("commit")}
              className="ieq-press inline-flex items-center gap-1.5 rounded-[9px] bg-[#059669] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xs hover:bg-[#047857] disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              Simpan &amp; Hitung Ulang Rasio ({preview?.summary.acceptedRows ?? 0} diterima)
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-[12px] text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Validation Preview Table */}
          {preview && preview.rows.length > 0 && (
            <div className="space-y-2 border-t border-[#E6ECF5] pt-3">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="font-semibold text-[#0B1221]">Hasil Validasi:</span>
                <span className="rounded bg-[#ECFDF5] px-2 py-0.5 font-mono font-semibold text-[#166534]">
                  {preview.summary.acceptedRows} Diterima
                </span>
                <span className="rounded bg-[#FEF2F2] px-2 py-0.5 font-mono font-semibold text-[#B91C1C]">
                  {preview.summary.rejectedRows} Ditolak
                </span>
              </div>
              <div className="max-h-60 overflow-auto rounded border border-[#E6ECF5]">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="bg-[#F8FAFD] text-[10px] uppercase text-[#64748B]">
                    <tr className="border-b border-[#E6ECF5]">
                      <th className="px-2.5 py-1.5">Baris</th>
                      <th className="px-2.5 py-1.5">Ticker</th>
                      <th className="px-2.5 py-1.5">Tanggal</th>
                      <th className="px-2.5 py-1.5 text-right">Harga</th>
                      <th className="px-2.5 py-1.5 text-right">Market Cap</th>
                      <th className="px-2.5 py-1.5">Status &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    {preview.rows.map((r) => (
                      <tr key={`${r.rowNumber}-${r.tickerNormalized}-${r.asOfDate}`}>
                        <td className="px-2.5 py-1.5 font-mono text-[#64748B]">{r.rowNumber}</td>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-[#0B1221]">
                          {r.tickerNormalized} ({r.currencyNormalized})
                        </td>
                        <td className="px-2.5 py-1.5 font-mono">{r.asOfDate}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {r.closePrice !== null ? r.closePrice.toLocaleString("en-US") : "—"}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                          {r.marketCap !== null ? r.marketCap.toLocaleString("en-US") : "—"}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {r.status === "accepted" ? (
                            <span className="text-[#166534]">
                              ✓ Diterima{r.warnings.length > 0 ? ` · ${r.warnings.join("; ")}` : ""}
                            </span>
                          ) : (
                            <span className="text-[#B91C1C]">✕ {r.errors.join("; ")}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 text-[12px] text-[#475569]">
          Masuk sebagai <strong>Researcher</strong> atau <strong>Admin</strong> untuk mengimpor harga pasar EOD dan memicu perhitungan ulang rasio valuasi.
        </div>
      )}

      {/* Recent Stored EOD Prices Table */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2.5">
          <h4 className="text-[12.5px] font-semibold text-[#0B1221]">
            Observasi Harga Pasar EOD Tersimpan ({overview?.recentPrices.length ?? 0} terbaru)
          </h4>
        </div>
        {loading ? (
          <div className="p-6 text-center text-[12px] text-[#64748B]">Memuat data harga EOD...</div>
        ) : !overview || overview.recentPrices.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-[#64748B]">
            Belum ada data harga pasar EOD tersimpan. Impor CSV atau input manual di atas untuk mengaktifkan rasio valuasi (P/E, P/B, EV/EBITDA, Dividend Yield, FCF Yield) dan performa sektor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11.5px]">
              <thead className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-3 py-2">Emiten</th>
                  <th className="px-3 py-2">Tanggal</th>
                  <th className="px-3 py-2 text-right">Harga Tutup</th>
                  <th className="px-3 py-2 text-right">Market Cap</th>
                  <th className="px-3 py-2 text-right">P/E</th>
                  <th className="px-3 py-2 text-right">P/B</th>
                  <th className="px-3 py-2 text-right">EV/EBITDA</th>
                  <th className="px-3 py-2 text-right">Div Yield</th>
                  <th className="px-3 py-2 text-right">FCF Yield</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {overview.recentPrices.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-3 py-2">
                      <Link
                        href={`/companies/${encodeURIComponent(p.ticker)}`}
                        className="font-mono font-bold text-[#2563EB] hover:underline"
                      >
                        {p.ticker}
                      </Link>
                      <div className="text-[10px] text-[#64748B] truncate max-w-[180px]">
                        {p.officialName}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0B1221]">{p.asOfDate}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.closePrice !== null ? `${p.closePrice.toLocaleString("en-US")} ${p.currency}` : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.marketCap !== null
                        ? `${(p.marketCap / 1_000_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} B ${p.currency}`
                        : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.peX !== null ? `${p.peX.toFixed(2)}x` : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.pbX !== null ? `${p.pbX.toFixed(2)}x` : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.evEbitdaX !== null ? `${p.evEbitdaX.toFixed(2)}x` : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.dividendYieldPct !== null ? `${p.dividendYieldPct.toFixed(2)}%` : "N/A"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.fcfYieldPct !== null ? `${p.fcfYieldPct.toFixed(2)}%` : "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
