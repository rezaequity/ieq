import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import type { ResearchDatasetType } from "@/lib/company-research";
import { runBulkCompanyImport } from "@/services/company-research-service";
import { bulkImportRequestSchema } from "@/validations/company-research";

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

  const { ticker } = await context.params;
  const contentType = request.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const datasetType = String(form.get("datasetType") ?? "operating_kpis") as ResearchDatasetType;
      const mode = String(form.get("mode") ?? "dry_run") === "commit" ? "commit" : "dry_run";
      const conflictPolicy = String(form.get("conflictPolicy") ?? "revise") === "skip" ? "skip" : "revise";
      const sourceName = String(form.get("sourceName") ?? "Manual File Import").trim() || "Manual File Import";

      if (!(file instanceof File)) {
        return NextResponse.json({ error: { code: "BAD_REQUEST", message: "File CSV atau Excel (.xlsx) wajib diunggah." } }, { status: 400 });
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await runBulkCompanyImport({
        ticker,
        datasetType,
        mode,
        conflictPolicy,
        sourceName,
        filename: file.name,
        content: bytes,
        actorUserId: user.id,
        ipAddress: getClientIp(request),
      });
      return NextResponse.json({ data: result });
    }

    const body = await request.json();
    const parsed = bulkImportRequestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.csvText) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Data import CSV tidak valid." } },
        { status: 400 }
      );
    }

    const result = await runBulkCompanyImport({
      ticker,
      datasetType: parsed.data.datasetType,
      mode: parsed.data.mode,
      conflictPolicy: parsed.data.conflictPolicy,
      sourceName: parsed.data.sourceName,
      filename: parsed.data.filename,
      content: parsed.data.csvText,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses bulk import.";
    return NextResponse.json({ error: { code: "IMPORT_FAILED", message: msg } }, { status: 400 });
  }
}
