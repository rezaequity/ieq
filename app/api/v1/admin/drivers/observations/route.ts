import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  listDriverImportBatches,
  previewOrCommitDriverObservations,
} from "@/services/driver-management-service";
import { driverObservationBatchRequestSchema } from "@/validations/drivers-management";

export async function GET() {
  try {
    const batches = await listDriverImportBatches(25);
    return NextResponse.json({ data: { batches } });
  } catch (err) {
    console.error("[admin/drivers/observations GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat riwayat batch import." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk memasukkan observasi driver." } },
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

  const parsed = driverObservationBatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Data observasi tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await previewOrCommitDriverObservations({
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
    const msg = err instanceof Error ? err.message : "Gagal memproses batch observasi.";
    return NextResponse.json({ error: { code: "OBS_BATCH_FAILED", message: msg } }, { status: 400 });
  }
}
