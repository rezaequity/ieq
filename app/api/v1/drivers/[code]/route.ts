import { NextResponse } from "next/server";
import { getDriverDetail } from "@/services/driver-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!/^[A-Za-z0-9_]{2,64}$/.test(code)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid driver code." } },
      { status: 400 }
    );
  }

  try {
    const detail = await getDriverDetail(code);
    if (!detail) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Driver ${code} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: detail });
  } catch (err) {
    console.error("[drivers/:code] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load driver detail." } },
      { status: 500 }
    );
  }
}
