# Security, Access Control & Data Governance — Indonesia Equity Intelligence

**Authoritative Specification:** `MASTER_PROJECT_INSTRUCTION.md` (Parts 6, 11, 13)  
**Document Status:** Phase 0 Baseline (`2026-12-20`)

---

## 1. Authentication & Session Security

- **Provider:** Better Auth (`better-auth/minimal`) backed by `@better-auth/drizzle-adapter` (`provider: "sqlite"`) on Cloudflare D1.
- **Workers Crypto Compatibility:** Uses Cloudflare Workers-compliant password hashing (strictly avoiding the legacy prototype's incompatible `310,000`-iteration PBKDF2 call which fails Workers' `100,000`-iteration Web Crypto cap).
- **Session Cookies:** `HttpOnly`, `Secure` (production HTTPS), `SameSite=Lax`, signed/hashed session tokens stored in `sessions` with rolling expiration and immediate server-side revocation on sign-out or role change.
- **Zero Default Credentials:** NEVER seed hardcoded admin/researcher passwords into migrations or bootstrap scripts. Initial Admin accounts are provisioned exclusively via explicit CLI bootstrap using environment secrets or interactive invitation.
- **CSRF & Origin Protection:** State-changing endpoints (`POST`, `PUT`, `PATCH`, `DELETE`) verify `Origin` / `Referer` against allowed application origins and Better Auth CSRF checks.

---

## 2. Role-Based Access Control (RBAC) Matrix

| Capability | Public (Unauth) | Viewer | Researcher | Admin |
|---|:---:|:---:|:---:|:---:|
| Browse Universe, Sectors, Industries, Company Overviews | Read-only (no private data) | Read | Read | Read |
| Stateless Comparison & Screener Preview | Limited | Yes | Yes | Yes |
| Personal Watchlists, Research Notes, Saved Screens, Valuations | No | Own Only | Own + Team | Own + Team |
| Submit Data Issue / Coverage Request Tickets | No | Yes | Yes | Yes |
| Propose GICS Classification Changes & Manage Sources | No | No | Yes | Yes |
| Approve/Reject GICS Classifications & Edit Taxonomy | No | No | No | Yes |
| Upload Workbooks / Run Ingestion Pipelines | No | No | No | Yes |
| User/Role Administration & Audit Log Inspection | No | No | No | Yes |

*Future Monetization Readiness:* `roles.tier_code` separates functional permissions (`admin`, `researcher`, `viewer`) from future commercial subscription tiers (`free`, `pro`, `institutional`) without blocking core research delivery.

---

## 3. Input, Upload & API Hardening

- **Strict Schema Validation:** Every API route validates path params, query params, and JSON bodies with Zod (`validations/`), rejecting unknown or malformed fields with HTTP `400`.
- **Bounded Payloads:** Enforce maximum JSON body size (`256 KB`) and direct streaming R2 uploads for `.xlsx`/`.csv` workbooks (`<= 25 MB` initial limit) with magic-byte verification (ZIP header for `.xlsx`) and SHA-256 hashing.
- **No Raw Error Leakage:** All `500` responses log structured JSON diagnostics to Cloudflare Workers Logs (`observability.enabled = true`) and return sanitized opaque error codes to clients.
- **Strict Tenant / Owner Isolation:** Every query to `watchlists`, `research_notes`, `investment_theses`, `saved_comparisons`, `valuation_models`, and `ranking_snapshots` MUST include `WHERE user_id = :authenticatedUserId` (or explicit team visibility check for `team` notes).

---

## 4. Research & Data Governance Controls

1. **Source Traceability:** Every workbook import creates an `ingestion_runs` record with SHA-256 hash and R2 archive key; source metadata links to `research_sources` (`Tier 1`, `Tier 2`, `Tier 3`).
2. **Non-Fabrication Rule:** Zero synthetic issuers or fabricated financial values in production databases. Test fixtures carry `is_synthetic = 1` and execute only in isolated temporary SQLite/Miniflare test databases.
3. **Immutable Change Audit:** Every classification approval, source update, QA exception status change, and role modification writes a `before_json` / `after_json` record to `audit_logs`.
4. **Secret Hygiene:** `.gitignore` excludes `.env`, `.env.*`, `.dev.vars`, `*.db`, and `.wrangler/`. Cloudflare runtime secrets are injected solely via `wrangler secret put` or GitHub Actions encrypted repository secrets.
5. **Repository Privacy:** GitHub repository `equity-research-intelligence` MUST remain **Private** (`visibility = private`).
