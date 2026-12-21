import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser, hasRole } from "@/lib/session";
import {
  getHomepageMacroLayout,
  setHomepageMacroLayout,
} from "@/services/settings-service";

const updateSettingsSchema = z.object({
  homepageMacroLayout: z.enum(["A", "B", "C", "D", "E", "F"]),
});

export async function GET() {
  try {
    const homepageMacroLayout = await getHomepageMacroLayout();
    return NextResponse.json({
      data: {
        homepageMacroLayout,
      },
    });
  } catch (err) {
    console.error("[admin/settings GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load platform settings." } },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Admin role required to update platform settings." } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Invalid JSON payload." } },
      { status: 400 }
    );
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Layout option must be one of A, B, C, D, E, or F.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for");
    const result = await setHomepageMacroLayout(parsed.data.homepageMacroLayout, user.id, ip);
    return NextResponse.json({
      data: {
        homepageMacroLayout: result.layout,
        updatedAt: result.updatedAt,
      },
    });
  } catch (err) {
    console.error("[admin/settings PUT] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to save platform settings." } },
      { status: 500 }
    );
  }
}
