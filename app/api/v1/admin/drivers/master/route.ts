import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  archiveDriverMaster,
  upsertDriverMaster,
} from "@/services/driver-management-service";
import {
  driverMasterArchiveSchema,
  driverMasterUpsertSchema,
} from "@/validations/drivers-management";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengelola Master Variabel." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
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

  const parsed = driverMasterUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Data master variabel tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await upsertDriverMaster(parsed.data, user.id, getClientIp(request));
    return NextResponse.json({ data: result }, { status: result.action === "created" ? 201 : 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan master variabel.";
    return NextResponse.json({ error: { code: "MASTER_UPSERT_FAILED", message: msg } }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengarsipkan variabel." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat mengarsipkan atau memulihkan variabel." } },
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

  const parsed = driverMasterArchiveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Parameter arsip tidak valid." } },
      { status: 400 }
    );
  }

  const res = await archiveDriverMaster(
    parsed.data.driverCode,
    parsed.data.isArchived,
    user.id,
    getClientIp(request)
  );
  if (!res) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Variabel tidak ditemukan." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ data: res });
}
