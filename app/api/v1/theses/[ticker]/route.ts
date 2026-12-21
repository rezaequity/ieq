import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getUserThesisForTicker, upsertUserThesis } from "@/services/workspace-service";
import { upsertThesisSchema } from "@/validations/workspace";

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { ticker } = await context.params;
  const data = await getUserThesisForTicker(user.id, ticker);
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } }, { status: 404 });
  }
  return NextResponse.json({ data });
}

async function handleUpsert(request: Request, context: { params: Promise<{ ticker: string }> }) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { ticker } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = upsertThesisSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid investment thesis.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const saved = await upsertUserThesis(user.id, ticker, parsed.data);
  if (!saved) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } }, { status: 404 });
  }
  return NextResponse.json({ data: saved });
}

export async function POST(request: Request, context: { params: Promise<{ ticker: string }> }) {
  return handleUpsert(request, context);
}

export async function PATCH(request: Request, context: { params: Promise<{ ticker: string }> }) {
  return handleUpsert(request, context);
}
