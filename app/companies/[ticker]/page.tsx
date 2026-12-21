import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArchetypeBadge,
  ClassificationStatusBadge,
  ConfidenceBadge,
} from "@/components/ui/Badges";
import { getCompanyDetail } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const detail = await getCompanyDetail(ticker);
  if (!detail) notFound();

  const { company, profile, snapshot, classification, industryProfile, peers } = detail;

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B]">
        <Link href="/" className="hover:text-[#172B4D]">Home</Link>
        <span>/</span>
        <Link href="/companies" className="hover:text-[#172B4D]">Companies</Link>
        {snapshot?.sectorCode && (
          <>
            <span>/</span>
            <Link href={`/sectors/${snapshot.sectorCode}`} className="hover:text-[#172B4D]">
              {snapshot.sectorCode} {snapshot.sectorName}
            </Link>
          </>
        )}
        {snapshot?.subIndustryCode && (
          <>
            <span>/</span>
            <Link href={`/industries/${snapshot.subIndustryCode}`} className="hover:text-[#172B4D]">
              {snapshot.subIndustryCode} {snapshot.subIndustryName}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="font-semibold text-[#172B4D]">{company.primaryTicker}</span>
      </nav>

      {/* Company Header Card */}
      <section className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#172B4D] px-2 py-0.5 font-mono text-[13px] font-bold text-white">
                IDX:{company.primaryTicker}
              </span>
              <h1 className="text-[20px] font-semibold text-[#172B4D]">{company.officialName}</h1>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ClassificationStatusBadge status={classification?.classificationStatus ?? "pending"} />
              <ConfidenceBadge confidence={classification?.confidenceLevel ?? "pending"} />
              <ArchetypeBadge archetype={snapshot?.accountingArchetype ?? "non_financial"} />
              {classification?.specialCaseFlag === 1 && (
                <span className="rounded border border-[#C65353]/30 bg-[#C65353]/10 px-2 py-0.5 text-[11px] font-medium text-[#A83838]">
                  Special Case / Diversified Conglomerate
                </span>
              )}
            </div>
          </div>

          <div className="text-right text-[12px]">
            <div className="text-[#64748B]">Data Completeness</div>
            <div className="text-[20px] font-semibold text-[#172B4D] tabular-nums">
              {snapshot?.dataCompletenessPct ?? 0}%
            </div>
            <div className="text-[11px] text-[#64748B]">
              Financials: {snapshot?.hasFinancials ? "Available" : "Not captured in build"}
            </div>
          </div>
        </div>

        {/* Provisional Attribution Banner */}
        <div className="mt-4 rounded border border-[#D69B32]/40 bg-[#FFFBF0] px-3.5 py-2.5 text-[12px] text-[#7A540E]">
          <strong className="font-semibold">Classification Governance Notice:</strong>{" "}
          {classification?.officialGicsNote ??
            "No official issuer-level MSCI/S&P GICS confirmation captured."}{" "}
          {classification?.analystNotes}
        </div>
      </section>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Business Model & Classification Rationale */}
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Business Overview &amp; Classification Evidence
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Principal Business Activity
                </dt>
                <dd className="mt-1 text-[#17202D]">{profile?.principalBusinessActivity ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Main Products / Services
                </dt>
                <dd className="mt-1 text-[#17202D]">{profile?.mainProductsServices ?? "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Business Model Summary
                </dt>
                <dd className="mt-1 leading-relaxed text-[#17202D]">
                  {profile?.businessModelSummary ?? "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Primary GICS Classification Rationale
                </dt>
                <dd className="mt-1 leading-relaxed text-[#17202D]">
                  {classification?.rationale ?? "—"}
                </dd>
              </div>
            </dl>
          </section>

          {/* Financial Statements & Segment Evidence Status */}
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Financial Statements, Segments &amp; Valuation
              </h2>
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#64748B]">
                Zero-Fabrication Guard Active
              </span>
            </div>
            <p className="mt-2 text-[12px] text-[#64748B]">
              {classification?.financialEvidenceStatus ??
                "Consolidated financial statements and audited segment disclosures have not yet been ingested for this issuer."}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Consolidated Revenue", val: "—" },
                { label: "EBITDA / Margin", val: "—" },
                { label: "Net Income (Parent)", val: "—" },
                { label: "Market Cap (IDR bn)", val: "—" },
              ].map((m) => (
                <div key={m.label} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">{m.label}</div>
                  <div className="mt-1 text-[16px] font-semibold text-[#94A3B8] tabular-nums">{m.val}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Linked Industry Driver & KPI Framework */}
          {industryProfile && (
            <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#172B4D]">
                  Sub-Industry Driver &amp; KPI Framework ({snapshot?.subIndustryName})
                </h2>
                <Link
                  href={`/industries/${snapshot?.subIndustryCode}`}
                  className="text-[12px] font-medium text-[#3973B9] hover:underline"
                >
                  Open Industry Intelligence →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 text-[12px] md:grid-cols-2">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#294765]">Key Industry Drivers</div>
                  <p className="mt-1 leading-relaxed text-[#17202D]">{industryProfile.keyIndustryDrivers}</p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#294765]">Relevant Operating KPIs</div>
                  <p className="mt-1 leading-relaxed text-[#17202D]">{industryProfile.relevantOperatingKpis}</p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 md:col-span-2">
                  <div className="text-[11px] font-semibold uppercase text-[#294765]">Typical Valuation &amp; Financial Metrics</div>
                  <p className="mt-1 leading-relaxed text-[#17202D]">{industryProfile.typicalFinancialMetrics}</p>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Sidebar: Listing Metadata, Provenance & Peers */}
        <aside className="space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">Listing &amp; Source Metadata</h2>
            <dl className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Listing Status</dt>
                <dd className="text-right font-medium text-[#17202D]">{company.listingStatusNote ?? company.listingStatus}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Listing Board</dt>
                <dd className="text-[#64748B]">{company.listingBoard ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Parent Group</dt>
                <dd className="text-[#64748B]">{company.parentGroup ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Review Status</dt>
                <dd className="text-right font-medium text-[#294765]">{classification?.reviewStatus ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Date Accessed</dt>
                <dd className="tabular-nums text-[#17202D]">{classification?.dateAccessed ?? "—"}</dd>
              </div>
              {classification?.sourceUrl && (
                <div className="border-t border-[#F1F5F9] pt-2">
                  <dt className="text-[11px] text-[#64748B]">Primary Source Reference</dt>
                  <dd className="mt-0.5 break-all">
                    <a
                      href={classification.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-[#3973B9] hover:underline"
                    >
                      {classification.sourceUrl}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Sub-Industry Peers ({peers.length})
            </h2>
            {peers.length === 0 ? (
              <p className="mt-2 text-[12px] text-[#64748B]">
                {snapshot?.subIndustryCode
                  ? "No other issuers currently mapped to this Sub-Industry in Build v0.1."
                  : "Peers unavailable until a primary GICS Sub-Industry is assigned."}
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-[#F1F5F9]">
                {peers.map((p) => (
                  <Link
                    key={p.primaryTicker}
                    href={`/companies/${p.primaryTicker}`}
                    className="flex items-center justify-between py-2 text-[12px] hover:text-[#3973B9]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#172B4D]">{p.primaryTicker}</span>
                      <span className="ml-2 truncate text-[#64748B]">{p.officialName}</span>
                    </div>
                    <ConfidenceBadge confidence={p.confidenceLevel} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
