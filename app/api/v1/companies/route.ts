import { NextResponse } from "next/server";
import { listCompanies } from "@/services/universe-service";
import { companyQuerySchema } from "@/validations/universe";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = companyQuerySchema.safeParse(raw);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid company filter parameters.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const result = await listCompanies(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    console.error("[companies] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load issuers." } },
      { status: 500 }
    );
  }
}
