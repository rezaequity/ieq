import { NextResponse } from "next/server";
import { getCompanyResearchWorkspaceData } from "@/services/company-research-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await context.params;
  try {
    const data = await getCompanyResearchWorkspaceData(ticker);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Emiten ${ticker} tidak ditemukan.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[companies/research GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat data riset perusahaan." } },
      { status: 500 }
    );
  }
}
