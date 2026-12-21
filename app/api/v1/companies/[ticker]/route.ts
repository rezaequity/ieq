import { NextResponse } from "next/server";
import { getCompanyDetail } from "@/services/universe-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await context.params;
  if (!/^[A-Za-z0-9]{2,8}$/.test(ticker)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid ticker format." } },
      { status: 400 }
    );
  }

  try {
    const detail = await getCompanyDetail(ticker);
    if (!detail) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: detail });
  } catch (err) {
    console.error("[companies/:ticker] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load company intelligence." } },
      { status: 500 }
    );
  }
}
