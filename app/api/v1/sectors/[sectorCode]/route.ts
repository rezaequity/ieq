import { NextResponse } from "next/server";
import { getSectorIntelligence } from "@/services/driver-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sectorCode: string }> }
) {
  const { sectorCode } = await context.params;
  if (!/^\d{2}$/.test(sectorCode)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Sector code must be 2 digits." } },
      { status: 400 }
    );
  }

  try {
    const data = await getSectorIntelligence(sectorCode);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Sector ${sectorCode} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[sectors/:sectorCode] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load sector intelligence." } },
      { status: 500 }
    );
  }
}
