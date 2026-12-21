import { NextResponse } from "next/server";
import { getSessionUser, hasRole } from "@/lib/session";
import { listAuditLogs } from "@/services/admin-service";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!hasRole(user, ["admin"])) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Admin role required." } }, { status: 403 });
  }
  const logs = await listAuditLogs();
  return NextResponse.json({ data: logs });
}
