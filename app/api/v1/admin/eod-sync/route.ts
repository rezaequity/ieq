import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { listRecentEodSyncRuns, runEodBatchSync } from "@/services/eod-sync-service";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user || !hasRole(user, ["admin", "researcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Akses admin/researcher diperlukan." } },
      { status: 403 }
    );
  }
  const data = await listRecentEodSyncRuns(10);
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user || !hasRole(user, ["admin", "researcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin/Researcher yang dapat menjalankan sinkronisasi EOD." } },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      exchangeCode?: string;
      limit?: number;
      tickers?: string[];
    };

    const result = await runEodBatchSync({
      exchangeCode: body.exchangeCode || "IDX",
      limit: typeof body.limit === "number" ? body.limit : 150,
      tickers: Array.isArray(body.tickers) ? body.tickers : undefined,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menjalankan sinkronisasi EOD.";
    return NextResponse.json(
      { error: { code: "EOD_SYNC_FAILED", message } },
      { status: 500 }
    );
  }
}
