"use client";

import { useState } from "react";
import { Check, Download, FileImage, FileText, Loader2 } from "lucide-react";
import {
  downloadMarketShareDocument,
  type MarketShareExportFormat,
  type MarketShareSvgDocument,
} from "@/lib/market-share-export";

interface MarketShareExportButtonsProps {
  buildDocument: () => MarketShareSvgDocument;
  compact?: boolean;
}

export function MarketShareExportButtons({
  buildDocument,
  compact = true,
}: MarketShareExportButtonsProps) {
  const [busyFormat, setBusyFormat] = useState<MarketShareExportFormat | null>(null);
  const [doneFormat, setDoneFormat] = useState<MarketShareExportFormat | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleDownload = async (format: MarketShareExportFormat) => {
    setBusyFormat(format);
    setErrMsg(null);
    try {
      const doc = buildDocument();
      await downloadMarketShareDocument(doc, format);
      setDoneFormat(format);
      setTimeout(() => {
        setDoneFormat((cur) => (cur === format ? null : cur));
      }, 2200);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Gagal mengunduh file.");
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1" data-testid="market-share-export-controls">
      <button
        type="button"
        disabled={busyFormat !== null}
        data-testid="market-share-download-png"
        onClick={() => handleDownload("png")}
        title="Unduh ringkasan & grafik Market Share sebagai PNG resolusi tinggi"
        className={`ieq-press inline-flex items-center gap-1 rounded-lg border border-[#D8E1EE] bg-white font-semibold text-[#0B1221] hover:border-[#94A3B8] hover:bg-[#F8FAFD] disabled:opacity-60 ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-[11.5px]"
        }`}
      >
        {busyFormat === "png" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
        ) : doneFormat === "png" ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <FileImage className="h-3.5 w-3.5 text-[#2563EB]" />
        )}
        <span>PNG</span>
      </button>

      <button
        type="button"
        disabled={busyFormat !== null}
        data-testid="market-share-download-pdf"
        onClick={() => handleDownload("pdf")}
        title="Unduh ringkasan & grafik Market Share sebagai PDF"
        className={`ieq-press inline-flex items-center gap-1 rounded-lg border border-[#0B1221] bg-[#0B1221] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-[11.5px]"
        }`}
      >
        {busyFormat === "pdf" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
        ) : doneFormat === "pdf" ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <FileText className="h-3.5 w-3.5 text-white" />
        )}
        <span>PDF</span>
        <Download className="h-3 w-3 opacity-80" />
      </button>

      {errMsg && (
        <span className="text-[10.5px] font-medium text-rose-600">{errMsg}</span>
      )}
    </div>
  );
}
