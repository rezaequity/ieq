"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Plus, Scale, X } from "lucide-react";
import { ComparisonBarChart } from "@/components/charts/ComparisonBarChart";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import type { ComparisonResponse, ComparisonRow } from "@/services/comparison-service";

interface DirectoryProps {
  directory: {
    sectors: { code: string; name: string }[];
    subIndustries: { code: string; name: string; issuerCount: number }[];
    companies: {
      companyId: string;
      primaryTicker: string;
      officialName: string;
      sectorCode: string | null;
      sectorName: string | null;
      subIndustryCode: string | null;
      subIndustryName: string | null;
      accountingArchetype: string;
      classificationStatus: string;
      confidenceLevel: string;
    }[];
    presets: {
      id: string;
      name: string;
      description: string | null;
      tickers: string[];
    }[];
  };
  initialComparison: ComparisonResponse;
}

function formatCellValue(value: number | string | null, format: ComparisonRow["valueFormat"]): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  if (!Number.isFinite(value)) return "—";
  switch (format) {
    case "percent":
      return `${(value * 100).toFixed(1)}%`;
    case "multiple":
      return `${value.toFixed(2)}x`;
    case "ratio":
      return `${value.toFixed(2)}x`;
    case "integer":
      return Math.round(value).toLocaleString("en-US");
    case "currency":
      return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
    default:
      return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
}

