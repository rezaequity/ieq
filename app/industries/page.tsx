import Link from "next/link";
import { ArchetypeBadge } from "@/components/ui/Badges";
import { listSubIndustries } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function IndustriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const representedOnly = sp.representedOnly === "true";
  const sector = typeof sp.sector === "string" ? sp.sector : undefined;
  const q = typeof sp.q === "string" ? sp.q : undefined;

  const items = await listSubIndustries({ sector, representedOnly, q });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
            Module 03 · Industry &amp; Sub-Industry Intelligence
          </div>
          <h1 className="mt-0.5 text-[20px] font-semibold text-[#0B1221]">
            GICS Sub-Industries ({items.length} shown)
          </h1>
          <p className="mt-1 text-[12px] text-[#64748B]">
            163 official GICS Sub-Industries with 35 dedicated Indonesian research profiles covering industry drivers, operating KPIs, and typical valuation multiples.
          </p>
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          <Link
            href="/industries?representedOnly=true"
            className={`rounded border px-3 py-1.5 font-medium ${
              representedOnly
                ? "border-[#0B1221] bg-[#0B1221] text-white"
                : "border-[#CBD5E1] bg-white text-[#0B1221] hover:bg-[#F6F8FC]"
            }`}
          >
            Represented Profiles (35)
          </Link>
          <Link
            href="/industries"
            className={`rounded border px-3 py-1.5 font-medium ${
              !representedOnly
                ? "border-[#0B1221] bg-[#0B1221] text-white"
                : "border-[#CBD5E1] bg-white text-[#0B1221] hover:bg-[#F6F8FC]"
            }`}
          >
            All Official Sub-Industries (163)
          </Link>
        </div>
      </div>

      <section className="overflow-x-auto rounded-xl border border-[#E6ECF5] bg-white">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-3 py-2.5">Code</th>
              <th className="px-3 py-2.5">Sub-Industry</th>
              <th className="px-3 py-2.5">Sector / Industry</th>
              <th className="px-3 py-2.5">Archetype</th>
              <th className="px-3 py-2.5 text-right">Issuers</th>
              <th className="px-3 py-2.5 text-right">IDX Profile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF5]">
            {items.map((sub) => (
              <tr key={sub.code} className="hover:bg-[#F6F8FC]">
                <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#2563EB]">
                  {sub.code}
                </td>
                <td className="px-3 py-2">
                  <Link
                    href={`/industries/${sub.code}`}
                    className="font-semibold text-[#0B1221] hover:text-[#2563EB] hover:underline"
                  >
                    {sub.name}
                  </Link>
                  {sub.indonesianActivities && (
                    <div className="mt-0.5 max-w-xl truncate text-[11px] text-[#64748B]">
                      {sub.indonesianActivities}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-[11px] text-[#64748B]">
                  <div>{sub.sectorCode} {sub.sectorName}</div>
                  <div>{sub.industryName}</div>
                </td>
                <td className="px-3 py-2">
                  <ArchetypeBadge archetype={sub.accountingArchetype} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#0B1221]">
                  {sub.issuerCount}
                </td>
                <td className="px-3 py-2 text-right">
                  {sub.hasProfile ? (
                    <Link
                      href={`/industries/${sub.code}`}
                      className="rounded border border-[#059669]/30 bg-[#059669]/10 px-2 py-0.5 text-[11px] font-medium text-[#059669] hover:bg-[#059669]/20"
                    >
                      View Profile
                    </Link>
                  ) : (
                    <span className="text-[11px] text-[#94A3B8]">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
