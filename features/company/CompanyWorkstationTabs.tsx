"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Database, Lock } from "lucide-react";
import {
  ArchetypeBadge,
  ClassificationStatusBadge,
  ConfidenceBadge,
  PriorityBadge,
} from "@/components/ui/Badges";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import type { ArchetypeMetricPolicy } from "@/lib/archetypes";
import {
  formatNullableMultiple,
  formatNullableNumber,
  formatNullablePercent,
} from "@/lib/utils";
import type {
  FinancialMetricCell,
  FinancialPeriodSummary,
  FinancialRatioCell,
} from "@/services/company-intelligence-service";
import { ValuationWorkbench } from "@/features/company/ValuationWorkbench";
import {
  SectorBusinessAssetsPanel,
  type CompanyResearchWorkspacePayload,
} from "@/features/company/SectorBusinessAssetsPanel";
import { CompanyResearchManagerModal } from "@/features/company/CompanyResearchManagerModal";

type TabId = "overview" | "segments" | "drivers" | "financials" | "valuation" | "thesis";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "segments", label: "Business & Assets" },
  { id: "drivers", label: "Drivers & Transmission" },
  { id: "financials", label: "Financials & Ratios" },
  { id: "valuation", label: "Valuation" },
  { id: "thesis", label: "Thesis & Notes" },
];

export interface CompanyWorkstationProps {
  company: {
    id: string;
    primaryTicker: string;
    officialName: string;
    listingBoard: string | null;
    listingDate: string | null;
    listingStatus: string;
    listingStatusNote: string | null;
    parentGroup: string | null;
    officialWebsite: string | null;
    mainBusinessLocation: string | null;
    reportingCurrency: string;
    logoUrl?: string | null;
  };
  profile: {
    principalBusinessActivity: string | null;
    mainProductsServices: string | null;
    operatingSegmentsSummary: string | null;
    businessModelSummary: string | null;
    pricingMechanism: string | null;
    costStructureSummary: string | null;
    competitiveAdvantages: string | null;
    materialRisks: string | null;
  } | null;
  snapshot: {
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryCode: string | null;
    subIndustryName: string | null;
    accountingArchetype: string;
    hasFinancials: number;
    hasSegments: number;
    dataCompletenessPct: number;
    logoUrl?: string | null;
  } | null;
  classification: {
    classificationStatus: string;
    confidenceLevel: string;
    isOfficialGics: number;
    officialGicsNote: string | null;
    financialEvidenceStatus: string | null;
    specialCaseFlag: number;
    specialCaseNote: string | null;
    rationale: string | null;
    reviewStatus: string | null;
    analystNotes: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
    dateAccessed: string | null;
  } | null;
  industryProfile: {
    indonesianPrincipalActivities: string | null;
    keyIndustryDrivers: string | null;
    relevantOperatingKpis: string | null;
    typicalFinancialMetrics: string | null;
    peerDifferentiationNotes: string | null;
  } | null;
  peers: Array<{
    primaryTicker: string;
    officialName: string;
    confidenceLevel: string;
  }>;
  financials: {
    archetypePolicy: ArchetypeMetricPolicy;
    periods: FinancialPeriodSummary[];
    statements: {
      income_statement: FinancialMetricCell[];
      balance_sheet: FinancialMetricCell[];
      cash_flow: FinancialMetricCell[];
      banking_kpi: FinancialMetricCell[];
      operating_kpi: FinancialMetricCell[];
    };
    ratios: FinancialRatioCell[];
    segments: Array<Record<string, unknown>>;
  };
  driversData: {
    segments: Array<{
      id: string;
      segmentCode: string;
      segmentName: string;
      mappedSubIndustryCode: string | null;
      description: string | null;
    }>;
    subsidiaries: Array<{
      id: string;
      subsidiaryName: string;
      ownershipPct: number | null;
      principalActivity: string | null;
      country: string | null;
    }>;
    geographicExposures: Array<{
      id: string;
      fiscalYear: number;
      regionName: string;
      revenueSharePct: number | null;
      assetSharePct: number | null;
    }>;
    companyDriverExposures: Array<Record<string, unknown>>;
    inheritedDrivers: Array<Record<string, unknown>>;
    transmissions: Array<Record<string, unknown>>;
    catalysts: Array<{ id: string; title: string; description: string | null }>;
    risks: Array<{ id: string; title: string; description: string | null; severity: string }>;
  };
  researchData: CompanyResearchWorkspacePayload;
  canEdit?: boolean;
}

