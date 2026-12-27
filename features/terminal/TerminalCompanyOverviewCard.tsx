"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  ExternalLink,
  LineChart as LineChartIcon,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatAccountingValue } from "@/lib/financial-engine";
import { formatRatioDisplayValue } from "@/lib/ratio-registry";
import type { CompanyFinancialWorkstationPayload } from "@/lib/financial-workstation-types";

interface TerminalCompanyDetailExtrasProps {
  company: {
    primaryTicker: string;
    officialName: string;
    listingBoard: string | null;
    listingDate: string | null;
    listingStatus: string;
    parentGroup: string | null;
    officialWebsite: string | null;
    reportingCurrency: string;
  };
  snapshot: {
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryCode: string | null;
    subIndustryName: string | null;
    accountingArchetype: string;
    hasFinancials: number;
    dataCompletenessPct: number;
  } | null;
  classification: {
    classificationStatus: string;
    confidenceLevel: string;
    reviewStatus: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
    dateAccessed: string | null;
  } | null;
  financialWorkstation: CompanyFinancialWorkstationPayload;
  peers: Array<{ primaryTicker: string; officialName: string }>;
  onJumpTab: (tab: "overview" | "segments" | "drivers" | "financials" | "valuation" | "thesis") => void;
}

type ReadinessTone = "complete" | "active" | "provisional" | "unavailable" | "error";

const TONE_STYLE: Record<
  ReadinessTone,
  { iconCls: string; subCls: string; hoverCls: string; dotCls: string }
> = {
  complete: {
    iconCls: "text-[#059669]",
    subCls: "text-[#475569]",
    hoverCls: "hover:bg-[#ECFDF5]/60",
    dotCls: "bg-[#059669]",
  },
  active: {
    iconCls: "text-[#2563EB]",
    subCls: "text-[#1D4ED8]",
    hoverCls: "hover:bg-[#EFF6FF]/70",
    dotCls: "bg-[#2563EB]",
  },
  provisional: {
    iconCls: "text-[#D97706]",
    subCls: "text-[#92400E]",
    hoverCls: "hover:bg-[#FFFBEB]/80",
    dotCls: "bg-[#D97706]",
  },
  unavailable: {
    iconCls: "text-[#94A3B8]",
    subCls: "text-[#94A3B8]",
    hoverCls: "hover:bg-white",
    dotCls: "bg-[#CBD5E1]",
  },
  error: {
    iconCls: "text-[#DC2626]",
    subCls: "text-[#B91C1C]",
    hoverCls: "hover:bg-[#FEF2F2]/80",
    dotCls: "bg-[#DC2626]",
  },
};

