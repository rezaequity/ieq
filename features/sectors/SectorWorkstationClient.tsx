"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  FileBarChart2,
  LayoutDashboard,
  Layers,
} from "lucide-react";
import { SectorDistributionChart } from "@/components/charts/SectorDistributionChart";
import { PriorityBadge } from "@/components/ui/Badges";
import {
  DEFAULT_ISSUER_FILTERS,
  WORKSTATION_TABS,
  type IssuerFilterState,
  type SectorWorkstationData,
  type SectorWorkstationTab,
  type WorkstationIndustryItem,
} from "@/lib/sector-workstation";
import {
  MarketDataReadinessCard,
  SectorDriversTab,
  SectorFundamentalsTab,
} from "@/features/sectors/SectorDriversAndFundamentalsTabs";
import { SectorIndustryGalleryTab } from "@/features/sectors/SectorIndustryGalleryTab";
import { SectorIssuerScreeningTab } from "@/features/sectors/SectorIssuerScreeningTab";
import { SectorWorkstationHeader } from "@/features/sectors/SectorWorkstationHeader";

interface SectorWorkstationClientProps {
  data: SectorWorkstationData;
  initialTab: SectorWorkstationTab;
  initialIndustryFilter?: string;
  initialSubIndustryFilter?: string;
  isAdmin?: boolean;
}

const TAB_ICONS: Record<SectorWorkstationTab, typeof LayoutDashboard> = {
  ringkasan: LayoutDashboard,
  industri: Layers,
  emiten: Building2,
  driver: Activity,
  fundamental: FileBarChart2,
};

