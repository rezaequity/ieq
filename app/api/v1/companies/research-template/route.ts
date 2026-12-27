import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { companies, companyLatestSnapshots } from "@/database/schema";
import {
  buildCompanyResearchDocx,
  buildCompanyResearchXlsx,
  buildTemplateFilename,
  resolveTemplateSpec,
  type ResearchTemplateContext,
} from "@/lib/company-research-templates";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const formatRaw = (url.searchParams.get("format") ?? "docx").trim().toLowerCase();
    const format: "docx" | "xlsx" = formatRaw === "xlsx" ? "xlsx" : "docx";
    const sectorParam = (url.searchParams.get("sector") ?? "all_industries").trim();
    const industryParam = url.searchParams.get("industry")?.trim() || null;
    const tickerParam = url.searchParams.get("ticker")?.trim().toUpperCase() || null;

    let companyCtx: ResearchTemplateContext["company"] = null;
    let effectiveSector = sectorParam;

    if (tickerParam) {
      try {
        const db = getDb();
        const [comp] = await db
          .select({
            id: companies.id,
            primaryTicker: companies.primaryTicker,
            officialName: companies.officialName,
            reportingCurrency: companies.reportingCurrency,
          })
          .from(companies)
          .where(eq(companies.primaryTicker, tickerParam))
          .limit(1);

        if (comp) {
          const [snap] = await db
            .select({
              exchangeCode: companyLatestSnapshots.exchangeCode,
              sectorCode: companyLatestSnapshots.sectorCode,
              sectorName: companyLatestSnapshots.sectorName,
              industryGroupCode: companyLatestSnapshots.industryGroupCode,
              industryCode: companyLatestSnapshots.industryCode,
              subIndustryCode: companyLatestSnapshots.subIndustryCode,
              subIndustryName: companyLatestSnapshots.subIndustryName,
              accountingArchetype: companyLatestSnapshots.accountingArchetype,
            })
            .from(companyLatestSnapshots)
            .where(eq(companyLatestSnapshots.companyId, comp.id))
            .limit(1);

          companyCtx = {
            ticker: comp.primaryTicker,
            officialName: comp.officialName,
            exchangeCode: snap?.exchangeCode ?? "IDX",
            sectorCode: snap?.sectorCode ?? null,
            sectorName: snap?.sectorName ?? null,
            industryGroupCode: snap?.industryGroupCode ?? null,
            industryCode: snap?.industryCode ?? null,
            subIndustryCode: snap?.subIndustryCode ?? null,
            subIndustryName: snap?.subIndustryName ?? null,
            accountingArchetype: snap?.accountingArchetype ?? null,
            reportingCurrency: comp.reportingCurrency ?? "IDR",
          };

          if (
            (!sectorParam || sectorParam.toLowerCase() === "auto") &&
            snap?.sectorCode
          ) {
            effectiveSector = snap.sectorCode;
          }
        } else {
          companyCtx = {
            ticker: tickerParam,
            officialName: "",
            exchangeCode: "IDX",
            reportingCurrency: "IDR",
          };
        }
      } catch (lookupErr) {
        console.warn("[research-template] ticker lookup skipped:", lookupErr);
      }
    }

    const preliminarySpec = resolveTemplateSpec({
      sectorSelection: effectiveSector || "all_industries",
      industryLabel: industryParam,
      company: companyCtx,
    });

    // Pull live GICS industries from D1 so the template appendix covers all industries in the sector (or all 74 industries)
    let dbIndustries: ResearchTemplateContext["dbIndustries"] = [];
    try {
      const sql = preliminarySpec.isAllIndustries
        ? `SELECT s.code AS sectorCode, s.name AS sectorName, i.code AS industryCode, i.name AS industryName,
                  COUNT(sub.code) AS subIndustryCount
           FROM gics_industries i
           JOIN gics_sectors s ON s.code = i.sector_code
           LEFT JOIN gics_sub_industries sub ON sub.industry_code = i.code
           GROUP BY s.code, s.name, i.code, i.name
           ORDER BY s.code ASC, i.code ASC`
        : `SELECT s.code AS sectorCode, s.name AS sectorName, i.code AS industryCode, i.name AS industryName,
                  COUNT(sub.code) AS subIndustryCount
           FROM gics_industries i
           JOIN gics_sectors s ON s.code = i.sector_code
           LEFT JOIN gics_sub_industries sub ON sub.industry_code = i.code
           WHERE s.code = ?
           GROUP BY s.code, s.name, i.code, i.name
           ORDER BY i.code ASC`;

      const stmt = preliminarySpec.isAllIndustries
        ? env.DB.prepare(sql)
        : env.DB.prepare(sql).bind(preliminarySpec.primaryModule.sectorCode);

      const res = await stmt.all<{
        sectorCode: string;
        sectorName: string;
        industryCode: string;
        industryName: string;
        subIndustryCount: number;
      }>();
      dbIndustries = res.results ?? [];
    } catch (indErr) {
      console.warn("[research-template] GICS industry query fallback:", indErr);
    }

    const ctx: ResearchTemplateContext = {
      sectorSelection: effectiveSector || "all_industries",
      industryLabel: industryParam,
      company: companyCtx,
      dbIndustries,
      generatedAt: new Date(),
    };

    const bytes =
      format === "xlsx"
        ? buildCompanyResearchXlsx(ctx)
        : buildCompanyResearchDocx(ctx);

    const filename = buildTemplateFilename(ctx, format);
    const mimeType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    const arrayBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(arrayBuffer).set(bytes);

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-IEQ-Template-Format": format,
        "X-IEQ-Template-Sector": preliminarySpec.selectionCode,
      },
    });
  } catch (err) {
    console.error("[research-template GET] error:", err);
    return NextResponse.json(
      {
        error: {
          code: "TEMPLATE_ERROR",
          message: "Gagal membuat file template riset perusahaan.",
        },
      },
      { status: 500 }
    );
  }
}
