-- Additive migration: persistent 16:9 cover photos for GICS industries & sub-industries (R2-backed)
CREATE TABLE IF NOT EXISTS industry_cover_photos (
  taxonomy_code TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  focal_point TEXT NOT NULL DEFAULT 'center',
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
