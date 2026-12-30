"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Building2, Gauge, Info } from "lucide-react";
import {
  formatCompactCurrency,
  type EarningsYearRecord,
  type SectorEarningsBlueprint,
} from "@/lib/earnings-flow";

export interface EarningsFlowNodeDetail {
  id: string;
  label: string;
  value: number | null;
  pctOfRevenue: number | null;
  yoyPct: number | null;
  kind: "revenue" | "cost" | "profit" | "loss" | "neutral";
  explanation: string;
  source: string;
}

interface EarningsFlowDiagramProps {
  record: EarningsYearRecord;
  previousRecord: EarningsYearRecord | null;
  blueprint: SectorEarningsBlueprint;
  assetsSummary: string[];
  operationalSummary: string[];
  segmentMix: Array<{ name: string; sharePct: number }>;
}

function calcYoy(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || !Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) {
    return null;
  }
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

function ribbonPath(
  x0: number,
  y0Top: number,
  y0Bot: number,
  x1: number,
  y1Top: number,
  y1Bot: number
): string {
  const mx = (x0 + x1) / 2;
  return [
    `M ${x0} ${y0Top}`,
    `C ${mx} ${y0Top}, ${mx} ${y1Top}, ${x1} ${y1Top}`,
    `L ${x1} ${y1Bot}`,
    `C ${mx} ${y1Bot}, ${mx} ${y0Bot}, ${x0} ${y0Bot}`,
    "Z",
  ].join(" ");
}

