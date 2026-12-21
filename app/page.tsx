import Link from "next/link";
import {
  getGicsExplorerTree,
  getMarketOverview,
  listCompanies,
  listSectorsWithStats,
} from "@/services/universe-service";
import { GicsExplorer } from "@/features/universe/GicsExplorer";
import { IssuerDirectoryClient } from "@/features/universe/IssuerDirectoryClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [overview, sectors, tree, directory] = await Promise.all([
    getMarketOverview(),
    listSectorsWithStats(),
    getGicsExplorerTree(),
    listCompanies({
      sort: "ticker",
      order: "asc",
      page: 1,
      limit: 25,
    }),
  ]);

  const m = overview.metrics;
  const control = overview.control;

  const kpis = [
    {
      label: "Identified Issuers (Build)",
      value: String(m.identifiedIssuers),
      sub: `IDX ref: ${control?.idxDirectoryRowCount ?? 944} directory / ${control?.idxStockSummaryRowCount ?? 945} summary`,
    },
    {
      label: "Provisional Classified",
      value: String(m.provisionalIssuers),
      sub: `${m.verifiedIssuers} verified · ${m.officialGicsIssuers} official MSCI/S&P`,
    },
    {
      label: "Pending Classification",
      value: String(m.pendingIssuers),
      sub: "Diversified conglomerates held back",
    },
    {
      label: "GICS Taxonomy",
      value: `${m.totalSectors} / ${m.totalIndustries} / ${m.totalSubIndustries}`,
      sub: `Represented: ${m.representedSectors}S · ${m.representedIndustries}I · ${m.representedSubIndustries}SI`,
    },
    {
      label: "Industry Profiles",
      value: String(m.industryProfilesCount),
      sub: "100% of represented Sub-Industries",
    },
    {
      label: "Financial Statements",
      value: `${m.issuersWithFinancials} / ${m.identifiedIssuers}`,
      sub: `Avg metadata coverage ${m.avgCompletenessPct}% · ${m.openCriticalQa} critical QA`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
            Module 01 · Indonesian Capital Market Research Universe
          </div>
          <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight text-[#172B4D]">
            Indonesia Equity Intelligence
          </h1>
          <p className="mt-1 max-w-3xl text-[13px] text-[#64748B]">
            Structured GICS hierarchy, IDX issuer discovery, industry economics, and traceable
            classification governance. Every analytical node connects downward to company drivers,
            normalized financials, and explainable valuation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/companies?status=pending"
            className="rounded border border-[#D69B32]/40 bg-[#D69B32]/10 px-3 py-1.5 text-[12px] font-medium text-[#8F6412] hover:bg-[#D69B32]/15"
          >
            Review 11 Pending Conglomerates
          </Link>
          <Link
            href="/industries?representedOnly=true"
            className="rounded bg-[#172B4D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
          >
            Explore 35 Industry Profiles
          </Link>
        </div>
      </div>

      {/* Market Overview KPI Strip */}
      <section aria-label="Market overview metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-3"
          >
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
              {kpi.label}
            </div>
            <div className="mt-1 text-[20px] font-semibold tracking-tight text-[#172B4D] tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] leading-snug">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {/* 11-Sector Interactive Discovery Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#172B4D]">
              GICS Sector Discovery ({sectors.length} Official Sectors)
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Click any sector to inspect Indonesian market structure, represented sub-industries, and mapped issuers.
            </p>
          </div>
          <Link href="/sectors" className="text-[12px] font-medium text-[#3973B9] hover:underline">
            View Sector Comparison Table →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sectors.map((sec) => (
            <Link
              key={sec.code}
              href={`/sectors/${sec.code}`}
              className="group rounded-md border border-[#E2E8F0] bg-white p-3.5 transition-colors hover:border-[#3973B9]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-[#3973B9]">
                    GICS {sec.code}
                  </span>
                  <h3 className="mt-0.5 text-[14px] font-semibold text-[#172B4D] group-hover:text-[#3973B9]">
                    {sec.name}
                  </h3>
                </div>
                <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[12px] font-semibold text-[#172B4D] tabular-nums">
                  {sec.issuerCount}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#F1F5F9] pt-2.5 text-[11px]">
                <div>
                  <div className="text-[#64748B]">Industries</div>
                  <div className="font-semibold text-[#17202D] tabular-nums">
                    {sec.representedIndustries}/{sec.totalIndustries}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Sub-Ind.</div>
                  <div className="font-semibold text-[#17202D] tabular-nums">
                    {sec.representedSubIndustries}/{sec.totalSubIndustries}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[#64748B]">Financials</div>
                  <div className="font-semibold text-[#64748B] tabular-nums">
                    {sec.withFinancialsCount > 0 ? sec.withFinancialsCount : "—"}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* GICS Explorer + Research Discovery Sidebar */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <GicsExplorer tree={tree} />
        </div>

        <aside className="space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">Research Discovery</h2>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Jump directly to curated analytical cohorts &amp; governance queues.
            </p>
            <div className="mt-3 space-y-2 text-[12px]">
              <Link
                href="/companies?status=pending"
                className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 hover:border-[#3973B9] hover:bg-[#F5F7FA]"
              >
                <span className="font-medium text-[#17202D]">Pending Conglomerates (Special Cases)</span>
                <span className="tabular-nums font-semibold text-[#8F6412]">{m.pendingIssuers}</span>
              </Link>
              <Link
                href="/companies?confidence=low"
                className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 hover:border-[#3973B9] hover:bg-[#F5F7FA]"
              >
                <span className="font-medium text-[#17202D]">Low Confidence — Segment Check Needed</span>
                <span className="tabular-nums font-semibold text-[#8F6412]">{m.lowConfidenceIssuers}</span>
              </Link>
              <Link
                href="/industries/10102050"
                className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 hover:border-[#3973B9] hover:bg-[#F5F7FA]"
              >
                <span className="font-medium text-[#17202D]">Coal &amp; Consumable Fuels Peers</span>
                <span className="tabular-nums font-semibold text-[#172B4D]">12</span>
              </Link>
              <Link
                href="/industries/40101010"
                className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 hover:border-[#3973B9] hover:bg-[#F5F7FA]"
              >
                <span className="font-medium text-[#17202D]">Diversified Banks Peers (IDX)</span>
                <span className="tabular-nums font-semibold text-[#172B4D]">5</span>
              </Link>
              <Link
                href="/industries/15104020"
                className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 hover:border-[#3973B9] hover:bg-[#F5F7FA]"
              >
                <span className="font-medium text-[#17202D]">Diversified Metals &amp; Mining Peers</span>
                <span className="tabular-nums font-semibold text-[#172B4D]">5</span>
              </Link>
            </div>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">Data Coverage &amp; Governance</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">
              {control?.notes ??
                "Initial research subset of 85 IDX issuers. Full legal-issuer reconciliation against IDX Daftar Saham (944) and Stock Summary (945) remains open."}
            </p>
            <div className="mt-3 space-y-1.5 border-t border-[#F1F5F9] pt-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Taxonomy Version</span>
                <span className="font-medium text-[#17202D]">GICS Apr-2026 / Oct-2026</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">2028 GICS Revisions</span>
                <span className="font-medium text-[#64748B]">Proposed (Not Pre-Applied)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Open QA Exceptions</span>
                <Link href="/admin" className="font-semibold text-[#C65353] hover:underline tabular-nums">
                  {m.totalQaExceptions} logged ({m.openCriticalQa} Critical)
                </Link>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Live Server-Paginated Issuer Directory */}
      <IssuerDirectoryClient
        initialRows={directory.data}
        initialMeta={directory.meta}
        sectors={sectors.map((s) => ({ code: s.code, name: s.name }))}
      />
    </div>
  );
}
