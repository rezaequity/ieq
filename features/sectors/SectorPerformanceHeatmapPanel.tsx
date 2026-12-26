"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Image as ImageIcon, Info, TrendingUp } from "lucide-react";
import type { ReturnHorizon, SectorPerformanceRow } from "@/lib/eod-market-data";

export interface SectorStatRow {
  code: string;
  name: string;
  issuerCount: number;
  representedIndustries: number;
  totalIndustries: number;
  representedSubIndustries: number;
  totalSubIndustries: number;
  withFinancialsCount: number;
  verifiedCount: number;
  pendingCount: number;
  medianPe: number | null;
  medianPb: number | null;
  medianRoe: number | null;
  medianRevGrowth: number | null;
  peValidCount: number;
  pbValidCount: number;
  roeValidCount: number;
}

type HeatmapMetric =
  | "issuers"
  | "coverage"
  | "with_financials"
  | "ret_1d"
  | "ret_1w"
  | "ret_1m"
  | "ret_ytd"
  | "ret_1y"
  | "pe"
  | "pb"
  | "roe";

const HEATMAP_OPTIONS: Array<{ id: HeatmapMetric; label: string; kind: "neutral" | "return" | "valuation" }> = [
  { id: "issuers", label: "Jumlah Emiten", kind: "neutral" },
  { id: "coverage", label: "Coverage Industri (%)", kind: "neutral" },
  { id: "with_financials", label: "Emiten Ber-LK", kind: "neutral" },
  { id: "ret_1d", label: "Return 1D", kind: "return" },
  { id: "ret_1w", label: "Return 1W", kind: "return" },
  { id: "ret_1m", label: "Return 1M", kind: "return" },
  { id: "ret_ytd", label: "Return YTD", kind: "return" },
  { id: "ret_1y", label: "Return 1Y", kind: "return" },
  { id: "pe", label: "Median P/E", kind: "valuation" },
  { id: "pb", label: "Median P/B", kind: "valuation" },
  { id: "roe", label: "Median ROE (%)", kind: "neutral" },
];

