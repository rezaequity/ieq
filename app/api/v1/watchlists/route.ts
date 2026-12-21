import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { createUserWatchlist, listUserWatchlists } from "@/services/workspace-service";
import { createWatchlistSchema } from "@/validations/workspace";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required to access personal watchlists." } },
      { status: 401 }
    );
  }
  const lists = await listUserWatchlists(user.id);
  return NextResponse.json({ data: lists });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required to create a watchlist." } },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createWatchlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid watchlist payload.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }

  const created = await createUserWatchlist(user.id, parsed.data);
  return NextResponse.json({ data: created }, { status: 201 });
}
