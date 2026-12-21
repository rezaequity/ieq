import { NextResponse } from "next/server";
import { getMarketOverview } from "@/services/universe-service";

export async function GET() {
  try {
    const data = await getMarketOverview();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[overview] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load market overview." } },
      { status: 500 }
    );
  }
}
