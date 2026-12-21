import Link from "next/link";
import { ArrowRight, ChevronDown, Scale, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { GicsExplorer } from "@/features/universe/GicsExplorer";
import {
  QuickTickerHubClient,
  type HomeCohortPreset,
} from "@/features/home/QuickTickerHubClient";
import {
  listAllTransmissionEdges,
  listSystemPeerGroups,
} from "@/services/driver-service";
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
  if (lower.includes("telecom")) return "Telco & Menara";
  if (lower.includes("consumer")) return "Konsumer & FMCG";
  return name.length > 22 ? `${name.slice(0, 20)}…` : name;
}

export default async function HomePage() {
  const [overview, sectors, allCompanies, peerGroups, transmissions, tree] = await Promise.all([
    getMarketOverview(),
    listSectorsWithStats(),
    listCompanies({
      sort: "completeness",
      order: "desc",
      page: 1,
      limit: 360,
    }),
    listSystemPeerGroups(),
    listAllTransmissionEdges(),
    getGicsExplorerTree(),
  ]);

  const m = overview.metrics;

  // Sort all 11 GICS sectors by issuer count descending for intuitive scanning
  const sortedSectors = [...sectors].sort((a, b) => {
    if (b.issuerCount !== a.issuerCount) return b.issuerCount - a.issuerCount;
    return a.code.localeCompare(b.code);
  });
  const maxSectorCount = Math.max(1, ...sortedSectors.map((s) => s.issuerCount));

  // Build concise bilingual cohort chips from real D1 system peer groups
  const cohorts: HomeCohortPreset[] = peerGroups.slice(0, 4).map((pg) => ({
    id: pg.id,
    label: shortenCohortLabel(pg.name),
    tickers: pg.tickers,
  }));

  // Pick 4 diverse macro-to-metric transmissions for quick macro insight
  const seenSources = new Set<string>();
  const featuredTransmissions: Array<{
    id: string;
    sourceDriverCode: string;
    sourceDriverName: string;
    targetLabel: string;
    sectorName: string | null;
    direction: string;
  }> = [];

  for (const row of transmissions as Array<Record<string, unknown>>) {
    const srcCode = String(row.sourceDriverCode ?? "");
    if (!srcCode || seenSources.has(srcCode)) continue;
    seenSources.add(srcCode);
    featuredTransmissions.push({
      id: String(row.id ?? srcCode),
      sourceDriverCode: srcCode,
      sourceDriverName: String(row.sourceDriverName ?? srcCode),
      targetLabel: String(
        row.targetMetricName ?? row.targetDriverName ?? row.targetMetricCode ?? "Financial Metric"
      ),
      sectorName: row.sectorName ? String(row.sectorName) : null,
      direction: String(row.direction ?? "mixed"),
    });
    if (featuredTransmissions.length >= 4) break;
  }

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
        {/* LEFT LANE (61.8%): Quick Ticker Hub */}
        <QuickTickerHubClient
          companies={allCompanies.data.map((c) => ({
            primaryTicker: c.primaryTicker,
            officialName: c.officialName,
            sectorCode: c.sectorCode,
            sectorName: c.sectorName,
            subIndustryName: c.subIndustryName,
            accountingArchetype: c.accountingArchetype,
            classificationStatus: c.classificationStatus,
            confidenceLevel: c.confidenceLevel,
          }))}
          cohorts={cohorts}
          pendingCount={m.pendingIssuers}
        />

        {/* RIGHT LANE (38.2%): 11 GICS Sectors (~61.8% height) + Macro Drivers (~38.2% height) */}
        <div className="space-y-5">
          {/* Top Right Card: Peta 11 Sektor GICS IDX */}
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[#172B4D]">
                  Peta 11 Sektor GICS IDX
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Klik sektor untuk melihat struktur industri, driver, &amp; daftar emiten.
                </p>
              </div>
              <Link
                href="/sectors"
                className="shrink-0 text-[11px] font-medium text-[#3973B9] hover:underline"
              >
                Tabel Sektor →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sortedSectors.map((sec) => {
                const barPct = Math.max(8, Math.round((sec.issuerCount / maxSectorCount) * 100));
                return (
                  <Link
                    key={sec.code}
                    href={`/sectors/${sec.code}`}
                    className="group rounded border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2.5 transition-colors hover:border-[#3973B9] hover:bg-[#F8FAFC]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] font-semibold text-[#172B4D] group-hover:text-[#3973B9]">
                        {sec.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#475569] tabular-nums">
                        <span>{sec.issuerCount}</span>
                        <ArrowRight className="h-3 w-3 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#3973B9]" />
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F6]">
                      <div
                        className="h-full rounded-full bg-[#3973B9] transition-all group-hover:bg-[#172B4D]"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[11px]">
              <span className="text-[#64748B]">
                Represented: {m.representedSubIndustries} / {m.totalSubIndustries} Sub-Industries
              </span>
              <Link
                href="/industries?representedOnly=true"
                className="font-medium text-[#3973B9] hover:underline"
              >
                35 Profil Industri →
              </Link>
            </div>
          </section>

          {/* Bottom Right Card: Driver Makro Utama & Transmisi */}
          <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#172B4D]">
                Driver Makro Utama &amp; Transmisi
              </h2>
              <span className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                5-Layer Engine
              </span>
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              {featuredTransmissions.map((tr) => (
                <Link
                  key={tr.id}
                  href={`/drivers/${tr.sourceDriverCode}`}
                  className="group flex items-center justify-between gap-2 py-2.5 text-[12px] transition-colors hover:text-[#3973B9]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#17202D] group-hover:text-[#3973B9]">
                      <span>{tr.sourceDriverName}</span>
                      <span className="mx-1.5 text-[#94A3B8]">→</span>
                      <span className="text-[#294765]">{tr.targetLabel}</span>
                    </div>
                    {tr.sectorName && (
                      <div className="text-[10px] text-[#64748B]">
                        Sektor {tr.sectorName} · dampak {tr.direction}
                      </div>
                    )}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#3973B9]" />
                </Link>
              ))}
            </div>

            <div className="mt-2 border-t border-[#F1F5F9] pt-2.5">
              <Link
                href="/drivers"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#3973B9] hover:underline"
              >
                <span>Lihat Semua 35 Drivers</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </div>
      </div>

      {/* Optional On-Demand 4-Level GICS Explorer (Keeps Initial Viewport Ultra-Clean) */}
      <details className="group rounded-md border border-[#E2E8F0] bg-white">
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
