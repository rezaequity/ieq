import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { previewOrCommitOperatingObservations } from "@/services/company-research-service";
import { operatingObservationsBatchSchema } from "@/validations/company-research";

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

  const parsed = operatingObservationsBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Data KPI operasional tidak valid.", details: parsed.error.flatten().fieldErrors } },
      { status: 400 }
    );
  }

  const { ticker } = await context.params;
  try {
    const result = await previewOrCommitOperatingObservations({
      ticker,
      mode: parsed.data.mode,
      conflictPolicy: parsed.data.conflictPolicy,
      sourceName: parsed.data.sourceName,
      filename: parsed.data.filename,
      rows: parsed.data.rows,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses observasi KPI.";
    return NextResponse.json({ error: { code: "KPI_BATCH_FAILED", message: msg } }, { status: 400 });
  }
}
