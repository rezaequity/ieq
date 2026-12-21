import { NextResponse } from "next/server";
import { getGicsExplorerTree } from "@/services/universe-service";

export async function GET() {
  try {
    const data = await getGicsExplorerTree();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[gics/tree] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load GICS hierarchy." } },
      { status: 500 }
    );
  }
}
