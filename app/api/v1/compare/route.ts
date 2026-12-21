import { NextResponse } from "next/server";
import { executeComparison, getComparisonDirectory } from "@/services/comparison-service";
import { compareRequestSchema } from "@/validations/valuation";

export async function GET() {
  try {
    const directory = await getComparisonDirectory();
    return NextResponse.json({ data: directory });
  } catch (err) {
    console.error("[GET /api/v1/compare] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load comparison directory." } },
      { status: 500 }
    );
  }
}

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

  const parsed = compareRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid comparison request parameters.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await executeComparison(parsed.data);
    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("[POST /api/v1/compare] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to execute comparison." } },
      { status: 500 }
    );
  }
}
