import { NextResponse } from "next/server";
import { getSessionUser, hasRole } from "@/lib/session";
import { syncBatchFinancialsFromYahoo } from "@/services/lk-sync-service";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user || !hasRole(user, ["admin", "researcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin/Researcher yang dapat menjalankan sinkronisasi LK." } },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      exchangeCode?: string;
      tickers?: string[];
      limit?: number;
    };

    const summary = await syncBatchFinancialsFromYahoo({
      exchangeCode: body.exchangeCode || "IDX",
      tickers: Array.isArray(body.tickers) ? body.tickers : undefined,
      limit: typeof body.limit === "number" ? body.limit : 20,
      actorUserId: user.id,
    });

    return NextResponse.json({ data: summary }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menjalankan sinkronisasi LK.";
    return NextResponse.json(
      { error: { code: "LK_SYNC_FAILED", message } },
      { status: 500 }
    );
  }
}
