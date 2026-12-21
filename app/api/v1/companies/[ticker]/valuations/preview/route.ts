import { NextResponse } from "next/server";
import { ValuationValidationError } from "@/lib/valuation-engine";
import { runCompanyValuationPreview } from "@/services/valuation-service";
import { valuationRequestSchema } from "@/validations/valuation";

export async function POST(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await context.params;
  if (!/^[A-Za-z0-9]{2,8}$/.test(ticker)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid ticker format." } },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const parsed = valuationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid valuation model parameters.",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  try {
    const preview = await runCompanyValuationPreview(ticker, parsed.data);
    if (!preview) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: preview });
  } catch (err) {
    if (err instanceof ValuationValidationError) {
      return NextResponse.json(
        { error: { code: "VALUATION_GUARD_ERROR", message: err.message } },
        { status: 422 }
      );
    }
    console.error("[POST /api/v1/companies/:ticker/valuations/preview] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to run valuation calculation." } },
      { status: 500 }
    );
  }
}
