import { GicsDatabaseManagerClient } from "@/features/gics-management/GicsDatabaseManagerClient";
import { getServerSessionUser } from "@/lib/session";
import {
  getGicsManagementSummary,
  getGicsTaxonomyLookup,
  listGicsDatabaseCompanies,
  listGicsUpdateRuns,
} from "@/services/gics-management-service";

export const dynamic = "force-dynamic";

export default async function GicsManagementPage() {
  const [user, summary, initialList, taxonomy, history] = await Promise.all([
    getServerSessionUser(),
    getGicsManagementSummary(),
    listGicsDatabaseCompanies({ page: 1, pageSize: 25, sort: "ticker", dir: "asc" }),
    getGicsTaxonomyLookup(),
    listGicsUpdateRuns(30),
  ]);

  return (
    <GicsDatabaseManagerClient
      userRole={user?.roleCode ?? null}
      initialSummary={summary}
      initialCompanies={initialList.items}
      initialTotal={initialList.total}
      initialPageSize={initialList.pageSize}
      taxonomy={taxonomy}
      initialHistory={history}
    />
  );
}
