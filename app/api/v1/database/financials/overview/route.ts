import { NextResponse } from "next/server";
import { getCentralDatabaseFinancialOverview } from "@/services/financial-data-service";

export async function GET() {
  try {
    const data = await getCentralDatabaseFinancialOverview();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[database/financials/overview GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat ringkasan Central Financial Database." } },
      { status: 500 }
    );
  }
}
