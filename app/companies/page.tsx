import { listCompanies, listSectorsWithStats } from "@/services/universe-service";
import { IssuerDirectoryClient } from "@/features/universe/IssuerDirectoryClient";
import { getServerSessionUser, hasRole } from "@/lib/session";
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

  const [directory, sectors, sessionUser] = await Promise.all([
    listCompanies(effectiveQuery),
    listSectorsWithStats(),
    getServerSessionUser(),
  ]);

  const canEdit = Boolean(sessionUser && hasRole(sessionUser, ["researcher", "admin"]));

  return (
    <IssuerDirectoryClient
      initialRows={directory.data}
      initialMeta={directory.meta}
      sectors={sectors.map((s) => ({ code: s.code, name: s.name }))}
      canEdit={canEdit}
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
  );
}
