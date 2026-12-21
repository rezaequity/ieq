import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { DriverTrendChart } from "@/components/charts/DriverTrendChart";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { getDriverDetail } from "@/services/driver-service";

export const dynamic = "force-dynamic";

export default async function DriverDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const detail = await getDriverDetail(code);
  if (!detail) notFound();

  const {
    driver,
    observations,
    linkedSectors,
    linkedSubIndustries,
    outgoingTransmissions,
    incomingTransmissions,
  } = detail;

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Drivers", href: "/drivers" },
          { label: driver.driverName },
        ]}
      />

      <section className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#172B4D] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                LAYER {driver.layer}
              </span>
              <span className="text-[12px] font-medium text-[#3973B9]">{driver.category}</span>
            </div>
            <h1 className="mt-1.5 text-[20px] font-semibold text-[#172B4D]">{driver.driverName}</h1>
            <p className="mt-1 max-w-3xl text-[13px] text-[#64748B]">{driver.description}</p>
          </div>
          <div className="text-right text-[12px]">
            <div className="text-[#64748B]">Unit &amp; Frequency</div>
            <div className="font-semibold text-[#172B4D]">
              {driver.unit} · {driver.frequency}
            </div>
            <div className="text-[11px] text-[#64748B]">Source ID: {driver.sourceId ?? "—"}</div>
          </div>
        </div>
      </section>

      <DriverTrendChart
        driverName={driver.driverName}
        unit={driver.unit}
        frequency={driver.frequency}
        observations={observations}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Transmission Pathways ({incomingTransmissions.length + outgoingTransmissions.length})
          </h2>
          <div className="mt-3 space-y-2.5 text-[12px]">
            {incomingTransmissions.map((row) => {
              const t = row as Record<string, string | number | null>;
              return (
                <div key={String(t.id)} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#172B4D]">
                    <Link href={`/drivers/${String(t.sourceDriverCode)}`} className="text-[#3973B9] hover:underline">
                      {String(t.sourceDriverName)}
                    </Link>
                    <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" />
                    <span>{driver.driverName}</span>
                    <span className="ml-auto text-[11px] text-[#64748B] tabular-nums">
                      {String(t.direction ?? "—")} · {t.typicalLagQuarters != null ? `${t.typicalLagQuarters}Q lag` : "lag —"}
                    </span>
                  </div>
                  {t.mechanismDescription && <p className="mt-1 text-[#64748B]">{String(t.mechanismDescription)}</p>}
                </div>
              );
            })}
            {outgoingTransmissions.map((row) => {
              const t = row as Record<string, string | number | null>;
              return (
                <div key={String(t.id)} className="rounded border border-[#E2E8F0] bg-white p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#172B4D]">
                    <span>{driver.driverName}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#3973B9]" />
                    {t.targetDriverCode ? (
                      <Link href={`/drivers/${String(t.targetDriverCode)}`} className="text-[#3973B9] hover:underline">
                        {String(t.targetDriverName ?? t.targetDriverCode)}
                      </Link>
                    ) : (
                      <span className="text-[#23856D]">
                        {String(t.targetMetricName ?? t.targetMetricCode ?? "—")}
                      </span>
                    )}
                    <span className="ml-auto text-[11px] text-[#64748B] tabular-nums">
                      {String(t.direction ?? "—")} · {t.typicalLagQuarters != null ? `${t.typicalLagQuarters}Q lag` : "lag —"}
                    </span>
                  </div>
                  {t.mechanismDescription && <p className="mt-1 text-[#64748B]">{String(t.mechanismDescription)}</p>}
                </div>
              );
            })}
            {incomingTransmissions.length + outgoingTransmissions.length === 0 && (
              <p className="text-[#64748B]">No transmission links recorded yet for this driver.</p>
            )}
          </div>
        </section>

        <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Linked GICS Sectors ({linkedSectors.length})
            </h2>
            <div className="mt-2 space-y-2 text-[12px]">
              {linkedSectors.map((row) => {
                const s = row as Record<string, string | null>;
                return (
                  <Link
                    key={String(s.sectorCode)}
                    href={`/sectors/${String(s.sectorCode)}`}
                    className="block rounded border border-[#E2E8F0] p-2.5 hover:border-[#3973B9]"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#172B4D]">
                      <span>
                        {s.sectorCode} · {s.sectorName}
                      </span>
                      <span className="text-[11px] capitalize text-[#3973B9]">{s.impactDirection}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{s.analyticalNote}</p>
                  </Link>
                );
              })}
              {linkedSectors.length === 0 && (
                <p className="text-[#64748B]">Linked at Sub-Industry / operating level.</p>
              )}
            </div>
          </div>

          <div>
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Linked Sub-Industries ({linkedSubIndustries.length})
            </h2>
            <div className="mt-2 space-y-2 text-[12px]">
              {linkedSubIndustries.map((row) => {
                const sub = row as Record<string, string | null>;
                return (
                  <Link
                    key={String(sub.subIndustryCode)}
                    href={`/industries/${String(sub.subIndustryCode)}`}
                    className="block rounded border border-[#E2E8F0] p-2.5 hover:border-[#3973B9]"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#172B4D]">
                      <span>
                        {sub.subIndustryCode} · {sub.subIndustryName}
                      </span>
                      <span className="text-[11px] text-[#294765]">{sub.kpiLinkMetricCode ?? "—"}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{sub.analyticalNote}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
