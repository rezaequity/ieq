import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  getDriverUpdatePolicyMatrix,
  reconcileDriverUpdatePolicies,
  transitionDriverUpdatePolicy,
} from "@/services/driver-policy-service";

const policyPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reconcile"),
  }),
  z.object({
    action: z.literal("transition"),
    driverCode: z.string().min(2).max(64),
    toPolicy: z.enum(["AUTO", "MANUAL", "UNAVAILABLE"]),
    verifiedConnectorId: z.string().nullable().optional(),
    reason: z.string().min(5).max(400),
  }),
]);

export async function GET() {
  try {
    const data = await getDriverUpdatePolicyMatrix();
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[admin/drivers/policy GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat matriks kebijakan pembaruan driver." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hanya Admin yang dapat mengubah kebijakan pembaruan driver." } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  const parsed = policyPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Parameter kebijakan pembaruan tidak valid." } },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "reconcile") {
      const result = await reconcileDriverUpdatePolicies(user.id, getClientIp(request));
      return NextResponse.json({ data: result });
    }

    const result = await transitionDriverUpdatePolicy({
      driverCode: parsed.data.driverCode,
      toPolicy: parsed.data.toPolicy,
      verifiedConnectorId: parsed.data.verifiedConnectorId,
      reason: parsed.data.reason,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "POLICY_TRANSITION_REJECTED",
          message: err instanceof Error ? err.message : "Gagal memperbarui kebijakan driver.",
        },
      },
      { status: 400 }
    );
  }
}
