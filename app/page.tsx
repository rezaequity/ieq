import Link from "next/link";
import {
  ChevronDown,
  Database,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { GicsExplorer } from "@/features/universe/GicsExplorer";
import { MacroTransmissionShowcase } from "@/features/home/MacroTransmissionShowcase";
import {
  QuickTickerHubClient,
  type HomeCohortPreset,
} from "@/features/home/QuickTickerHubClient";
import {
  SectorIndustryHubClient,
  type SectorHubItem,
} from "@/features/home/SectorIndustryHubClient";
import { getServerSessionUser, hasRole } from "@/lib/session";
import {
  getHomepageMacroShowcaseData,
  listSystemPeerGroups,
} from "@/services/driver-service";
import { loadLatestFxQuotes } from "@/services/market-data-service";
import { getHomepageMacroLayout } from "@/services/settings-service";
import {
  getGicsExplorerTree,
  getMarketOverview,
  listCompanies,
  listSectorsWithStats,
} from "@/services/universe-service";

export const dynamic = "force-dynamic";

function shortenCohortLabel(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("bank")) return "Big 4 Banks";
  if (lower.includes("coal")) return "Batubara & Energi";
  if (lower.includes("nickel") || lower.includes("metal")) return "Metals & Mining";
  if (lower.includes("telecom") || lower.includes("telco")) return "Telco & Menara";
  if (lower.includes("consumer")) return "Konsumer & FMCG";
  if (lower.includes("property")) return "Properti & Estate";
  if (lower.includes("hospital") || lower.includes("health")) return "Healthcare & RS";
  if (lower.includes("palm") || lower.includes("cpo")) return "CPO & Sawit";
  return name.length > 22 ? `${name.slice(0, 20)}…` : name;
}

