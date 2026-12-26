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
    : { sort: "completeness" as const, order: "desc" as const, page: 1, limit: 25 };

  // Default to Emiten Utama / Core Mapped first when user opens /companies with no explicit filters
  const hasExplicitQuery = Object.keys(flat).length > 0;
  const effectiveQuery = hasExplicitQuery
    ? query
    : { ...query, sort: "completeness" as const, order: "desc" as const };

  const [directory, sectors] = await Promise.all([
    listCompanies(effectiveQuery),
    listSectorsWithStats(),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
          Direktori Emiten Saham Indonesia (IDX)
        </h1>
        <p className="mt-1 text-[12px] text-[#64748B]">
          Filter emiten berdasarkan Sektor GICS, status klasifikasi, tingkat confidence, dan flag konglomerasi — lengkap dengan export CSV.
        </p>
      </div>

      <IssuerDirectoryClient
        initialRows={directory.data}
        initialMeta={directory.meta}
        sectors={sectors.map((s) => ({ code: s.code, name: s.name }))}
        initialFilters={{
          sector: query.sector,
          board: query.board,
          mappedOnly: query.mappedOnly,
          status: query.status,
          confidence: query.confidence,
          specialCase: query.specialCase,
          hasFinancials: query.hasFinancials,
        }}
      />
    </div>
  );
}
