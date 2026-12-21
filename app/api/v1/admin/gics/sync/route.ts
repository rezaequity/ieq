import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  getGicsSyncConfig,
  listGicsUpdateRuns,
  runGicsUpdateNow,
  saveGicsSyncConfig,
} from "@/services/gics-management-service";
import { gicsSyncConfigSchema } from "@/validations/gics-management";

export async function GET() {
  try {
    const [syncConfig, history] = await Promise.all([
      getGicsSyncConfig(),
      listGicsUpdateRuns(30),
    ]);
    return NextResponse.json({ data: { syncConfig, history } });
  } catch (err) {
    console.error("[gics/sync GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat konfigurasi & riwayat pembaruan." } },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengubah jadwal pembaruan." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat mengubah jadwal pembaruan otomatis." } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  const parsed = gicsSyncConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Konfigurasi jadwal tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const saved = await saveGicsSyncConfig(parsed.data, user.id, getClientIp(request));
    return NextResponse.json({ data: { syncConfig: saved } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan jadwal pembaruan.";
    return NextResponse.json({ error: { code: "SYNC_CONFIG_FAILED", message: msg } }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menjalankan pembaruan." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat menjalankan Update Now." } },
      { status: 403 }
    );
  }

  try {
    const result = await runGicsUpdateNow(user.id, getClientIp(request));
    const history = await listGicsUpdateRuns(30);
    return NextResponse.json({ data: { ...result, history } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menjalankan pembaruan GICS.";
    return NextResponse.json({ error: { code: "UPDATE_NOW_FAILED", message: msg } }, { status: 500 });
  }
}
