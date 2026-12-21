import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS issuers FROM company_latest_snapshots"
    ).first<{ issuers: number }>();
    return NextResponse.json({
      status: "ok",
      dbOk: true,
      issuersInDb: Number(row?.issuers ?? 0),
      taxonomyVersion: "GICS_2026_04",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[health] D1 check failed:", err);
    return NextResponse.json(
      { error: { code: "DB_UNAVAILABLE", message: "Database readiness check failed." } },
      { status: 503 }
    );
  }
}
