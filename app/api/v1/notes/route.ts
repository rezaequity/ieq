import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { createUserNote, listUserNotes } from "@/services/workspace-service";
import { createNoteSchema } from "@/validations/workspace";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const url = new URL(request.url);
  const notes = await listUserNotes(user.id, {
    entityType: url.searchParams.get("entityType") ?? undefined,
    entityId: url.searchParams.get("entityId") ?? undefined,
  });
  return NextResponse.json({ data: notes });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = createNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid research note.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const created = await createUserNote(user.id, parsed.data);
  return NextResponse.json({ data: created }, { status: 201 });
}
