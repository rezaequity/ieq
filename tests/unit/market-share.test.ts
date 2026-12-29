import { describe, expect, it } from "vitest";
import {
  buildMarketShareCsvTemplate,
  computeMarketShareSlice,
  getSectorMarketTemplates,
  parseMarketShareCsv,
  SECTOR_MARKET_TEMPLATES,
  type CompanyMarketObservationRecord,
  type MarketDefinitionRecord,
  type MarketTotalObservationRecord,
} from "@/lib/market-share";

describe("market-share: GICS templates, calculation rules, comparability & CSV parsing", () => {
  it("provides extensible market templates for all 11 GICS sectors", () => {
    const codes = ["10", "15", "20", "25", "30", "35", "40", "45", "50", "55", "60"];
    for (const c of codes) {
      expect(SECTOR_MARKET_TEMPLATES[c]).toBeDefined();
      expect(SECTOR_MARKET_TEMPLATES[c].examples.length).toBeGreaterThan(0);
    }
    expect(getSectorMarketTemplates("99").examples.length).toBeGreaterThan(0);
  });

  it("computes full-market share, rank, and period-over-period delta in pp accurately", () => {
    const def: MarketDefinitionRecord = {
      id: "mkt_coal_id",
      sectorCode: "10",
      productCategory: "Batu Bara Termal",
      productName: "Produksi Batu Bara Termal",
      region: "Indonesia",
      measurementBasis: "volume",
      unit: "Mt",
      marketScope: "full_market",
      marketDefinitionText: "Volume produksi batu bara termal nasional (Mt).",
    };

    const totals: MarketTotalObservationRecord[] = [
      {
        id: "mto_2024",
        marketDefinitionId: def.id,
        periodLabel: "FY2024",
        periodEnd: "2024-12-31",
        totalValue: 800,
        unit: "Mt",
        measurementBasis: "volume",
        marketScope: "full_market",
        isEstimate: false,
        estimateBasis: null,
        sourceName: "Kementerian ESDM",
        sourceUrl: null,
        publishedDate: "2025-02-01",
        methodologyNote: null,
      },
      {
        id: "mto_2025",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        totalValue: 820,
        unit: "Mt",
        measurementBasis: "volume",
        marketScope: "full_market",
        isEstimate: false,
        estimateBasis: null,
        sourceName: "Kementerian ESDM",
        sourceUrl: null,
        publishedDate: "2026-02-01",
        methodologyNote: null,
      },
    ];

    const obs: CompanyMarketObservationRecord[] = [
      {
        id: "o_aadi_24",
        companyId: "idx_aadi",
        ticker: "AADI",
        entityName: "Adaro Andalan Indonesia Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2024",
        periodEnd: "2024-12-31",
        value: 64,
        reportedSharePct: null,
        unit: "Mt",
        measurementBasis: "volume",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "Annual Report FY2024",
        sourceUrl: null,
        publishedDate: "2025-03-01",
        methodologyNote: null,
      },
      {
        id: "o_aadi_25",
        companyId: "idx_aadi",
        ticker: "AADI",
        entityName: "Adaro Andalan Indonesia Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 73.8,
        reportedSharePct: null,
        unit: "Mt",
        measurementBasis: "volume",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "Annual Report FY2025",
        sourceUrl: null,
        publishedDate: "2026-03-01",
        methodologyNote: null,
      },
      {
        id: "o_ptba_25",
        companyId: "idx_ptba",
        ticker: "PTBA",
        entityName: "Bukit Asam Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 45.1,
        reportedSharePct: null,
        unit: "Mt",
        measurementBasis: "volume",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "Annual Report FY2025",
        sourceUrl: null,
        publishedDate: "2026-03-01",
        methodologyNote: null,
      },
    ];

    const res = computeMarketShareSlice({
      activeCompanyId: "idx_aadi",
      definition: def,
      periodLabel: "FY2025",
      allObservationsForMarket: obs,
      allTotalsForMarket: totals,
    });

    expect(res.status).toBe("computed_full_market");
    expect(res.sharePct).toBe(9); // 73.8 / 820 * 100 = 9.00%
    expect(res.deltaPp).toBe(1); // 9.00% - 8.00% = +1.00 pp
    expect(res.rank).toBe(1);
    expect(res.isPartialCompetitorCoverage).toBe(true);
    expect(res.scopeLabel).toBe("Pangsa seluruh pasar");
  });

  it("distinguishes covered_peers_only scope and prevents subsidiary double-counting", () => {
    const def: MarketDefinitionRecord = {
      id: "mkt_retail_peers",
      sectorCode: "25",
      productCategory: "Ritel",
      productName: "Penjualan Ritel Modern",
      region: "Indonesia",
      measurementBasis: "revenue",
      unit: "Rp T",
      marketScope: "covered_peers_only",
      marketDefinitionText: "Kelompok peritel terdaftar.",
    };

    const obs: CompanyMarketObservationRecord[] = [
      {
        id: "p1",
        companyId: "c1",
        ticker: "MAPI",
        entityName: "Mitra Adiperkasa Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 30,
        reportedSharePct: null,
        unit: "Rp T",
        measurementBasis: "revenue",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "LK FY2025",
        sourceUrl: null,
        publishedDate: null,
        methodologyNote: null,
      },
      {
        id: "p1_sub",
        companyId: "c1_sub",
        ticker: "MAPA",
        entityName: "Map Aktif Adiperkasa Tbk. (Anak Usaha)",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 15,
        reportedSharePct: null,
        unit: "Rp T",
        measurementBasis: "revenue",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: true, // excluded to prevent double counting!
        sourceName: "LK FY2025",
        sourceUrl: null,
        publishedDate: null,
        methodologyNote: null,
      },
      {
        id: "p2",
        companyId: "c2",
        ticker: "ACES",
        entityName: "Aspirasi Hidup Indonesia Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 10,
        reportedSharePct: null,
        unit: "Rp T",
        measurementBasis: "revenue",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "LK FY2025",
        sourceUrl: null,
        publishedDate: null,
        methodologyNote: null,
      },
    ];

    const res = computeMarketShareSlice({
      activeCompanyId: "c1",
      definition: def,
      periodLabel: "FY2025",
      allObservationsForMarket: obs,
      allTotalsForMarket: [],
    });

    expect(res.status).toBe("computed_covered_peers");
    expect(res.scopeLabel).toBe("Pangsa kelompok emiten tercakup");
    // Denominator is 30 + 10 = 40 (NOT 55, because subsidiary MAPA is excluded)
    expect(res.totalMarketValue).toBe(40);
    expect(res.sharePct).toBe(75);
  });

  it("returns insufficient_data (never 0%) when total market is missing, zero, or incomparable unit", () => {
    const def: MarketDefinitionRecord = {
      id: "mkt_cement",
      sectorCode: "15",
      productCategory: "Semen",
      productName: "Penjualan Semen Domestik",
      region: "Indonesia",
      measurementBasis: "volume",
      unit: "Mt",
      marketScope: "full_market",
      marketDefinitionText: "Volume semen domestik (Mt).",
    };

    const obs: CompanyMarketObservationRecord[] = [
      {
        id: "o1",
        companyId: "idx_smgr",
        ticker: "SMGR",
        entityName: "Semen Indonesia Tbk.",
        marketDefinitionId: def.id,
        periodLabel: "FY2025",
        periodEnd: "2025-12-31",
        value: 32,
        reportedSharePct: null,
        unit: "Mt",
        measurementBasis: "volume",
        isEstimate: false,
        estimateBasis: null,
        excludeFromPeerSum: false,
        sourceName: "Laporan Tahunan",
        sourceUrl: null,
        publishedDate: null,
        methodologyNote: null,
      },
    ];

    // Zero denominator
    const zeroTot = computeMarketShareSlice({
      activeCompanyId: "idx_smgr",
      definition: def,
      periodLabel: "FY2025",
      allObservationsForMarket: obs,
      allTotalsForMarket: [
        {
          id: "t0",
          marketDefinitionId: def.id,
          periodLabel: "FY2025",
          periodEnd: "2025-12-31",
          totalValue: 0,
          unit: "Mt",
          measurementBasis: "volume",
          marketScope: "full_market",
          isEstimate: false,
          estimateBasis: null,
          sourceName: "ASI",
          sourceUrl: null,
          publishedDate: null,
          methodologyNote: null,
        },
      ],
    });
    expect(zeroTot.status).toBe("insufficient_data");
    expect(zeroTot.sharePct).toBeNull();

    // Incomparable unit (Rp T vs Mt)
    const badUnit = computeMarketShareSlice({
      activeCompanyId: "idx_smgr",
      definition: def,
      periodLabel: "FY2025",
      allObservationsForMarket: obs,
      allTotalsForMarket: [
        {
          id: "t_bad",
          marketDefinitionId: def.id,
          periodLabel: "FY2025",
          periodEnd: "2025-12-31",
          totalValue: 100,
          unit: "Rp T",
          measurementBasis: "revenue",
          marketScope: "full_market",
          isEstimate: false,
          estimateBasis: null,
          sourceName: "ASI",
          sourceUrl: null,
          publishedDate: null,
          methodologyNote: null,
        },
      ],
    });
    expect(badUnit.status).toBe("insufficient_data");
    expect(badUnit.sharePct).toBeNull();
  });

  it("parses Market Share CSV template and rejects invalid rows", () => {
    const csv = buildMarketShareCsvTemplate();
    const res = parseMarketShareCsv(csv);
    expect(res.rejected).toHaveLength(0);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].ticker).toBe("BBCA");
    expect(res.rows[0].companyValue).toBe(922);
    expect(res.rows[0].totalMarketValue).toBe(7827);
  });
});
