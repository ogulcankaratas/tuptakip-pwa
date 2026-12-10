-- ============================================================================
-- TüpTakip — Cloudflare D1 (SQLite) Veritabanı Şeması
-- ============================================================================

CREATE TABLE IF NOT EXISTS cylinders (
  id TEXT PRIMARY KEY,
  qr_code TEXT NOT NULL UNIQUE,
  raw_qr_value TEXT,
  last_scan_format TEXT,
  gas_type TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('compressed', 'liquefied')),
  water_volume_liters REAL NOT NULL CHECK (water_volume_liters > 0),
  max_pressure_bar REAL NOT NULL CHECK (max_pressure_bar > 0),
  tare_weight_kg REAL NOT NULL CHECK (tare_weight_kg > 0),
  z_factor REAL NOT NULL DEFAULT 1.0,
  status TEXT NOT NULL CHECK (status IN ('Depoda Dolu', 'Kullanımda', 'Boş')),
  location TEXT NOT NULL,
  recorded_pressure_bar REAL,
  recorded_gross_weight_kg REAL,
  flow_rate_lpm REAL NOT NULL DEFAULT 0,
  flow_rate_kg_per_hour REAL,
  session_started_at TEXT,
  has_anomaly INTEGER NOT NULL DEFAULT 0,
  anomaly_detail TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_cylinders_qr ON cylinders (qr_code);
CREATE INDEX IF NOT EXISTS idx_cylinders_status ON cylinders (status);
CREATE INDEX IF NOT EXISTS idx_cylinders_location ON cylinders (location);

CREATE TABLE IF NOT EXISTS cylinder_logs (
  id TEXT PRIMARY KEY,
  cylinder_id TEXT NOT NULL REFERENCES cylinders(id) ON DELETE CASCADE,
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  recorded_pressure_bar REAL,
  recorded_gross_weight_kg REAL,
  expected_value REAL,
  deviation_percent REAL,
  is_anomaly INTEGER NOT NULL DEFAULT 0,
  location TEXT
);

CREATE INDEX IF NOT EXISTS idx_cylinder_logs_cyl_time ON cylinder_logs (cylinder_id, timestamp DESC);
