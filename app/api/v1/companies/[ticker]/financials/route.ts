import { NextResponse } from "next/server";
import { getCompanyFinancials } from "@/services/company-intelligence-service";
import { companyFinancialsQuerySchema } from "@/validations/financials";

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
  if (!/^[A-Za-z0-9:._-]{2,24}$/.test(ticker)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid ticker format." } },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const parsed = companyFinancialsQuerySchema.safeParse(
    Object.fromEntries(url.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid financial query parameters.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const data = await getCompanyFinancials(ticker, parsed.data);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[companies/:ticker/financials] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load company financials." } },
      { status: 500 }
    );
  }
}
