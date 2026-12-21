import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getUserNoteHistory } from "@/services/workspace-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { id } = await context.params;
  const data = await getUserNoteHistory(user.id, id);
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Research note not found." } }, { status: 404 });
  }
  return NextResponse.json({ data });
}
