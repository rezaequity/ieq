import { NextResponse } from "next/server";
import { createAuth } from "@/lib/auth";
import { getUserRankingSnapshotById } from "@/services/screener-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let userId: string | null = null;
  try {
    const auth = createAuth(new URL(request.url).origin);
    const session = await auth.api.getSession({ headers: request.headers });
    userId = session?.user?.id ?? null;
  } catch {
    userId = null;
  }

  if (!userId) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 }
    );
  }

  try {
    const data = await getUserRankingSnapshotById(userId, id);
    if (!data) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Ranking snapshot not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[GET /api/v1/screener/snapshots/:id] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load ranking snapshot." } },
      { status: 500 }
    );
  }
}