export function SectorPerformanceHeatmapPanel({
  sectors,
  performance,
  visualAssets,
}: {
  sectors: SectorStatRow[];
  performance: {
    methodology: string;
    referenceDate: string | null;
    totalPricedCompanies: number;
    bySector: Record<string, SectorPerformanceRow>;
  };
  visualAssets: {
    totalCompanies: number;
    companiesWithLogo: number;
    totalSectors: number;
    sectorsWithCover: number;
    totalIndustries: number;
    industriesWithCover: number;
  };
}) {
  const [metric, setMetric] = useState<HeatmapMetric>("issuers");
  const [weightMode, setWeightMode] = useState<"equal" | "mcap">("equal");
  const [onlyWithFinancials, setOnlyWithFinancials] = useState(false);

  const visibleSectors = useMemo(() => {
    if (!onlyWithFinancials) return sectors;
    return sectors.filter((s) => s.withFinancialsCount > 0);
  }, [sectors, onlyWithFinancials]);

  const getMetricValue = (
    s: SectorStatRow,
    m: HeatmapMetric
  ): { val: number | null; display: string; sub: string } => {
    const perf = performance.bySector[s.code];
    const readRet = (h: ReturnHorizon) => {
      const hr = perf?.returns[h];
      if (!hr) return { val: null, display: "N/A", sub: "Data harga EOD belum cukup" };
      const v = weightMode === "mcap" ? hr.mcapWeightReturnPct ?? hr.equalWeightReturnPct : hr.equalWeightReturnPct;
      if (v === null) return { val: null, display: "N/A", sub: `n=0 (${h})` };
      return {
        val: v,
        display: `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`,
        sub: `n=${hr.validCompanyCount} emiten · ${hr.referenceDate ?? "—"}`,
      };
    };

    switch (m) {
      case "issuers":
        return { val: s.issuerCount, display: `${s.issuerCount}`, sub: `${s.withFinancialsCount} ber-LK` };
      case "coverage": {
        const pct = s.totalIndustries > 0 ? Math.round((s.representedIndustries / s.totalIndustries) * 100) : 0;
        return {
          val: pct,
          display: `${pct}%`,
          sub: `${s.representedIndustries}/${s.totalIndustries} industri`,
        };
      }
      case "with_financials":
        return {
          val: s.withFinancialsCount,
          display: `${s.withFinancialsCount}`,
          sub: `dari ${s.issuerCount} emiten`,
        };
      case "ret_1d":
        return readRet("1D");
      case "ret_1w":
        return readRet("1W");
      case "ret_1m":
        return readRet("1M");
      case "ret_ytd":
        return readRet("YTD");
      case "ret_1y":
        return readRet("1Y");
      case "pe":
        return s.medianPe !== null
          ? { val: s.medianPe, display: `${s.medianPe.toFixed(2)}x`, sub: `n=${s.peValidCount} valid` }
          : { val: null, display: "N/A", sub: "Butuh LK & harga EOD" };
      case "pb":
        return s.medianPb !== null
          ? { val: s.medianPb, display: `${s.medianPb.toFixed(2)}x`, sub: `n=${s.pbValidCount} valid` }
          : { val: null, display: "N/A", sub: "Butuh LK & harga EOD" };
      case "roe":
        return s.medianRoe !== null
          ? { val: s.medianRoe, display: `${s.medianRoe.toFixed(1)}%`, sub: `n=${s.roeValidCount} valid` }
          : { val: null, display: "N/A", sub: "Butuh LK lengkap" };
    }
  };

  const activeOpt = HEATMAP_OPTIONS.find((o) => o.id === metric) ?? HEATMAP_OPTIONS[0];
  const numericVals = sectors
    .map((s) => getMetricValue(s, metric).val)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const maxVal = numericVals.length > 0 ? Math.max(...numericVals) : 1;

  function cellClasses(val: number | null): string {
    if (val === null) return "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]";
    if (activeOpt.kind === "return") {
      if (val >= 2) return "border-[#166534]/30 bg-[#DCFCE7] text-[#14532D]";
      if (val > 0) return "border-[#059669]/25 bg-[#ECFDF5] text-[#166534]";
      if (val <= -2) return "border-[#B91C1C]/30 bg-[#FEE2E2] text-[#7F1D1D]";
      if (val < 0) return "border-[#E11D48]/25 bg-[#FEF2F2] text-[#991B1B]";
      return "border-[#CBD5E1] bg-[#F8FAFD] text-[#334155]";
    }
    if (activeOpt.kind === "valuation") {
      // Neutral blue-slate scale so high valuation is never implied as "good"
      return "border-[#CBD5E1] bg-[#F1F5F9] text-[#0B1221]";
    }
    const ratio = maxVal > 0 ? val / maxVal : 0;
    if (ratio >= 0.7) return "border-[#0B1221] bg-[#0B1221] text-white";
    if (ratio >= 0.4) return "border-[#1E293B]/40 bg-[#EBF2FA] text-[#0B1221]";
    return "border-[#E6ECF5] bg-[#F8FAFD] text-[#0B1221]";
  }

  const totalFinSectors = sectors.filter((s) => s.withFinancialsCount > 0).length;
  const logoPct =
    visualAssets.totalCompanies > 0
      ? Math.round((visualAssets.companiesWithLogo / visualAssets.totalCompanies) * 100)
      : 0;
  const sectorCoverPct =
    visualAssets.totalSectors > 0
      ? Math.round((visualAssets.sectorsWithCover / visualAssets.totalSectors) * 100)
      : 0;
  const indCoverPct =
    visualAssets.totalIndustries > 0
      ? Math.round((visualAssets.industriesWithCover / visualAssets.totalIndustries) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Interactive Sector Heatmap */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#0B1221]">
              Sector Heatmap &amp; Fundamental Coverage
            </h2>
            <p className="text-[11.5px] text-[#64748B]">
              Metrik kosong ditampilkan jujur sebagai <span className="font-mono font-semibold">N/A</span> dengan warna netral. Skala valuasi memakai palet netral.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setOnlyWithFinancials((v) => !v)}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                onlyWithFinancials
                  ? "bg-[#059669] text-white"
                  : "border border-[#059669]/40 bg-[#ECFDF5] text-[#166534] hover:bg-[#D1FAE5]"
              }`}
            >
              Emiten Ber-LK Lengkap ({totalFinSectors}/11 Sektor)
            </button>
            <select
              aria-label="Pilih metrik heatmap sektor"
              value={metric}
              onChange={(e) => setMetric(e.target.value as HeatmapMetric)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0B1221]"
            >
              {HEATMAP_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  Metrik: {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Explicit Heatmap Scale Legend */}
        <div
          aria-label="Legenda warna heatmap"
          className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-1.5 text-[10.5px] text-[#475569]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0B1221]">Legenda ({activeOpt.label}):</span>
            {activeOpt.kind === "return" ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#FCA5A5] bg-[#FEE2E2]" />
                  Negatif (&lt; 0%)
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#E6ECF5] bg-white" />
                  Netral (0%)
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#86EFAC] bg-[#DCFCE7]" />
                  Positif (&gt; 0%)
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#E6ECF5] bg-[#F8FAFD]" />
                  Rendah
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#93C5FD] bg-[#DBEAFE]" />
                  Menengah
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#0B1221] bg-[#0B1221]" />
                  Tinggi (netral — bukan sinyal beli/jual)
                </span>
              </>
            )}
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#64748B]">
            <i className="inline-block h-2.5 w-2.5 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9]" />
            N/A = Data belum tersedia
          </span>
        </div>

        {visibleSectors.length === 0 ? (
          <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-6 text-center text-[12px] text-[#64748B]">
            Belum ada sektor yang memiliki laporan keuangan lengkap pada filter ini.{" "}
            <Link href="/financial-database" className="font-semibold text-[#2563EB] underline">
              Unggah LK di Central Database →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {visibleSectors.map((s) => {
              const m = getMetricValue(s, metric);
              return (
                <Link
                  key={s.code}
                  href={`/sectors/${s.code}`}
                  title={`${s.code} ${s.name} — ${activeOpt.label}: ${m.display} (${m.sub})`}
                  className={`rounded-md border p-3 transition-shadow hover:shadow-sm ${cellClasses(m.val)}`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono opacity-80">
                    <span>{s.code}</span>
                    <span>{s.issuerCount} emiten</span>
                  </div>
                  <div className="mt-1 truncate text-[12px] font-semibold">{s.name}</div>
                  <div className="mt-2 font-mono text-[18px] font-bold tabular-nums">{m.display}</div>
                  <div className="mt-0.5 text-[10px] opacity-80 truncate">{m.sub}</div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Sector Performance Table (1D, 1W, 1M, 3M, YTD, 1Y) + Valuation Medians */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-3">
          <div>
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#0B1221]">
              <TrendingUp className="h-4 w-4 text-[#2563EB]" />
              <span>Sector Performance &amp; Valuation Medians</span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {performance.methodology}{" "}
              {performance.referenceDate
                ? `Tanggal acuan: ${performance.referenceDate} (${performance.totalPricedCompanies} emiten berharga EOD).`
                : "Belum ada data harga EOD historis — impor CSV di Database → EOD Market Prices untuk mengaktifkan return."}
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <div className="inline-flex rounded border border-[#CBD5E1] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setWeightMode("equal")}
                className={`rounded px-2 py-0.5 font-semibold ${
                  weightMode === "equal" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                }`}
              >
                Equal-Weight
              </button>
              <button
                type="button"
                onClick={() => setWeightMode("mcap")}
                className={`rounded px-2 py-0.5 font-semibold ${
                  weightMode === "mcap" ? "bg-[#0B1221] text-white" : "text-[#64748B]"
                }`}
              >
                Market-Cap
              </button>
            </div>
            <Link
              href="/financial-database"
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#2563EB] hover:bg-[#EFF6FF]"
            >
              + Impor Harga EOD
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-white text-[10px] font-semibold uppercase text-[#64748B]">
                <th className="ieq-sticky-col bg-white px-3 py-2">Sektor</th>
                <th className="px-2.5 py-2 text-right">Ber-LK</th>
                <th className="px-2.5 py-2 text-right">1D</th>
                <th className="px-2.5 py-2 text-right">1W</th>
                <th className="px-2.5 py-2 text-right">1M</th>
                <th className="px-2.5 py-2 text-right">YTD</th>
                <th className="px-2.5 py-2 text-right">1Y</th>
                <th className="px-2.5 py-2 text-right">Med P/E</th>
                <th className="px-2.5 py-2 text-right">Med P/B</th>
                <th className="px-2.5 py-2 text-right">Med ROE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5]">
              {visibleSectors.map((s) => {
                const perf = performance.bySector[s.code];
                const renderRetCell = (h: ReturnHorizon) => {
                  const hr = perf?.returns[h];
                  const val =
                    weightMode === "mcap"
                      ? hr?.mcapWeightReturnPct ?? hr?.equalWeightReturnPct ?? null
                      : hr?.equalWeightReturnPct ?? null;
                  if (val === null) {
                    return <span className="text-[#94A3B8]">N/A</span>;
                  }
                  const cls = val > 0 ? "text-[#166534]" : val < 0 ? "text-[#B91C1C]" : "text-[#475569]";
                  return (
                    <span className={`font-mono font-semibold tabular-nums ${cls}`} title={`n=${hr?.validCompanyCount ?? 0}`}>
                      {val >= 0 ? "+" : ""}
                      {val.toFixed(2)}%
                    </span>
                  );
                };
                return (
                  <tr key={s.code} className="group hover:bg-[#F8FAFD]">
                    <td className="ieq-sticky-col bg-white px-3 py-2 font-semibold text-[#0B1221] whitespace-nowrap group-hover:bg-[#F8FAFD]">
                      <Link href={`/sectors/${s.code}`} className="hover:text-[#2563EB] hover:underline">
                        <span className="font-mono text-[#2563EB] mr-1.5">{s.code}</span>
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      <span className={s.withFinancialsCount > 0 ? "font-semibold text-[#166534]" : "text-[#94A3B8]"}>
                        {s.withFinancialsCount}
                      </span>
                      <span className="text-[#94A3B8]">/{s.issuerCount}</span>
                    </td>
                    <td className="px-2.5 py-2 text-right">{renderRetCell("1D")}</td>
                    <td className="px-2.5 py-2 text-right">{renderRetCell("1W")}</td>
                    <td className="px-2.5 py-2 text-right">{renderRetCell("1M")}</td>
                    <td className="px-2.5 py-2 text-right">{renderRetCell("YTD")}</td>
                    <td className="px-2.5 py-2 text-right">{renderRetCell("1Y")}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      {s.medianPe !== null ? `${s.medianPe.toFixed(2)}x` : <span className="text-[#94A3B8]">N/A</span>}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      {s.medianPb !== null ? `${s.medianPb.toFixed(2)}x` : <span className="text-[#94A3B8]">N/A</span>}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      {s.medianRoe !== null ? `${s.medianRoe.toFixed(1)}%` : <span className="text-[#94A3B8]">N/A</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Visual Asset Coverage Progress Strip (P2-C) */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B1221]">
            <ImageIcon className="h-4 w-4 text-[#2563EB]" />
            <span>Progres Cakupan Aset Visual (R2 WebP Teroptimasi)</span>
          </div>
          <Link href="/gics-management" className="text-[11px] font-semibold text-[#2563EB] hover:underline">
            Kelola Logo &amp; GICS →
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-[11.5px]">
          <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
            <div className="flex justify-between font-semibold text-[#0B1221]">
              <span>Logo Emiten</span>
              <span className="font-mono tabular-nums">
                {visualAssets.companiesWithLogo} / {visualAssets.totalCompanies} ({logoPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
              <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${Math.min(100, logoPct)}%` }} />
            </div>
          </div>
          <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
            <div className="flex justify-between font-semibold text-[#0B1221]">
              <span>Cover Sektor (16:9)</span>
              <span className="font-mono tabular-nums">
                {visualAssets.sectorsWithCover} / {visualAssets.totalSectors} ({sectorCoverPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
              <div className="h-full rounded-full bg-[#059669]" style={{ width: `${Math.min(100, sectorCoverPct)}%` }} />
            </div>
          </div>
          <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3">
            <div className="flex justify-between font-semibold text-[#0B1221]">
              <span>Cover Industri (16:9)</span>
              <span className="font-mono tabular-nums">
                {visualAssets.industriesWithCover} / {visualAssets.totalIndustries} ({indCoverPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
              <div className="h-full rounded-full bg-[#D97706]" style={{ width: `${Math.min(100, indCoverPct)}%` }} />
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-[#64748B]">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>Fallback inisial ticker &amp; placeholder sektor navy aktif otomatis bila gambar belum diunggah atau gagal dimuat.</span>
        </div>
      </section>
    </div>
  );
}
