import { describe, expect, it } from "vitest";
import {
  buildHospitalMarketShareView,
  CORE_PEERS_TOTAL_OUTPATIENT_2025,
  CORE_PEERS_TOTAL_REVENUE_2025_BN,
  EXTENDED_PEERS_TOTAL_REVENUE_2025_BN,
  HOSPITAL_ISSUERS,
  HOSPITAL_SPECIALTY_METRICS,
  isHospitalIndustryTicker,
  PRIORITY_SPECIALTIES,
} from "@/lib/hospital-market-share";

describe("hospital-market-share: 14 Indonesian Hospital Issuers", () => {
  it("covers all 14 IDX hospital issuers and 12 priority specialties", () => {
    expect(HOSPITAL_ISSUERS).toHaveLength(14);
    expect(PRIORITY_SPECIALTIES).toHaveLength(12);
    const tickers = HOSPITAL_ISSUERS.map((h) => h.ticker);
    expect(tickers).toEqual([
      "SILO",
      "HEAL",
      "MIKA",
      "SRAJ",
      "PRAY",
      "SAME",
      "BMHS",
      "MTMH",
      "RSGK",
      "JECX",
      "DKHH",
      "RSCH",
      "CARE",
      "PRIM",
    ]);
    expect(isHospitalIndustryTicker("SRAJ")).toBe(true);
    expect(isHospitalIndustryTicker("IDX:SILO")).toBe(true);
    expect(isHospitalIndustryTicker("BBCA")).toBe(false);
  });

  it("computes exact FY 2025 Core Peer Share, Extended Peer Share, and National Unit Share", () => {
    const sraj = buildHospitalMarketShareView("SRAJ");
    expect(sraj).not.toBeNull();
    expect(sraj!.corePeersTotalRevenue2025Bn).toBe(CORE_PEERS_TOTAL_REVENUE_2025_BN);
    expect(sraj!.extendedPeersTotalRevenue2025Bn).toBe(EXTENDED_PEERS_TOTAL_REVENUE_2025_BN);
    expect(sraj!.corePeerRevenueSharePct).toBe(8.03);
    expect(sraj!.extendedPeerRevenueSharePct).toBe(7.14);
    expect(sraj!.nationalUnitSharePct).toBe(0.21);

    const silo = buildHospitalMarketShareView("SILO")!;
    expect(silo.corePeerRevenueSharePct).toBe(39.85);
    expect(silo.extendedPeerRevenueSharePct).toBe(35.44);
    expect(silo.nationalUnitSharePct).toBe(1.25);

    const heal = buildHospitalMarketShareView("HEAL")!;
    expect(heal.corePeerRevenueSharePct).toBe(22.13);
    expect(heal.extendedPeerRevenueSharePct).toBe(19.68);
    expect(heal.nationalUnitSharePct).toBe(1.58);

    const mika = buildHospitalMarketShareView("MIKA")!;
    expect(mika.corePeerRevenueSharePct).toBe(16.65);
    expect(mika.extendedPeerRevenueSharePct).toBe(14.81);
    expect(mika.nationalUnitSharePct).toBe(0.97);

    const bmhs = buildHospitalMarketShareView("BMHS")!;
    expect(bmhs.corePeerRevenueSharePct).toBeNull();
    expect(bmhs.extendedPeerRevenueSharePct).toBe(4.45);
    expect(bmhs.nationalUnitSharePct).toBeNull();

    const dkhh = buildHospitalMarketShareView("DKHH")!;
    expect(dkhh.extendedPeerRevenueSharePct).toBeNull();
    expect(dkhh.nationalUnitSharePct).toBe(0.09);

    const care = buildHospitalMarketShareView("CARE")!;
    expect(care.corePeerRevenueSharePct).toBeNull();
    expect(care.extendedPeerRevenueSharePct).toBeNull();
    expect(care.nationalUnitSharePct).toBeNull();
  });

  it("enforces anti-double counting by excluding RSGK from peer & national aggregations", () => {
    const rsgk = buildHospitalMarketShareView("RSGK")!;
    expect(rsgk.activeIssuer.excludedFromPeerSum).toBe(true);
    expect(rsgk.activeIssuer.revenue2025Bn).toBe(470);
    expect(rsgk.corePeerRevenueSharePct).toBeNull();
    expect(rsgk.extendedPeerRevenueSharePct).toBeNull();
    expect(rsgk.nationalUnitSharePct).toBeNull();

    // Verify RSGK is excluded in Extended benchmark & National Unit benchmark
    const rsgkExtRow = rsgk.revenueExtendedBenchmark2025.find((r) => r.ticker === "RSGK");
    expect(rsgkExtRow?.excludedFromPeerSum).toBe(true);
    expect(rsgkExtRow?.sharePct).toBeNull();
  });

  it("computes Historical 2023–2025 Core Peer shares and percentage-point deltas accurately", () => {
    const silo = buildHospitalMarketShareView("SILO")!;
    const siloHist = silo.historicalCorePeers.find((h) => h.ticker === "SILO")!;
    expect(siloHist.points.map((p) => p.corePeerSharePct)).toEqual([41.27, 40.76, 39.85]);
    expect(siloHist.points[1].deltaPpVsPrior).toBe(-0.51);
    expect(siloHist.points[2].deltaPpVsPrior).toBe(-0.91);
    expect(siloHist.twoYearDeltaPp).toBe(-1.42);

    const prayHist = silo.historicalCorePeers.find((h) => h.ticker === "PRAY")!;
    expect(prayHist.points.map((p) => p.corePeerSharePct)).toEqual([6.78, 7.02, 7.56]);
    expect(prayHist.twoYearDeltaPp).toBe(0.78);
  });

  it("keeps operating beds strictly separated from max capacity and verifies outpatient share", () => {
    const heal = buildHospitalMarketShareView("HEAL")!;
    // Operating beds ONLY includes HEAL, SILO, MIKA, SRAJ (8666+4310+4248+864 = 18088)
    expect(heal.operatingBedsPeerTotal).toBe(18088);
    // PRAY (>3000 capacity) and SAME (1428 max capacity) must NOT have operating bed share
    expect(heal.operatingBedsBenchmark2025.find((r) => r.ticker === "PRAY")?.sharePct).toBeNull();
    expect(heal.operatingBedsBenchmark2025.find((r) => r.ticker === "SAME")?.sharePct).toBeNull();

    // Outpatient visits Core Peers total 19,502,829
    expect(heal.corePeersTotalOutpatient2025).toBe(CORE_PEERS_TOTAL_OUTPATIENT_2025);
    expect(heal.outpatientCoreBenchmark2025.find((r) => r.ticker === "HEAL")?.sharePct).toBe(46.08);
    expect(heal.outpatientCoreBenchmark2025.find((r) => r.ticker === "SILO")?.sharePct).toBe(22.3);
    expect(heal.outpatientCoreBenchmark2025.find((r) => r.ticker === "MIKA")?.sharePct).toBe(14.87);
    expect(heal.outpatientCoreBenchmark2025.find((r) => r.ticker === "MIKA")?.isEstimateOrRounded).toBe(true);

    // Specialty metrics & Oncology N/A integrity
    expect(HOSPITAL_SPECIALTY_METRICS).toHaveLength(13);
    const oncologyAudit = heal.auditTrail.find((a) => a.metric.includes("Oncology"));
    expect(oncologyAudit?.percentage).toBe("N/A");
    expect(oncologyAudit?.shareType).toBe("na");
  });
});
