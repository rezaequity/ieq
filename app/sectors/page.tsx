import Link from "next/link";
import { Scale } from "lucide-react";
import { ComparisonBarChart } from "@/components/charts/ComparisonBarChart";
import { SectorTileGrid } from "@/components/sectors/SectorTileGrid";
import { SectorPerformanceHeatmapPanel } from "@/features/sectors/SectorPerformanceHeatmapPanel";
import { getServerSessionUser } from "@/lib/session";
import { getSectorPerformanceSummary } from "@/services/market-data-service";
import { listSectorCoverPhotos } from "@/services/sector-cover-service";
import {
  getMarketOverview,
  getVisualAssetCoverage,
  listSectorsWithStats,
} from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function SectorsPage() {
  const [sectors, initialCovers, sessionUser, overview, performance, visualAssets] =
    await Promise.all([
      listSectorsWithStats(),
      listSectorCoverPhotos(),
      getServerSessionUser(),
      getMarketOverview(),
      getSectorPerformanceSummary(),
      getVisualAssetCoverage(),
    ]);
  const sortedByIssuers = [...sectors].sort((a, b) => b.issuerCount - a.issuerCount);
  const isAdmin = sessionUser?.roleCode === "admin";
  const m = overview.metrics;
  const totalMapped = sectors.reduce((s, x) => s + x.issuerCount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
            Sector Intelligence Dashboard — 11 Sektor GICS
          </h1>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Populasi aktif <strong className="text-[#17202D]">{m.identifiedIssuers}</strong> emiten unik:{" "}
            <strong className="text-[#17202D]">{totalMapped}</strong> terpetakan ke 11 sektor (
            {m.verifiedIssuers} verified · {m.provisionalIssuers} provisional),{" "}
            <strong className="text-[#8F6412]">{m.pendingIssuers}</strong> pending review,{" "}
            <strong className="text-[#166534]">{m.issuersWithFinancials}</strong> emiten ber-LK lengkap.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <Link
            href="/companies?hasFinancials=true"
            className="rounded border border-[#23856D]/40 bg-[#ECFDF5] px-3 py-1.5 font-semibold text-[#166534] hover:bg-[#D1FAE5]"
          >
            Emiten Ber-LK Lengkap ({m.issuersWithFinancials}) →
          </Link>
          <Link
            href="/industries?representedOnly=true"
            className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
          >
            {m.industryProfilesCount} Profil Industri →
          </Link>
          <Link
            href="/compare"
            className="inline-flex items-center gap-1.5 rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765]"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Bandingkan Sektor</span>
          </Link>
        </div>
      </div>

      {/* Compact Sector Intelligence Cards (Photo Cards / Compact List) */}
      <SectorTileGrid
        sectors={sortedByIssuers}
        initialCovers={initialCovers}
        isAdmin={isAdmin}
      />

      {/* Sector Heatmap, Historical EOD Performance, Valuation Medians & Visual Asset Coverage */}
      <SectorPerformanceHeatmapPanel
        sectors={sortedByIssuers}
        performance={performance}
        visualAssets={visualAssets}
      />

      {/* Visual Sector Distribution Bar Chart */}
      <ComparisonBarChart
        title={`Distribusi Emiten Terpetakan per Sektor GICS (${totalMapped} Emiten Terklasifikasi)`}
        valueFormat="integer"
        data={sortedByIssuers.map((s) => ({
          entity: s.name
            .replace(" Services", "")
            .replace(" Discretionary", " Disc.")
            .replace("Information Technology", "Info. Tech."),
          value: s.issuerCount,
        }))}
      />

      <section className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-4 py-2.5">Kode</th>
              <th className="px-4 py-2.5">Sektor GICS</th>
              <th className="px-4 py-2.5 text-right">Emiten Unik</th>
              <th className="px-4 py-2.5 text-right">Ber-LK</th>
              <th className="px-4 py-2.5 text-right">Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Sub-Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Coverage Industri</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {sortedByIssuers.map((s) => {
              const covPct =
                s.totalIndustries > 0
                  ? Math.round((s.representedIndustries / s.totalIndustries) * 100)
                  : 0;
              return (
                <tr key={s.code} className="hover:bg-[#F5F7FA]">
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#3973B9]">{s.code}</td>
                  <td className="px-4 py-2.5 font-semibold text-[#172B4D]">
                    <Link href={`/sectors/${s.code}`} className="hover:text-[#3973B9] hover:underline">
                      {s.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-[#17202D]">
                    {s.issuerCount}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <span className={s.withFinancialsCount > 0 ? "font-semibold text-[#166534]" : "text-[#94A3B8]"}>
                      {s.withFinancialsCount}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#17202D]">
                    {s.representedIndustries} / {s.totalIndustries}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#17202D]">
                    {s.representedSubIndustries} / {s.totalSubIndustries}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-mono text-[#294765]">
                    {covPct}%
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      href={`/sectors/${s.code}`}
                      className="font-medium text-[#3973B9] hover:underline"
                    >
                      Buka →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
