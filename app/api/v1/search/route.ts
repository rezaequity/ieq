import { NextResponse } from "next/server";
import { globalSearch } from "@/services/universe-service";
import { searchQuerySchema } from "@/validations/universe";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = searchQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid search query.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const data = await globalSearch(parsed.data.q, parsed.data.limit);
    return NextResponse.json({ data });
  } catch (err) {
    console.error("[search] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Search query failed." } },
      { status: 500 }
    );
  }
}
