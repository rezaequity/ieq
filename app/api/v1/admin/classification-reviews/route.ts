import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  listClassificationReviews,
  submitClassificationReview,
} from "@/services/admin-service";
import { createClassificationReviewSchema } from "@/validations/workspace";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Researcher or Admin role required." } },
      { status: 403 }
    );
  }
  const reviews = await listClassificationReviews();
  return NextResponse.json({ data: reviews });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Researcher or Admin role required to propose classification changes." } },
      { status: 403 }
    );
  }
  const body = await request.json().catch(() => null);
  const parsed = createClassificationReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid classification review.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const created = await submitClassificationReview(user.id, parsed.data, getClientIp(request));
  if (!created) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Issuer not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: created }, { status: 201 });
}
