import { NextResponse } from "next/server";
import { createAuth } from "@/lib/auth";
import { ValuationValidationError } from "@/lib/valuation-engine";
import {
  listUserCompanyValuations,
  saveUserCompanyValuation,
} from "@/services/valuation-service";
import { valuationRequestSchema } from "@/validations/valuation";

async function resolveSessionUserId(request: Request): Promise<string | null> {
  try {
    const auth = createAuth(new URL(request.url).origin);
    const session = await auth.api.getSession({ headers: request.headers });
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await context.params;
  if (!/^[A-Za-z0-9]{2,8}$/.test(ticker)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid ticker format." } },
      { status: 400 }
    );
  }

  const userId = await resolveSessionUserId(request);
  if (!userId) {
    return NextResponse.json({
      data: {
        authenticated: false,
        models: [],
        note: "Sign in to view or save personal versioned valuation models. Use POST /valuations/preview for stateless calculations.",
      },
    });
  }

  try {
    const models = await listUserCompanyValuations(ticker, userId);
    if (models === null) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({
      data: {
        authenticated: true,
        models,
      },
    });
  } catch (err) {
    console.error("[GET /api/v1/companies/:ticker/valuations] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load saved valuation models." } },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker } = await context.params;
  if (!/^[A-Za-z0-9]{2,8}$/.test(ticker)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid ticker format." } },
      { status: 400 }
    );
  }

  const userId = await resolveSessionUserId(request);
  if (!userId) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required to persist valuation models. Use /valuations/preview for stateless calculations.",
        },
      },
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

  const rawObj = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const syncToThesis = rawObj.syncToThesis === true;
  const syncToWatchlists = rawObj.syncToWatchlists === true;

  const parsed = valuationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid valuation model parameters.",
          details: parsed.error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  try {
    const saved = await saveUserCompanyValuation(ticker, userId, parsed.data, {
      syncToThesis,
      syncToWatchlists,
    });
    if (!saved) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Issuer ${ticker.toUpperCase()} not found.` } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: saved }, { status: 201 });
  } catch (err) {
    if (err instanceof ValuationValidationError) {
      return NextResponse.json(
        { error: { code: "VALUATION_GUARD_ERROR", message: err.message } },
        { status: 422 }
      );
    }
    console.error("[POST /api/v1/companies/:ticker/valuations] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to save valuation model." } },
      { status: 500 }
    );
  }
}
