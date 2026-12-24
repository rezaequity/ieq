-- Additive migration: persistent cover photos for GICS sectors (R2-backed, admin-managed)
CREATE TABLE IF NOT EXISTS sector_cover_photos (
  sector_code TEXT PRIMARY KEY REFERENCES gics_sectors(code) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  focal_point TEXT NOT NULL DEFAULT 'center',
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
