import { CentralDatabaseHub } from "@/features/database/CentralDatabaseHub";
import { getServerSessionUser, hasRole } from "@/lib/session";
import { getCentralDatabaseFinancialOverview } from "@/services/financial-data-service";

export const dynamic = "force-dynamic";

export default async function FinancialDatabasePage() {
  const [overview, user] = await Promise.all([
    getCentralDatabaseFinancialOverview(),
    getServerSessionUser(),
  ]);

  const canEdit = Boolean(user && hasRole(user, ["researcher", "admin"]));

  return <CentralDatabaseHub initialData={overview} canEdit={canEdit} />;
}
