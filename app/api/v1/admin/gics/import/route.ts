import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { previewOrCommitBulkImport } from "@/services/gics-management-service";
import { gicsBulkImportRequestSchema } from "@/validations/gics-management";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk melakukan import data." } },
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

  const parsed = gicsBulkImportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Format data import tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await previewOrCommitBulkImport({
      mode: parsed.data.mode,
      sourceName: parsed.data.sourceName,
      defaultExchangeCode: parsed.data.defaultExchangeCode,
      defaultIndexCode: parsed.data.defaultIndexCode ?? null,
      rows: parsed.data.rows,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses import data.";
    return NextResponse.json({ error: { code: "IMPORT_FAILED", message: msg } }, { status: 400 });
  }
}