export function EarningsFlowDiagram({
  record,
  previousRecord,
  blueprint,
  assetsSummary,
  operationalSummary,
  segmentMix,
}: EarningsFlowDiagramProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>("revenue");

  const rev = record.revenue;
  const hasSankeyData = rev !== null && rev > 0;

  const nodes = useMemo<Record<string, EarningsFlowNodeDetail>>(() => {
    const baseRev = rev && rev > 0 ? rev : null;
    const pct = (v: number | null) =>
      v !== null && baseRev ? Math.round((Math.abs(v) / baseRev) * 1000) / 10 : null;

    const opexTotal =
      record.opex !== null ? record.opex + record.incrementalDa : record.incrementalDa > 0 ? record.incrementalDa : null;
    const niKind = record.netIncome !== null && record.netIncome < 0 ? "loss" : "profit";

    return {
      revenue: {
        id: "revenue",
        label: "Total Revenue",
        value: record.revenue,
        pctOfRevenue: baseRev ? 100 : null,
        yoyPct: calcYoy(record.revenue, previousRecord?.revenue ?? null),
        kind: "revenue",
        explanation: blueprint.driverFormulaText,
        source: record.sourceLabel,
      },
      directCosts: {
        id: "directCosts",
        label: blueprint.directCostLabel,
        value: record.directCosts !== null ? -Math.abs(record.directCosts) : null,
        pctOfRevenue: pct(record.directCosts),
        yoyPct: calcYoy(record.directCosts, previousRecord?.directCosts ?? null),
        kind: "cost",
        explanation: "Biaya langsung produksi/layanan yang bergerak sejalan dengan volume, bahan baku, energi, dan royalti.",
        source: record.sourceLabel,
      },
      grossProfit: {
        id: "grossProfit",
        label: blueprint.grossProfitLabel,
        value: record.grossProfit,
        pctOfRevenue: pct(record.grossProfit),
        yoyPct: calcYoy(record.grossProfit, previousRecord?.grossProfit ?? null),
        kind: record.grossProfit !== null && record.grossProfit < 0 ? "loss" : "profit",
        explanation: "Total Revenue dikurangi biaya langsung (COGS / beban bunga langsung).",
        source: record.sourceLabel,
      },
      opex: {
        id: "opex",
        label: record.incrementalDa > 0 ? `${blueprint.opexLabel} + Δ D&A CAPEX` : blueprint.opexLabel,
        value: opexTotal !== null ? -Math.abs(opexTotal) : null,
        pctOfRevenue: pct(opexTotal),
        yoyPct: calcYoy(opexTotal, previousRecord?.opex ?? null),
        kind: "cost",
        explanation:
          record.incrementalDa > 0
            ? `Mencakup beban operasional tetap serta penyusutan tambahan dari CAPEX baru (${formatCompactCurrency(record.incrementalDa, record.currencyCode)}). CAPEX sendiri dipisahkan dari Laba Rugi.`
            : "Beban usaha, umum, administrasi, dan pencadangan operasional (untuk bank).",
        source: record.sourceLabel,
      },
      operatingProfit: {
        id: "operatingProfit",
        label: blueprint.operatingProfitLabel,
        value: record.operatingProfit,
        pctOfRevenue: pct(record.operatingProfit),
        yoyPct: calcYoy(record.operatingProfit, previousRecord?.operatingProfit ?? null),
        kind: record.operatingProfit !== null && record.operatingProfit < 0 ? "loss" : "profit",
        explanation: `Laba inti dari operasi bisnis sebelum beban pendanaan dan pajak.${record.ebitda !== null ? ` EBITDA rekonsiliasi: ${formatCompactCurrency(record.ebitda, record.currencyCode)}.` : ""}`,
        source: record.sourceLabel,
      },
      financeAndTax: {
        id: "financeAndTax",
        label: "Bunga, Lain-Lain & Pajak",
        value:
          record.operatingProfit !== null && record.netIncome !== null
            ? record.netIncome - record.operatingProfit
            : null,
        pctOfRevenue:
          record.operatingProfit !== null && record.netIncome !== null
            ? pct(record.operatingProfit - record.netIncome)
            : null,
        yoyPct: null,
        kind: "cost",
        explanation: `Beban/pendapatan keuangan & lainnya (${formatCompactCurrency(record.financeAndOtherNet, record.currencyCode)}) ditambah beban pajak penghasilan (${formatCompactCurrency(record.taxExpense !== null ? -record.taxExpense : null, record.currencyCode)}).`,
        source: record.sourceLabel,
      },
      netIncome: {
        id: "netIncome",
        label: "Net Income (Konsolidasi)",
        value: record.netIncome,
        pctOfRevenue: pct(record.netIncome),
        yoyPct: calcYoy(record.netIncome, previousRecord?.netIncome ?? null),
        kind: niKind,
        explanation: "Laba bersih konsolidasi tahun berjalan setelah pajak, sebelum pemisahan kepentingan nonpengendali (NCI).",
        source: record.sourceLabel,
      },
      attributable: {
        id: "attributable",
        label: "Laba Pemilik Entitas Induk",
        value: record.attributableNetIncome,
        pctOfRevenue: pct(record.attributableNetIncome),
        yoyPct: calcYoy(record.attributableNetIncome, previousRecord?.attributableNetIncome ?? null),
        kind: niKind,
        explanation: `Bagian laba bersih yang diatribusikan kepada pemegang saham entitas induk.${record.eps !== null ? ` EPS: ${record.currencyCode} ${record.eps.toLocaleString("id-ID")}.` : ""}`,
        source: record.sourceLabel,
      },
    };
  }, [rev, record, previousRecord, blueprint]);

  const activeDetail = nodes[selectedNodeId] ?? nodes.revenue;

  // Compute proportional Sankey geometry (viewBox 920 x 260)
  const W = 920;
  const H = 260;
  const colW = 148;
  const maxBarH = 176;
  const topY = 34;

  const revVal = Math.max(record.revenue ?? 0, 1);
  const directMag = Math.min(Math.max(record.directCosts ?? 0, 0), revVal);
  const gpMag = Math.max(record.grossProfit ?? revVal - directMag, 0);
  const opexMag = Math.max((record.opex ?? 0) + record.incrementalDa, 0);
  const ebitMag = Math.max(record.operatingProfit ?? 0, 0);
  const niMag = Math.max(record.netIncome ?? 0, 0);
  const taxFinMag = Math.max(ebitMag - niMag, 0);
  const attrMag = Math.max(record.attributableNetIncome ?? niMag, 0);

  const scaleH = (v: number) => Math.max(16, (v / revVal) * maxBarH);

  const revH = maxBarH;
  const gpH = Math.min(scaleH(gpMag), revH - 22);
  const directH = Math.max(18, revH - gpH - 8);

  const ebitH = Math.min(scaleH(ebitMag), gpH - 18);
  const opexH = Math.max(18, gpH - ebitH - 6);

  const niH = Math.min(scaleH(niMag), Math.max(ebitH - 16, 18));
  const taxFinH = Math.max(18, ebitH - niH - 6);

  const attrH = Math.max(18, Math.min(scaleH(attrMag), niH));

  // X positions for 5 Sankey columns
  const x0 = 16; // Revenue
  const x1 = 202; // GP & COGS
  const x2 = 388; // EBIT & OPEX
  const x3 = 574; // Net Income & Fin/Tax
  const x4 = 758; // Attributable to Shareholders

  const gpY = topY;
  const directY = gpY + gpH + 8;

  const ebitY = topY;
  const opexY = ebitY + ebitH + 6;

  const niY = topY;
  const taxFinY = niY + niH + 6;

  const attrY = topY;

  return (
    <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3" data-testid="earnings-flow-diagram">
      {/* Header + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13.5px] font-bold text-[#0B1221]">
              Earnings Flow Diagram — {record.periodLabel}
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                record.isForecast
                  ? "border-violet-200 bg-violet-50 text-violet-700"
                  : record.status === "actual"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              {record.isForecast
                ? "Simulasi / Forecast"
                : record.status === "actual"
                ? "Aktual Laporan"
                : "Data Belum Tersedia"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Klik node mana pun untuk melihat rumus, perubahan YoY, dan sumber laporan. Alur operasional (non-moneter) terhubung di atas diagram Sankey laba rugi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[10.5px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#2563EB]" />Revenue</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#E11D48]" />Biaya / Pajak</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#059669]" />Laba</span>
        </div>
      </div>

      {/* Operational Drivers Feed (Non-Summable Nodes -> Revenue) */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Business Assets</span>
          </div>
          <div className="mt-1 text-[11.5px] font-medium text-[#0B1221]">
            {assetsSummary.length > 0 ? assetsSummary.slice(0, 2).join(" · ") : "Aset operasional inti emiten"}
          </div>
        </div>
        <ArrowRight className="hidden h-4 w-4 text-[#94A3B8] md:block" />
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            <Gauge className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Penggerak Operasional ({blueprint.industryLabel})</span>
          </div>
          <div className="mt-1 text-[11.5px] font-medium text-[#0B1221]">
            {operationalSummary.length > 0
              ? operationalSummary.slice(0, 2).join(" · ")
              : blueprint.driverFormulaText}
          </div>
        </div>
        <ArrowRight className="hidden h-4 w-4 text-[#94A3B8] md:block" />
        <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 px-3 py-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8]">
            Bauran Segmen / Produk → Revenue
          </div>
          <div className="mt-1 text-[11.5px] font-medium text-[#0B1221]">
            {segmentMix.length > 0
              ? segmentMix.slice(0, 3).map((s) => `${s.name} (${s.sharePct.toFixed(1)}%)`).join(" · ")
              : "Pendapatan segmen terkonsolidasi"}
          </div>
        </div>
      </div>

      {/* Main Sankey SVG (or Unavailable Notice) */}
      {!hasSankeyData ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-center text-[12px] text-[#64748B]">
          Data laporan keuangan untuk periode <strong>{record.periodLabel}</strong> belum tersedia di database. Pilih tahun aktual yang tersedia atau periode proyeksi untuk melihat diagram Sankey Earnings Flow.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#F1F5F9] bg-[#FAFCFF] p-2">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-[240px] w-full min-w-[740px]"
            role="img"
            aria-label={`Diagram Sankey Earnings Flow ${record.periodLabel}`}
          >
            {/* Sankey Ribbons */}
            {/* Revenue -> Gross Profit */}
            <path
              d={ribbonPath(x0 + colW, topY, topY + gpH, x1, gpY, gpY + gpH)}
              fill="#10B981"
              fillOpacity="0.22"
            />
            {/* Revenue -> Direct Costs */}
            <path
              d={ribbonPath(x0 + colW, topY + gpH, topY + revH, x1, directY, directY + directH)}
              fill="#F43F5E"
              fillOpacity="0.22"
            />
            {/* Gross Profit -> Operating Profit */}
            <path
              d={ribbonPath(x1 + colW, gpY, gpY + ebitH, x2, ebitY, ebitY + ebitH)}
              fill="#3B82F6"
              fillOpacity="0.22"
            />
            {/* Gross Profit -> OPEX */}
            <path
              d={ribbonPath(x1 + colW, gpY + ebitH, gpY + gpH, x2, opexY, opexY + opexH)}
              fill="#F59E0B"
              fillOpacity="0.24"
            />
            {/* Operating Profit -> Net Income */}
            <path
              d={ribbonPath(x2 + colW, ebitY, ebitY + niH, x3, niY, niY + niH)}
              fill={record.netIncome !== null && record.netIncome < 0 ? "#E11D48" : "#059669"}
              fillOpacity="0.25"
            />
            {/* Operating Profit -> Finance & Tax */}
            <path
              d={ribbonPath(x2 + colW, ebitY + niH, ebitY + ebitH, x3, taxFinY, taxFinY + taxFinH)}
              fill="#E11D48"
              fillOpacity="0.2"
            />
            {/* Net Income -> Attributable to Parent */}
            <path
              d={ribbonPath(x3 + colW, niY, niY + attrH, x4, attrY, attrY + attrH)}
              fill="#047857"
              fillOpacity="0.28"
            />

            {/* Column Headers */}
            <text x={x0} y="18" fontSize="10" fontWeight="700" fill="#64748B">1. REVENUE</text>
            <text x={x1} y="18" fontSize="10" fontWeight="700" fill="#64748B">2. DIRECT COSTS / GP</text>
            <text x={x2} y="18" fontSize="10" fontWeight="700" fill="#64748B">3. OPEX / EBIT</text>
            <text x={x3} y="18" fontSize="10" fontWeight="700" fill="#64748B">4. TAX &amp; NET INCOME</text>
            <text x={x4} y="18" fontSize="10" fontWeight="700" fill="#64748B">5. SHAREHOLDERS</text>

            {/* Interactive Nodes */}
            {[
              { id: "revenue", x: x0, y: topY, h: revH, fill: "#2563EB", label: "Total Revenue", val: record.revenue },
              { id: "grossProfit", x: x1, y: gpY, h: gpH, fill: "#059669", label: blueprint.isFinancialModel ? "Op. Income Bersih" : "Gross Profit", val: record.grossProfit },
              { id: "directCosts", x: x1, y: directY, h: directH, fill: "#E11D48", label: blueprint.isFinancialModel ? "Beban Bunga" : "COGS / Direct", val: record.directCosts },
              { id: "operatingProfit", x: x2, y: ebitY, h: ebitH, fill: "#1D4ED8", label: "Operating Profit", val: record.operatingProfit },
              { id: "opex", x: x2, y: opexY, h: opexH, fill: "#D97706", label: record.incrementalDa > 0 ? "OPEX + ΔD&A" : "OPEX", val: record.opex !== null ? record.opex + record.incrementalDa : null },
              { id: "netIncome", x: x3, y: niY, h: niH, fill: record.netIncome !== null && record.netIncome < 0 ? "#BE123C" : "#059669", label: "Net Income", val: record.netIncome },
              { id: "financeAndTax", x: x3, y: taxFinY, h: taxFinH, fill: "#BE123C", label: "Bunga & Pajak", val: record.operatingProfit !== null && record.netIncome !== null ? Math.abs(record.operatingProfit - record.netIncome) : null },
              { id: "attributable", x: x4, y: attrY, h: Math.max(attrH, 36), fill: "#047857", label: "Pemilik Induk", val: record.attributableNetIncome },
            ].map((node) => {
              const isSelected = selectedNodeId === node.id;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedNodeId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedNodeId(node.id);
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={colW}
                    height={Math.max(node.h, 24)}
                    rx="7"
                    fill={node.fill}
                    fillOpacity={isSelected ? 1 : 0.88}
                    stroke={isSelected ? "#0B1221" : "#FFFFFF"}
                    strokeWidth={isSelected ? 2.2 : 1}
                    strokeDasharray={record.isForecast ? "4 2" : undefined}
                  />
                  <text
                    x={node.x + 8}
                    y={node.y + Math.min(15, Math.max(node.h, 24) / 2)}
                    fontSize="10"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {node.label}
                  </text>
                  {Math.max(node.h, 24) >= 32 && (
                    <text
                      x={node.x + 8}
                      y={node.y + 30}
                      fontSize="11"
                      fontWeight="800"
                      fill="#FFFFFF"
                    >
                      {formatCompactCurrency(node.val, record.currencyCode)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Selected Node Inspector Strip */}
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2 text-[11.5px]">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[#0B1221]">{activeDetail.label}</span>
              <span className="font-mono font-extrabold text-[#1D4ED8] tabular-nums">
                {formatCompactCurrency(activeDetail.value, record.currencyCode)}
              </span>
              {activeDetail.pctOfRevenue !== null && (
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#475569] border border-[#E2E8F0]">
                  {activeDetail.pctOfRevenue.toFixed(1)}% dari Revenue
                </span>
              )}
              {activeDetail.yoyPct !== null && (
                <span
                  className={`font-mono text-[10.5px] font-bold ${
                    activeDetail.yoyPct >= 0 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  YoY {activeDetail.yoyPct > 0 ? "+" : ""}{activeDetail.yoyPct}%
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[#475569]">{activeDetail.explanation}</p>
          </div>
        </div>
        <span className="shrink-0 text-[10.5px] text-[#64748B]">
          Sumber: <strong className="text-[#334155]">{activeDetail.source}</strong>
        </span>
      </div>
    </div>
  );
}
