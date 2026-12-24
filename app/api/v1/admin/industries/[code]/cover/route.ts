import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  deleteIndustryCoverPhoto,
  upsertIndustryCoverPhoto,
} from "@/services/industry-cover-service";

async function requireAdmin(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Silakan login sebagai Admin." } },
        { status: 401 }
      ),
    };
  }
  if (!hasRole(user, ["admin"])) {
    return {
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat mengelola foto industri." } },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { code: rawCode } = await context.params;
  const code = String(rawCode ?? "").trim();
  if (!code) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Kode industri wajib diisi." } },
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
    const saved = await upsertIndustryCoverPhoto({
      taxonomyCode: code,
      fileBytes: bytes,
      altText: typeof altText === "string" ? altText : null,
      focalPoint: typeof focalPoint === "string" ? focalPoint : null,
      actorUserId: auth.user.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ data: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah foto industri.";
    return NextResponse.json(
      { error: { code: "INDUSTRY_COVER_UPLOAD_FAILED", message } },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { code: rawCode } = await context.params;
  const code = String(rawCode ?? "").trim();
  if (!code) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Kode industri wajib diisi." } },
      { status: 400 }
    );
  }

  try {
    const removed = await deleteIndustryCoverPhoto({
      taxonomyCode: code,
      actorUserId: auth.user.id,
      ipAddress: getClientIp(request),
    });
    if (!removed) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Cover foto industri tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: { taxonomyCode: code, deleted: true } }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus foto industri.";
    return NextResponse.json(
      { error: { code: "INDUSTRY_COVER_DELETE_FAILED", message } },
      { status: 400 }
    );
  }
}
