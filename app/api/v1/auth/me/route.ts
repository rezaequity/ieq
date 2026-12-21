import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  return NextResponse.json({ data: { authenticated: Boolean(user), user } });
}
