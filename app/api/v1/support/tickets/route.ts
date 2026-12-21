import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { createSupportTicket } from "@/services/workspace-service";
import { createSupportTicketSchema } from "@/validations/workspace";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = createSupportTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid support ticket.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const ticket = await createSupportTicket(user.id, parsed.data);
  return NextResponse.json({ data: ticket }, { status: 201 });
}
