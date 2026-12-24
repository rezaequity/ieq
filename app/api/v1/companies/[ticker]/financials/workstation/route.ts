import { NextResponse } from "next/server";
import { getCompanyFinancialWorkstationData } from "@/services/financial-data-service";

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
  const flowModeRaw = url.searchParams.get("flowMode");
  const flowMode =
    flowModeRaw === "ttm" || flowModeRaw === "annualized" || flowModeRaw === "raw"
      ? flowModeRaw
      : undefined;
  const limitRaw = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(40, limitRaw) : 12;

  try {
    const data = await getCompanyFinancialWorkstationData(ticker, {
      frequency,
      view,
      currency,
      flowMode,
      limit,
    });
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Emiten ${ticker} tidak ditemukan.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[companies/financials/workstation GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat data workstation laporan keuangan." } },
      { status: 500 }
    );
  }
}
