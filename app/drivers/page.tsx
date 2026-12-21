import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listAllTransmissionEdges, listDrivers, listSystemPeerGroups } from "@/services/driver-service";
import { formatNullableNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

const LAYER_LABELS: Record<number, { title: string; subtitle: string }> = {
  1: { title: "Layer 1 · Macroeconomic & Global Benchmarks", subtitle: "Rates, FX, Inflation, GDP, Commodity Prices" },
  2: { title: "Layer 2 · Sector Dynamics & Regulation", subtitle: "DMO/RKAB, Downstreaming, Credit Cycle, Fiscal Capex" },
  3: { title: "Layer 3 · Industry Economics", subtitle: "Utilization, Cost Curves, Pricing Discipline, Presales" },
  4: { title: "Layer 4 · Company Operating Drivers", subtitle: "Realized ASP, Cash Cost, AISC, NIM, CASA, ARPU, SSSG" },
};

export default async function DriversPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const layerParam = typeof sp.layer === "string" ? Number(sp.layer) : undefined;
  const layer = layerParam && layerParam >= 1 && layerParam <= 4 ? layerParam : undefined;
  const sector = typeof sp.sector === "string" && /^\d{2}$/.test(sp.sector) ? sp.sector : undefined;

  const [drivers, transmissions, peerGroups] = await Promise.all([
    listDrivers({ layer, sector }),
    listAllTransmissionEdges(),
    listSystemPeerGroups(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
            Five-Layer Driver Intelligence Engine
          </div>
          <h1 className="mt-0.5 text-[20px] font-semibold text-[#172B4D]">
            Macro, Sector, Industry &amp; Operating Driver Repository
          </h1>
          <p className="mt-1 max-w-3xl text-[12px] text-[#64748B]">
            Structured analytical transmission from macroeconomic benchmarks to IDX sector dynamics,
            industry economics, company operating KPIs, and financial/valuation outcomes.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <Link
            href="/drivers"
            className={`rounded border px-2.5 py-1 font-medium ${
              !layer
                ? "border-[#172B4D] bg-[#172B4D] text-white"
                : "border-[#CBD5E1] bg-white text-[#172B4D] hover:bg-[#F5F7FA]"
            }`}
          >
            All Layers ({drivers.length})
          </Link>
          {[1, 2, 3, 4].map((l) => (
            <Link
              key={l}
              href={`/drivers?layer=${l}`}
              className={`rounded border px-2.5 py-1 font-medium ${
                layer === l
                  ? "border-[#172B4D] bg-[#172B4D] text-white"
                  : "border-[#CBD5E1] bg-white text-[#172B4D] hover:bg-[#F5F7FA]"
              }`}
            >
              Layer {l}
            </Link>
          ))}
        </div>
      </div>

      {/* Driver Catalog Table */}
      <section className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              <th className="px-3 py-2.5">Layer</th>
              <th className="px-3 py-2.5">Driver</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Unit / Freq</th>
              <th className="px-3 py-2.5">Linked Sectors</th>
              <th className="px-3 py-2.5 text-right">Latest Observation</th>
              <th className="px-3 py-2.5 text-right">Series Points</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {drivers.map((d) => (
              <tr key={d.driverCode} className="hover:bg-[#F5F7FA]">
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#294765]">
                    L{d.layer}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <Link
                    href={`/drivers/${d.driverCode}`}
                    className="font-semibold text-[#172B4D] hover:text-[#3973B9] hover:underline"
                  >
                    {d.driverName}
                  </Link>
                  <div className="max-w-xl truncate text-[11px] text-[#64748B]">{d.description}</div>
                </td>
                <td className="px-3 py-2 text-[#294765] whitespace-nowrap">{d.category}</td>
                <td className="px-3 py-2 text-[#64748B] whitespace-nowrap">
                  {d.unit} · {d.frequency}
                </td>
                <td className="px-3 py-2">
                  {d.linkedSectors ? (
                    <div className="flex flex-wrap gap-1">
                      {d.linkedSectors.split(",").map((sc) => (
                        <Link
                          key={sc}
                          href={`/sectors/${sc}`}
                          className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#3973B9] hover:border-[#3973B9]"
                        >
                          {sc}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#94A3B8]">Industry/Op</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-[#64748B] whitespace-nowrap">
                  {d.latestValue !== null
                    ? `${formatNullableNumber(d.latestValue, { decimals: 2 })} (${d.latestDate})`
                    : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-[#64748B]">
                  {d.observationCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Transmission Graph Register */}
      <section className="rounded-md border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-4 py-3">
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Structured Analytical Transmission Relationships ({transmissions.length})
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Documented directional impact, typical lag quarters, and economic mechanism connecting drivers to financial performance.
          </p>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {transmissions.map((row) => {
            const t = row as Record<string, string | number | null>;
            const dir = String(t.direction ?? "mixed");
            const dirColor =
              dir === "positive"
                ? "text-[#23856D] bg-[#23856D]/10 border-[#23856D]/30"
                : dir === "negative"
                ? "text-[#C65353] bg-[#C65353]/10 border-[#C65353]/30"
                : "text-[#8F6412] bg-[#D69B32]/10 border-[#D69B32]/30";
            return (
              <div key={String(t.id)} className="px-4 py-3 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#172B4D]">
                    <Link
                      href={`/drivers/${String(t.sourceDriverCode)}`}
                      className="rounded bg-[#F5F7FA] px-2 py-0.5 font-semibold text-[#172B4D] hover:text-[#3973B9]"
                    >
                      L{String(t.sourceLayer)} · {String(t.sourceDriverName)}
                    </Link>
                    <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" />
                    {t.targetDriverCode ? (
                      <Link
                        href={`/drivers/${String(t.targetDriverCode)}`}
                        className="rounded bg-[#F5F7FA] px-2 py-0.5 font-semibold text-[#294765] hover:text-[#3973B9]"
                      >
                        {String(t.targetDriverName)}
                      </Link>
                    ) : (
                      <span className="rounded border border-[#3973B9]/30 bg-[#3973B9]/10 px-2 py-0.5 font-semibold text-[#172B4D]">
                        Financial Outcome: {String(t.targetMetricName ?? t.targetMetricCode)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className={`rounded border px-1.5 py-0.5 font-semibold capitalize ${dirColor}`}>
                      {dir}
                    </span>
                    <span className="tabular-nums text-[#64748B]">
                      Lag: {String(t.typicalLagQuarters)}Q
                    </span>
                    {t.sectorCode && (
                      <Link
                        href={`/sectors/${String(t.sectorCode)}`}
                        className="font-mono text-[#3973B9] hover:underline"
                      >
                        Sector {String(t.sectorCode)}
                      </Link>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[#64748B]">{String(t.mechanismDescription)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Curated IDX System Peer Cohorts */}
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[#172B4D]">
          System Peer Cohorts for Industry Benchmarking ({peerGroups.length})
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {peerGroups.map((pg) => (
            <div key={pg.id} className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[#172B4D]">{pg.name}</h3>
                <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-semibold text-[#294765] tabular-nums">
                  {pg.memberCount} peers
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[#64748B]">{pg.description}</p>
              <div className="mt-2.5 flex flex-wrap gap-1">
                {pg.tickers.map((t) => (
                  <Link
                    key={t}
                    href={`/companies/${t}`}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#172B4D] hover:border-[#3973B9] hover:text-[#3973B9]"
                  >
                    {t}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Layer Legend */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {[1, 2, 3, 4].map((l) => (
          <div key={l} className="rounded-md border border-[#E2E8F0] bg-white p-3 text-[11px]">
            <div className="font-semibold text-[#172B4D]">{LAYER_LABELS[l].title}</div>
            <div className="mt-0.5 text-[#64748B]">{LAYER_LABELS[l].subtitle}</div>
          </div>
        ))}
      </section>
    </div>
  );
}
