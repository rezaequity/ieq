import Link from "next/link";
import {
  ChevronDown,
  Scale,
  Sparkles,
} from "lucide-react";
import { GicsExplorer } from "@/features/universe/GicsExplorer";
import { HomeModeSwitchClient } from "@/features/home/HomeModeSwitchClient";
import { MacroPulseSparklines } from "@/features/home/MacroPulseSparklines";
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
  getHomepageMacroPulseSparklines,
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
    pulseSparklines,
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
    getHomepageMacroPulseSparklines().catch(() => []),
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

  const sortedSectors = [...sectors].sort((a, b) => {
    if (b.issuerCount !== a.issuerCount) return b.issuerCount - a.issuerCount;
    return a.code.localeCompare(b.code);
  });

  // Count how many issuers per sector have verified financials
  const lkCountBySector = new Map<string, number>();
  for (const c of allCompanies.data) {
    if (c.hasFinancials === 1 && c.sectorCode) {
      lkCountBySector.set(c.sectorCode, (lkCountBySector.get(c.sectorCode) ?? 0) + 1);
    }
  }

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
      hasFinancialsCount: lkCountBySector.get(sec.code) ?? 0,
      subIndustries: subSummaries,
      topTickers: tickers,
    };
  });

  const mainBoardCount = allCompanies.data.filter((c) => c.listingBoard === "Main").length;

  const cohorts: HomeCohortPreset[] = peerGroups.slice(0, 4).map((pg) => ({
    id: pg.id,
    label: shortenCohortLabel(pg.name),
    tickers: pg.tickers,
  }));

  const isAdmin = hasRole(sessionUser, ["admin"]);

  const mappedCompanies = allCompanies.data.map((c) => ({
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
    latestPeriodLabel: c.latestPeriodLabel,
    roePct: c.roePct,
    derX: c.derX,
    revGrowthPct: c.revGrowthPct,
    dataCompletenessPct: c.dataCompletenessPct,
  }));

  const v1Content = (
    <div className="space-y-5">
      {/* Opsi E Top Command Header */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[25px]">
              Market Overview &amp; Research Command
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#64748B] tabular-nums">
              <strong className="font-semibold text-[#0B1221]">
                {m.identifiedIssuers.toLocaleString("id-ID")} emiten
              </strong>
              <span>·</span>
              <span>7 Bursa (945 IDX)</span>
              <span>·</span>
              <span>{m.classifiedIssuers.toLocaleString("id-ID")} GICS</span>
              <span>·</span>
              <Link
                href="/companies?hasFinancials=true"
                className="font-semibold text-[#059669] hover:underline"
              >
                ✓ {m.issuersWithFinancials} Ber-LK Lengkap
              </Link>
              {latestFxDate && (
                <>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden font-mono text-[11px] text-[#475569] sm:inline">
                    FX {latestFxDate}
                  </span>
                </>
              )}
              {latestDriverDate && (
                <>
                  <span className="hidden md:inline">·</span>
                  <span className="hidden font-mono text-[11px] text-[#475569] md:inline">
                    Makro {latestDriverDate}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/stock-picker"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[10px] border border-[#E6ECF5] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#0B1221] shadow-xs hover:border-[#2563EB]/45 hover:text-[#2563EB]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Stock Picker</span>
            </Link>
            <Link
              href="/compare"
              className="ieq-press inline-flex items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-4 py-2 text-[12px] font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>+ Compare Peers</span>
            </Link>
          </div>
        </div>

        {/* Compact 1-Click Peer Compare & Screening Rail (Swipeable on Mobile) */}
        <div className="ieq-card no-scrollbar flex items-center justify-between gap-4 overflow-x-auto px-4 py-2.5 text-[11px]">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-1 font-bold uppercase tracking-wider text-[#94A3B8] text-[10px]">
              Bandingkan 1-Klik:
            </span>
            {peerGroups.slice(0, 5).map((pg) => {
              const tickers = pg.tickers.slice(0, 5);
              return (
                <Link
                  key={pg.id}
                  href={`/compare?tickers=${encodeURIComponent(tickers.join(","))}`}
                  title={`Bandingkan ${pg.name}: ${tickers.join(", ")}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1 font-medium text-[#334155] transition-colors hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <span>{shortenCohortLabel(pg.name)}</span>
                  <span className="font-mono text-[10px] font-semibold text-[#94A3B8] tabular-nums">
                    {tickers.length}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="mr-1 font-bold uppercase tracking-wider text-[#94A3B8] text-[10px]">
              Screening:
            </span>
            {[
              { code: "bank", label: "Bank Quality" },
              { code: "dividend_value", label: "Dividen Value" },
              { code: "mining_energy", label: "Mining & Energy" },
            ].map((tpl) => (
              <Link
                key={tpl.code}
                href={`/stock-picker?template=${tpl.code}`}
                className="inline-flex shrink-0 items-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 font-semibold text-[#059669] transition-colors hover:bg-[#D1FAE5]"
              >
                {tpl.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Opsi E Flagship 4 Full-Bleed Real-Data Macro Sparklines */}
      <MacroPulseSparklines cards={pulseSparklines} />

      {/* Dual-Lane Analytical Split (Research Watchlist + 11-Sector Donut Hub) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] xl:items-start">
        <QuickTickerHubClient
          companies={mappedCompanies}
          cohorts={cohorts}
          totalUniverseCount={m.identifiedIssuers}
          mappedCoreCount={m.classifiedIssuers}
          mainBoardCount={mainBoardCount}
          withFinancialsCount={m.issuersWithFinancials}
          pendingCount={m.pendingIssuers}
        />

        <SectorIndustryHubClient
          sectors={sectorHubItems}
          totalIndustries={m.totalIndustries}
          totalSubIndustries={m.totalSubIndustries}
          representedSubIndustries={m.representedSubIndustries}
        />
      </div>

      {/* Full-Width Macro Drivers & Transmission Matrix Section (Interactive Opsi A–F, Admin-Persisted) */}
      <MacroTransmissionShowcase
        drivers={macroShowcase.drivers}
        transmissions={macroShowcase.transmissions}
        sectorDrivers={macroShowcase.sectorDrivers}
        initialLayout={savedMacroLayout}
        isAdmin={isAdmin}
      />

      {/* On-Demand 4-Level GICS Explorer */}
      <details id="gics-tree-explorer" className="ieq-card group overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-[13px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]">
          <span>
            Eksplorasi Pohon GICS 4-Level Lengkap (11 Sektor → 25 Group → 74 Industri → 163 Sub-Industri)
          </span>
          <ChevronDown className="h-4 w-4 text-[#64748B] transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-[#E6ECF5] p-3">
          <GicsExplorer tree={tree} />
        </div>
      </details>
    </div>
  );

  return (
    <HomeModeSwitchClient
      v1Content={v1Content}
      terminalProps={{
        metrics: {
          identifiedIssuers: m.identifiedIssuers,
          classifiedIssuers: m.classifiedIssuers,
          pendingIssuers: m.pendingIssuers,
          issuersWithFinancials: m.issuersWithFinancials,
          totalIndustries: m.totalIndustries,
          totalSubIndustries: m.totalSubIndustries,
          representedSubIndustries: m.representedSubIndustries,
        },
        latestFxDate,
        latestDriverDate,
        activeDriversCount: macroShowcase.drivers.length,
        driversWithDataCount: macroShowcase.drivers.filter((d) => d.observationCount > 0).length,
        pulseSparklines,
        sectors: sectorHubItems,
        companies: mappedCompanies,
        peerGroups: peerGroups.map((pg) => ({
          id: pg.id,
          name: pg.name,
          tickers: pg.tickers,
        })),
      }}
    />
  );
}
