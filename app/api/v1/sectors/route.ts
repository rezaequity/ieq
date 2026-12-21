import { NextResponse } from "next/server";
import { listSectorsWithStats } from "@/services/universe-service";

export async function GET() {
  try {
    const data = await listSectorsWithStats();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[sectors] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load sectors." } },
      { status: 500 }
    );
  }
}
