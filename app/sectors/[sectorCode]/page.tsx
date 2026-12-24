import { notFound } from "next/navigation";
import { SectorWorkstationClient } from "@/features/sectors/SectorWorkstationClient";
import { normalizeWorkstationTab } from "@/lib/sector-workstation";
import { getServerSessionUser } from "@/lib/session";
import { getSectorWorkstationData } from "@/services/sector-workstation-service";

export const dynamic = "force-dynamic";

export default async function SectorDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ sectorCode: string }>;
  searchParams: Promise<{ tab?: string; industry?: string; subIndustry?: string }>;
}) {
  const [{ sectorCode }, qs, sessionUser] = await Promise.all([
    params,
    searchParams,
    getServerSessionUser(),
  ]);
  const data = await getSectorWorkstationData(sectorCode);
  if (!data) notFound();

  const initialTab = normalizeWorkstationTab(qs.tab);

  return (
    <SectorWorkstationClient
      key={data.sector.code}
      data={data}
      initialTab={initialTab}
      initialIndustryFilter={qs.industry ?? ""}
      initialSubIndustryFilter={qs.subIndustry ?? ""}
      isAdmin={sessionUser?.roleCode === "admin"}
    />
  );
}
