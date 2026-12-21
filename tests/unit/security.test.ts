import { describe, expect, it } from "vitest";
import { isOriginAllowedForMutation, SECURITY_HEADERS } from "@/lib/security";

describe("Phase 8 Security Hardening & CSRF Origin Defense", () => {
  it("defines all required institutional HTTP security headers", () => {
    expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(SECURITY_HEADERS["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(SECURITY_HEADERS["Permissions-Policy"]).toContain("camera=()");
  });

  it("blocks cross-origin state-changing requests while permitting same-origin and GET requests", () => {
    expect(
      isOriginAllowedForMutation({
        method: "GET",
        requestOrigin: "https://ieq.example.com",
        originHeader: "https://evil.example.com",
        refererHeader: null,
      })
    ).toBe(true);

    expect(
      isOriginAllowedForMutation({
        method: "POST",
        requestOrigin: "https://ieq.example.com",
        originHeader: "https://evil.example.com",
        refererHeader: null,
      })
    ).toBe(false);

    expect(
      isOriginAllowedForMutation({
        method: "DELETE",
        requestOrigin: "https://ieq.example.com",
        originHeader: null,
        refererHeader: "https://evil.example.com/attack",
      })
    ).toBe(false);

    expect(
      isOriginAllowedForMutation({
        method: "POST",
        requestOrigin: "http://localhost:3000",
        originHeader: "http://localhost:3000",
        refererHeader: null,
      })
    ).toBe(true);
  });
});
