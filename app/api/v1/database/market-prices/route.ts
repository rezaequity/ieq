import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  buildEodMarketCsvTemplate,
  getEodMarketOverview,
  previewOrCommitEodMarketPrices,
} from "@/services/market-data-service";

const manualRowSchema = z.object({
  rowNumber: z.number().int().min(1).default(1),
  ticker: z.string().min(1).max(32),
  asOfDate: z.string().min(8).max(16),
  closePrice: z.number().nullable(),
  sharesOutstanding: z.number().nullable().optional(),
  marketCap: z.number().nullable().optional(),
  currency: z.string().min(3).max(6).default("IDR"),
  sourceName: z.string().max(160).nullable().optional(),
  avgDailyTurnover30d: z.number().nullable().optional(),
});

const postSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  csvText: z.string().max(1_000_000).optional(),
  manualRows: z.array(manualRowSchema).max(500).optional(),
  defaultSourceName: z.string().max(160).optional(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("template") === "1") {
    const csv = buildEodMarketCsvTemplate();
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="eod_market_prices_template.csv"',
      },
    });
  }

  try {
    const data = await getEodMarketOverview();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[database/market-prices GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat data harga pasar EOD." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Hanya Researcher atau Admin yang dapat mengimpor data harga pasar EOD.",
        },
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Format data EOD tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await previewOrCommitEodMarketPrices({
      mode: parsed.data.mode,
      csvText: parsed.data.csvText,
      manualRows: parsed.data.manualRows?.map((r) => ({
        rowNumber: r.rowNumber,
        ticker: r.ticker,
        asOfDate: r.asOfDate,
        closePrice: r.closePrice,
        sharesOutstanding: r.sharesOutstanding ?? null,
        marketCap: r.marketCap ?? null,
        currency: r.currency,
        sourceName: r.sourceName ?? null,
        avgDailyTurnover30d: r.avgDailyTurnover30d ?? null,
      })),
      defaultSourceName: parsed.data.defaultSourceName,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("[database/market-prices POST] error:", err);
    return NextResponse.json(
      {
        error: {
          code: "EOD_IMPORT_ERROR",
          message: err instanceof Error ? err.message : "Gagal memproses impor harga EOD.",
        },
      },
      { status: 500 }
    );
  }
}
