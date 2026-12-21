import { NextResponse } from "next/server";
import { listSystemPeerGroups } from "@/services/driver-service";

export async function GET() {
  try {
    const data = await listSystemPeerGroups();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[peer-groups] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load peer groups." } },
      { status: 500 }
    );
  }
}
