import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  deleteCompanyLogoFromR2,
  uploadCompanyLogoToR2,
} from "@/services/gics-management-service";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk mengunggah logo." } },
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
    const form = await request.formData();
    const file = form.get("file");
    const tickerOrId = String(form.get("ticker") ?? form.get("companyId") ?? "").trim();
    const originalBytesRaw = form.get("originalBytes");
    const widthRaw = form.get("width");
    const heightRaw = form.get("height");

    if (!tickerOrId) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Ticker atau companyId wajib diisi." } },
        { status: 400 }
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "File logo wajib disertakan." } },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadCompanyLogoToR2({
      tickerOrCompanyId: tickerOrId,
      fileBytes: bytes,
      originalBytes: originalBytesRaw ? Number(originalBytesRaw) : null,
      width: widthRaw ? Number(widthRaw) : null,
      height: heightRaw ? Number(heightRaw) : null,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ data: result }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengunggah logo perusahaan.";
    return NextResponse.json({ error: { code: "LOGO_UPLOAD_FAILED", message: msg } }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menghapus logo." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const ticker = url.searchParams.get("ticker") || url.searchParams.get("companyId");
  if (!ticker) {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Parameter ticker atau companyId wajib diisi." } },
      { status: 400 }
    );
  }

  try {
    const removed = await deleteCompanyLogoFromR2(ticker, user.id, getClientIp(request));
    if (!removed) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Perusahaan tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: removed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus logo.";
    return NextResponse.json({ error: { code: "LOGO_DELETE_FAILED", message: msg } }, { status: 500 });
  }
}
