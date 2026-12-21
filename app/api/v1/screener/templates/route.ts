import { NextResponse } from "next/server";
import { listScreeningTemplates } from "@/services/screener-service";

export async function GET() {
  try {
    const templates = await listScreeningTemplates();
    return NextResponse.json({ data: templates });
  } catch (err) {
    console.error("[GET /api/v1/screener/templates] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load screening templates." } },
      { status: 500 }
    );
  }
}