export default async function HomePage() {
  const [
    overview,
    sectors,
    allCompanies,
    peerGroups,
    macroShowcase,
    savedMacroLayout,
    sessionUser,
    tree,
    fxQuotes,
  ] = await Promise.all([
    getMarketOverview(),
    listSectorsWithStats(),
    listCompanies({
      sort: "completeness",
      order: "desc",
      page: 1,
      limit: 360,
    }),
    listSystemPeerGroups(),
    getHomepageMacroShowcaseData(),
    getHomepageMacroLayout(),
    getServerSessionUser(),
    getGicsExplorerTree(),
    loadLatestFxQuotes().catch(() => new Map()),
  ]);

  let latestFxDate: string | null = null;
  for (const q of fxQuotes.values()) {
    if (q.rateDate && (!latestFxDate || q.rateDate > latestFxDate)) {
      latestFxDate = q.rateDate;
    }
  }
  const latestDriverDate = macroShowcase.drivers.reduce<string | null>((acc, d) => {
    const dt = d.latestDate;
    if (!dt) return acc;
    return !acc || dt > acc ? dt : acc;
  }, null);

  const m = overview.metrics;

  // Sort all 11 GICS sectors by issuer count descending for intuitive scanning
  const sortedSectors = [...sectors].sort((a, b) => {
    if (b.issuerCount !== a.issuerCount) return b.issuerCount - a.issuerCount;
    return a.code.localeCompare(b.code);
  });

  // Build Sector -> Active Sub-Industries summary for Right-Lane Option 2 inline expand
  const treeBySector = new Map(tree.map((s) => [s.code, s]));
  const sectorHubItems: SectorHubItem[] = sortedSectors.map((sec) => {
    const node = treeBySector.get(sec.code);
    const subSummaries: Array<{ code: string; name: string; issuerCount: number }> = [];
    const tickers: string[] = [];
    if (node) {
      for (const ig of node.industryGroups) {
        for (const ind of ig.industries) {
          for (const sub of ind.subIndustries) {
            if (sub.issuerCount > 0) {
              subSummaries.push({
                code: sub.code,
                name: sub.name,
                issuerCount: sub.issuerCount,
              });
              for (const comp of sub.companies) {
                if (tickers.length < 6) tickers.push(comp.ticker);
              }
            }
          }
        }
      }
    }
    subSummaries.sort((a, b) => b.issuerCount - a.issuerCount || a.code.localeCompare(b.code));
    return {
      code: sec.code,
      name: sec.name,
      issuerCount: sec.issuerCount,
      subIndustries: subSummaries,
      topTickers: tickers,
    };
  });

  const mainBoardCount = allCompanies.data.filter((c) => c.listingBoard === "Main").length;

  // Build concise bilingual cohort chips from real D1 system peer groups
  const cohorts: HomeCohortPreset[] = peerGroups.slice(0, 4).map((pg) => ({
    id: pg.id,
    label: shortenCohortLabel(pg.name),
    tickers: pg.tickers,
  }));

  const isAdmin = hasRole(sessionUser, ["admin"]);

  return (
    <div className="space-y-5">
      {/* Unified Two-Tier Top Action Hub & Quick-Launch Dock (Option 2) */}
      <section className="overflow-hidden rounded-md border border-[#E2E8F0] bg-white">
        {/* Upper Tier: Title, Universe Metrics & Primary Research Shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
              Equity Research Workspace
            </h1>
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1 text-[11px] font-medium text-[#475569] tabular-nums">
              <strong className="font-semibold text-[#172B4D]">
                {m.identifiedIssuers.toLocaleString("id-ID")} Emiten
              </strong>
              <span className="text-[#CBD5E1]">·</span>
              <span>7 Bursa (945 IDX)</span>
              <span className="text-[#CBD5E1]">·</span>
              <span>{m.classifiedIssuers.toLocaleString("id-ID")} GICS</span>
              <span className="text-[#CBD5E1]">·</span>
              <Link
                href="/companies?hasFinancials=true"
                className="font-semibold text-[#166534] hover:underline"
              >
                {m.issuersWithFinancials} Ber-LK
              </Link>
              <span className="text-[#CBD5E1]">·</span>
              <span>{macroShowcase.drivers.length} Drivers</span>
              {latestFxDate && (
                <>
                  <span className="text-[#CBD5E1]">·</span>
                  <span className="font-mono text-[10.5px] text-[#294765]">FX {latestFxDate}</span>
                </>
              )}
              {latestDriverDate && (
                <>
                  <span className="text-[#CBD5E1]">·</span>
                  <span className="font-mono text-[10.5px] text-[#294765]">Makro {latestDriverDate}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <Link
              href="/compare"
              className="inline-flex items-center gap-1.5 rounded bg-[#3973B9] px-3.5 py-1.5 font-medium text-white transition-colors hover:bg-[#294765]"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>+ Bandingkan Peer</span>
            </Link>
            <Link
              href="/stock-picker"
              className="inline-flex items-center gap-1.5 rounded bg-[#172B4D] px-3.5 py-1.5 font-medium text-white transition-colors hover:bg-[#294765]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#7DD3FC]" />
              <span>Stock Picker</span>
            </Link>
            <Link
              href="/drivers"
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] transition-colors hover:bg-[#F5F7FA]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#3973B9]" />
              <span>Driver Makro</span>
            </Link>
            <Link
              href="/gics-management"
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] transition-colors hover:bg-[#F5F7FA]"
            >
              <Database className="h-3.5 w-3.5 text-[#23856D]" />
              <span>GICS DB</span>
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] transition-colors hover:bg-[#F5F7FA]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#D69B32]" />
              <span>QA &amp; Data</span>
            </Link>
          </div>
        </div>

        {/* Lower Tier: Compact 1-Click Peer Compare & Quick Screening Dock */}
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-semibold uppercase tracking-wide text-[#64748B]">
              Bandingkan Peer 1-Klik:
            </span>
            {peerGroups.slice(0, 5).map((pg) => {
              const tickers = pg.tickers.slice(0, 5);
              return (
                <Link
                  key={pg.id}
                  href={`/compare?tickers=${encodeURIComponent(tickers.join(","))}`}
                  title={`Bandingkan ${pg.name}: ${tickers.join(", ")}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:bg-[#EBF2FA] hover:text-[#172B4D]"
                >
                  <span>{shortenCohortLabel(pg.name)}</span>
                  <span className="rounded bg-[#F1F5F9] px-1 font-mono text-[10px] font-semibold text-[#64748B] tabular-nums">
                    {tickers.length}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-semibold uppercase tracking-wide text-[#64748B]">
              Screening Cepat:
            </span>
            {[
              { code: "bank", label: "Bank Quality" },
              { code: "dividend_value", label: "Dividen Value" },
              { code: "mining_energy", label: "Mining & Energy" },
            ].map((tpl) => (
              <Link
                key={tpl.code}
                href={`/stock-picker?template=${tpl.code}`}
                className="inline-flex items-center rounded-full border border-[#23856D]/30 bg-[#ECFDF5] px-2.5 py-0.5 font-medium text-[#166534] transition-colors hover:border-[#23856D] hover:bg-[#D1FAE5]"
              >
                {tpl.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Golden Ratio Dual-Lane Split (61.8% Left : 38.2% Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] lg:items-start">
        {/* LEFT LANE (61.8%): Quick Ticker Hub (Option 3 Clean Table) */}
        <QuickTickerHubClient
          companies={allCompanies.data.map((c) => ({
            primaryTicker: c.primaryTicker,
            officialName: c.officialName,
            sectorCode: c.sectorCode,
            sectorName: c.sectorName,
            subIndustryName: c.subIndustryName,
            accountingArchetype: c.accountingArchetype,
            classificationStatus: c.classificationStatus,
            logoUrl: c.logoUrl,
            confidenceLevel: c.confidenceLevel,
            listingBoard: c.listingBoard,
            marketCapIdrBn: c.marketCapIdrBn,
            specialCaseFlag: c.specialCaseFlag,
            hasFinancials: c.hasFinancials,
          }))}
          cohorts={cohorts}
          totalUniverseCount={m.identifiedIssuers}
          mappedCoreCount={m.classifiedIssuers}
          mainBoardCount={mainBoardCount}
          withFinancialsCount={m.issuersWithFinancials}
          pendingCount={m.pendingIssuers}
        />

        {/* RIGHT LANE (38.2%): Option 2 Action Bar + Inline Expandable Sectors */}
        <SectorIndustryHubClient
          sectors={sectorHubItems}
          totalIndustries={m.totalIndustries}
          totalSubIndustries={m.totalSubIndustries}
          representedSubIndustries={m.representedSubIndustries}
        />
      </div>

      {/* Full-Width Macro Drivers & Transmission Matrix Section (Interactive Preview Opsi A–F, Admin-Persisted) */}
      <MacroTransmissionShowcase
        drivers={macroShowcase.drivers}
        transmissions={macroShowcase.transmissions}
        sectorDrivers={macroShowcase.sectorDrivers}
        initialLayout={savedMacroLayout}
        isAdmin={isAdmin}
      />

      {/* Optional On-Demand 4-Level GICS Explorer (Keeps Initial Viewport Ultra-Clean) */}
      <details id="gics-tree-explorer" className="group rounded-md border border-[#E2E8F0] bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[13px] font-medium text-[#294765] hover:bg-[#F8FAFC]">
          <span>
            Eksplorasi Pohon GICS 4-Level Lengkap (11 Sektor → 25 Group → 74 Industri → 163 Sub-Industri)
          </span>
          <ChevronDown className="h-4 w-4 text-[#64748B] transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-[#E2E8F0] p-3">
          <GicsExplorer tree={tree} />
        </div>
      </details>
    </div>
  );
}
