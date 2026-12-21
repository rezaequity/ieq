import { NextResponse, type NextRequest } from "next/server";
import { isOriginAllowedForMutation, SECURITY_HEADERS } from "@/lib/security";

export function proxy(request: NextRequest) {
  const url = new URL(request.url);

  // Defense-in-depth CSRF Origin verification on mutating /api/v1/* endpoints
  if (url.pathname.startsWith("/api/v1/")) {
    const allowed = isOriginAllowedForMutation({
      method: request.method,
      requestOrigin: url.origin,
      originHeader: request.headers.get("origin"),
      refererHeader: request.headers.get("referer"),
    });
    if (!allowed) {
      const blocked = NextResponse.json(
        {
          error: {
            code: "CSRF_ORIGIN_MISMATCH",
            message: "Cross-origin state-changing request rejected by security policy.",
          },
        },
        { status: 403 }
      );
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        blocked.headers.set(k, v);
      }
      return blocked;
    }
  }

  const response = NextResponse.next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(k, v);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logos/).*)"],
};