export function TerminalReadinessStrip({
  company,
  snapshot,
  classification,
  financialWorkstation,
  onJumpTab,
}: Pick<
  TerminalCompanyDetailExtrasProps,
  "company" | "snapshot" | "classification" | "financialWorkstation" | "onJumpTab"
>) {
  const hasFin = Boolean(snapshot?.hasFinancials || financialWorkstation.periods.length > 0);
  const validRatios = financialWorkstation.latestRatios.filter((r) => r.status === "available").length;
  const hasEod = Boolean(
    financialWorkstation.valuationInputs?.sharesOutstanding &&
      financialWorkstation.valuationInputs.sharesOutstanding > 0
  );
  const gicsStatus = (classification?.classificationStatus ?? "pending").toLowerCase();
  const gicsVerified = gicsStatus === "verified";
  const gicsMapped = Boolean(snapshot?.sectorCode);
  const identityError = company.listingStatus.toLowerCase() === "suspended";

  const stages: Array<{
    label: string;
    sub: string;
    tone: ReadinessTone;
    onClick: () => void;
  }> = [
    {
      label: "Identitas",
      sub: company.listingBoard ? `${company.listingBoard}` : company.listingStatus || "Listed",
      tone: identityError ? "error" : "complete",
      onClick: () => onJumpTab("overview"),
    },
    {
      label: "GICS",
      sub: gicsMapped
        ? `${snapshot?.sectorCode} · ${gicsVerified ? "Verified" : gicsStatus}`
        : "Pending",
      tone: gicsVerified ? "complete" : gicsMapped ? "provisional" : "unavailable",
      onClick: () => onJumpTab("overview"),
    },
    {
      label: "Laporan Keuangan",
      sub: hasFin ? `${financialWorkstation.periods.length} periode` : "Belum tersedia",
      tone: hasFin ? "complete" : "unavailable",
      onClick: () => onJumpTab("financials"),
    },
    {
      label: "Rasio Otomatis",
      sub: validRatios > 0 ? `${validRatios} metrik valid` : "Menunggu LK",
      tone: validRatios > 0 ? "complete" : "unavailable",
      onClick: () => onJumpTab("financials"),
    },
    {
      label: "Harga EOD",
      sub: hasEod ? "Tersinkron" : "Belum tersedia",
      tone: hasEod ? "complete" : "unavailable",
      onClick: () => onJumpTab("valuation"),
    },
    {
      label: "Valuasi & Tesis",
      sub: "Workbench aktif",
      tone: "active",
      onClick: () => onJumpTab("valuation"),
    },
  ];

  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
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

  const readyCount = stages.filter(
    (s) => s.tone === "complete" || s.tone === "active"
  ).length;

  return (
    <div ref={popRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Status kelengkapan riset emiten: ${readyCount} dari ${stages.length} siap`}
        onClick={() => setOpen((prev) => !prev)}
        className={`ieq-press inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1221] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          open
            ? "border-[#2563EB] text-[#2563EB]"
            : "border-[#CBD5E1] hover:border-[#2563EB]/60 hover:text-[#2563EB]"
        }`}
      >
        <span className="inline-flex items-center gap-[3px]" aria-hidden="true">
          {stages.map((st) => (
            <span
              key={st.label}
              className={`h-1.5 w-1.5 rounded-full ${TONE_STYLE[st.tone].dotCls}`}
            />
          ))}
        </span>
        <span className="font-mono tabular-nums">{readyCount}/{stages.length}</span>
        <span>Data Siap</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-[#64748B] transition-transform duration-150 ${
            open ? "rotate-180 text-[#2563EB]" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Detail status kelengkapan data emiten"
          className="fixed inset-x-3 top-24 z-50 mx-auto max-w-[460px] rounded-xl border border-[#CBD5E1] bg-white p-3 shadow-[0_18px_40px_-12px_rgba(11,18,33,0.22)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-[480px]"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#EEF2F7] pb-1.5">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
              Kelengkapan Data ({readyCount}/{stages.length} siap)
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup ringkasan status data"
              className="rounded p-0.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {stages.map((st) => {
              const style = TONE_STYLE[st.tone];
              return (
                <button
                  key={st.label}
                  type="button"
                  onClick={() => {
                    st.onClick();
                    setOpen(false);
                  }}
                  className={`group flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#F1F5F9] bg-[#F8FAFD] px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${style.hoverCls}`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {st.tone === "complete" ? (
                      <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${style.iconCls}`} aria-hidden="true" />
                    ) : st.tone === "active" ? (
                      <Clock className={`h-3.5 w-3.5 shrink-0 ${style.iconCls}`} aria-hidden="true" />
                    ) : st.tone === "provisional" ? (
                      <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${style.iconCls}`} aria-hidden="true" />
                    ) : st.tone === "error" ? (
                      <AlertCircle className={`h-3.5 w-3.5 shrink-0 ${style.iconCls}`} aria-hidden="true" />
                    ) : (
                      <Circle className={`h-3.5 w-3.5 shrink-0 ${style.iconCls}`} aria-hidden="true" />
                    )}
                    <span className="truncate text-[11px] font-semibold text-[#0B1221] group-hover:text-[#2563EB]">
                      {st.label}
                    </span>
                  </span>
                  <span className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${style.subCls}`}>
                    {st.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function TerminalFinancialAnalysisCard({
  company,
  financialWorkstation,
  onJumpTab,
}: Pick<TerminalCompanyDetailExtrasProps, "company" | "financialWorkstation" | "onJumpTab">) {
  const isBank = financialWorkstation.company.archetype === "bank";

  const chartSeries = useMemo(() => {
    const revRow =
      financialWorkstation.statements.IS.find((r) => r.code === (isBank ? "BANK_NII" : "REV_TOTAL")) ??
      financialWorkstation.statements.IS[0];
    const niRow =
      financialWorkstation.statements.IS.find((r) => r.code === "NET_INCOME_PARENT") ??
      financialWorkstation.statements.IS.find((r) => r.code === "NET_INCOME");

    const chrono = [...financialWorkstation.periods].reverse().slice(-8);
    return chrono.map((p) => {
      const rv = revRow?.valuesByPeriod[p.id] ?? null;
      const nv = niRow?.valuesByPeriod[p.id] ?? null;
      return {
        label: p.label,
        revenueBn: rv !== null ? Number((rv / 1_000_000_000).toFixed(2)) : null,
        netIncomeBn: nv !== null ? Number((nv / 1_000_000_000).toFixed(2)) : null,
      };
    });
  }, [financialWorkstation, isBank]);

  const hasChartData = chartSeries.some((p) => p.revenueBn !== null || p.netIncomeBn !== null);

  const keyMetricRows = useMemo(() => {
    const byCode = new Map(financialWorkstation.latestRatios.map((r) => [r.metricCode, r]));
    const codes = isBank
      ? [
          { code: "BANK_NIM", label: "Net Interest Margin (NIM)", fmt: "percent" as const },
          { code: "BANK_LDR", label: "Loan to Deposit (LDR)", fmt: "percent" as const },
          { code: "BANK_CASA_RATIO", label: "CASA Ratio", fmt: "percent" as const },
          { code: "ROE", label: "Return on Equity (ROE)", fmt: "percent" as const },
          { code: "BANK_CIR", label: "Cost to Income (CIR)", fmt: "percent" as const },
        ]
      : [
          { code: "GROSS_MARGIN", label: "Gross Margin", fmt: "percent" as const },
          { code: "OPERATING_MARGIN", label: "Operating Margin", fmt: "percent" as const },
          { code: "NET_MARGIN", label: "Net Profit Margin", fmt: "percent" as const },
          { code: "ROE", label: "Return on Equity (ROE)", fmt: "percent" as const },
          { code: "DER", label: "Debt to Equity (DER)", fmt: "ratio" as const },
        ];
    return codes.map((c) => {
      const item = byCode.get(c.code);
      return {
        label: c.label,
        value: formatRatioDisplayValue(
          item?.value ?? null,
          item?.valueFormat ?? c.fmt,
          item?.status ?? "unavailable_missing_input"
        ),
        basis: item?.status === "available" ? item.balanceBasis ?? "D1" : "Belum tersedia",
        available: item?.status === "available",
      };
    });
  }, [financialWorkstation.latestRatios, isBank]);

  const latestPeriod = financialWorkstation.periods[0];

  return (
    <section className="ieq-terminal-card p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[15px] font-bold text-[#111827]">
            Ringkasan Kinerja &amp; Rasio Utama
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
            {latestPeriod
              ? `Periode terakhir: ${latestPeriod.label} (${latestPeriod.periodEnd}) · Satuan Miliar ${company.reportingCurrency}`
              : `Belum ada laporan keuangan terunggah untuk ${company.primaryTicker}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onJumpTab("financials")}
          className="ieq-press inline-flex items-center gap-1 rounded-[7px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB]"
        >
          <LineChartIcon className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Buka Financials</span>
        </button>
      </div>

      {/* Reference Image 1 & 7 Side-by-Side Chart + Metric Table */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0">
          {hasChartData ? (
            <>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#F3F4F6" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10.5, fill: "#6B7280" }}
                      axisLine={{ stroke: "#E5E7EB" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10.5, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #E5E7EB",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="revenueBn"
                      name={`${isBank ? "NII" : "Pendapatan"} (B ${company.reportingCurrency})`}
                      stroke="#2563EB"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="netIncomeBn"
                      name={`Laba Bersih (B ${company.reportingCurrency})`}
                      stroke="#EA580C"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#4B5563]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                  {isBank ? "NII" : "Pendapatan"} (Miliar {company.reportingCurrency})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
                  Laba Bersih (Miliar {company.reportingCurrency})
                </span>
              </div>
            </>
          ) : (
            <div className="flex h-[195px] flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 text-center">
              <div className="text-[12.5px] font-semibold text-[#111827]">
                Grafik historis belum tersedia
              </div>
              <p className="mt-1 max-w-xs text-[11.5px] text-[#6B7280]">
                Unggah laporan keuangan pada tab Financials &amp; Ratios atau Central Financial DB untuk memunculkan tren pendapatan dan laba.
              </p>
            </div>
          )}
        </div>

        {/* Inline Right Metric Comparison Table (Exact Reference Image 1 Style) */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[11px] font-medium text-[#6B7280]">
                <th className="py-2 pr-2 text-left font-medium">Metrik</th>
                <th className="py-2 px-2.5 text-right font-medium">Emiten</th>
                <th className="py-2 pl-2.5 text-right font-medium">Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {keyMetricRows.map((r) => (
                <tr key={r.label}>
                  <td className="py-2.5 pr-2 font-medium text-[#374151]">{r.label}</td>
                  <td
                    className={`py-2.5 px-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                      r.available ? "text-[#059669]" : "text-[#9CA3AF]"
                    }`}
                  >
                    {r.value}
                  </td>
                  <td className="py-2.5 pl-2.5 text-right font-mono text-[10.5px] text-[#6B7280] whitespace-nowrap">
                    {r.basis}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function TerminalCompanyRightRail({
  company,
  snapshot,
  classification,
  financialWorkstation,
  peers,
}: Omit<TerminalCompanyDetailExtrasProps, "onJumpTab">) {
  const latestPeriod = financialWorkstation.periods[0];
  const latestRevRow = financialWorkstation.statements.IS.find(
    (r) => r.code === "REV_TOTAL" || r.code === "BANK_NII"
  );
  const latestRevVal =
    latestPeriod && latestRevRow ? latestRevRow.valuesByPeriod[latestPeriod.id] ?? null : null;

  const timelineEvents = [
    ...(financialWorkstation.lastUpdatedAt
      ? [
          {
            title: "Pembaruan laporan keuangan",
            date: financialWorkstation.lastUpdatedAt.slice(0, 10),
            tone: "blue" as const,
          },
        ]
      : []),
    ...(latestPeriod
      ? [
          {
            title: `Periode LK aktif (${latestPeriod.label})`,
            date: latestPeriod.periodEnd,
            tone: "green" as const,
          },
        ]
      : []),
    ...(classification?.dateAccessed
      ? [
          {
            title: `Klasifikasi GICS (${classification.classificationStatus})`,
            date: classification.dateAccessed.slice(0, 10),
            tone: "green" as const,
          },
        ]
      : []),
    ...(company.listingDate
      ? [
          {
            title: "Tanggal pencatatan bursa",
            date: company.listingDate.slice(0, 10),
            tone: "slate" as const,
          },
        ]
      : []),
  ];

  return (
    <aside className="space-y-3 xl:sticky xl:top-14 xl:self-start">
      {/* Details Key-Value Card */}
      <section className="ieq-terminal-card p-3.5">
        <h3 className="font-display text-[13.5px] font-bold text-[#111827]">Details</h3>
        <dl className="mt-2 divide-y divide-[#F3F4F6] text-[11.5px]">
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Ticker</dt>
            <dd className="ieq-mono-pill">{company.primaryTicker}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Papan</dt>
            <dd className="font-medium text-[#111827]">{company.listingBoard ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Sektor GICS</dt>
            <dd className="text-right font-medium text-[#111827]">
              {snapshot?.sectorCode ? `${snapshot.sectorCode} · ${snapshot.sectorName}` : "Pending"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Archetype</dt>
            <dd className="ieq-mono-pill">{snapshot?.accountingArchetype ?? "non_financial"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Mata Uang</dt>
            <dd className="font-mono font-semibold text-[#111827]">{company.reportingCurrency}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Pendapatan Terakhir</dt>
            <dd className="font-mono font-semibold text-[#111827] tabular-nums">
              {latestRevVal !== null ? formatAccountingValue(latestRevVal, { scale: "B" }) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <dt className="text-[#6B7280]">Cakupan Data</dt>
            <dd className="font-mono font-semibold text-[#111827] tabular-nums">
              {snapshot?.dataCompletenessPct ?? 0}%
            </dd>
          </div>
          {classification?.sourceUrl && (
            <div className="flex items-center justify-between gap-2 py-2">
              <dt className="shrink-0 text-[#6B7280]">Sumber</dt>
              <dd className="min-w-0 text-right">
                <a
                  href={classification.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={classification.sourceName ?? "Sumber resmi"}
                  className="inline-flex max-w-[190px] items-center gap-1 font-medium text-[#2563EB] hover:underline"
                >
                  <span className="truncate">
                    {(classification.sourceName ?? "Sumber resmi").split(";")[0]?.trim() || "Sumber resmi"}
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {/* Timeline Card */}
      <section className="ieq-terminal-card p-3.5">
        <h3 className="font-display text-[13.5px] font-bold text-[#111827]">Timeline</h3>
        {timelineEvents.length === 0 ? (
          <p className="mt-2.5 text-[11.5px] text-[#6B7280]">
            Belum ada riwayat bertanggal untuk emiten ini.
          </p>
        ) : (
          <ol className="mt-3 space-y-3">
            {timelineEvents.map((ev, idx) => (
              <li key={`${ev.title}-${idx}`} className="flex items-start justify-between gap-2 text-[12px]">
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border-2 bg-white ${
                      ev.tone === "blue"
                        ? "border-[#2563EB]"
                        : ev.tone === "green"
                          ? "border-[#10B981]"
                          : "border-[#9CA3AF]"
                    }`}
                  />
                  <span className="truncate font-medium text-[#111827]">{ev.title}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-[#6B7280] tabular-nums">
                  {ev.date}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Compact Sub-Industry Peers */}
      {peers.length > 0 && (
        <section className="ieq-terminal-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[14px] font-bold text-[#111827]">
              Sub-Industry Peers ({peers.length})
            </h3>
            <Link
              href={`/compare?tickers=${encodeURIComponent(
                [company.primaryTicker, ...peers.slice(0, 3).map((p) => p.primaryTicker)].join(",")
              )}`}
              className="text-[11px] font-semibold text-[#2563EB] hover:underline"
            >
              Compare →
            </Link>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {peers.slice(0, 6).map((p) => (
              <Link
                key={p.primaryTicker}
                href={`/companies/${p.primaryTicker}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-[#F9FAFB]"
              >
                <span className="font-mono font-bold text-[#111827]">{p.primaryTicker}</span>
                <span className="truncate text-[11px] text-[#6B7280]">{p.officialName}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}
