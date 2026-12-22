import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { archiveCompanyProduct, upsertCompanyProduct } from "@/services/company-research-service";
import { companyProductUpsertSchema } from "@/validations/company-research";

export async function POST(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } }, { status: 400 });
  }

  const parsed = companyProductUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Data produk tidak valid.", details: parsed.error.flatten().fieldErrors } },
      { status: 400 }
    );
  }

  const { ticker } = await context.params;
  try {
    const result = await upsertCompanyProduct({
      ticker,
      input: parsed.data,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan produk.";
    return NextResponse.json({ error: { code: "PRODUCT_SAVE_FAILED", message: msg } }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } }, { status: 403 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Parameter id wajib diisi." } }, { status: 400 });
  }

  const { ticker } = await context.params;
  try {
    const result = await archiveCompanyProduct({
      ticker,
      id,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengarsipkan produk.";
    return NextResponse.json({ error: { code: "PRODUCT_ARCHIVE_FAILED", message: msg } }, { status: 400 });
  }
}
