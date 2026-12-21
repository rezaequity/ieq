import { NextResponse } from "next/server";
import { getIndustryIntelligence } from "@/services/driver-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!/^\d{6}(\d{2})?$/.test(code)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Industry code must be 6 or 8 digits." } },
      { status: 400 }
    );
  }

  try {
    const data = await getIndustryIntelligence(code);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Industry ${code} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[industries/:code] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load industry intelligence." } },
      { status: 500 }
    );
  }
}
