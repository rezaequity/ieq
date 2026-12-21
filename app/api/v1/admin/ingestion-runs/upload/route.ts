import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { uploadIngestionFileToR2 } from "@/services/admin-service";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Admin role required to upload ingestion artifacts." } },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Expected multipart/form-data upload." } },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const pipelineType = String(formData.get("pipelineType") || "financial_csv").slice(0, 60);
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Missing 'file' field in multipart upload." } },
      { status: 400 }
    );
  }

  try {
    const uploaded = await uploadIngestionFileToR2({
      adminUserId: user.id,
      file,
      pipelineType,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: uploaded }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: err instanceof Error ? err.message : "Upload failed." } },
      { status: 400 }
    );
  }
}
