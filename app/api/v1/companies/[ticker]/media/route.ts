import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { uploadResearchMediaToR2 } from "@/services/company-research-service";
import { usageRightsSchema } from "@/validations/company-research";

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
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: { code: "BAD_REQUEST", message: "File gambar wajib diunggah." } }, { status: 400 });
    }

    const entityTypeRaw = String(form.get("entityType") ?? "company");
    const entityType = (["company", "asset", "product", "permit"].includes(entityTypeRaw)
      ? entityTypeRaw
      : "company") as "company" | "asset" | "product" | "permit";
    const entityId = String(form.get("entityId") ?? ticker).trim() || ticker;
    const caption = String(form.get("caption") ?? "").trim() || null;
    const sourceUrl = String(form.get("sourceUrl") ?? "").trim() || null;
    const attribution = String(form.get("attribution") ?? "").trim() || null;
    const usageParsed = usageRightsSchema.safeParse(String(form.get("usageRights") ?? "official_press_kit"));
    const usageRights = usageParsed.success ? usageParsed.data : "official_press_kit";
    const widthRaw = Number(form.get("width"));
    const heightRaw = Number(form.get("height"));

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadResearchMediaToR2({
      ticker,
      entityType,
      entityId,
      filename: file.name,
      mimeType: file.type || "image/png",
      bytes,
      width: Number.isFinite(widthRaw) && widthRaw > 0 ? widthRaw : null,
      height: Number.isFinite(heightRaw) && heightRaw > 0 ? heightRaw : null,
      caption,
      sourceUrl,
      usageRights,
      attribution,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengunggah media ke R2.";
    return NextResponse.json({ error: { code: "MEDIA_UPLOAD_FAILED", message: msg } }, { status: 400 });
  }
}
