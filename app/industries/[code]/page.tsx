import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ArchetypeBadge } from "@/components/ui/Badges";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PeerDiscoveryPanel } from "@/features/industry/PeerDiscoveryPanel";
import { getIndustryIntelligence } from "@/services/driver-service";

export const dynamic = "force-dynamic";

export default async function IndustryDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const detail = await getIndustryIntelligence(code);
  if (!detail) notFound();

  const {
    level,
    node,
    sector,
    industryGroup,
    industry,
    profile,
    issuers,
    drivers,
    transmissions,
    peerGroups,
  } = detail;

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Industries", href: "/industries" },
          ...(sector ? [{ label: `${sector.code} · ${sector.name}`, href: `/sectors/${sector.code}` }] : []),
          { label: `${node.code} · ${node.name}` },
        ]}
      />

      {/* Header */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] font-semibold text-[#2563EB]">
                GICS {level === "sub_industry" ? "SUB-INDUSTRY" : "INDUSTRY"} {node.code}
              </span>
              {"accountingArchetype" in node && (
                <ArchetypeBadge archetype={node.accountingArchetype} />
              )}
              {peerGroups.length > 0 && (
                <span className="rounded border border-[#059669]/30 bg-[#059669]/10 px-2 py-0.5 text-[11px] font-medium text-[#059669]">
                  System Cohort: {peerGroups[0].name}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-[22px] font-semibold text-[#0B1221]">{node.name}</h1>
            <p className="mt-1 text-[12px] text-[#64748B]">
              {sector?.name} → {industryGroup?.name}
              {industry && level === "sub_industry" ? ` → ${industry.name}` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 text-right">
            <div>
              <div className="text-[11px] uppercase text-[#64748B]">Emiten IDX Terpetakan</div>
              <div className="text-[24px] font-semibold text-[#0B1221] tabular-nums">
                {issuers.length}
              </div>
            </div>
            {sector && (
              <Link
                data-testid="industry-to-sector-issuers-link"
                href={`/sectors/${encodeURIComponent(sector.code)}?tab=emiten&${
                  level === "sub_industry"
                    ? `subIndustry=${encodeURIComponent(node.code)}`
                    : `industry=${encodeURIComponent(node.code)}`
                }`}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1221] px-3 py-1.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#1E293B]"
              >
                <span>Lihat Daftar Emiten Terfilter</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Industry Profile Cards */}
      {profile ? (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#1E293B]">
              Indonesian Principal Activities
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#0B1221]">
              {profile.indonesianPrincipalActivities}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#1E293B]">
              Key Industry Drivers
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#0B1221]">
              {profile.keyIndustryDrivers}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#1E293B]">
              Relevant Operating KPIs
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#0B1221]">
              {profile.relevantOperatingKpis}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#1E293B]">
              Typical Financial &amp; Valuation Metrics
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#0B1221]">
              {profile.typicalFinancialMetrics}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 md:col-span-2">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#1E293B]">
              Peer Selection Notes &amp; Coverage Limitation
            </h2>
            <p className="mt-1.5 text-[12px] text-[#0B1221]">{profile.peerDifferentiationNotes}</p>
            <p className="mt-1.5 text-[12px] text-[#8F6412]">{profile.coverageLimitation}</p>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 text-[12px] text-[#64748B]">
          No dedicated Indonesian industry profile has been authored for GICS {node.code} in Research Build v0.1.
        </section>
      )}

      {/* Linked Structured Drivers & Transmission Chains */}
      {(drivers.length > 0 || transmissions.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#0B1221]">
                Structured Industry &amp; Operating Drivers ({drivers.length})
              </h2>
              <Link href="/drivers" className="text-[11px] font-medium text-[#2563EB] hover:underline">
                All 35 Drivers →
              </Link>
            </div>
            <div className="mt-3 space-y-2 text-[12px]">
              {drivers.map((row) => {
                const d = row as Record<string, string | number | null>;
                return (
                  <Link
                    key={String(d.driverCode)}
                    href={`/drivers/${String(d.driverCode)}`}
                    className="block rounded border border-[#E6ECF5] p-2.5 hover:border-[#2563EB] hover:bg-[#F8FAFD]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1221]">
                        <span className="mr-1.5 rounded bg-[#F6F8FC] px-1.5 py-0.5 font-mono text-[10px] text-[#1E293B]">
                          L{String(d.layer)}
                        </span>
                        {String(d.driverName)}
                      </span>
                      <span className="font-mono text-[10px] text-[#1E293B]">
                        {d.kpiLinkMetricCode ? `→ ${String(d.kpiLinkMetricCode)}` : String(d.unit)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{String(d.analyticalNote ?? "")}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#0B1221]">
              Economic Transmission Model ({transmissions.length})
            </h2>
            <div className="mt-3 space-y-2 text-[12px]">
              {transmissions.map((row) => {
                const t = row as Record<string, string | number | null>;
                return (
                  <div key={String(t.id)} className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0B1221]">
                      <Link
                        href={`/drivers/${String(t.sourceDriverCode)}`}
                        className="text-[#2563EB] hover:underline"
                      >
                        {String(t.sourceDriverName)}
                      </Link>
                      <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" />
                      <span>
                        {t.targetDriverName
                          ? String(t.targetDriverName)
                          : String(t.targetMetricName ?? t.targetMetricCode)}
                      </span>
                      <span className="ml-auto text-[11px] font-normal text-[#64748B] tabular-nums">
                        {String(t.direction)} · {String(t.typicalLagQuarters)}Q lag
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{String(t.mechanismDescription)}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Interactive Custom Peer Discovery */}
      <PeerDiscoveryPanel subIndustryName={node.name} peers={issuers} />
    </div>
  );
}
