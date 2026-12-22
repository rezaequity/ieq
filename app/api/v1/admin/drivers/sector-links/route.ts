import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  deleteSectorDriverCuration,
  upsertSectorDriverCuration,
} from "@/services/driver-management-service";
import { sectorDriverCurationSchema } from "@/validations/drivers-management";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengelola kurasi sektor." } },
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

  const parsed = sectorDriverCurationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Data kurasi hubungan sektor tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const res = await upsertSectorDriverCuration(parsed.data, user.id, getClientIp(request));
    return NextResponse.json({ data: res }, { status: res.action === "created" ? 201 : 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan kurasi hubungan sektor.";
    return NextResponse.json({ error: { code: "CURATION_FAILED", message: msg } }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menghapus kurasi sektor." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat menghapus kurasi sektor." } },
      { status: 403 }
    );
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Parameter id wajib diisi." } },
      { status: 400 }
    );
  }

  const deleted = await deleteSectorDriverCuration(id, user.id, getClientIp(request));
  if (!deleted) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Relasi sektor tidak ditemukan." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ data: deleted });
}
