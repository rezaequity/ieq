import { describe, expect, it } from "vitest";
import { buildHospitalMarketShareView } from "@/lib/hospital-market-share";
import { getSectorMarketTemplates } from "@/lib/market-share";
import {
  buildGenericMarketShareExportSvg,
  buildHospitalMarketShareExportSvg,
  buildSinglePagePdfFromJpeg,
} from "@/lib/market-share-export";

describe("market-share-export: PNG SVG builder & binary PDF 1.4 generator", () => {
  it("builds valid SVG export for Hospital Market Share (SRAJ & RSGK excluded)", () => {
    const sraj = buildHospitalMarketShareView("SRAJ")!;
    const doc = buildHospitalMarketShareExportSvg({
      view: sraj,
      subViewLabel: "Overview",
      peerScope: "core",
      benchmarkTitle: "Competitor Benchmark — Core Peers Revenue FY 2025",
      benchmarkRows: sraj.revenueCoreBenchmark2025,
      benchmarkDenominator: "Total 6 Core Peers: Rp32.236,60 M",
      classificationLabel: "Listed Peer Share",
    });

    expect(doc.svg).toContain("<svg");
    expect(doc.svg).toContain("SRAJ");
    expect(doc.svg).toContain("8,03%");
    expect(doc.svg).toContain("7,14%");
    expect(doc.svg).toContain("0,21%");
    expect(doc.svg).toContain("Oncology Market Share Aktual: Data belum tersedia");
    expect(doc.filenameBase).toBe("SRAJ_MarketShare_Overview_FY2025");

    const rsgk = buildHospitalMarketShareView("RSGK")!;
    const rsgkDoc = buildHospitalMarketShareExportSvg({
      view: rsgk,
      subViewLabel: "Overview",
      peerScope: "extended",
      benchmarkTitle: "Extended Peers FY 2025",
      benchmarkRows: rsgk.revenueExtendedBenchmark2025,
      benchmarkDenominator: "Total Extended Peers: Rp36.252,10 M",
      classificationLabel: "Listed Peer Share",
    });
    expect(rsgkDoc.svg).toContain("Excluded");
  });

  it("builds valid SVG export for Generic 11-sector empty state", () => {
    const doc = buildGenericMarketShareExportSvg({
      payload: {
        companyId: "idx_bbca",
        ticker: "BBCA",
        officialName: "Bank Central Asia Tbk.",
        sectorCode: "40",
        sectorName: "Financials",
        definitions: [],
        slices: [],
        sectorTemplates: getSectorMarketTemplates("40"),
        hospitalMarketShare: null,
      },
      activeSlice: null,
    });

    expect(doc.svg).toContain("<svg");
    expect(doc.svg).toContain("BBCA");
    expect(doc.svg).toContain("Data Belum Cukup");
    expect(doc.filenameBase).toContain("BBCA_MarketShare_Status_");
  });

  it("produces a structurally valid ISO PDF 1.4 binary with embedded JPEG XObject", () => {
    const dummyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdf = buildSinglePagePdfFromJpeg(dummyJpeg, 2400, 1500);
    const text = new TextDecoder("latin1").decode(pdf);

    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/Type /Catalog");
    expect(text).toContain("/Subtype /Image");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("/Width 2400 /Height 1500");
    expect(text).toContain("xref\n0 6\n");
    expect(text).toContain("startxref\n");
    expect(text.endsWith("%%EOF\n")).toBe(true);
  });
});
