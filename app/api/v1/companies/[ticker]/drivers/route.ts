import { NextResponse } from "next/server";
import { getCompanyDriversAndBusiness } from "@/services/company-intelligence-service";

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
    const data = await getCompanyDriversAndBusiness(ticker);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[companies/:ticker/drivers] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load company drivers." } },
      { status: 500 }
    );
  }
}
