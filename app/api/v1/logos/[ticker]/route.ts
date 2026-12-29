import { NextResponse } from "next/server";
import { getCompanyLogoObjectFromR2 } from "@/services/gics-management-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker: rawTicker } = await context.params;
  const ticker = decodeURIComponent(rawTicker || "").trim();
  if (!ticker || !/^[A-Za-z0-9.:&_ -]{1,28}$/.test(ticker)) {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Invalid ticker." } }, { status: 400 });
  }

  try {
    const logo = await getCompanyLogoObjectFromR2(ticker);
    if (!logo) {
      return new NextResponse(null, { status: 404 });
    }

    const headers = new Headers();
    headers.set("Content-Type", logo.contentType);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    if (logo.etag) {
      headers.set("ETag", logo.etag);
    }
    // Harden SVG responses with strict sandbox CSP so embedded script execution is impossible
    if (logo.contentType.includes("svg")) {
      headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }

    return new NextResponse(logo.body as BodyInit, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[logos GET] error:", err);
    return new NextResponse(null, { status: 500 });
  }
}
