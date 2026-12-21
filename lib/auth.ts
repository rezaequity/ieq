import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "@/database";
import * as schema from "@/database/schema";

export function createAuth(baseURL?: string) {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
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
