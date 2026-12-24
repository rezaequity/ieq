import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  deleteSectorCoverPhoto,
  updateSectorCoverMeta,
  upsertSectorCoverPhoto,
} from "@/services/sector-cover-service";

async function requireAdmin(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Silakan login sebagai Admin untuk mengelola cover foto sektor." } },
        { status: 401 }
      ),
    };
  }
  if (!hasRole(user, ["admin"])) {
    return {
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Hanya Admin berwenang yang dapat mengubah cover foto sektor." } },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ sectorCode: string }> }
) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { sectorCode } = await context.params;
  const code = String(sectorCode ?? "").trim();
  if (!code) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Kode sektor wajib diisi." } },
      { status: 400 }
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const altText = form.get("altText");
    const focalPoint = form.get("focalPoint");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "File foto (JPG/PNG/WebP) wajib diunggah." } },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const saved = await upsertSectorCoverPhoto({
      sectorCode: code,
      fileBytes: bytes,
      altText: typeof altText === "string" ? altText : null,
      focalPoint: typeof focalPoint === "string" ? focalPoint : null,
      actorUserId: auth.user.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ data: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah cover foto sektor.";
    return NextResponse.json(
      { error: { code: "COVER_UPLOAD_FAILED", message } },
      { status: 400 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ sectorCode: string }> }
) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { sectorCode } = await context.params;
  const code = String(sectorCode ?? "").trim();
  if (!code) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Kode sektor wajib diisi." } },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      altText?: string | null;
      focalPoint?: string | null;
    };
    const updated = await updateSectorCoverMeta({
      sectorCode: code,
      altText: body.altText,
      focalPoint: body.focalPoint,
      actorUserId: auth.user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui metadata cover foto.";
    return NextResponse.json(
      { error: { code: "COVER_META_FAILED", message } },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ sectorCode: string }> }
) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { sectorCode } = await context.params;
  const code = String(sectorCode ?? "").trim();
  if (!code) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Kode sektor wajib diisi." } },
      { status: 400 }
    );
  }

  try {
    const removed = await deleteSectorCoverPhoto({
      sectorCode: code,
      actorUserId: auth.user.id,
      ipAddress: getClientIp(request),
    });
    if (!removed) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Cover foto sektor tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: { sectorCode: code, deleted: true } }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus cover foto sektor.";
    return NextResponse.json(
      { error: { code: "COVER_DELETE_FAILED", message } },
      { status: 400 }
    );
  }
}
