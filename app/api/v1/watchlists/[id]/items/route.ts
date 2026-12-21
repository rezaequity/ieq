import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import {
  addUserWatchlistItem,
  removeUserWatchlistItem,
  updateUserWatchlistItem,
} from "@/services/workspace-service";
import { addWatchlistItemSchema, updateWatchlistItemSchema } from "@/validations/workspace";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = addWatchlistItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid watchlist item.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const res = await addUserWatchlistItem(user.id, id, parsed.data);
  if (!res) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Watchlist not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: res }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const { id } = await context.params;
  const url = new URL(request.url);
  const itemId = url.searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Missing itemId query parameter." } }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = updateWatchlistItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid update payload.", details: parsed.error.flatten() } },
      { status: 400 }
    );
  }
  const ok = await updateUserWatchlistItem(user.id, id, itemId, parsed.data);
  if (!ok) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Watchlist item not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: { updated: true } });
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
  const url = new URL(request.url);
  const itemId = url.searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Missing itemId query parameter." } }, { status: 400 });
  }
  const ok = await removeUserWatchlistItem(user.id, id, itemId);
  if (!ok) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Watchlist not found." } }, { status: 404 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
