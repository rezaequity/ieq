import { SectorMacroWorkspaceClient } from "@/features/drivers/SectorMacroWorkspaceClient";
import { getServerSessionUser } from "@/lib/session";
import { getSectorMacroWorkspaceData } from "@/services/driver-service";

export const dynamic = "force-dynamic";

export default async function DriversPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sp, user, data] = await Promise.all([
    searchParams,
    getServerSessionUser(),
    getSectorMacroWorkspaceData(),
  ]);

  const sectorParam = typeof sp.sector === "string" ? sp.sector.trim() : "";
  const validSector =
    sectorParam === "ALL"
      ? "ALL"
      : /^\d{2}$/.test(sectorParam) && data.sectors.some((s) => s.code === sectorParam)
        ? sectorParam
        : "40"; // Default sector-first view: 40 · Financials (highest investor activity on IDX)

  const tabParam = typeof sp.tab === "string" ? sp.tab : "sector";
  const validTab = (["sector", "heatmap", "transmission", "peers"].includes(tabParam)
    ? tabParam
    : "sector") as "sector" | "heatmap" | "transmission" | "peers";

  const layerParam = typeof sp.layer === "string" ? Number(sp.layer) : undefined;
  const validLayer = layerParam && layerParam >= 1 && layerParam <= 4 ? layerParam : undefined;
  const driverParam = typeof sp.driver === "string" ? sp.driver.trim().toUpperCase() : undefined;

  return (
    <SectorMacroWorkspaceClient
      userRole={user?.roleCode ?? null}
      sectors={data.sectors}
      drivers={data.drivers}
      sectorLinks={data.sectorLinks}
      transmissions={data.transmissions}
      peerCohorts={data.peerCohorts}
      importBatches={data.importBatches}
      initialSector={validSector}
      initialTab={validTab}
      initialLayer={validLayer}
      initialDriverCode={driverParam}
    />
  );
}
