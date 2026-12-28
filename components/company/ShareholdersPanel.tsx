"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Upload, Users } from "lucide-react";
import { holderTypeLabelId, type ShareholderRecord } from "@/lib/shareholders";

interface ShareholdersPanelProps {
  ticker: string;
  canEdit?: boolean;
}

export function ShareholdersPanel({ ticker, canEdit = false }: ShareholdersPanelProps) {
  const [items, setItems] = useState<ShareholderRecord[]>([]);
  const [asOfDate, setAsOfDate] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/shareholders`);
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: { asOfDate: string | null; sourceName: string | null; items: ShareholderRecord[] };
      };
      if (json.data) {
        setItems(json.data.items);
        setAsOfDate(json.data.asOfDate);
        setSourceName(json.data.sourceName);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker]);

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      const csvText = await file.text();
      const res = await fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/shareholders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, sourceName: "KSEI / Laporan Pemegang Saham" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { acceptedCount: number; rejectedCount: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setNotice(json.error?.message || "Gagal mengimpor CSV pemegang saham.");
        return;
      }
      setNotice(`Berhasil impor ${json.data.acceptedCount} baris kepemilikan.`);
      await loadData();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F7] pb-2.5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <h3 className="text-[13px] font-bold text-[#0B1221]">Pemegang Saham Utama</h3>
          {asOfDate && (
            <span className="font-mono text-[10.5px] text-[#64748B]">
              per {asOfDate}
              {sourceName ? ` · ${sourceName}` : ""}
            </span>
          )}
        </div>

        {canEdit && (
          <div className="flex items-center gap-1.5">
            <a
              href={`/api/v1/companies/${encodeURIComponent(ticker)}/shareholders?template=csv`}
              download
              className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#475569] hover:text-[#0B1221]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Templat KSEI CSV</span>
            </a>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              <span>{uploading ? "Mengimpor..." : "Impor CSV"}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
            />
          </div>
        )}
      </div>

      {notice && (
        <div className="mt-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-[11.5px] font-medium text-[#1D4ED8]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-[11.5px] text-[#64748B]">Memuat data pemegang saham...</div>
      ) : items.length === 0 ? (
        <div className="py-6 text-center text-[11.5px] text-[#64748B]">
          Data kepemilikan saham untuk <strong className="text-[#0B1221]">{ticker}</strong> belum tersedia.
          {canEdit && " Unggah CSV KSEI 5% melalui tombol Impor CSV di kanan atas."}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {items.map((sh) => (
            <div key={sh.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-semibold text-[#0B1221]">{sh.holderName}</span>
                  <span className="shrink-0 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0 text-[9.5px] font-semibold text-[#475569]">
                    {holderTypeLabelId(sh.holderType)}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[12px] font-bold text-[#0B1221] tabular-nums">
                  {sh.ownershipPct.toFixed(2)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                <div
                  className="h-full rounded-full bg-[#2563EB]"
                  style={{ width: `${Math.min(100, Math.max(2, sh.ownershipPct))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
