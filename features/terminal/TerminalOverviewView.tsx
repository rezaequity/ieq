"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Filter,
  Layers,
  Scale,
  Search,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { CoverageRing } from "@/components/ui/CoverageRing";
import type { HomeTickerRow } from "@/features/home/QuickTickerHubClient";
import type { SectorHubItem } from "@/features/home/SectorIndustryHubClient";
import type { HomepageSparklineCardDto } from "@/services/driver-service";

export interface TerminalOverviewProps {
  metrics: {
    identifiedIssuers: number;
    classifiedIssuers: number;
    pendingIssuers: number;
    issuersWithFinancials: number;
    totalIndustries: number;
    totalSubIndustries: number;
    representedSubIndustries: number;
  };
  latestFxDate: string | null;
  latestDriverDate: string | null;
  activeDriversCount: number;
  driversWithDataCount: number;
  pulseSparklines: HomepageSparklineCardDto[];
  sectors: SectorHubItem[];
  companies: HomeTickerRow[];
  peerGroups: Array<{ id: string; name: string; tickers: string[] }>;
}

function formatPulseShort(card: HomepageSparklineCardDto): string {
  const v = card.latestValue;
  if (v === null || !Number.isFinite(v)) return "—";
  if (card.driverCode === "USD_IDR_RATE") return `${Math.round(v).toLocaleString("en-US")} IDR`;
  if (card.unit === "%" || card.driverCode === "BI_POLICY_RATE") return `${v.toFixed(2)}%`;
  if (card.driverCode === "NEWCASTLE_COAL_USD") return `$${v.toFixed(1)}/t`;
  if (card.driverCode === "LBMA_GOLD_USD") return `$${Math.round(v).toLocaleString("en-US")}/oz`;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${card.unit || ""}`.trim();
}

export function TerminalOverviewView({
  metrics,
  latestFxDate,
  latestDriverDate,
  activeDriversCount,
  driversWithDataCount,
  pulseSparklines,
  sectors,
  companies,
  peerGroups,
}: TerminalOverviewProps) {
  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [lkFilter, setLkFilter] = useState<"all" | "with_lk" | "pending">("all");
  const [previewIssuer, setPreviewIssuer] = useState<HomeTickerRow | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!previewIssuer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewIssuer(null);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewIssuer]);

  const totalMapped = useMemo(
    () => sectors.reduce((acc, s) => acc + s.issuerCount, 0),
    [sectors]
  );

  const chartData = useMemo(
    () =>
      sectors.map((s) => ({
        code: s.code,
        shortName: s.name
          .replace("Consumer Discretionary", "Cons. Disc.")
          .replace("Consumer Staples", "Cons. Staples")
          .replace("Information Technology", "Info Tech")
          .replace("Communication Services", "Comm. Svc"),
        fullName: s.name,
        terpetakan: Math.max(0, s.issuerCount - (s.hasFinancialsCount ?? 0)),
        berLk: s.hasFinancialsCount ?? 0,
        total: s.issuerCount,
      })),
    [sectors]
  );

  const maxSectorCount = sectors[0]?.issuerCount ?? 1;

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (sectorFilter !== "ALL" && c.sectorCode !== sectorFilter) return false;
      if (lkFilter === "with_lk" && c.hasFinancials !== 1) return false;
      if (lkFilter === "pending" && c.classificationStatus !== "pending") return false;
      if (q) {
        const hay = `${c.primaryTicker} ${c.officialName} ${c.sectorName ?? ""} ${c.subIndustryName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [companies, search, sectorFilter, lkFilter]);

  const activeFilterCount =
    (search.trim() ? 1 : 0) + (sectorFilter !== "ALL" ? 1 : 0) + (lkFilter !== "all" ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setSectorFilter("ALL");
    setLkFilter("all");
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header: Primary Actions clustered near Title, Secondary Metadata neatly aligned right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-[20px] font-extrabold tracking-[-0.03em] text-[#111827] sm:text-[22px]">
            Overview
          </h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/compare"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[7px] bg-[#2563EB] px-2.5 py-1 text-[11.5px] font-semibold text-white shadow-2xs hover:bg-[#1D4ED8]"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Compare Peers</span>
            </Link>
            <Link
              href="/stock-picker"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[7px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#111827] shadow-2xs hover:bg-[#F9FAFB]"
            >
              <Filter className="h-3.5 w-3.5 text-[#6B7280]" />
              <span>Stock Picker</span>
            </Link>
            <Link
              href="/financial-database"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[7px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#111827] shadow-2xs hover:bg-[#F9FAFB]"
            >
              <Database className="h-3.5 w-3.5 text-[#6B7280]" />
              <span>Financial DB</span>
            </Link>
          </div>
        </div>

        <p className="text-[11.5px] text-[#6B7280] tabular-nums">
          <span className="font-mono font-semibold text-[#111827]">
            {metrics.identifiedIssuers.toLocaleString("id-ID")}
          </span>{" "}
          emiten (7 bursa · 945 IDX) · {latestFxDate ? `FX ${latestFxDate}` : "FX N/A"} ·{" "}
          {latestDriverDate ? `Makro ${latestDriverDate}` : "Makro berkala"}
        </p>
      </div>

      {/* 4 Compact Operational KPI Cards */}
      <section className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        <div className="ieq-terminal-card flex min-w-0 flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#4B5563]">Total emiten</span>
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <div className="font-mono text-[22px] sm:text-[24px] font-bold tracking-[-0.03em] text-[#111827] tabular-nums leading-none">
              {metrics.identifiedIssuers.toLocaleString("id-ID")}
            </div>
            <span className="text-[10.5px] text-[#6B7280] leading-tight">945 IDX · 634 global</span>
          </div>
          <div className="mt-2 border-t border-[#F3F4F6] pt-1.5 text-[11px] font-medium">
            <Link href="/companies" className="text-[#2563EB] hover:underline">
              Lihat seluruh direktori →
            </Link>
          </div>
        </div>

        <div className="ieq-terminal-card flex min-w-0 flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#4B5563]">Terpetakan GICS</span>
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <div className="font-mono text-[22px] sm:text-[24px] font-bold tracking-[-0.03em] text-[#111827] tabular-nums leading-none">
              {totalMapped.toLocaleString("id-ID")}
            </div>
            <span className="text-[10.5px] text-[#6B7280] leading-tight">
              {metrics.identifiedIssuers > 0
                ? `${((totalMapped / metrics.identifiedIssuers) * 100).toFixed(1)}%`
                : "0%"}{" "}
              populasi
            </span>
          </div>
          <div className="mt-2 border-t border-[#F3F4F6] pt-1.5 text-[11px] text-[#6B7280] tabular-nums">
            {metrics.pendingIssuers} pending review · {metrics.totalIndustries} industri
          </div>
        </div>

        <div className="ieq-terminal-card flex min-w-0 flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#4B5563]">Emiten dengan LK</span>
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <div className="font-mono text-[22px] sm:text-[24px] font-bold tracking-[-0.03em] text-[#111827] tabular-nums leading-none">
              {metrics.issuersWithFinancials}
            </div>
            <span className="text-[10.5px] text-[#6B7280] leading-tight">Tersimpan di D1</span>
          </div>
          <div className="mt-2 border-t border-[#F3F4F6] pt-1.5 text-[11px] font-medium text-[#059669]">
            <Link href="/companies?hasFinancials=true" className="hover:underline">
              Saring emiten dengan LK →
            </Link>
          </div>
        </div>

        <div className="ieq-terminal-card flex min-w-0 flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#4B5563]">Indikator makro</span>
            <Activity className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <div className="font-mono text-[22px] sm:text-[24px] font-bold tracking-[-0.03em] text-[#111827] tabular-nums leading-none">
              {activeDriversCount}
            </div>
            <span className="text-[10.5px] text-[#6B7280] leading-tight">
              {driversWithDataCount} seri aktual
            </span>
          </div>
          <div className="mt-2 border-t border-[#F3F4F6] pt-1.5 text-[11px] font-medium">
            <Link href="/drivers" className="text-[#2563EB] hover:underline">
              Buka matriks transmisi →
            </Link>
          </div>
        </div>
      </section>

      {/* Compact Macro Ticker Strip */}
      {pulseSparklines.length > 0 && (
        <section
          aria-label="Indikator makro utama"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
        >
          {pulseSparklines.map((card) => {
            const isUp = card.deltaPct !== null && card.deltaPct > 0;
            const isDown = card.deltaPct !== null && card.deltaPct < 0;
            return (
              <Link
                key={card.driverCode}
                href={`/drivers/${card.driverCode}`}
                className="ieq-terminal-card flex items-center justify-between gap-2.5 px-3 py-2 transition-colors hover:border-[#2563EB]/45"
              >
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-[#374151]">{card.label}</div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-[#6B7280] tabular-nums">
                    {card.sourceLabel} {card.latestDate ? `· ${card.latestDate}` : ""}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-[14px] font-bold text-[#111827] tabular-nums">
                    {formatPulseShort(card)}
                  </div>
                  {card.deltaPct !== null ? (
                    <div className="mt-0.5 inline-flex items-center gap-0.5 font-mono text-[10.5px] font-medium text-[#4B5563] tabular-nums">
                      {isUp ? (
                        <ArrowUpRight className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
                      ) : isDown ? (
                        <ArrowDownRight className="h-3 w-3 text-[#6B7280]" aria-hidden="true" />
                      ) : null}
                      <span>
                        {isUp ? "Naik " : isDown ? "Turun " : ""}
                        {Math.abs(card.deltaPct).toFixed(2)}%
                      </span>
                    </div>
                  ) : (
                    <div className="font-mono text-[10px] text-[#9CA3AF]">—</div>
                  )}
                </div>
              </Link>
            );
          })}
        </section>
      )}

      {/* Middle 2-Column Analytical Split */}
      <section className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.72fr)_minmax(0,1fr)]">
        {/* Left: Sector Coverage Stacked Bar Chart */}
        <div className="ieq-terminal-card p-3.5 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-bold text-[#111827]">
                Emiten per sektor GICS
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                Distribusi {totalMapped.toLocaleString("id-ID")} emiten terpetakan pada 11 sektor (klik bar untuk memfilter tabel)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]" /> Terpetakan GICS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Memiliki LK
              </span>
            </div>
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 2 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#F3F4F6" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 10.5, fill: "#6B7280" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={46}
                />
                <YAxis
                  tick={{ fontSize: 10.5, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  cursor={{ fill: "#F9FAFB" }}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #E5E7EB",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="berLk"
                  stackId="a"
                  name="Memiliki LK (emiten)"
                  fill="#10B981"
                  radius={[0, 0, 3, 3]}
                  onClick={(entry) => {
                    const code = (entry as unknown as { code?: string })?.code;
                    if (code) setSectorFilter((prev) => (prev === code ? "ALL" : code));
                  }}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="terpetakan"
                  stackId="a"
                  name="Terpetakan GICS (emiten)"
                  fill="#3B82F6"
                  radius={[4, 4, 0, 0]}
                  onClick={(entry) => {
                    const code = (entry as unknown as { code?: string })?.code;
                    if (code) setSectorFilter((prev) => (prev === code ? "ALL" : code));
                  }}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Top Sektor GICS Horizontal Ranked Bar List */}
        <div className="ieq-terminal-card flex flex-col justify-between p-3.5 sm:p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[15px] font-bold text-[#111827]">
                  Sektor GICS terbesar
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                  Berdasarkan jumlah emiten terpetakan ({metrics.representedSubIndustries}/{metrics.totalSubIndustries} sub-industri)
                </p>
              </div>
              <Link
                href="/sectors"
                className="shrink-0 text-[11.5px] font-semibold text-[#2563EB] hover:underline"
              >
                Semua →
              </Link>
            </div>

            <div className="mt-2.5 space-y-2">
              {sectors.slice(0, 7).map((sec) => {
                const widthPct = Math.max(8, Math.round((sec.issuerCount / maxSectorCount) * 100));
                const active = sectorFilter === sec.code;
                return (
                  <button
                    key={sec.code}
                    type="button"
                    onClick={() => setSectorFilter((prev) => (prev === sec.code ? "ALL" : sec.code))}
                    className={`group flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left transition-colors ${
                      active ? "bg-[#EFF6FF]" : "hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <span className="w-[152px] shrink-0 truncate font-mono text-[12px] font-medium text-[#111827] group-hover:text-[#2563EB]">
                      {sec.name}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F3F4F6]">
                      <div
                        className={`h-full rounded-full ${
                          (sec.hasFinancialsCount ?? 0) > 0 ? "bg-[#10B981]" : "bg-[#3B82F6]"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right font-mono text-[12.5px] font-semibold text-[#111827] tabular-nums">
                      {sec.issuerCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] pt-3 text-[11.5px]">
            <Link
              href="/industries"
              className="inline-flex items-center gap-1 font-medium text-[#4B5563] hover:text-[#111827]"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>74 Industri GICS</span>
            </Link>
            {peerGroups[0] && (
              <Link
                href={`/compare?tickers=${encodeURIComponent(peerGroups[0].tickers.slice(0, 5).join(","))}`}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Bandingkan Big 4 Banks →
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Operational Issuer Table (Reference Image 8 Bottom Table + Row Quick Preview Drawer) */}
      <section className="ieq-terminal-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="font-display text-[15px] font-bold text-[#111827]">
              Daftar emiten
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#6B7280] tabular-nums">
              {filteredCompanies.length} cocok dari {companies.length} emiten prioritas · Klik baris untuk pratinjau cepat
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari ticker atau nama emiten"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari ticker atau emiten..."
                className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pl-8 pr-2.5 text-[16px] text-[#111827] sm:text-[12px] focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <select
              aria-label="Filter sektor GICS"
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="rounded-[8px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] text-[#111827]"
            >
              <option value="ALL">Semua Sektor</option>
              {sectors.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} · {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status data"
              value={lkFilter}
              onChange={(e) => setLkFilter(e.target.value as typeof lkFilter)}
              className="rounded-[8px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] text-[#111827]"
            >
              <option value="all">Semua Status</option>
              <option value="with_lk">Dengan LK ({metrics.issuersWithFinancials})</option>
              <option value="pending">Pending GICS</option>
            </select>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-[8px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#4B5563] hover:bg-[#F9FAFB]"
              >
                Reset ({activeFilterCount})
              </button>
            )}

            <Link
              href="/companies"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              <span>Semua ({metrics.identifiedIssuers.toLocaleString("id-ID")})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                <th className="ieq-sticky-col bg-[#F9FAFB] px-3.5 py-2">Emiten</th>
                <th className="px-2.5 py-2">Kode GICS</th>
                <th className="px-2.5 py-2">Sektor &amp; Sub-Industri</th>
                <th className="px-2.5 py-2">Periode LK</th>
                <th className="px-2.5 py-2 text-right">ROE</th>
                <th className="px-2.5 py-2 text-right">Cakupan</th>
                <th className="px-3.5 py-2 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filteredCompanies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[12.5px] text-[#6B7280]">
                    Tidak ada emiten yang cocok dengan filter saat ini.{" "}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="font-semibold text-[#2563EB] underline"
                    >
                      Reset filter
                    </button>
                  </td>
                </tr>
              ) : (
                filteredCompanies.slice(0, 12).map((c) => {
                  const hasLk = c.hasFinancials === 1;
                  const selected = previewIssuer?.primaryTicker === c.primaryTicker;
                  return (
                    <tr
                      key={c.primaryTicker}
                      className={`group transition-colors ${
                        selected ? "bg-[#EFF6FF]/60" : "hover:bg-[#F9FAFB]"
                      }`}
                    >
                      <td
                        className={`ieq-sticky-col px-3.5 py-1.5 ${
                          selected ? "bg-[#EFF6FF]/60" : "bg-white group-hover:bg-[#F9FAFB]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setPreviewIssuer(c);
                          }}
                          className="flex min-w-0 items-center gap-2.5 text-left"
                        >
                          <CompanyLogo
                            ticker={c.primaryTicker}
                            name={c.officialName}
                            sectorCode={c.sectorCode}
                            logoUrl={c.logoUrl}
                            size="xs"
                          />
                          <div className="min-w-0 max-w-[190px] sm:max-w-[240px]">
                            <div className="font-mono text-[12.5px] font-bold text-[#111827] group-hover:text-[#2563EB]">
                              {c.primaryTicker}
                            </div>
                            <div className="truncate text-[11px] text-[#6B7280]">
                              {c.officialName}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {c.sectorCode ? (
                          <span className="ieq-mono-pill">GICS {c.sectorCode}</span>
                        ) : (
                          <span className="ieq-mono-pill text-[#B45309]">Pending</span>
                        )}
                      </td>
                      <td className="max-w-[220px] px-3 py-2.5">
                        <div className="truncate font-medium text-[#111827]">
                          {c.sectorName ?? "Menunggu klasifikasi"}
                        </div>
                        <div className="truncate text-[11px] text-[#6B7280]">
                          {c.subIndustryName ?? "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {hasLk ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            {c.latestPeriodLabel ?? "LK tersedia"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280]">
                            Belum tersedia
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {c.roePct !== null && c.roePct !== undefined ? (
                          <span className="font-semibold text-[#111827]">{c.roePct.toFixed(1)}%</span>
                        ) : (
                          <span className="text-[#9CA3AF]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <CoverageRing
                          pct={c.dataCompletenessPct ?? 0}
                          color={hasLk ? "#10B981" : "#3B82F6"}
                          size={18}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Link
                          href={`/companies/${c.primaryTicker}`}
                          className="ieq-press inline-flex items-center rounded-[7px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB]"
                        >
                          Buka →
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Right Slide-Over Issuer Quick-Inspect Drawer (ESC + Focus Restoration) */}
      {previewIssuer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Ringkasan emiten ${previewIssuer.primaryTicker}`}
          onClick={() => {
            setPreviewIssuer(null);
            lastTriggerRef.current?.focus();
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#111827]/35 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-[#E5E7EB] bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <CompanyLogo
                  ticker={previewIssuer.primaryTicker}
                  name={previewIssuer.officialName}
                  sectorCode={previewIssuer.sectorCode}
                  logoUrl={previewIssuer.logoUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[15px] font-bold text-[#111827]">
                      {previewIssuer.primaryTicker}
                    </span>
                    {previewIssuer.sectorCode && (
                      <span className="ieq-mono-pill">GICS {previewIssuer.sectorCode}</span>
                    )}
                  </div>
                  <div className="truncate text-[12px] text-[#6B7280]">{previewIssuer.officialName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewIssuer(null);
                  lastTriggerRef.current?.focus();
                }}
                aria-label="Tutup panel ringkasan"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-[12.5px]">
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  Details
                </div>
                <dl className="space-y-2 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">Sektor GICS</dt>
                    <dd className="font-medium text-[#111827]">{previewIssuer.sectorName ?? "Pending"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">Sub-Industri</dt>
                    <dd className="truncate max-w-[210px] font-medium text-[#111827]">
                      {previewIssuer.subIndustryName ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">Archetype</dt>
                    <dd className="ieq-mono-pill">{previewIssuer.accountingArchetype}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">Periode LK</dt>
                    <dd className="font-mono font-semibold text-[#111827]">
                      {previewIssuer.latestPeriodLabel ?? "Belum tersedia"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">ROE</dt>
                    <dd className="font-mono font-semibold text-[#111827]">
                      {previewIssuer.roePct !== null && previewIssuer.roePct !== undefined
                        ? `${previewIssuer.roePct.toFixed(1)}%`
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B7280]">Cakupan Data</dt>
                    <dd className="font-mono font-semibold text-[#111827]">
                      {previewIssuer.dataCompletenessPct ?? 0}%
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3.5">
              <Link
                href={`/companies/${previewIssuer.primaryTicker}`}
                className="ieq-press flex-1 rounded-[8px] bg-[#2563EB] px-4 py-2 text-center text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
              >
                Buka Detail Lengkap →
              </Link>
              <Link
                href={`/compare?ticker=${previewIssuer.primaryTicker}`}
                className="ieq-press rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#111827] hover:bg-[#F3F4F6]"
              >
                Compare
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
