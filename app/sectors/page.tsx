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
    <div className="space-y-3.5">
      {/* Compact Header: Primary Actions near Title, Secondary Population Metadata right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[19px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[21px]">
            Sector Intelligence — 11 Sektor GICS
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <Link
              href="/compare"
              className="ieq-press inline-flex items-center gap-1 rounded-[7px] bg-[#2563EB] px-2.5 py-1 font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Bandingkan Sektor</span>
            </Link>
            <Link
              href="/industries?representedOnly=true"
              className="ieq-press rounded-[7px] border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#0B1221] hover:bg-[#F6F8FC]"
            >
              {m.industryProfilesCount} Profil Industri →
            </Link>
            <Link
              href="/companies?hasFinancials=true"
              className="ieq-press rounded-[7px] border border-[#059669]/40 bg-[#ECFDF5] px-2.5 py-1 font-semibold text-[#166534] hover:bg-[#D1FAE5]"
            >
              Ber-LK ({m.issuersWithFinancials}) →
            </Link>
          </div>
        </div>
        <p className="text-[11px] text-[#64748B] tabular-nums">
          <strong className="font-mono text-[#0B1221]">{m.identifiedIssuers}</strong> emiten ·{" "}
          <strong className="font-mono text-[#0B1221]">{totalMapped}</strong> terpetakan (
          {m.verifiedIssuers} ver. · {m.provisionalIssuers} prov.) ·{" "}
          <strong className="font-mono text-[#8F6412]">{m.pendingIssuers}</strong> pending
        </p>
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

      <section className="overflow-x-auto rounded-xl border border-[#E6ECF5] bg-white">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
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
          <tbody className="divide-y divide-[#E6ECF5]">
            {sortedByIssuers.map((s) => {
              const covPct =
                s.totalIndustries > 0
                  ? Math.round((s.representedIndustries / s.totalIndustries) * 100)
                  : 0;
              return (
                <tr key={s.code} className="hover:bg-[#F6F8FC]">
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#2563EB]">{s.code}</td>
                  <td className="px-4 py-2.5 font-semibold text-[#0B1221]">
                    <Link href={`/sectors/${s.code}`} className="hover:text-[#2563EB] hover:underline">
                      {s.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-[#0B1221]">
                    {s.issuerCount}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <span className={s.withFinancialsCount > 0 ? "font-semibold text-[#166534]" : "text-[#94A3B8]"}>
                      {s.withFinancialsCount}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#0B1221]">
                    {s.representedIndustries} / {s.totalIndustries}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#0B1221]">
                    {s.representedSubIndustries} / {s.totalSubIndustries}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-mono text-[#1E293B]">
                    {covPct}%
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      href={`/sectors/${s.code}`}
                      className="font-medium text-[#2563EB] hover:underline"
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
