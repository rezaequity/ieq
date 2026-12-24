import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  applyDriverBlueprintRebalance,
  listDriverRebalanceRuns,
  previewDriverBlueprintRebalance,
} from "@/services/driver-rebalance-service";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  try {
    const [preview, history] = await Promise.all([
      previewDriverBlueprintRebalance(),
      listDriverRebalanceRuns(10),
    ]);
    return NextResponse.json({ data: { preview, history } });
  } catch (err) {
    console.error("[admin/drivers/rebalance GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal menyusun pratinjau rebalancing driver." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat menerapkan rebalancing blueprint driver." } },
      { status: 403 }
    );
  }

  try {
    const result = await applyDriverBlueprintRebalance(user.id, getClientIp(request));
    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("[admin/drivers/rebalance POST] error:", err);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: err instanceof Error ? err.message : "Gagal menerapkan rebalancing driver.",
        },
      },
      { status: 500 }
    );
  }
}
