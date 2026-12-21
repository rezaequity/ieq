import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Scale } from "lucide-react";
import { SectorDistributionChart } from "@/components/charts/SectorDistributionChart";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  ArchetypeBadge,
  ClassificationStatusBadge,
  ConfidenceBadge,
  PriorityBadge,
} from "@/components/ui/Badges";
import { getSectorIntelligence } from "@/services/driver-service";

export const dynamic = "force-dynamic";

export default async function SectorDetailPage({
  params,
}: {
  params: Promise<{ sectorCode: string }>;
}) {
  const { sectorCode } = await params;
  const detail = await getSectorIntelligence(sectorCode);
  if (!detail) notFound();

  const {
    sector,
    industryGroups,
    industries,
    subIndustries,
    issuers,
    profiles,
    drivers,
    transmissions,
    catalysts,
    risks,
    issuerDistribution,
  } = detail;

  const topSectorTickers = issuers.slice(0, 4).map((i) => i.primaryTicker).join(",");

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Sectors", href: "/sectors" },
          { label: `${sector.code} · ${sector.name}` },
        ]}
      />

      {/* Sector Overview Card */}
      <section className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-4xl">
            <span className="font-mono text-[12px] font-semibold text-[#3973B9]">
              GICS SECTOR {sector.code}
            </span>
            <h1 className="mt-0.5 text-[22px] font-semibold text-[#172B4D]">{sector.name}</h1>
            {sector.definition && (
              <p className="mt-2 text-[13px] leading-relaxed text-[#17202D]">{sector.definition}</p>
            )}
            {sector.idxMarketNotes && (
              <div className="mt-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#294765]">
                <strong className="font-semibold text-[#172B4D]">Struktur Pasar IDX:</strong>{" "}
                {sector.idxMarketNotes}
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-2.5 shrink-0">
            <div className="grid grid-cols-2 gap-3 text-right">
              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">Emiten IDX</div>
                <div className="text-[20px] font-semibold text-[#172B4D] tabular-nums">{issuers.length}</div>
              </div>
              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">Profil Industri</div>
                <div className="text-[20px] font-semibold text-[#172B4D] tabular-nums">{profiles.length}</div>
              </div>
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              {industryGroups.length} Industry Groups · {industries.length} Industries · {subIndustries.length} Sub-Industries
            </div>
            {issuers.length >= 2 && (
              <Link
                href={`/compare?tickers=${encodeURIComponent(topSectorTickers)}`}
                className="inline-flex items-center gap-1.5 rounded bg-[#3973B9] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#294765]"
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Bandingkan Top Emiten Sektor Ini</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Distribution Chart + Sector Drivers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectorDistributionChart sectorName={sector.name} data={issuerDistribution} />

        <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Sector-Specific Macro &amp; Structural Drivers ({drivers.length})
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Curated drivers applicable specifically to {sector.name}.
              </p>
            </div>
            <Link href={`/drivers?sector=${sector.code}`} className="text-[12px] font-medium text-[#3973B9] hover:underline">
              Driver Repository →
            </Link>
          </div>

          <div className="mt-3 space-y-2 text-[12px]">
            {drivers.map((row) => {
              const d = row as Record<string, string | number | null>;
              const dir = String(d.impactDirection ?? "mixed");
              return (
                <Link
                  key={String(d.driverCode)}
                  href={`/drivers/${String(d.driverCode)}`}
                  className="block rounded border border-[#E2E8F0] p-2.5 hover:border-[#3973B9] hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[#172B4D]">
                      <span className="mr-1.5 rounded bg-[#F5F7FA] px-1.5 py-0.5 font-mono text-[10px] text-[#294765]">
                        L{String(d.layer)}
                      </span>
                      {String(d.driverName)}
                    </div>
                    <span className="text-[11px] capitalize text-[#3973B9] shrink-0">
                      {dir} · {String(d.unit)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">{String(d.analyticalNote ?? "")}</p>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {/* Transmission Mechanisms + Risks & Catalysts */}
      {(transmissions.length > 0 || catalysts.length > 0 || risks.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4 lg:col-span-2">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Driver Transmission Pathways ({transmissions.length})
            </h2>
            <p className="text-[11px] text-[#64748B]">
              How macro and industry shifts transmit into company P&amp;L, cash flows, and multiples.
            </p>
            <div className="mt-3 space-y-2 text-[12px]">
              {transmissions.length === 0 ? (
                <p className="text-[#64748B]">No sector-level transmission paths mapped yet.</p>
              ) : (
                transmissions.map((row) => {
                  const t = row as Record<string, string | number | null>;
                  return (
                    <div key={String(t.id)} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#172B4D]">
                        <Link
                          href={`/drivers/${String(t.sourceDriverCode)}`}
                          className="text-[#3973B9] hover:underline"
                        >
                          {String(t.sourceDriverName)}
                        </Link>
                        <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" />
                        <span>
                          {t.targetDriverName
                            ? String(t.targetDriverName)
                            : `Outcome: ${String(t.targetMetricName ?? t.targetMetricCode)}`}
                        </span>
                        <span className="ml-auto text-[11px] font-normal text-[#64748B] tabular-nums">
                          {String(t.direction)} · {String(t.typicalLagQuarters)}Q lag
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">{String(t.mechanismDescription)}</p>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <aside className="space-y-4">
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Key Sector Catalysts ({catalysts.length})
              </h2>
              <div className="mt-2.5 space-y-2 text-[12px]">
                {catalysts.length === 0 ? (
                  <p className="text-[#64748B]">No structural catalysts logged for this sector yet.</p>
                ) : (
                  catalysts.map((c) => (
                    <div key={c.id} className="rounded border border-[#23856D]/25 bg-[#23856D]/5 p-2.5">
                      <div className="font-semibold text-[#172B4D]">{c.title}</div>
                      <p className="mt-1 text-[11px] text-[#64748B]">{c.description}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Key Sector Risks ({risks.length})
              </h2>
              <div className="mt-2.5 space-y-2 text-[12px]">
                {risks.length === 0 ? (
                  <p className="text-[#64748B]">No structural risks logged for this sector yet.</p>
                ) : (
                  risks.map((r) => (
                    <div key={r.id} className="rounded border border-[#E2E8F0] bg-[#FFFDF9] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#172B4D]">{r.title}</span>
                        <PriorityBadge priority={r.severity} />
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">{r.description}</p>
                      {r.mitigantNote && (
                        <p className="mt-1 text-[11px] text-[#294765]">
                          <strong>Research Focus:</strong> {r.mitigantNote}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Represented Sub-Industry Profiles */}
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[#172B4D]">
          Represented Indonesian Sub-Industry Profiles ({profiles.length})
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {profiles.map((p) => {
            const prof = p as Record<string, string | null>;
            const subCode = prof.sub_industry_code ?? "";
            return (
              <Link
                key={subCode}
                href={`/industries/${subCode}`}
                className="rounded-md border border-[#E2E8F0] bg-white p-4 hover:border-[#3973B9]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#3973B9]">{subCode}</span>
                  <span className="text-[11px] font-medium text-[#3973B9]">Open Profile →</span>
                </div>
                <h3 className="mt-1 text-[14px] font-semibold text-[#172B4D]">
                  {prof.subIndustryName}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-[12px] text-[#64748B]">
                  {prof.indonesian_principal_activities}
                </p>
                <div className="mt-2.5 border-t border-[#F1F5F9] pt-2 text-[11px] text-[#294765]">
                  <strong>Typical Metrics:</strong> {prof.typical_financial_metrics}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Constituent Issuers Table */}
      <section className="rounded-md border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Mapped Issuers in {sector.name} ({issuers.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="px-4 py-2">Ticker</th>
                <th className="px-4 py-2">Company Name</th>
                <th className="px-4 py-2">Sub-Industry</th>
                <th className="px-4 py-2">Archetype</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {issuers.map((c) => (
                <tr key={c.companyId} className="hover:bg-[#F5F7FA]">
                  <td className="px-4 py-2 font-semibold text-[#172B4D]">
                    <Link href={`/companies/${c.primaryTicker}`} className="hover:text-[#3973B9] hover:underline">
                      {c.primaryTicker}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-[#17202D]">{c.officialName}</td>
                  <td className="px-4 py-2">
                    {c.subIndustryCode ? (
                      <Link href={`/industries/${c.subIndustryCode}`} className="text-[#294765] hover:underline">
                        {c.subIndustryName} ({c.subIndustryCode})
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <ArchetypeBadge archetype={c.accountingArchetype} />
                  </td>
                  <td className="px-4 py-2">
                    <ClassificationStatusBadge status={c.classificationStatus} />
                  </td>
                  <td className="px-4 py-2">
                    <ConfidenceBadge confidence={c.confidenceLevel} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
