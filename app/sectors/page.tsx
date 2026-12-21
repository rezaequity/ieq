import Link from "next/link";
import { listSectorsWithStats } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function SectorsPage() {
  const sectors = await listSectorsWithStats();

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
          Module 02 · GICS Sector Intelligence
        </div>
        <h1 className="mt-0.5 text-[20px] font-semibold text-[#172B4D]">
          All 11 Official GICS Sectors (IDX Coverage)
        </h1>
        <p className="mt-1 text-[12px] text-[#64748B]">
          Current Apr-2026 / Oct-2026 GICS structure. 74 provisional issuers are mapped across all 11 sectors; 11 diversified conglomerates remain pending segment review.
        </p>
      </div>

      <section className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-4 py-2.5">Code</th>
              <th className="px-4 py-2.5">GICS Sector</th>
              <th className="px-4 py-2.5 text-right">Mapped Issuers</th>
              <th className="px-4 py-2.5 text-right">Industry Groups</th>
              <th className="px-4 py-2.5 text-right">Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Sub-Industries (Rep / Total)</th>
              <th className="px-4 py-2.5 text-right">Confidence (Med / Low)</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {sectors.map((s) => (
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
                    Open →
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
