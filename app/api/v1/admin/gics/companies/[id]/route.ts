import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { deleteGicsCompany, updateGicsCompany } from "@/services/gics-management-service";
import { gicsCompanyUpsertSchema } from "@/validations/gics-management";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengubah data perusahaan." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  const parsed = gicsCompanyUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Data perusahaan tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const updated = await updateGicsCompany(id, parsed.data, user.id, getClientIp(request));
    if (!updated) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Perusahaan tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui data perusahaan.";
    const status = msg.toLowerCase().includes("sudah digunakan") ? 409 : 400;
    return NextResponse.json({ error: { code: "UPDATE_FAILED", message: msg } }, { status });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menghapus perusahaan." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat menghapus data perusahaan." } },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const deleted = await deleteGicsCompany(id, user.id, getClientIp(request));
    if (!deleted) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Perusahaan tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: deleted });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus perusahaan.";
    return NextResponse.json({ error: { code: "DELETE_FAILED", message: msg } }, { status: 500 });
  }
}
