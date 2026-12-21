import { NextResponse } from "next/server";
import { listSubIndustries } from "@/services/universe-service";
import { industryQuerySchema } from "@/validations/universe";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = industryQuerySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid industry filter parameters.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const data = await listSubIndustries({
      sector: parsed.data.sector,
      representedOnly: parsed.data.representedOnly === "true",
      q: parsed.data.q,
    });
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[industries] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load industries." } },
      { status: 500 }
    );
  }
}