function formatRatioValue(value: number | null, valueFormat: string): string {
  if (value === null || value === undefined) return "—";
  if (valueFormat === "percent") return formatNullablePercent(value, 1);
  if (valueFormat === "multiple" || valueFormat === "ratio") return formatNullableMultiple(value, 2);
  return formatNullableNumber(value, { decimals: 1 });
}

export function CompanyWorkstationTabs(props: CompanyWorkstationProps) {
  const {
    company,
    profile,
    snapshot,
    classification,
    industryProfile,
    peers,
    financials,
    driversData,
    researchData,
    canEdit = false,
  } = props;

  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [frequency, setFrequency] = useState<"annual" | "quarterly" | "ttm">("annual");
  const [currency, setCurrency] = useState<"reported" | "IDR" | "USD">("reported");
  const [liveFinancials, setLiveFinancials] = useState(financials);
  const [liveResearch, setLiveResearch] = useState<CompanyResearchWorkspacePayload>(researchData);
  const [managerTab, setManagerTab] = useState<"assets" | "permits" | "products" | "kpis" | "import" | null>(null);
  const [loadingFin, setLoadingFin] = useState(false);

  const reloadResearch = async () => {
    const res = await fetch(`/api/v1/companies/${encodeURIComponent(company.primaryTicker)}/research`);
    if (res.ok) {
      const json = (await res.json()) as { data: CompanyResearchWorkspacePayload };
      setLiveResearch(json.data);
    }
  };

  const reloadFinancials = async (
    nextFreq: "annual" | "quarterly" | "ttm",
    nextCurr: "reported" | "IDR" | "USD"
  ) => {
    setFrequency(nextFreq);
    setCurrency(nextCurr);
    setLoadingFin(true);
    try {
      const res = await fetch(
        `/api/v1/companies/${encodeURIComponent(company.primaryTicker)}/financials?frequency=${nextFreq}&currency=${nextCurr}`
      );
      if (res.ok) {
        const json = (await res.json()) as { data: typeof financials };
        setLiveFinancials(json.data);
      }
    } finally {
      setLoadingFin(false);
    }
  };

  const policy = liveFinancials.archetypePolicy;

  return (
    <div className="space-y-5">
      {/* Workstation Header Card */}
      <section className="rounded-md border border-[#E2E8F0] bg-white">
        <div className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <CompanyLogo
                ticker={company.primaryTicker}
                name={company.officialName}
                sectorCode={snapshot?.sectorCode}
                logoUrl={company.logoUrl ?? snapshot?.logoUrl}
                size="lg"
              />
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
                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#64748B]">
                    Rep. Currency: {company.reportingCurrency}
                  </span>
                  {classification?.specialCaseFlag === 1 && (
                    <span className="rounded border border-[#C65353]/30 bg-[#C65353]/10 px-2 py-0.5 text-[11px] font-medium text-[#A83838]">
                      Special Case / Conglomerate
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right text-[12px]">
                <div className="text-[#64748B]">Data Completeness</div>
                <div className="text-[20px] font-semibold text-[#172B4D] tabular-nums">
                  {snapshot?.dataCompletenessPct ?? 0}%
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Financials: {snapshot?.hasFinancials ? "Available" : "Not captured"}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setManagerTab("assets")}
                    className="inline-flex items-center justify-center gap-1.5 rounded bg-[#23856D] px-3 py-1.5 text-center text-[11px] font-semibold text-white hover:bg-[#1B6B57]"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Kelola Data
                  </button>
                )}
                <Link
                  href={`/compare?mode=company&tickers=${encodeURIComponent(
                    [company.primaryTicker, ...peers.slice(0, 3).map((p) => p.primaryTicker)].join(",")
                  )}`}
                  className="rounded bg-[#172B4D] px-3 py-1.5 text-center text-[11px] font-medium text-white hover:bg-[#294765]"
                >
                  Compare with Peers
                </Link>
                <Link
                  href="/watchlist"
                  className="rounded border border-[#CBD5E1] bg-white px-3 py-1 text-center text-[11px] font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
                >
                  + Save to Watchlist
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded border border-[#D69B32]/40 bg-[#FFFBF0] px-3.5 py-2 text-[12px] text-[#7A540E]">
            <strong className="font-semibold">Tata Kelola Klasifikasi:</strong>{" "}
            {classification?.officialGicsNote ??
              "Belum ada konfirmasi resmi MSCI/S&P GICS tingkat emiten."}{" "}
            {classification?.analystNotes}
          </div>
        </div>
      </section>

      {/* Sticky Tab Strip (stays accessible while scrolling long financial / valuation panels) */}
      <div
        role="tablist"
        aria-label="Company Intelligence sections"
        className="sticky top-14 z-30 flex items-center gap-1 overflow-x-auto rounded-md border border-[#E2E8F0] bg-white/95 px-3 shadow-xs backdrop-blur"
      >
        <div className="mr-2 hidden sm:flex shrink-0 items-center gap-1.5 border-r border-[#E2E8F0] pr-3 py-2">
          <CompanyLogo
            ticker={company.primaryTicker}
            name={company.officialName}
            sectorCode={snapshot?.sectorCode}
            size="xs"
          />
          <span className="font-mono text-[11px] font-bold text-[#172B4D]">
            {company.primaryTicker}
          </span>
        </div>
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`border-b-2 px-3 py-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                active
                  ? "border-[#172B4D] text-[#172B4D]"
                  : "border-transparent text-[#64748B] hover:text-[#172B4D]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Business Model &amp; Primary GICS Rationale
              </h2>
              <dl className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Principal Business Activity
                  </dt>
                  <dd className="mt-1 text-[#17202D]">{profile?.principalBusinessActivity ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Main Products / Services
                  </dt>
                  <dd className="mt-1 text-[#17202D]">{profile?.mainProductsServices ?? "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Business Model Summary
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[#17202D]">
                    {profile?.businessModelSummary ?? "—"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Classification Rationale
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[#17202D]">
                    {classification?.rationale ?? "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Analytical Archetype Summary */}
            <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Accounting &amp; Analytical Framework ({policy.label})
              </h2>
              <p className="mt-1 text-[12px] text-[#64748B]">{policy.note}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 text-[12px] md:grid-cols-2">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#294765]">
                    Primary Ratios &amp; KPIs
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {policy.primaryRatioCodes.map((code) => (
                      <span
                        key={code}
                        className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#172B4D]"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] font-semibold uppercase text-[#294765]">
                    Recommended Valuation Methods
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {policy.recommendedValuationMethods.map((m) => (
                      <span
                        key={m}
                        className="rounded border border-[#3973B9]/30 bg-[#3973B9]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#172B4D]"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">Listing &amp; Provenance</h2>
              <dl className="mt-3 space-y-2 text-[12px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Listing Status</dt>
                  <dd className="text-right font-medium text-[#17202D]">
                    {company.listingStatusNote ?? company.listingStatus}
                  </dd>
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
                  <dd className="text-right font-medium text-[#294765]">
                    {classification?.reviewStatus ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Date Accessed</dt>
                  <dd className="tabular-nums text-[#17202D]">{classification?.dateAccessed ?? "—"}</dd>
                </div>
                {classification?.sourceUrl && (
                  <div className="border-t border-[#F1F5F9] pt-2">
                    <dt className="text-[11px] text-[#64748B]">Source URL</dt>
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
                    ? "No other peers mapped in Build v0.1."
                    : "Peers withheld until primary GICS assignment."}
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
      )}

      {/* TAB 2: BUSINESS & ASSETS (11-Sector Adaptive Workstation + Operating Segments) */}
      {activeTab === "segments" && (
        <div className="space-y-4">
          <SectorBusinessAssetsPanel
            ticker={company.primaryTicker}
            data={liveResearch}
            canEdit={canEdit}
            onOpenManager={(t) => setManagerTab(t)}
            onRefresh={reloadResearch}
          />
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Operating Segments &amp; Revenue/Profit Contribution
            </h2>
            {liveFinancials.segments.length === 0 ? (
              <div className="mt-3 space-y-2.5 rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-[12px] text-[#64748B]">
                <div>
                  <strong className="text-[#172B4D]">
                    Data segmen teraudit untuk {company.primaryTicker} belum diunggah.
                  </strong>{" "}
                  {profile?.operatingSegmentsSummary && (
                    <span>Catatan segmen saat ini: {profile.operatingSegmentsSummary}.</span>
                  )}
                </div>
                <details className="text-[11px]">
                  <summary className="cursor-pointer font-medium text-[#3973B9] hover:underline">
                    Panduan Import Data (Admin)
                  </summary>
                  <div className="mt-1.5 rounded border border-[#E2E8F0] bg-white p-2.5 font-mono text-[11px] text-[#294765]">
                    python data-pipeline/import_financials.py --segments-csv data/templates/segment_financials_template.csv
                  </div>
                </details>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                      <th className="px-3 py-2">FY</th>
                      <th className="px-3 py-2">Segment</th>
                      <th className="px-3 py-2 text-right">Revenue</th>
                      <th className="px-3 py-2 text-right">Rev Share</th>
                      <th className="px-3 py-2 text-right">Op. Profit</th>
                      <th className="px-3 py-2 text-right">Profit Share</th>
                      <th className="px-3 py-2 text-right">Assets</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {liveFinancials.segments.map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 tabular-nums">FY{String(row.fiscalYear)}</td>
                        <td className="px-3 py-2 font-medium text-[#172B4D]">{String(row.segmentName)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNullableNumber(row.revenue as number | null)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNullablePercent(row.revenueSharePct as number | null)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNullableNumber(row.operatingProfit as number | null)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNullablePercent(row.profitSharePct as number | null)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNullableNumber(row.assets as number | null)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h3 className="text-[13px] font-semibold text-[#172B4D]">
                Subsidiaries ({driversData.subsidiaries.length})
              </h3>
              {driversData.subsidiaries.length === 0 ? (
                <p className="mt-2 text-[12px] text-[#64748B]">
                  Subsidiary perimeter not yet captured from audited annual report Note 1/Consolidated entities.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[#F1F5F9] text-[12px]">
                  {driversData.subsidiaries.map((s) => (
                    <li key={s.id} className="flex justify-between py-1.5">
                      <span className="font-medium text-[#17202D]">{s.subsidiaryName}</span>
                      <span className="tabular-nums text-[#64748B]">
                        {formatNullablePercent(s.ownershipPct)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h3 className="text-[13px] font-semibold text-[#172B4D]">
                Geographic Exposure ({driversData.geographicExposures.length})
              </h3>
              {driversData.geographicExposures.length === 0 ? (
                <p className="mt-2 text-[12px] text-[#64748B]">
                  Domestic vs. export revenue split pending annual report segment note ingestion.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[#F1F5F9] text-[12px]">
                  {driversData.geographicExposures.map((g) => (
                    <li key={g.id} className="flex justify-between py-1.5">
                      <span>
                        {g.regionName} (FY{g.fiscalYear})
                      </span>
                      <span className="tabular-nums font-medium">
                        {formatNullablePercent(g.revenueSharePct)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: DRIVERS & TRANSMISSION */}
      {activeTab === "drivers" && (
        <div className="space-y-4">
          {industryProfile && (
            <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
                <h2 className="text-[12px] font-semibold uppercase text-[#294765]">
                  Sub-Industry Key Drivers ({snapshot?.subIndustryName})
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#17202D]">
                  {industryProfile.keyIndustryDrivers}
                </p>
              </div>
              <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
                <h2 className="text-[12px] font-semibold uppercase text-[#294765]">
                  Relevant Operating KPIs
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#17202D]">
                  {industryProfile.relevantOperatingKpis}
                </p>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Applicable 5-Layer Drivers ({driversData.inheritedDrivers.length})
              </h2>
              <div className="mt-3 space-y-2 text-[12px]">
                {driversData.inheritedDrivers.length === 0 ? (
                  <p className="text-[#64748B]">
                    Drivers link automatically once a primary GICS Sub-Industry is assigned.
                  </p>
                ) : (
                  driversData.inheritedDrivers.map((row) => (
                    <Link
                      key={`${String(row.scope)}_${String(row.driverCode)}`}
                      href={`/drivers/${String(row.driverCode)}`}
                      className="block rounded border border-[#E2E8F0] p-2.5 hover:border-[#3973B9] hover:bg-[#F8FAFC]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#172B4D]">
                          <span className="mr-1.5 rounded bg-[#F5F7FA] px-1.5 py-0.5 font-mono text-[10px] text-[#294765]">
                            L{String(row.layer)}
                          </span>
                          {String(row.driverName)}
                        </span>
                        <span className="text-[11px] capitalize text-[#3973B9]">
                          {String(row.impactDirection)} · {String(row.unit)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">{String(row.analyticalNote ?? "")}</p>
                    </Link>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Economic Transmission Chains ({driversData.transmissions.length})
              </h2>
              <div className="mt-3 space-y-2 text-[12px]">
                {driversData.transmissions.length === 0 ? (
                  <p className="text-[#64748B]">
                    No transmission chains mapped yet for this issuer&apos;s classification.
                  </p>
                ) : (
                  driversData.transmissions.map((row) => (
                    <div key={String(row.id)} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#172B4D]">
                        <Link
                          href={`/drivers/${String(row.sourceDriverCode)}`}
                          className="text-[#3973B9] hover:underline"
                        >
                          {String(row.sourceDriverName)}
                        </Link>
                        <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" />
                        <span>
                          {row.targetDriverName
                            ? String(row.targetDriverName)
                            : String(row.targetMetricName ?? row.targetMetricCode)}
                        </span>
                        <span className="ml-auto text-[11px] font-normal text-[#64748B] tabular-nums">
                          {String(row.direction)} · {String(row.typicalLagQuarters)}Q lag
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {String(row.mechanismDescription)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: FINANCIALS & RATIOS */}
      {activeTab === "financials" && (
        <div className="space-y-4">
          {/* Controls & Archetype Guard */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-white px-4 py-3">
            <div>
              <div className="text-[13px] font-semibold text-[#172B4D]">
                Normalized Financial Statements &amp; Formula Engine (v1.0.0)
              </div>
              <div className="text-[11px] text-[#64748B]">
                Archetype: <strong className="text-[#294765]">{policy.label}</strong> · {policy.note}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                {(["annual", "quarterly", "ttm"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => reloadFinancials(f, currency)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium uppercase ${
                      frequency === f ? "bg-[#172B4D] text-white" : "text-[#64748B] hover:text-[#172B4D]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                {(["reported", "IDR", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => reloadFinancials(frequency, c)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                      currency === c ? "bg-[#294765] text-white" : "text-[#64748B] hover:text-[#172B4D]"
                    }`}
                  >
                    {c === "reported" ? "Reported" : c}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {loadingFin ? (
            <div className="rounded-md border border-[#E2E8F0] bg-white p-6 text-[12px] text-[#64748B]">
              Loading financial periods...
            </div>
          ) : liveFinancials.periods.length === 0 ? (
            <section className="rounded-md border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="space-y-2.5 rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-[12px] text-[#64748B]">
                <div>
                  <strong className="text-[#172B4D]">
                    Laporan keuangan teraudit ({frequency}) untuk {company.primaryTicker} belum tersedia.
                  </strong>{" "}
                  Sesuai prinsip <em>Zero Fabrication</em>, seluruh nilai kosong ditampilkan jujur sebagai{" "}
                  <span className="font-mono font-semibold text-[#172B4D]">—</span> (tidak pernah diubah menjadi 0).
                </div>
                <details className="text-[11px]">
                  <summary className="cursor-pointer font-medium text-[#3973B9] hover:underline">
                    Panduan Import Data (Admin)
                  </summary>
                  <div className="mt-1.5 rounded border border-[#E2E8F0] bg-white p-2.5 font-mono text-[11px] text-[#294765]">
                    python data-pipeline/import_financials.py --financials-csv data/templates/financial_statements_template.csv --fx-csv data/templates/fx_rates_template.csv
                  </div>
                </details>
              </div>

              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#294765]">
                  Archetype Ratio &amp; KPI Schema Ready for {company.primaryTicker} ({policy.label})
                </h3>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {policy.primaryRatioCodes.map((code) => (
                    <div key={code} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <div className="font-mono text-[10px] font-semibold text-[#64748B]">{code}</div>
                      <div className="mt-1 text-[16px] font-semibold text-[#94A3B8] tabular-nums">—</div>
                    </div>
                  ))}
                </div>
                {policy.suppressedMetricCodes.length > 0 && (
                  <p className="mt-3 text-[11px] text-[#64748B]">
                    <strong>Structurally suppressed for {policy.label}:</strong>{" "}
                    {policy.suppressedMetricCodes.join(", ")}
                  </p>
                )}
              </div>
            </section>
          ) : (
            <section className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
              <div className="border-b border-[#E2E8F0] px-4 py-2.5 text-[13px] font-semibold text-[#172B4D]">
                Derived Financial Ratios ({liveFinancials.periods.length} periods)
              </div>
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2">Metric</th>
                    {liveFinancials.periods.map((p) => (
                      <th key={p.id} className="px-3 py-2 text-right tabular-nums">
                        {p.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {Array.from(new Set(liveFinancials.ratios.map((r) => r.metricCode))).map((code) => {
                    const sample = liveFinancials.ratios.find((r) => r.metricCode === code);
                    return (
                      <tr key={code} className="hover:bg-[#F5F7FA]">
                        <td className="px-3 py-2 font-medium text-[#172B4D]">
                          {sample?.metricName ?? code}{" "}
                          <span className="font-mono text-[10px] text-[#64748B]">({code})</span>
                        </td>
                        {liveFinancials.periods.map((p) => {
                          const cell = liveFinancials.ratios.find(
                            (r) => r.metricCode === code && r.periodId === p.id
                          );
                          return (
                            <td key={p.id} className="px-3 py-2 text-right tabular-nums">
                              {formatRatioValue(cell?.value ?? null, cell?.valueFormat ?? "decimal")}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}

      {/* TAB 5: VALUATION */}
      {activeTab === "valuation" && (
        <ValuationWorkbench
          ticker={company.primaryTicker}
          companyName={company.officialName}
          archetype={snapshot?.accountingArchetype ?? "non_financial"}
          reportingCurrency={company.reportingCurrency}
          policy={policy}
          typicalFinancialMetrics={industryProfile?.typicalFinancialMetrics}
        />
      )}

      {/* TAB 6: THESIS & NOTES */}
      {activeTab === "thesis" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Company Catalysts &amp; Risks
            </h2>
            {driversData.catalysts.length === 0 && driversData.risks.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">
                No issuer-specific catalysts or risks recorded yet. See parent Sector page for structural macro/sector catalysts and risks.
              </p>
            ) : (
              <div className="space-y-2 text-[12px]">
                {driversData.catalysts.map((c) => (
                  <div key={c.id} className="rounded border border-[#23856D]/30 bg-[#23856D]/5 p-2.5">
                    <div className="font-semibold text-[#172B4D]">{c.title}</div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{c.description}</p>
                  </div>
                ))}
                {driversData.risks.map((r) => (
                  <div key={r.id} className="rounded border border-[#E2E8F0] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#172B4D]">{r.title}</span>
                      <PriorityBadge priority={r.severity} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{r.description}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center gap-2 text-[#172B4D]">
              <Lock className="h-4 w-4 text-[#3973B9]" />
              <h2 className="text-[14px] font-semibold">
                Private Investment Thesis &amp; Versioned Research Notes
              </h2>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-[#64748B]">
              Personal investment theses, invalidation triggers, and timestamped research notes are
              strictly isolated per authenticated user (`WHERE user_id = session.userId`) and are
              never exposed on unauthenticated public endpoints.
            </p>
            <div className="mt-4">
              <Link
                href="/auth/sign-in"
                className="inline-block rounded bg-[#172B4D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
              >
                Sign In to Access Research Notes
              </Link>
            </div>
          </section>
        </div>
      )}

      {managerTab && canEdit && (
        <CompanyResearchManagerModal
          ticker={company.primaryTicker}
          companyName={company.officialName}
          primaryModule={liveResearch.primaryModule}
          initialTab={managerTab}
          existingAssets={liveResearch.assets.map((a) => ({
            id: a.id,
            assetCode: a.assetCode,
            assetName: a.assetName,
            version: a.version,
          }))}
          existingProducts={liveResearch.products.map((p) => ({
            id: p.id,
            productCode: p.productCode,
            productName: p.productName,
            version: p.version,
          }))}
          onClose={() => setManagerTab(null)}
          onSaved={reloadResearch}
        />
      )}
    </div>
  );
}
