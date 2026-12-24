import { getSectorCoverPhotoStream } from "@/services/sector-cover-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sectorCode: string }> }
) {
  const { sectorCode } = await context.params;
  const code = String(sectorCode ?? "").trim();
  if (!code) {
    return new Response("Not Found", { status: 404 });
  }

  const obj = await getSectorCoverPhotoStream(code);
  if (!obj) {
    return new Response("Not Found", { status: 404 });
  }

  return new Response(obj.body, {
    status: 200,
    headers: {
      "Content-Type": obj.mimeType,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      ETag: `"${code}-${obj.updatedAt}"`,
    },
  });
}
