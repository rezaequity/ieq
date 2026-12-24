import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { companies } from "@/database/schema";
import { getSessionUser, hasRole } from "@/lib/session";
import { recomputeCompanyFinancialRatios } from "@/services/financial-data-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  const { ticker: rawTicker } = await context.params;
  let ticker = rawTicker;
  try {
    ticker = decodeURIComponent(rawTicker);
  } catch {
    ticker = rawTicker;
  }
  const cleanTicker = ticker.trim().toUpperCase();

  try {
    const db = getDb();
    const [company] = await db
      .select({ id: companies.id, primaryTicker: companies.primaryTicker })
      .from(companies)
      .where(eq(companies.primaryTicker, cleanTicker))
      .limit(1);

    if (!company) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Emiten ${cleanTicker} tidak ditemukan.` } },
        { status: 404 }
      );
    }

    const result = await recomputeCompanyFinancialRatios(company.id);
    return NextResponse.json({
      data: {
        ticker: company.primaryTicker,
        ...result,
      },
    });
  } catch (err) {
    console.error("[companies/financials/recompute POST] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal menghitung ulang rasio keuangan." } },
      { status: 500 }
    );
  }
}
