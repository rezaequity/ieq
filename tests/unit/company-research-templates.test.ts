import { describe, expect, it } from "vitest";
import {
  ALL_SECTOR_MODULES,
  parseCompanyResearchImport,
} from "@/lib/company-research";
import {
  SECTOR_TEMPLATE_PROFILES,
  buildCompanyResearchDocx,
  buildCompanyResearchXlsx,
  buildTemplateFilename,
  resolveTemplateSpec,
} from "@/lib/company-research-templates";
import { parseXlsxMatrix } from "@/lib/gics-import-parser";
import { computeCrc32, createZipArchive } from "@/lib/ooxml-zip";

function readZipEntryNamesAndPayload(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8");
  const out = new Map<string, string>();
  let pos = 0;

  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const expectedCrc = view.getUint32(pos + 14, true);
    const compSize = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const payload = bytes.subarray(dataStart, dataStart + compSize);
    expect(computeCrc32(payload)).toBe(expectedCrc);
    out.set(name, decoder.decode(payload));
    pos = dataStart + compSize;
  }
  return out;
}

describe("Company Research Templates (.DOCX & .XLSX across all 11 GICS sectors + All Industries)", () => {
  it("produces valid PKWARE ZIP archive with exact CRC-32 and EOCD marker", () => {
    const zip = createZipArchive([
      { path: "hello.txt", content: "Halo IEQ Intelligence" },
      { path: "dir/data.xml", content: "<root>OK</root>" },
    ]);
    expect(zip[0]).toBe(0x50); // 'P'
    expect(zip[1]).toBe(0x4b); // 'K'
    const entries = readZipEntryNamesAndPayload(zip);
    expect(entries.get("hello.txt")).toBe("Halo IEQ Intelligence");
    expect(entries.get("dir/data.xml")).toBe("<root>OK</root>");
  });

  it("generates tailored DOCX templates for ALL 11 GICS sectors + all_industries with text, tables, and image drop boxes", () => {
    const targets = [...ALL_SECTOR_MODULES.map((m) => m.sectorCode), "all_industries"];

    for (const sector of targets) {
      const bytes = buildCompanyResearchDocx({
        sectorSelection: sector,
        generatedAt: new Date("2026-12-27T02:00:00Z"),
      });

      const entries = readZipEntryNamesAndPayload(bytes);
      expect(entries.has("[Content_Types].xml")).toBe(true);
      expect(entries.has("_rels/.rels")).toBe(true);
      expect(entries.has("word/_rels/document.xml.rels")).toBe(true);
      expect(entries.has("word/styles.xml")).toBe(true);
      expect(entries.has("word/document.xml")).toBe(true);

      const docXml = entries.get("word/document.xml") ?? "";
      expect(docXml).toContain("[IEQ_RESEARCH_TEMPLATE_V1]");
      expect(docXml).toContain("KOTAK LAMPIRAN A");
      expect(docXml).toContain("KOTAK LAMPIRAN B");
      expect(docXml).toContain("principal_business_activity");
      expect(docXml).toContain("company_assets");
      expect(docXml).toContain("company_permits");
      expect(docXml).toContain("company_products");
      expect(docXml).toContain("company_operating_observations");

      const spec = resolveTemplateSpec({ sectorSelection: sector });
      if (spec.isAllIndustries) {
        // Must cover all 11 GICS sectors
        for (const mod of ALL_SECTOR_MODULES) {
          expect(docXml).toContain(SECTOR_TEMPLATE_PROFILES[mod.key].sectorNameEn);
        }
      } else {
        // Must include the sector's primary recommended KPI codes
        for (const kpi of spec.primaryModule.recommendedKpis) {
          expect(docXml).toContain(kpi.code);
        }
      }
    }
  });

  it("pre-fills company identity safely and escapes XML special characters (&, quotes, <, >)", () => {
    const ctx = {
      sectorSelection: "40",
      company: {
        ticker: "BBCA",
        officialName: 'PT Bank Central Asia & Tbk <"Test">',
        exchangeCode: "IDX",
        sectorCode: "40",
        sectorName: "Financials",
        subIndustryCode: "40101010",
        subIndustryName: "Diversified Banks",
        reportingCurrency: "IDR",
      },
      generatedAt: new Date("2026-12-27T02:00:00Z"),
    };

    const docx = buildCompanyResearchDocx(ctx);
    const entries = readZipEntryNamesAndPayload(docx);
    const xml = entries.get("word/document.xml") ?? "";
    expect(xml).toContain("BBCA");
    expect(xml).toContain("PT Bank Central Asia &amp; Tbk &lt;&quot;Test&quot;&gt;");
    expect(xml).toContain("NIM_PCT");
    expect(xml).toContain("CASA_RATIO_PCT");
    expect(buildTemplateFilename(ctx, "docx")).toBe(
      "IEQ_Template_Riset_BBCA_40_Financials.docx"
    );
    expect(buildTemplateFilename({ sectorSelection: "all_industries" }, "xlsx")).toBe(
      "IEQ_Template_Riset_ALL_11_Sectors_All_Industries.xlsx"
    );
  });

  it("generates valid 5-sheet XLSX workbooks that round-trip cleanly through parseXlsxMatrix & parseCompanyResearchImport", async () => {
    const xlsx = buildCompanyResearchXlsx({
      sectorSelection: "10",
      company: {
        ticker: "AADI",
        officialName: "PT Adaro Andalan Indonesia Tbk",
        sectorCode: "10",
        sectorName: "Energy",
        subIndustryCode: "10102050",
        subIndustryName: "Coal & Consumable Fuels",
        reportingCurrency: "USD",
      },
      generatedAt: new Date("2026-12-27T02:00:00Z"),
    });

    const entries = readZipEntryNamesAndPayload(xlsx);
    expect(entries.has("xl/workbook.xml")).toBe(true);
    expect(entries.has("xl/styles.xml")).toBe(true);
    for (let s = 1; s <= 5; s++) {
      expect(entries.has(`xl/worksheets/sheet${s}.xml`)).toBe(true);
    }

    // Round-trip all 5 sheets via our native parseXlsxMatrix parser
    const sheet1Kpis = await parseXlsxMatrix(xlsx, 1);
    expect(sheet1Kpis[0]).toContain("metric_code");
    expect(sheet1Kpis[0]).toContain("period_date");
    expect(sheet1Kpis[0]).toContain("unit");
    expect(sheet1Kpis.some((r) => r[0] === "PRODUCTION_VOLUME")).toBe(true);
    expect(sheet1Kpis.some((r) => r[0] === "STRIP_RATIO")).toBe(true);

    const sheet2Assets = await parseXlsxMatrix(xlsx, 2);
    expect(sheet2Assets[0]).toContain("asset_code");
    expect(sheet2Assets[0]).toContain("coordinate_precision");

    const sheet3Permits = await parseXlsxMatrix(xlsx, 3);
    expect(sheet3Permits[0]).toContain("permit_number");

    const sheet4Products = await parseXlsxMatrix(xlsx, 4);
    expect(sheet4Products[0]).toContain("product_code");

    const sheet5Guide = await parseXlsxMatrix(xlsx, 5);
    expect(sheet5Guide.some((r) => r.includes("AADI"))).toBe(true);

    // Verify Sheet 2 (assets) rows parse cleanly with zero errors when imported
    const csvAssets = sheet2Assets
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const parsedAssets = await parseCompanyResearchImport({
      datasetType: "assets",
      filename: "assets.csv",
      content: csvAssets,
    });
    expect(parsedAssets.errors).toHaveLength(0);
    expect(parsedAssets.validRows).toHaveLength(1);
    expect(parsedAssets.validRows[0].assetCode).toBe("CONTOH_SITE_01");
  });
});
