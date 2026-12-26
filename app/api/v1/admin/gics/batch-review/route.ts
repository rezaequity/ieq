import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { batchReviewGicsClassifications } from "@/services/gics-management-service";

const batchReviewSchema = z.object({
  companyIds: z.array(z.string().min(1)).min(1).max(100),
  decision: z.enum(["verified", "provisional"]),
  confidenceLevel: z.enum(["high", "medium", "low"]).default("high"),
  sourceReference: z.string().trim().min(5, "Referensi sumber wajib minimal 5 karakter.").max(300),
  reviewerNotes: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menjalankan GICS batch review." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Hanya Admin yang berwenang memverifikasi klasifikasi GICS secara massal.",
        },
      },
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

  const parsed = batchReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Parameter batch review tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await batchReviewGicsClassifications({
      ...parsed.data,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Batch review klasifikasi gagal.";
    return NextResponse.json({ error: { code: "BATCH_REVIEW_FAILED", message: msg } }, { status: 400 });
  }
}
