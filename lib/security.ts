/**
 * Security Headers & CSRF Origin Defense-in-Depth Helpers
 * Pure TypeScript module (zero framework imports) for unit testability & Edge runtime speed.
 */

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-DNS-Prefetch-Control": "off",
};

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isOriginAllowedForMutation(params: {
  method: string;
  requestOrigin: string;
  originHeader: string | null;
  refererHeader: string | null;
}): boolean {
  if (!MUTATING_METHODS.has(params.method.toUpperCase())) {
    return true;
  }

  // If Origin header is present, it MUST strictly match requestOrigin
  if (params.originHeader) {
    try {
      return new URL(params.originHeader).origin === new URL(params.requestOrigin).origin;
    } catch {
      return false;
    }
  }

  // Fallback check on Referer when Origin is absent
  if (params.refererHeader) {
    try {
      return new URL(params.refererHeader).origin === new URL(params.requestOrigin).origin;
    } catch {
      return false;
    }
  }

  // Non-browser API clients without Origin/Referer remain allowed (still gated by Better Auth session)
  return true;
}
