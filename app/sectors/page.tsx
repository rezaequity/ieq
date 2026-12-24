import Link from "next/link";
import { Scale } from "lucide-react";
import { ComparisonBarChart } from "@/components/charts/ComparisonBarChart";
import { SectorTileGrid } from "@/components/sectors/SectorTileGrid";
import { getServerSessionUser } from "@/lib/session";
import { listSectorCoverPhotos } from "@/services/sector-cover-service";
import { listSectorsWithStats } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function SectorsPage() {
  const [sectors, initialCovers, sessionUser] = await Promise.all([
    listSectorsWithStats(),
    listSectorCoverPhotos(),
    getServerSessionUser(),
  ]);
  const sortedByIssuers = [...sectors].sort((a, b) => b.issuerCount - a.issuerCount);
  const isAdmin = sessionUser?.roleCode === "admin";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
            Peta 11 Sektor GICS Resmi (IDX Coverage)
          </h1>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Struktur GICS Apr-2026 / Oct-2026. 74 emiten terpetakan sementara (provisional) di seluruh 11 sektor; 11 konglomerasi masih pending review segmen.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <Link
            href="/industries?representedOnly=true"
            className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
          >
            35 Profil Industri →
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

      {/* Visual Sector Distribution Bar Chart */}
      <ComparisonBarChart
        title="Distribusi Emiten Terpetakan per Sektor GICS (Subset Riset 74 Emiten)"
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
              <th className="px-4 py-2.5 text-right">Emiten Terpetakan</th>
              <th className="px-4 py-2.5 text-right">Industry Groups</th>
              <th className="px-4 py-2.5 text-right">Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Sub-Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Confidence (Med / Low)</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {sortedByIssuers.map((s) => (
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
                <td className="px-4 py-2.5 text-right tabular-nums text-[#64748B]">
                  {s.totalIndustryGroups}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#17202D]">
                  {s.representedIndustries} / {s.totalIndustries}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#17202D]">
                  {s.representedSubIndustries} / {s.totalSubIndustries}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#64748B]">
                  {s.mediumConfidenceCount} / {s.lowConfidenceCount}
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
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
