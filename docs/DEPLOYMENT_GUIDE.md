# Deployment & Operations Guide — Indonesia Equity Intelligence

**Target Platform:** Cloudflare Workers (`vinext`) + Cloudflare D1 + Cloudflare R2 + GitHub Actions  
**Repository:** `equity-research-intelligence` (Private)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Environments

| Environment | Compute | Database | Object Storage | Purpose |
|---|---|---|---|---|
| **Local Dev** | `vinext dev` / `wrangler dev` (Miniflare) | Local D1 SQLite (`.wrangler/state/`) | Local R2 emulation | Day-to-day feature development & fast iteration |
| **Staging / Preview** | Cloudflare Workers Preview (`wrangler deploy --env staging`) | D1 `ieq-staging-db` | R2 `ieq-staging-raw` | Pre-release QA, migration dry-runs, browser verification |
| **Production** | Cloudflare Workers (`wrangler deploy --env production`) | D1 `ieq-prod-db` | R2 `ieq-prod-raw` | Live customer-facing application |

---

## 2. Required Wrangler Configuration Baseline

Per Cloudflare Workers best practices:
- Pin `compatibility_date` to current release date (e.g. `"2026-12-20"`) and review periodically.
- Enable **both** Workers Logs and Traces explicitly in `wrangler.jsonc`:
  ```jsonc
  {
    "observability": {
      "enabled": true,
      "traces": { "enabled": true }
    }
  }
  ```
- Bind D1 (`DB`) with `"migrations_dir": "database/migrations"` and R2 (`RAW_BUCKET`).
- Run `bunx wrangler types` after any binding change to keep TypeScript `Env` definitions in sync.

---

## 3. Environment Variables & Secrets Contract (`.env.example`)

Never commit real credentials. Configure locally via `.dev.vars` (gitignored) and in Cloudflare via `wrangler secret put`:

```dotenv
# Application
APP_ENV=development
APP_BASE_URL=http://localhost:3000

# Better Auth
BETTER_AUTH_SECRET=<generate-32-byte-hex-secret>
BETTER_AUTH_URL=http://localhost:3000

# Cloudflare (CI / Remote Drizzle Kit & Python D1 HTTP Loader only)
CLOUDFLARE_ACCOUNT_ID=<cloudflare-account-id>
CLOUDFLARE_D1_DATABASE_ID=<d1-database-uuid>
CLOUDFLARE_API_TOKEN=<scoped-d1-r2-workers-token>

# External Data Connectors (Optional — NOT CONNECTED by default)
IDX_DATA_FEED_URL=
IDX_DATA_FEED_API_KEY=
MARKET_DATA_PROVIDER=
MARKET_DATA_API_KEY=
```

---

## 4. Database Migration & Backup Strategy

- **Forward-only SQL migrations:** Stored in `database/migrations/0001_initial_schema.sql`, `0002_...sql`, applied via:
  - Local: `bunx wrangler d1 migrations apply ieq-local-db --local`
  - Remote Staging/Prod: `bunx wrangler d1 migrations apply ieq-prod-db --remote`
- **Backup & Point-in-Time Recovery:** Leverage Cloudflare D1 Time Travel (30-day PITR on Workers Paid) plus scheduled weekly SQL/export snapshots archived to a dedicated R2 backup prefix before major ingestion runs.

---

## 5. External Prerequisites & Current Connection Status

| Dependency | Current Status (`2026-12-20`) | Action Required Before Production Deploy |
|---|---|---|
| **Local Toolchain (Git, Node.js LTS, Bun, `gh`, Python 3.13 + `openpyxl`)** | **Installed & Verified** | Complete |
| **GitHub CLI Auth & Private Repo `equity-research-intelligence`** | **Not Authenticated** | Run `gh auth login`, verify/create private repo `equity-research-intelligence`, add remote `origin`, push initial commit. |
| **Cloudflare Account (`53880195aa88598c3c1fbaa748168345`)** | **MCP Signed In (Read-only account scope)** | Either grant `workers-scripts`, `d1`, and `workers-r2` scopes on Cloudflare MCP or run `bunx wrangler login` locally to provision D1/R2 and deploy. |
| **Live IDX / Market Price / Financial Filing APIs** | **Not Connected** | Adapter interfaces implemented; manual `.xlsx`/`.csv` upload pipeline serves as authoritative ingestion path until licensed feeds are connected. |
