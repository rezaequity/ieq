import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "@/database";
import * as schema from "@/database/schema";

export function createAuth(baseURL?: string) {
  const configuredSecret = process.env.BETTER_AUTH_SECRET?.trim();
  const isProd = process.env.NODE_ENV === "production";
  const isLocalHost =
    !baseURL ||
    baseURL.includes("localhost") ||
    baseURL.includes("127.0.0.1");

  if (isProd && !isLocalHost && (!configuredSecret || configuredSecret.length < 32)) {
    throw new Error(
      "BETTER_AUTH_SECRET must be set to a cryptographically strong (>=32 char) secret in production."
    );
  }

  const secret =
    configuredSecret ||
    "dev-only-placeholder-secret-replace-with-32-byte-hex-in-prod";

  return betterAuth({
    secret,
    baseURL: baseURL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    database: drizzleAdapter(getDb(), {
      provider: "sqlite",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: isLocalHost ? 4 : 8,
    },
    user: {
      additionalFields: {
        roleCode: {
          type: "string",
          defaultValue: "viewer",
          input: false,
        },
      },
    },
  });
}
