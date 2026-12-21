import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { deleteUserNote, updateUserNote } from "@/services/workspace-service";
import { updateNoteSchema } from "@/validations/workspace";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid note update.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const updated = await updateUserNote(user.id, id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Research note not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { id } = await context.params;
  const ok = await deleteUserNote(user.id, id);
  if (!ok) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Research note not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
