import { NextResponse } from "next/server";
import { getResearchMediaObjectFromR2 } from "@/services/company-research-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{4,48}$/.test(id)) {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "ID media tidak valid." } }, { status: 400 });
  }

  try {
    const media = await getResearchMediaObjectFromR2(id);
    if (!media) {
      return new NextResponse(null, { status: 404 });
    }

    const headers = new Headers();
    headers.set("Content-Type", media.contentType);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    if (media.etag) {
      headers.set("ETag", media.etag);
    }
    if (media.contentType.includes("svg")) {
      headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }

    return new NextResponse(media.body as BodyInit, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[media GET] error:", err);
    return new NextResponse(null, { status: 500 });
  }
}
