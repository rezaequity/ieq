import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { buildMarketShareCsvTemplate, type MarketMeasurementBasis, type MarketScopeType } from "@/lib/market-share";
import { getSessionUser, hasRole } from "@/lib/session";
import {
  getCompanyMarketSharePayload,
  importMarketShareCsvText,
  upsertMarketShareObservation,
} from "@/services/market-share-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const url = new URL(request.url);
  if (url.searchParams.get("template") === "csv") {
    return new NextResponse(buildMarketShareCsvTemplate(), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ieq-market-share-template.csv"',
      },
    });
  }

  const { ticker } = await context.params;
  const cleanTicker = decodeURIComponent(ticker).trim().toUpperCase();

  const comp = await env.DB.prepare(
    `SELECT c.id, c.primary_ticker AS primaryTicker, c.official_name AS officialName,
            s.sector_code AS sectorCode, s.sector_name AS sectorName
     FROM companies c
     LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
     WHERE UPPER(c.primary_ticker) = ?
     LIMIT 1`
  )
    .bind(cleanTicker)
    .first<{
      id: string;
      primaryTicker: string;
      officialName: string;
      sectorCode: string | null;
      sectorName: string | null;
    }>();

  if (!comp) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Emiten ${cleanTicker} tidak ditemukan.` } },
      { status: 404 }
    );
  }

  const payload = await getCompanyMarketSharePayload({
    companyId: comp.id,
    ticker: comp.primaryTicker,
    officialName: comp.officialName,
    sectorCode: comp.sectorCode,
    sectorName: comp.sectorName,
  });

  return NextResponse.json({ data: payload });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const user = await getSessionUser(request);
  if (!user || !hasRole(user, ["admin", "researcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Akses admin/researcher diperlukan untuk mengelola data pangsa pasar." } },
      { status: 403 }
    );
  }

  const { ticker } = await context.params;
  const cleanTicker = decodeURIComponent(ticker).trim().toUpperCase();
  const comp = await env.DB.prepare(
    `SELECT c.id, c.primary_ticker AS primaryTicker, c.official_name AS officialName,
            s.sector_code AS sectorCode
     FROM companies c
     LEFT JOIN company_latest_snapshots s ON s.company_id = c.id
     WHERE UPPER(c.primary_ticker) = ?
     LIMIT 1`
  )
    .bind(cleanTicker)
    .first<{
      id: string;
      primaryTicker: string;
      officialName: string;
      sectorCode: string | null;
    }>();

  if (!comp) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Emiten ${cleanTicker} tidak ditemukan.` } },
      { status: 404 }
    );
  }

  try {
    const body = (await request.json()) as {
      mode?: "single" | "csv";
      csvText?: string;
      productCategory?: string;
      productName?: string;
      region?: string;
      measurementBasis?: MarketMeasurementBasis;
      unit?: string;
      marketScope?: MarketScopeType;
      marketDefinitionText?: string;
      periodLabel?: string;
      periodEnd?: string;
      entityTicker?: string | null;
      entityName?: string;
      isCompetitorEntry?: boolean;
      companyValue?: number | null;
      reportedSharePct?: number | null;
      totalMarketValue?: number | null;
      isEstimate?: boolean;
      estimateBasis?: string | null;
      excludeFromPeerSum?: boolean;
      sourceName?: string;
      sourceUrl?: string | null;
      publishedDate?: string | null;
      methodologyNote?: string | null;
    };

    if (body.mode === "csv" || (typeof body.csvText === "string" && body.csvText.trim().length > 0)) {
      const res = await importMarketShareCsvText(body.csvText ?? "");
      return NextResponse.json({ data: res }, { status: 200 });
    }

    if (!body.productName?.trim() || !body.region?.trim() || !body.unit?.trim() || !body.periodLabel?.trim() || !body.sourceName?.trim()) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Nama produk/jasa, wilayah, satuan, periode, dan sumber wajib diisi.",
          },
        },
        { status: 400 }
      );
    }

    if (
      (body.companyValue === null || body.companyValue === undefined) &&
      (body.reportedSharePct === null || body.reportedSharePct === undefined)
    ) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Isi nilai produk/jasa emiten atau pangsa yang dilaporkan langsung oleh sumber.",
          },
        },
        { status: 400 }
      );
    }

    let targetCompanyId: string | null = comp.id;
    let targetTicker: string | null = comp.primaryTicker;
    let targetEntityName = comp.officialName;

    if (body.isCompetitorEntry) {
      targetEntityName = (body.entityName ?? "").trim();
      if (!targetEntityName) {
        return NextResponse.json(
          { error: { code: "BAD_REQUEST", message: "Nama pesaing wajib diisi." } },
          { status: 400 }
        );
      }
      targetTicker = body.entityTicker?.trim().toUpperCase() || null;
      targetCompanyId = null;
      if (targetTicker) {
        const peerRow = await env.DB.prepare(
          `SELECT id FROM companies WHERE UPPER(primary_ticker) = ? LIMIT 1`
        )
          .bind(targetTicker)
          .first<{ id: string }>();
        targetCompanyId = peerRow?.id ?? null;
      }
    }

    const saved = await upsertMarketShareObservation({
      sectorCode: comp.sectorCode,
      productCategory: body.productCategory?.trim() || body.productName.trim(),
      productName: body.productName.trim(),
      region: body.region.trim(),
      measurementBasis: body.measurementBasis ?? "volume",
      unit: body.unit.trim(),
      marketScope: body.marketScope ?? "full_market",
      marketDefinitionText:
        body.marketDefinitionText?.trim() ||
        `${body.productName.trim()} (${body.region.trim()}) dalam ${body.unit.trim()}`,
      periodLabel: body.periodLabel.trim(),
      periodEnd: body.periodEnd?.trim() || new Date().toISOString().slice(0, 10),
      companyId: targetCompanyId,
      ticker: targetTicker,
      entityName: targetEntityName,
      companyValue: body.companyValue ?? null,
      reportedSharePct: body.reportedSharePct ?? null,
      totalMarketValue: body.totalMarketValue ?? null,
      isEstimate: Boolean(body.isEstimate),
      estimateBasis: body.estimateBasis ?? null,
      excludeFromPeerSum: Boolean(body.excludeFromPeerSum),
      sourceName: body.sourceName.trim(),
      sourceUrl: body.sourceUrl ?? null,
      publishedDate: body.publishedDate ?? null,
      methodologyNote: body.methodologyNote ?? null,
    });

    return NextResponse.json({ data: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan data pangsa pasar.";
    return NextResponse.json(
      { error: { code: "MARKET_SHARE_SAVE_FAILED", message } },
      { status: 400 }
    );
  }
}
