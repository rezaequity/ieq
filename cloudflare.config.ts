import { bindings, defineConfig } from "@cloudflare/config/public";

export default defineConfig({
  worker: {
    name: "indonesia-equity-intelligence",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-20",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    env: {
      DB: bindings.d1({
        id: "00000000-0000-0000-0000-000000000000",
        name: "ieq-local-db",
      }),
      RAW_BUCKET: bindings.r2({
        name: "ieq-local-raw",
      }),
    },
  },
});
