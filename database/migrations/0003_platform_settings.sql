-- Indonesia Equity Intelligence
-- Migration 0003: Platform Display & Governance Settings (Cloudflare D1 compatible, zero PRAGMA)

CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT OR IGNORE INTO platform_settings(key, value_json)
VALUES ('homepage_macro_layout', '"E"');
