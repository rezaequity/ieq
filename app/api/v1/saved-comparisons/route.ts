import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import {
  createUserSavedComparison,
  deleteUserSavedComparison,
  listUserSavedComparisons,
} from "@/services/workspace-service";
import { createSavedComparisonSchema } from "@/validations/workspace";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const data = await listUserSavedComparisons(user.id);
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = createSavedComparisonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid comparison payload.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const created = await createUserSavedComparison(user.id, parsed.data);
  return NextResponse.json({ data: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Missing id parameter." } }, { status: 400 });
  }
  await deleteUserSavedComparison(user.id, id);
  return NextResponse.json({ data: { deleted: true } });
}
