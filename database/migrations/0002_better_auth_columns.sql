-- Indonesia Equity Intelligence
-- Migration 0002: Better Auth v1.7 Drizzle Adapter Compatibility Columns & Verifications Table
-- Note: Zero PRAGMA statements for native Cloudflare D1 compatibility.

ALTER TABLE accounts ADD COLUMN id_token TEXT;
ALTER TABLE accounts ADD COLUMN access_token_expires_at TEXT;
ALTER TABLE accounts ADD COLUMN refresh_token_expires_at TEXT;
ALTER TABLE accounts ADD COLUMN scope TEXT;

CREATE TABLE IF NOT EXISTS verifications (
    id TEXT PRIMARY KEY,
    identifier TEXT NOT NULL,
    value TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_verifications_identifier ON verifications(identifier);
