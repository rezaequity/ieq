import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  getDriverAutoSyncConfig,
  OFFICIAL_AUTO_SYNC_CATALOG,
  runDriverAutoSync,
  saveDriverAutoSyncConfig,
} from "@/services/driver-sync-service";

const syncPostSchema = z.object({
  provider: z
    .enum(["all", "frankfurter_fx", "worldbank_macro", "worldbank_commodities"])
    .default("all"),
});

const syncPutSchema = z.object({
  schedule: z.enum(["manual", "daily", "weekly", "monthly", "annual"]),
  enabled: z.boolean(),
});

export async function GET() {
  try {
    const config = await getDriverAutoSyncConfig();
    return NextResponse.json({
      data: {
        config,
        catalog: OFFICIAL_AUTO_SYNC_CATALOG,
      },
    });
  } catch (err) {
    console.error("[admin/drivers/sync GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat konfigurasi Auto-Sync." } },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengatur jadwal Auto-Sync." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat mengubah jadwal Auto-Sync." } },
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

  const parsed = syncPutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Jadwal Auto-Sync tidak valid." } },
      { status: 400 }
    );
  }

  const saved = await saveDriverAutoSyncConfig(parsed.data, user.id, getClientIp(request));
  return NextResponse.json({ data: { config: saved } });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menjalankan Auto-Sync." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = syncPostSchema.safeParse(body);
  const provider = parsed.success ? parsed.data.provider : "all";

  try {
    const result = await runDriverAutoSync({
      provider,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menjalankan Auto-Sync.";
    return NextResponse.json({ error: { code: "AUTO_SYNC_FAILED", message: msg } }, { status: 500 });
  }
}
