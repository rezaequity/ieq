export type RoleCode = "viewer" | "researcher" | "admin";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  roleCode: RoleCode;
}

export function hasRole(user: SessionUser | null, allowed: RoleCode[]): boolean {
  if (!user) return false;
  return allowed.includes(user.roleCode);
}
