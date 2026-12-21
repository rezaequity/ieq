import { NextResponse } from "next/server";
import { ScoringValidationError } from "@/lib/scoring-engine";
import { runScreenerPreview } from "@/services/screener-service";
import { screenerPreviewRequestSchema } from "@/validations/screener";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const parsed = screenerPreviewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid screener preview parameters.",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  try {
    const data = await runScreenerPreview(parsed.data);
    return NextResponse.json({ data });
  } catch (err) {
    if (err instanceof ScoringValidationError) {
      return NextResponse.json(
        { error: { code: "SCORING_VALIDATION_ERROR", message: err.message } },
        { status: 422 }
      );
    }
    console.error("[POST /api/v1/screener/preview] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to execute screening preview." } },
      { status: 500 }
    );
  }
}
