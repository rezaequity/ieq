import { notFound } from "next/navigation";
import { DriverDetailClient } from "@/features/drivers/DriverDetailClient";
import { getServerSessionUser } from "@/lib/session";
import { getDriverDetail, getSectorMacroWorkspaceData } from "@/services/driver-service";

export const dynamic = "force-dynamic";

export default async function DriverDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  const [sp, user, detail, workspace] = await Promise.all([
    searchParams,
    getServerSessionUser(),
    getDriverDetail(code),
    getSectorMacroWorkspaceData(),
  ]);

  if (!detail) notFound();

  const fromSector = typeof sp.fromSector === "string" && /^\d{2}$/.test(sp.fromSector)
    ? sp.fromSector
    : undefined;

  const comparableSeries = workspace.drivers
    .filter((d) => !d.isArchived && d.observationCount > 0)
    .map((d) => ({
      driverCode: d.driverCode,
      driverName: d.driverName,
      unit: d.unit,
      frequency: d.frequency,
      observations: d.observations,
    }));

  return (
    <DriverDetailClient
      userRole={user?.roleCode ?? null}
      fromSector={fromSector}
      driver={{
        driverCode: detail.driver.driverCode,
        driverName: detail.driver.driverName,
        layer: detail.driver.layer,
        category: detail.driver.category,
        geography: detail.driver.geography ?? "Indonesia",
        unit: detail.driver.unit,
        frequency: detail.driver.frequency,
        defaultChartType: detail.driver.defaultChartType ?? "line",
        description: detail.driver.description,
        sourceId: detail.driver.sourceId,
        sourceName: detail.driver.sourceName ?? null,
        sourceUrl: detail.driver.sourceUrl ?? null,
      }}
      observations={detail.observations.map((o) => ({
        observationDate: o.observationDate,
        value: o.value,
        unit: o.unit,
        dataType: o.dataType,
        sourceId: o.sourceId,
        sourceName: o.sourceName ?? null,
        publicationDate: o.publicationDate ?? null,
        revisionNo: o.revisionNo ?? 1,
        revisionReason: o.revisionReason ?? null,
      }))}
      revisions={detail.revisions as Array<{
        id: string;
        observationDate: string;
        revisionNo: number;
        value: number | null;
        unit: string;
        sourceName: string | null;
        publicationDate: string | null;
        revisionReason: string | null;
        createdAt: string;
      }>}
      linkedSectors={detail.linkedSectors}
      linkedSubIndustries={detail.linkedSubIndustries}
      incomingTransmissions={detail.incomingTransmissions as Array<Record<string, string | number | null>>}
      outgoingTransmissions={detail.outgoingTransmissions as Array<Record<string, string | number | null>>}
      affectedCompanies={detail.affectedCompanies}
      comparableSeries={comparableSeries}
      workspaceDrivers={workspace.drivers}
      workspaceSectors={workspace.sectors}
      workspaceSectorLinks={workspace.sectorLinks}
      importBatches={workspace.importBatches}
    />
  );
}