export function ComparisonCenterClient({ directory, initialComparison }: DirectoryProps) {
  const [dimension, setDimension] = useState<"company" | "industry" | "sector">(
    initialComparison.dimension
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialComparison.entities.map((e) => e.id)
  );
  const [frequency, setFrequency] = useState<"annual" | "quarterly" | "ttm">("annual");
  const [currency, setCurrency] = useState<"IDR" | "USD" | "reported">("IDR");
  const [pickerQuery, setPickerQuery] = useState("");
  const [comparison, setComparison] = useState<ComparisonResponse>(initialComparison);
  const [activeChartKey, setActiveChartKey] = useState<string>(
    initialComparison.chartCandidates[0]?.rowKey ?? ""
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const availableOptions = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (dimension === "sector") {
      return directory.sectors
        .filter((s) => !selectedIds.includes(s.code))
        .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.includes(q))
        .map((s) => ({ id: s.code, label: `${s.code} · ${s.name}`, meta: "GICS Sector" }));
    }
    if (dimension === "industry") {
      return directory.subIndustries
        .filter((s) => !selectedIds.includes(s.code))
        .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.includes(q))
        .map((s) => ({
          id: s.code,
          label: `${s.name}`,
          meta: `${s.code} · ${s.issuerCount} issuers`,
        }));
    }
    return directory.companies
      .filter((c) => !selectedIds.includes(c.primaryTicker))
      .filter(
        (c) =>
          !q ||
          c.primaryTicker.toLowerCase().includes(q) ||
          c.officialName.toLowerCase().includes(q) ||
          (c.subIndustryName ?? "").toLowerCase().includes(q)
      )
      .slice(0, 12)
      .map((c) => ({
        id: c.primaryTicker,
        label: `${c.primaryTicker} — ${c.officialName}`,
        meta: `${c.accountingArchetype} · ${c.sectorName ?? "Pending"}`,
      }));
  }, [dimension, directory, pickerQuery, selectedIds]);

  async function runCompare(
    nextDim: "company" | "industry" | "sector",
    nextIds: string[],
    nextFreq: "annual" | "quarterly" | "ttm",
    nextCurr: "IDR" | "USD" | "reported"
  ) {
    if (nextIds.length < 2) {
      setErrorMsg("Select at least 2 entities to run a comparison.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dimension: nextDim,
          entityIds: nextIds,
          frequency: nextFreq,
          currency: nextCurr,
        }),
      });
      const json = (await res.json()) as { data?: ComparisonResponse; error?: { message: string } };
      if (!res.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Comparison failed.");
        return;
      }
      setComparison(json.data);
      setActiveChartKey(json.data.chartCandidates[0]?.rowKey ?? "");
    } catch {
      setErrorMsg("Network error executing comparison.");
    } finally {
      setLoading(false);
    }
  }

  function handleDimensionChange(nextDim: "company" | "industry" | "sector") {
    setDimension(nextDim);
    setPickerQuery("");
    let defaults: string[] = [];
    if (nextDim === "company") {
      defaults = directory.presets[0]?.tickers.slice(0, 4) ?? ["BBCA", "BBRI", "BMRI", "BBNI"];
    } else if (nextDim === "sector") {
      defaults = directory.sectors.slice(0, 4).map((s) => s.code);
    } else {
      defaults = directory.subIndustries.slice(0, 4).map((s) => s.code);
    }
    setSelectedIds(defaults);
    void runCompare(nextDim, defaults, frequency, currency);
  }

  function addEntity(id: string) {
    if (selectedIds.includes(id) || selectedIds.length >= 8) return;
    const next = [...selectedIds, id];
    setSelectedIds(next);
    setPickerQuery("");
    void runCompare(dimension, next, frequency, currency);
  }

  function removeEntity(id: string) {
    const next = selectedIds.filter((x) => x !== id);
    setSelectedIds(next);
    if (next.length >= 2) {
      void runCompare(dimension, next, frequency, currency);
    }
  }

  function applyPreset(tickers: string[]) {
    const clipped = tickers.slice(0, 8);
    setDimension("company");
    setSelectedIds(clipped);
    void runCompare("company", clipped, frequency, currency);
  }

  function exportCsv() {
    const includeIndustryBenchmark = comparison.dimension === "company";
    const headers = [
      "Category",
      "Metric",
      ...comparison.entities.map((e) => `${e.code} (${e.name})`),
      "Peer Median (n valid)",
      ...(includeIndustryBenchmark ? ["Median Industri (Acuan)"] : []),
    ];
    const lines = [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(",")];
    for (const row of comparison.rows) {
      const cols = [
        row.category,
        row.label,
        ...row.cells.map((c) =>
          c.status === "suppressed" ? "N/A (Suppressed)" : formatCellValue(c.value, row.valueFormat)
        ),
        row.peerMedian !== null
          ? `${formatCellValue(row.peerMedian, row.valueFormat)}${
              typeof row.validCount === "number" ? ` (n=${row.validCount})` : ""
            }`
          : "—",
        ...(includeIndustryBenchmark
          ? [
              row.valueFormat === "text"
                ? "—"
                : row.industryComparable === false
                  ? "Tidak sebanding"
                  : row.industryMedian !== null && row.industryMedian !== undefined
                    ? `${formatCellValue(row.industryMedian, row.valueFormat)} (n=${row.industryValidCount ?? 0}/${row.industryTotalCount ?? 0})`
                    : `— (n=${row.industryValidCount ?? 0}/${row.industryTotalCount ?? 0})`,
            ]
          : []),
      ];
      lines.push(cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ieq-compare-${comparison.dimension}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (comparison.chartCandidates.length > 0 && !comparison.chartCandidates.some((c) => c.rowKey === activeChartKey)) {
      setActiveChartKey(comparison.chartCandidates[0].rowKey);
    }
  }, [comparison.chartCandidates, activeChartKey]);

  const activeChart = comparison.chartCandidates.find((c) => c.rowKey === activeChartKey);

  // Group rows by category
  const categories = useMemo(() => {
    const map = new Map<string, ComparisonRow[]>();
    for (const r of comparison.rows) {
      const list = map.get(r.category) ?? [];
      list.push(r);
      map.set(r.category, list);
    }
    return Array.from(map.entries());
  }, [comparison.rows]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
              Comparison Center — Sektor, Industri &amp; Emiten IDX
            </h1>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Perbandingan berdampingan dengan penyelarasan periode, proteksi accounting archetype (bank vs non-finansial), dan pelaporan data kosong secara transparan (<span className="font-mono font-semibold text-[#172B4D]">—</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>

        {/* Dimension Switcher + Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-[12px]">
            {(
              [
                { id: "company", label: "Company vs Company" },
                { id: "industry", label: "Industry vs Industry" },
                { id: "sector", label: "Sector vs Sector" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleDimensionChange(tab.id)}
                className={`rounded px-3 py-1.5 font-medium transition-colors ${
                  dimension === tab.id
                    ? "bg-[#172B4D] text-white"
                    : "text-[#64748B] hover:text-[#172B4D]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {dimension === "company" && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                {(["annual", "quarterly", "ttm"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFrequency(f);
                      void runCompare(dimension, selectedIds, f, currency);
                    }}
                    className={`rounded px-2.5 py-1 font-medium uppercase ${
                      frequency === f ? "bg-[#294765] text-white" : "text-[#64748B] hover:text-[#172B4D]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                {(["reported", "USD", "IDR"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCurrency(c);
                      void runCompare(dimension, selectedIds, frequency, c);
                    }}
                    className={`rounded px-2.5 py-1 font-medium ${
                      currency === c ? "bg-[#3973B9] text-white" : "text-[#64748B] hover:text-[#172B4D]"
                    }`}
                  >
                    {c === "reported" ? "Original" : c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* System Peer Cohort Presets (Single-row touch scroll on mobile, wrapped on desktop) */}
        {dimension === "company" && directory.presets.length > 0 && (
          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[11px] sm:flex-wrap sm:overflow-visible">
            <span className="shrink-0 font-semibold text-[#64748B]">System Peer Cohorts:</span>
            {directory.presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.tickers)}
                className="shrink-0 whitespace-nowrap rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#294765] hover:border-[#3973B9] hover:bg-white"
              >
                {p.name} ({p.tickers.length})
              </button>
            ))}
          </div>
        )}

        {/* Selected Entities Chips & Add Picker */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {selectedIds.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 rounded border border-[#294765]/30 bg-[#F5F7FA] px-2.5 py-1 text-[12px] font-semibold text-[#172B4D]"
            >
              {id}
              <button
                type="button"
                onClick={() => removeEntity(id)}
                aria-label={`Remove ${id}`}
                className="text-[#64748B] hover:text-[#C53030]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}

          {selectedIds.length < 8 && (
            <div className="relative min-w-[220px] flex-1 sm:flex-initial sm:min-w-[240px]">
              <input
                type="search"
                aria-label={`Tambah ${dimension} untuk dibandingkan`}
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={`Add ${dimension} (${selectedIds.length}/8)...`}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[12px] text-[#17202D] focus:border-[#3973B9]"
              />
              {pickerQuery.trim().length > 0 && availableOptions.length > 0 && (
                <div className="absolute left-0 top-full z-20 mt-1 max-h-56 w-80 overflow-y-auto rounded-md border border-[#CBD5E1] bg-white shadow-lg">
                  {availableOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => addEntity(opt.id)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-[12px] hover:bg-[#F5F7FA]"
                    >
                      <span className="truncate font-medium text-[#172B4D]">{opt.label}</span>
                      <span className="ml-2 shrink-0 text-[10px] text-[#64748B]">
                        <Plus className="inline h-3 w-3" /> {opt.meta}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Warnings */}
      {errorMsg && (
        <div className="rounded-md border border-[#C53030]/40 bg-[#C53030]/5 px-4 py-3 text-[12px] text-[#C53030]">
          {errorMsg}
        </div>
      )}

      {comparison.warnings.length > 0 && (
        <div className="space-y-2">
          {comparison.warnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 rounded-md border border-[#B7791F]/40 bg-[#B7791F]/10 px-4 py-3 text-[12px] text-[#744210]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Multi-Currency FX Metadata Bar */}
      {dimension === "company" && comparison.meta.fxMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#475569]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#172B4D]">
              Mata Uang Tampilan:{" "}
              {comparison.meta.fxMeta.displayCurrency === "reported"
                ? "Original (Sesuai Laporan)"
                : comparison.meta.fxMeta.displayCurrency}
            </span>
            <span>· Rasio tak berdimensi (ROE, Margin, P/E, P/B, DER) tetap tidak berubah.</span>
            {comparison.meta.fxMeta.latestRateDate ? (
              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#065F46]">
                Kurs FX tersedia per {comparison.meta.fxMeta.latestRateDate}
              </span>
            ) : (
              <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                fx_rates belum terisi (jalankan Auto-Sync FX di /drivers)
              </span>
            )}
            {comparison.meta.fxMeta.ratesUsed.map((rt) => (
              <span
                key={rt.pair}
                className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1E40AF]"
              >
                {rt.pair}: {rt.rate.toLocaleString("en-US", { maximumFractionDigits: 4 })} ({rt.rateDate ?? "—"})
              </span>
            ))}
          </div>
          {comparison.meta.fxMeta.missingPairs.length > 0 && (
            <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 font-semibold text-[#92400E]">
              Kurs belum tersedia: {comparison.meta.fxMeta.missingPairs.join(", ")} (jalankan Auto-Sync FX)
            </span>
          )}
        </div>
      )}

      {/* Visual Chart Panel */}
      {comparison.chartCandidates.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-[#64748B]">Chart Metric:</span>
            {comparison.chartCandidates.map((c) => (
              <button
                key={c.rowKey}
                type="button"
                onClick={() => setActiveChartKey(c.rowKey)}
                className={`rounded px-2.5 py-1 font-medium ${
                  activeChartKey === c.rowKey
                    ? "bg-[#172B4D] text-white"
                    : "border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172B4D]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          {activeChart && (
            <ComparisonBarChart
              title={activeChart.label}
              valueFormat={activeChart.valueFormat}
              data={activeChart.data}
            />
          )}
        </section>
      )}

      {/* Comparison Matrix Table */}
      <section className="overflow-hidden rounded-md border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#172B4D]">
              Aligned Comparison Matrix ({comparison.entities.length} {comparison.dimension} entities)
            </span>
            <span className="text-[10.5px] text-[#64748B]">
              · <strong className="font-mono text-[#17202D]">0</strong> = Nol aktual ·{" "}
              <strong className="font-mono text-[#64748B]">—</strong> = Belum tersedia ·{" "}
              <strong className="font-mono text-[#64748B]">N/A</strong> = Tidak berlaku (archetype)
            </span>
          </div>
          <span className="text-[11px] text-[#64748B] tabular-nums">
            {loading ? "Refreshing..." : `Suppressed: ${comparison.meta.suppressedCellCount} · Missing (—): ${comparison.meta.missingCellCount}`}
          </span>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-white text-[11px]">
              <th className="ieq-sticky-col min-w-[160px] sm:min-w-[220px] bg-white px-3 py-3 font-semibold uppercase tracking-wide text-[#64748B]">
                Metric / Dimension
              </th>
              {comparison.entities.map((ent) => (
                <th key={ent.id} className="min-w-[140px] px-3 py-3 text-right align-top">
                  <div className="flex items-center justify-end gap-1.5">
                    {comparison.dimension === "company" && (
                      <CompanyLogo
                        ticker={ent.code}
                        name={ent.name}
                        sectorCode={ent.sectorCode}
                        size="xs"
                      />
                    )}
                    <Link href={ent.href} className="font-semibold text-[#172B4D] hover:text-[#3973B9] hover:underline">
                      {ent.code}
                    </Link>
                  </div>
                  <div className="truncate max-w-[160px] ml-auto text-[10px] font-normal text-[#64748B]">
                    {ent.name}
                  </div>
                  {ent.archetype && (
                    <div className="mt-0.5 text-[10px] font-mono text-[#294765]">
                      {ent.archetype} · {ent.latestPeriodLabel ?? "No filings"}
                    </div>
                  )}
                </th>
              ))}
              <th className="min-w-[115px] border-l border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-right font-semibold uppercase tracking-wide text-[#294765]">
                <div>Peer Median</div>
                <div className="text-[9.5px] font-normal normal-case text-[#64748B]">
                  (n observasi valid)
                </div>
              </th>
              {comparison.dimension === "company" && (
                <th
                  data-testid="compare-industry-benchmark-col"
                  className="min-w-[130px] border-l border-[#E2E8F0] bg-[#EEF4FB]/70 px-3 py-3 text-right font-semibold uppercase tracking-wide text-[#172B4D]"
                >
                  <div>Median Industri</div>
                  <div className="text-[9.5px] font-normal normal-case text-[#475569]">
                    {comparison.meta.industryBenchmark?.comparable
                      ? comparison.meta.industryBenchmark.subIndustryName
                      : "Lintas sub-industri"}
                  </div>
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {categories.map(([catName, catRows]) => (
              <FragmentGroup
                key={catName}
                category={catName}
                rows={catRows}
                entityCount={comparison.entities.length}
                showIndustryBenchmark={comparison.dimension === "company"}
              />
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  );
}

function FragmentGroup({
  category,
  rows,
  entityCount,
  showIndustryBenchmark,
}: {
  category: string;
  rows: ComparisonRow[];
  entityCount: number;
  showIndustryBenchmark: boolean;
}) {
  return (
    <>
      <tr className="border-y border-[#E2E8F0] bg-[#F5F7FA]">
        <td
          colSpan={entityCount + (showIndustryBenchmark ? 3 : 2)}
          className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#294765]"
        >
          {category}
        </td>
      </tr>
      {rows.map((row) => (
        <tr key={row.rowKey} className="group border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
          <td className="ieq-sticky-col bg-white px-3 py-2 font-medium text-[#172B4D] group-hover:bg-[#F8FAFC]">
            {row.label}
            {row.isHigherBetter === 0 && (
              <span className="ml-1.5 text-[10px] font-normal text-[#64748B]">(↓ lower better)</span>
            )}
          </td>
          {row.cells.map((cell) => (
            <td
              key={cell.entityId}
              title={cell.note}
              className={`px-3 py-2 align-top ${
                row.valueFormat === "text"
                  ? "text-left text-[11px] leading-relaxed text-[#17202D]"
                  : "text-right tabular-nums"
              }`}
            >
              {cell.status === "suppressed" ? (
                <span className="inline-block rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">
                  N/A ({cell.note?.includes("bank") ? "Bank" : "Archetype"})
                </span>
              ) : cell.status === "missing" ? (
                <span className="text-[#94A3B8]">—</span>
              ) : (
                <span className="font-medium text-[#17202D]">
                  {formatCellValue(cell.value, row.valueFormat)}
                </span>
              )}
            </td>
          ))}
          <td className="border-l border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-right font-semibold tabular-nums text-[#294765]">
            <div>
              {row.peerMedian !== null ? formatCellValue(row.peerMedian, row.valueFormat) : "—"}
            </div>
            {row.valueFormat !== "text" && typeof row.validCount === "number" && (
              <div className="text-[10px] font-normal text-[#64748B]">
                n={row.validCount}/{entityCount}
              </div>
            )}
          </td>
          {showIndustryBenchmark && (
            <td className="border-l border-[#E2E8F0] bg-[#EEF4FB]/40 px-3 py-2 text-right tabular-nums">
              {row.valueFormat === "text" ? (
                <span className="text-[#94A3B8]">—</span>
              ) : row.industryComparable === false ? (
                <span className="inline-block rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E]">
                  Tidak sebanding
                </span>
              ) : row.industryMedian !== null && row.industryMedian !== undefined ? (
                <div>
                  <div className="font-semibold text-[#172B4D]">
                    {formatCellValue(row.industryMedian, row.valueFormat)}
                  </div>
                  <div className="text-[10px] text-[#64748B]">
                    n={row.industryValidCount ?? 0}/{row.industryTotalCount ?? 0}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[#94A3B8]">—</div>
                  {typeof row.industryTotalCount === "number" && row.industryTotalCount > 0 && (
                    <div className="text-[10px] text-[#64748B]">
                      n=0/{row.industryTotalCount}
                    </div>
                  )}
                </div>
              )}
            </td>
          )}
        </tr>
      ))}
    </>
  );
}