export function SectorWorkstationClient({
  data,
  initialTab,
  initialIndustryFilter = "",
  initialSubIndustryFilter = "",
  isAdmin = false,
}: SectorWorkstationClientProps) {
  const pathname = usePathname();

  const [activeTab, setActiveTab] = useState<SectorWorkstationTab>(initialTab);
  const [issuerFilters, setIssuerFilters] = useState<IssuerFilterState>({
    ...DEFAULT_ISSUER_FILTERS,
    industryCode: initialIndustryFilter,
    subIndustryCode: initialSubIndustryFilter,
  });
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);
  const [selectedCompareIndustries, setSelectedCompareIndustries] = useState<string[]>([]);

  // Reset all context-bound selections & filters ONLY when navigating to a different sector
  useEffect(() => {
    setActiveTab(initialTab);
    setIssuerFilters({
      ...DEFAULT_ISSUER_FILTERS,
      industryCode: initialIndustryFilter,
      subIndustryCode: initialSubIndustryFilter,
    });
    setSelectedTickers([]);
    setSelectedCompareIndustries([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.sector.code]);

  const syncUrl = (
    nextTab: SectorWorkstationTab,
    nextFilters?: Partial<IssuerFilterState>
  ) => {
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams();
    if (nextTab !== "ringkasan") qs.set("tab", nextTab);
    const ind = nextFilters?.industryCode ?? issuerFilters.industryCode;
    const sub = nextFilters?.subIndustryCode ?? issuerFilters.subIndustryCode;
    if (nextTab === "emiten") {
      if (ind) qs.set("industry", ind);
      if (sub) qs.set("subIndustry", sub);
    }
    const query = qs.toString();
    const targetUrl = query ? `${pathname}?${query}` : pathname;
    window.history.replaceState(null, "", targetUrl);
  };

  const handleTabChange = (nextTab: SectorWorkstationTab) => {
    setActiveTab(nextTab);
    syncUrl(nextTab);
  };

  const handleJumpToIssuers = (patch: { industryCode?: string; subIndustryCode?: string }) => {
    const nextFilters: IssuerFilterState = {
      ...DEFAULT_ISSUER_FILTERS,
      industryCode: patch.industryCode ?? "",
      subIndustryCode: patch.subIndustryCode ?? "",
    };
    setIssuerFilters(nextFilters);
    setActiveTab("emiten");
    syncUrl("emiten", nextFilters);
  };

  const handleViewIssuersForTaxonomy = (item: WorkstationIndustryItem) => {
    if (item.taxonomyLevel === "sub_industry") {
      handleJumpToIssuers({
        industryCode: item.parentIndustryCode,
        subIndustryCode: item.code,
      });
    } else {
      handleJumpToIssuers({
        industryCode: item.code,
        subIndustryCode: "",
      });
    }
  };

  const tabCounts: Record<SectorWorkstationTab, number | null> = {
    ringkasan: null,
    industri: data.subIndustriesGallery.length,
    emiten: data.issuers.length,
    driver: data.drivers.length,
    fundamental: data.fundamentals.issuersWithFinancials,
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Header Sektor (Cover R2, Pemilih 11 Sektor, 4 KPI) */}
      <SectorWorkstationHeader
        sector={data.sector}
        cover={data.cover}
        allSectors={data.allSectors}
        kpis={data.kpis}
      />

      {/* 2. Navigasi 5 Tab Workstation */}
      <nav
        aria-label="Navigasi Workstation Sektor"
        className="flex gap-1 overflow-x-auto rounded-lg border border-[#CBD5E1] bg-white p-1 shadow-2xs"
      >
        {WORKSTATION_TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = activeTab === tab.id;
          const count = tabCounts[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`workstation-tab-${tab.id}`}
              onClick={() => handleTabChange(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isActive
                  ? "bg-[#0B1221] text-white shadow-2xs"
                  : "text-[#475569] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {count !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                    isActive ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Tab 1: Ringkasan */}
      {activeTab === "ringkasan" && (
        <div className="space-y-5">
          {data.sector.idxMarketNotes && (
            <section className="rounded-lg border border-[#CBD5E1] bg-white p-4">
              <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[#1E293B]">
                Konteks Struktur Pasar IDX — {data.sector.name}
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#0B1221]">
                {data.sector.idxMarketNotes}
              </p>
            </section>
          )}

          {/* Distribusi Sub-Industri (klik kategori -> buka daftar emiten terfilter) + Katalis & Risiko */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <SectorDistributionChart
                sectorName={data.sector.name}
                data={data.issuerDistribution}
                onSelectSubIndustry={(subCode) => {
                  const sub = data.subIndustriesGallery.find((s) => s.code === subCode);
                  handleJumpToIssuers({
                    industryCode: sub?.parentIndustryCode ?? "",
                    subIndustryCode: subCode,
                  });
                }}
              />
            </div>

            <aside className="space-y-4">
              <div className="rounded-lg border border-[#E6ECF5] bg-white p-4">
                <h2 className="text-[14px] font-semibold text-[#0B1221]">
                  Katalis Utama Sektor ({data.catalysts.length})
                </h2>
                <div className="mt-2.5 space-y-2 text-[12px]">
                  {data.catalysts.length === 0 ? (
                    <p className="text-[#64748B]">
                      Belum ada katalis struktural yang dicatat untuk sektor ini.
                    </p>
                  ) : (
                    data.catalysts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-md border border-[#059669]/25 bg-[#059669]/5 p-2.5"
                      >
                        <div className="font-semibold text-[#0B1221]">{c.title}</div>
                        {c.description && (
                          <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                            {c.description}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[#E6ECF5] bg-white p-4">
                <h2 className="text-[14px] font-semibold text-[#0B1221]">
                  Risiko Utama Sektor ({data.risks.length})
                </h2>
                <div className="mt-2.5 space-y-2 text-[12px]">
                  {data.risks.length === 0 ? (
                    <p className="text-[#64748B]">
                      Belum ada risiko struktural yang dicatat untuk sektor ini.
                    </p>
                  ) : (
                    data.risks.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-md border border-[#E6ECF5] bg-[#FFFDF9] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0B1221]">{r.title}</span>
                          <PriorityBadge priority={r.severity} />
                        </div>
                        {r.description && (
                          <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                            {r.description}
                          </p>
                        )}
                        {r.mitigantNote && (
                          <p className="mt-1 text-[11px] text-[#1E293B]">
                            <strong>Fokus Riset:</strong> {r.mitigantNote}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </aside>
          </div>

          {/* Kesiapan Data Pasar di Ringkasan */}
          <MarketDataReadinessCard
            readiness={data.marketDataReadiness}
            sectorName={data.sector.name}
          />
        </div>
      )}

      {/* Tab 2: Galeri Industri & Perbandingan 2–4 Industri */}
      {activeTab === "industri" && (
        <SectorIndustryGalleryTab
          sectorCode={data.sector.code}
          sectorName={data.sector.name}
          subIndustries={data.subIndustriesGallery}
          industries={data.industriesGallery}
          selectedCompareCodes={selectedCompareIndustries}
          onChangeSelectedCompare={setSelectedCompareIndustries}
          onViewIssuersForTaxonomy={handleViewIssuersForTaxonomy}
          isAdmin={isAdmin}
        />
      )}

      {/* Tab 3: Screening Emiten & Perbandingan 2–4 Emiten */}
      {activeTab === "emiten" && (
        <SectorIssuerScreeningTab
          sectorCode={data.sector.code}
          sectorName={data.sector.name}
          issuers={data.issuers}
          industries={data.industriesGallery.map((i) => ({
            code: i.code,
            name: i.name,
          }))}
          subIndustries={data.subIndustriesGallery.map((s) => ({
            code: s.code,
            name: s.name,
            parentIndustryCode: s.parentIndustryCode,
          }))}
          filters={issuerFilters}
          onChangeFilters={(next) => {
            setIssuerFilters(next);
            syncUrl("emiten", next);
          }}
          selectedTickers={selectedTickers}
          onChangeSelectedTickers={setSelectedTickers}
        />
      )}

      {/* Tab 4: Driver Makro & Jalur Transmisi */}
      {activeTab === "driver" && (
        <SectorDriversTab
          sectorCode={data.sector.code}
          sectorName={data.sector.name}
          drivers={data.drivers}
          transmissions={data.transmissions}
        />
      )}

      {/* Tab 5: Fundamental & Kesiapan Valuasi */}
      {activeTab === "fundamental" && (
        <SectorFundamentalsTab
          sectorName={data.sector.name}
          fundamentals={data.fundamentals}
          marketDataReadiness={data.marketDataReadiness}
        />
      )}
    </div>
  );
}
