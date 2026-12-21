import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { decideClassificationReview } from "@/services/admin-service";
import { reviewDecisionSchema } from "@/validations/workspace";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Admin role required to approve or reject GICS classification transitions." } },
      { status: 403 }
    );
  }
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = reviewDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid review decision.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const res = await decideClassificationReview(user.id, id, parsed.data, getClientIp(request));
  if (!res) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Review request not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: res });
}
