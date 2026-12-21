import { NextResponse } from "next/server";
import { createAuth } from "@/lib/auth";
import { ScoringValidationError } from "@/lib/scoring-engine";
import {
  listUserRankingSnapshots,
  saveUserRankingSnapshot,
} from "@/services/screener-service";
import { saveSnapshotRequestSchema } from "@/validations/screener";

async function resolveSessionUserId(request: Request): Promise<string | null> {
  try {
    const auth = createAuth(new URL(request.url).origin);
    const session = await auth.api.getSession({ headers: request.headers });
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const userId = await resolveSessionUserId(request);
  if (!userId) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required to view personal ranking snapshots." } },
      { status: 401 }
    );
  }
  try {
    const snapshots = await listUserRankingSnapshots(userId);
    return NextResponse.json({ data: snapshots });
  } catch (err) {
    console.error("[GET /api/v1/screener/snapshots] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to list ranking snapshots." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const userId = await resolveSessionUserId(request);
  if (!userId) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required to save ranking snapshots." } },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const parsed = saveSnapshotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid ranking snapshot parameters.",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  try {
    const saved = await saveUserRankingSnapshot(userId, parsed.data);
    return NextResponse.json({ data: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof ScoringValidationError) {
      return NextResponse.json(
        { error: { code: "SCORING_VALIDATION_ERROR", message: err.message } },
        { status: 422 }
      );
    }
    console.error("[POST /api/v1/screener/snapshots] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to save ranking snapshot." } },
      { status: 500 }
    );
  }
}
