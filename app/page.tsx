import Link from "next/link";
import { ChevronDown, Scale, ShieldCheck, SlidersHorizontal } from "lucide-react";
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
  ]);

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
      {/* Compact Bilingual Welcome & Quick-Action Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
            Mulai Riset Saham IDX
          </h1>
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1 text-[11px] font-medium text-[#475569] tabular-nums">
            <span>{m.identifiedIssuers} Emiten IDX</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>{m.classifiedIssuers} Core GICS</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>{m.totalSectors} Sektor</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>35 Drivers</span>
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
            href="/drivers"
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] transition-colors hover:bg-[#F5F7FA]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#3973B9]" />
            <span>Driver Makro</span>
          </Link>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] transition-colors hover:bg-[#F5F7FA]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#D69B32]" />
            <span>QA &amp; Data</span>
          </Link>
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
          }))}
          cohorts={cohorts}
          totalUniverseCount={m.identifiedIssuers}
          mappedCoreCount={m.classifiedIssuers}
          mainBoardCount={mainBoardCount}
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
