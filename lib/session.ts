import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { users } from "@/database/schema";
import { createAuth } from "@/lib/auth";
import { hasRole, type RoleCode, type SessionUser } from "@/lib/rbac";

export { hasRole, type RoleCode, type SessionUser };

export async function getSessionUser(request: Request): Promise<SessionUser | null> {
  try {
    const auth = createAuth(new URL(request.url).origin);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) return null;

    // Always read authoritative role_code & active status from D1
    const db = getDb();
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        roleCode: users.roleCode,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!row || row.isActive !== 1) return null;
    const role = (["viewer", "researcher", "admin"].includes(row.roleCode)
      ? row.roleCode
      : "viewer") as RoleCode;

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      roleCode: role,
    };
  } catch {
    return null;
  }
}

export async function getServerSessionUser(): Promise<SessionUser | null> {
  try {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "localhost:3000";
    const proto = hdrs.get("x-forwarded-proto") || "http";
    const auth = createAuth(`${proto}://${host}`);
    const session = await auth.api.getSession({ headers: hdrs });
    if (!session?.user?.id) return null;

    const db = getDb();
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        roleCode: users.roleCode,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!row || row.isActive !== 1) return null;
    const role = (["viewer", "researcher", "admin"].includes(row.roleCode)
      ? row.roleCode
      : "viewer") as RoleCode;

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      roleCode: role,
    };
  } catch {
    return null;
  }
}

export function getClientIp(request: Request): string | null {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}
