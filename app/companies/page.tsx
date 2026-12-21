import { listCompanies, listSectorsWithStats } from "@/services/universe-service";
import { IssuerDirectoryClient } from "@/features/universe/IssuerDirectoryClient";
import { companyQuerySchema } from "@/validations/universe";

export const dynamic = "force-dynamic";

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string") flat[k] = v;
  }
  const parsed = companyQuerySchema.safeParse(flat);
  const query = parsed.success
    ? parsed.data
    : { sort: "ticker" as const, order: "asc" as const, page: 1, limit: 25 };

  const [directory, sectors] = await Promise.all([
    listCompanies(query),
    listSectorsWithStats(),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
          Issuer Universe Directory
        </div>
        <h1 className="mt-0.5 text-[20px] font-semibold text-[#172B4D]">
          Indonesian Listed Equity Issuers (IDX)
        </h1>
        <p className="mt-1 text-[12px] text-[#64748B]">
          Filter across GICS hierarchy, classification status, evidence confidence, and special-case conglomerate flags.
        </p>
      </div>

      <IssuerDirectoryClient
        initialRows={directory.data}
        initialMeta={directory.meta}
        sectors={sectors.map((s) => ({ code: s.code, name: s.name }))}
        initialFilters={{
          sector: query.sector,
          status: query.status,
          confidence: query.confidence,
          specialCase: query.specialCase,
        }}
      />
    </div>
  );
}
