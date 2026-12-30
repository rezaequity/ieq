"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, Sparkles, X } from "lucide-react";
import { ALL_SECTOR_MODULES, type SectorModuleKey } from "@/lib/company-research";
import { SECTOR_TEMPLATE_PROFILES } from "@/lib/company-research-templates";

interface ResearchTemplateDownloadControlProps {
  /** Pre-selected GICS sector code ("10".."60"), module key, or "" for all_industries */
  defaultSector?: string;
  /** Optional company ticker to pre-fill inside the downloaded DOCX / XLSX */
  ticker?: string;
  /** Optional company name shown in helper caption */
  companyName?: string;
  /** Compact inline button pair mode (used inside CompanyResearchManagerModal) vs Popover trigger (used on /companies) */
  variant?: "popover" | "inline-buttons";
}

function buildDownloadHref(params: {
  format: "docx" | "xlsx";
  sector: string;
  ticker?: string;
}): string {
  const qs = new URLSearchParams();
  qs.set("format", params.format);
  qs.set("sector", params.sector || "all_industries");
  if (params.ticker?.trim()) {
    qs.set("ticker", params.ticker.trim().toUpperCase());
  }
  return `/api/v1/companies/research-template?${qs.toString()}`;
}

export function ResearchTemplateDownloadControl({
  defaultSector = "",
  ticker,
  companyName,
  variant = "popover",
}: ResearchTemplateDownloadControlProps) {
  const [open, setOpen] = useState(false);
  const [selectedSector, setSelectedSector] = useState<string>(
    defaultSector || "all_industries"
  );
  const [tickerInput, setTickerInput] = useState<string>(ticker ?? "");
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Sync automatically when user switches sector filter on /companies
  useEffect(() => {
    setSelectedSector(defaultSector || "all_industries");
  }, [defaultSector]);

  useEffect(() => {
    if (ticker !== undefined) setTickerInput(ticker);
  }, [ticker]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeModule =
    ALL_SECTOR_MODULES.find(
      (m) => m.key === selectedSector || m.sectorCode === selectedSector
    ) ?? null;
  const activeProfile = activeModule
    ? SECTOR_TEMPLATE_PROFILES[activeModule.key as SectorModuleKey]
    : null;

  // Variant B: Instant 1-click inline buttons (for Company Detail / Kelola Data Riset modal)
  if (variant === "inline-buttons") {
    const sectorArg = defaultSector || "all_industries";
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={buildDownloadHref({ format: "docx", sector: sectorArg, ticker })}
          download
          title="Unduh Template Riset DOCX (Teks + Tabel + Slot Foto/Screenshot) untuk diisi lalu diunggah ke Antigravity"
          className="ieq-press inline-flex items-center gap-1.5 rounded-[7px] bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs hover:bg-[#1D4ED8]"
        >
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Template DOCX</span>
        </a>
        <a
          href={buildDownloadHref({ format: "xlsx", sector: sectorArg, ticker })}
          download
          title="Unduh Template Excel Multi-Sheet (.XLSX) siap import ke tab Bulk Import"
          className="ieq-press inline-flex items-center gap-1.5 rounded-[7px] border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/50 hover:text-[#2563EB]"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
          <span>Template Excel</span>
        </a>
      </div>
    );
  }

  // Variant A: Compact Guideline Button + Responsive Sector/Industry Template Picker Popover
  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="ieq-press inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1"
      >
        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Template Riset (.DOCX / .XLSX)</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Unduh Template Kelola Data Riset Perusahaan"
          className="fixed inset-x-3 top-20 z-50 mx-auto max-w-[420px] rounded-xl border border-[#CBD5E1] bg-white p-3.5 shadow-[0_20px_50px_-15px_rgba(11,18,33,0.28)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-[410px]"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#E6ECF5] pb-2.5">
            <div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <h3 className="font-display text-[13px] font-bold text-[#0B1221]">
                  Template Kelola Data Riset Perusahaan
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                Sesuaikan sektor (cakup seluruh 11 sektor &amp; 74 industri GICS). Isi file{" "}
                <strong className="text-[#0B1221]">DOCX</strong> (teks, tabel, &amp; tempel foto) lalu unggah ke{" "}
                <strong className="text-[#2563EB]">Antigravity</strong> untuk input otomatis ke D1 &amp; R2.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup menu template"
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2.5 text-[11.5px]">
            <div>
              <label
                htmlFor="ieq-tpl-sector-select"
                className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#475569]"
              >
                Pilih Sektor GICS / Cakupan Industri
              </label>
              <select
                id="ieq-tpl-sector-select"
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value)}
                className="mt-1 h-8 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1221] focus:border-[#2563EB]"
              >
                <option value="all_industries">
                  Semua 11 Sektor &amp; All Industries (Universal / Konglomerasi)
                </option>
                {ALL_SECTOR_MODULES.map((m) => {
                  const prof = SECTOR_TEMPLATE_PROFILES[m.key];
                  return (
                    <option key={m.key} value={m.sectorCode}>
                      {m.sectorCode} · {prof.sectorNameEn} ({m.shortLabel})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label
                htmlFor="ieq-tpl-ticker-input"
                className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#475569]"
              >
                Ticker Emiten (Opsional, otomatis mengisi identitas dari database)
              </label>
              <input
                id="ieq-tpl-ticker-input"
                type="text"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                placeholder="Kosongkan untuk generik, atau mis. BBCA, AADI, ICBP"
                className="mt-1 h-8 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0B1221] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#2563EB]"
              />
              {companyName && (
                <p className="mt-0.5 text-[10.5px] text-[#64748B]">Emiten aktif: {companyName}</p>
              )}
            </div>

            {/* Dynamic Sector Preset Preview */}
            <div className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-2 text-[10.5px] text-[#475569]">
              <div className="font-semibold text-[#0B1221]">
                {activeProfile
                  ? `Preset Sektor ${activeProfile.sectorCode} · ${activeProfile.sectorNameEn}`
                  : "Preset Universal (Semua 11 Sektor & 74 Industri GICS)"}
              </div>
              <div className="mt-0.5 leading-relaxed">
                {activeModule ? (
                  <>
                    <span className="font-medium text-[#1E293B]">KPI bawaan:</span>{" "}
                    {activeModule.recommendedKpis
                      .slice(0, 5)
                      .map((k) => k.label)
                      .join(", ")}
                    {activeModule.recommendedKpis.length > 5
                      ? ` (+${activeModule.recommendedKpis.length - 5} lagi)`
                      : ""}
                    .
                  </>
                ) : (
                  <>
                    Mencakup seluruh modul 11 sektor, tabel aset/izin/produk/KPI multi-periode,
                    narasi profil, kotak tempel gambar/screenshot, dan referensi 74 industri GICS.
                  </>
                )}
              </div>
            </div>

            {/* Download Buttons — Primary DOCX (for Antigravity) & Secondary XLSX (Multi-Sheet Excel) */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <a
                href={buildDownloadHref({
                  format: "docx",
                  sector: selectedSector,
                  ticker: tickerInput,
                })}
                download
                onClick={() => setOpen(false)}
                className="ieq-press inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-[11.5px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Unduh DOCX (Rekomendasi)</span>
              </a>
              <a
                href={buildDownloadHref({
                  format: "xlsx",
                  sector: selectedSector,
                  ticker: tickerInput,
                })}
                download
                onClick={() => setOpen(false)}
                className="ieq-press inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[11.5px] font-semibold text-[#0B1221] shadow-2xs hover:border-[#2563EB]/50 hover:text-[#2563EB]"
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                <span>Unduh Excel (.XLSX)</span>
              </a>
            </div>
            <p className="text-[10px] text-[#64748B]">
              <strong>DOCX:</strong> Teks narasi + tabel lengkap + kotak tempel foto/screenshot (siap unggah ke Antigravity).{" "}
              <strong>XLSX:</strong> 5 sheet terstruktur (<span className="font-mono">operating_kpis</span>, <span className="font-mono">assets</span>, <span className="font-mono">permits</span>, <span className="font-mono">products</span>, <span className="font-mono">Panduan_Profil</span>).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
