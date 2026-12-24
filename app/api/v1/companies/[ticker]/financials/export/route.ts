import { NextResponse } from "next/server";
import {
  buildWorkstationExportCsv,
  getCompanyFinancialWorkstationData,
} from "@/services/financial-data-service";
import type { DisplayScale } from "@/lib/financial-engine";

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker: rawTicker } = await context.params;
  let ticker = rawTicker;
  try {
    ticker = decodeURIComponent(rawTicker);
  } catch {
    ticker = rawTicker;
  }
  const url = new URL(request.url);
  const frequency = (url.searchParams.get("frequency") ?? "quarterly") as "annual" | "quarterly" | "ttm" | "ytd";
  const view = (url.searchParams.get("view") ?? "standardized") as "reported" | "standardized";
  const currency = (url.searchParams.get("currency") ?? "reported") as "reported" | "IDR" | "USD";
  const statementRaw = (url.searchParams.get("statement") ?? "IS").toUpperCase();
  const statement = (["IS", "BS", "CF", "RATIOS"].includes(statementRaw) ? statementRaw : "IS") as
    | "IS"
    | "BS"
    | "CF"
    | "RATIOS";
  const flowModeRaw = url.searchParams.get("flowMode");
  const flowMode =
    flowModeRaw === "ttm" || flowModeRaw === "annualized" || flowModeRaw === "raw"
      ? flowModeRaw
      : undefined;
  const scale = (url.searchParams.get("scale") ?? "B") as DisplayScale;
  const lang = (url.searchParams.get("lang") ?? "id") === "en" ? "en" : "id";

  const payload = await getCompanyFinancialWorkstationData(ticker, {
    frequency,
    view,
    currency,
    flowMode,
    limit: 24,
  });
  if (!payload) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Emiten tidak ditemukan." } }, { status: 404 });
  }

  const csv = buildWorkstationExportCsv({ payload, statement, scale, lang });
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${payload.company.primaryTicker}_${statement}_${frequency}_${scale}.csv"`,
    },
  });
}
