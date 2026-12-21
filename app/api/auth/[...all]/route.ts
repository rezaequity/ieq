import { createAuth } from "@/lib/auth";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return createAuth(origin).handler(request);
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  return createAuth(origin).handler(request);
}
