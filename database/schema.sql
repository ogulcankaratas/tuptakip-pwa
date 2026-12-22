-- ============================================================================
-- TüpTakip — Medikal ve Endüstriyel Gaz Tüpü Tüketim & Envanter Platformu
-- PostgreSQL 16+ Veritabanı Şeması (Backend Geçişine Hazır)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENUM TİPLERİ
-- ----------------------------------------------------------------------------
CREATE TYPE gas_category AS ENUM ('compressed', 'liquefied');

CREATE TYPE gas_type_enum AS ENUM (
  'O2 (Medikal Oksijen)',
  'Medikal Hava',
  'Argon',
  'Azot',
  'CO2 (Karbondioksit)',
  'N2O (Azot Protoksit)',
  'Asetilen'
);

CREATE TYPE cylinder_status AS ENUM (
  'Depoda Dolu',
  'Kullanımda',
  'Boş'
);

CREATE TYPE log_event_type AS ENUM (
  'created',
  'session_start',
  'measurement',
  'status_change',
  'location_change',
  'anomaly_alert',
  'anomaly_resolved',
  'refill_completed'
);

-- ----------------------------------------------------------------------------
-- 2. LOKASYONLAR / BİRİMLER TABLOSU
-- ----------------------------------------------------------------------------
CREATE TABLE locations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL UNIQUE,
  zone_group    VARCHAR(80)  NOT NULL, -- örn: 'Acil Servis', 'Yoğun Bakım', 'Kaynak Atölyesi', 'Ana Depo'
  facility_type VARCHAR(30)  NOT NULL CHECK (facility_type IN ('medikal', 'endustriyel', 'depo')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. ANA TÜP ENVANTER TABLOSU
-- ----------------------------------------------------------------------------
CREATE TABLE cylinders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_code                  VARCHAR(40)     NOT NULL UNIQUE,
  raw_qr_value             TEXT,
  last_scan_format         VARCHAR(32),
  gas_type                 gas_type_enum   NOT NULL,
  category                 gas_category    NOT NULL,

  -- Fiziksel Sabitler
  water_volume_liters      NUMERIC(6, 2)   NOT NULL CHECK (water_volume_liters > 0),
  max_pressure_bar         NUMERIC(6, 2)   NOT NULL CHECK (max_pressure_bar > 0),
  tare_weight_kg           NUMERIC(6, 2)   NOT NULL CHECK (tare_weight_kg > 0),
  z_factor                 NUMERIC(5, 3)   NOT NULL DEFAULT 1.000 CHECK (z_factor > 0.2 AND z_factor <= 1.5),

  -- Operasyonel Durum
  status                   cylinder_status NOT NULL DEFAULT 'Depoda Dolu',
  location                 VARCHAR(120)    NOT NULL,

  -- Son Ölçüm Değerleri (Gaz fazına göre biri doldurulur)
  recorded_pressure_bar    NUMERIC(6, 2)   CHECK (recorded_pressure_bar IS NULL OR recorded_pressure_bar >= 0),
  recorded_gross_weight_kg NUMERIC(7, 2)   CHECK (recorded_gross_weight_kg IS NULL OR recorded_gross_weight_kg >= 0),

  -- Tüketim Hızı ve Sanal Geri Sayım Oturumu
  flow_rate_lpm            NUMERIC(7, 2)   NOT NULL DEFAULT 0 CHECK (flow_rate_lpm >= 0),
  flow_rate_kg_per_hour    NUMERIC(7, 3)   CHECK (flow_rate_kg_per_hour IS NULL OR flow_rate_kg_per_hour >= 0),
  session_started_at       TIMESTAMPTZ,

  -- Anomali / Sızıntı Bayrağı
  has_anomaly              BOOLEAN         NOT NULL DEFAULT FALSE,
  anomaly_detail           TEXT,

  notes                    TEXT,
  created_at               TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

  -- Fiziksel Faz Bütünlük Kısıtları
  CONSTRAINT chk_compressed_has_pressure CHECK (
    category <> 'compressed' OR recorded_pressure_bar IS NOT NULL
  ),
  CONSTRAINT chk_liquefied_has_weight CHECK (
    category <> 'liquefied' OR recorded_gross_weight_kg IS NOT NULL
  )
);

CREATE INDEX idx_cylinders_qr_code    ON cylinders (qr_code);
CREATE INDEX idx_cylinders_status     ON cylinders (status);
CREATE INDEX idx_cylinders_location   ON cylinders (location);
CREATE INDEX idx_cylinders_anomaly    ON cylinders (has_anomaly) WHERE has_anomaly = TRUE;

-- ----------------------------------------------------------------------------
-- 4. TARİHÇELİ ÖLÇÜM, DURUM VE ANOMALİ LOGLARI
-- ----------------------------------------------------------------------------
CREATE TABLE cylinder_logs (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cylinder_id              UUID           NOT NULL REFERENCES cylinders(id) ON DELETE CASCADE,
  event_type               log_event_type NOT NULL,
  title                    VARCHAR(160)   NOT NULL,
  details                  TEXT           NOT NULL,
  recorded_pressure_bar    NUMERIC(6, 2),
  recorded_gross_weight_kg NUMERIC(7, 2),
  expected_value           NUMERIC(7, 2),
  deviation_percent        NUMERIC(6, 2),
  is_anomaly               BOOLEAN        NOT NULL DEFAULT FALSE,
  location                 VARCHAR(120),
  actor_name               VARCHAR(100),
  created_at               TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cylinder_logs_cyl_time ON cylinder_logs (cylinder_id, created_at DESC);
CREATE INDEX idx_cylinder_logs_anomaly  ON cylinder_logs (is_anomaly) WHERE is_anomaly = TRUE;

-- ----------------------------------------------------------------------------
-- 5. İKMAL / DOLUM SİPARİŞ LİSTESİ TABLOLARI
-- ----------------------------------------------------------------------------
CREATE TABLE refill_orders (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code    VARCHAR(40) NOT NULL UNIQUE,
  supplier_name VARCHAR(140),
  status        VARCHAR(30) NOT NULL DEFAULT 'Taslak'
                CHECK (status IN ('Taslak', 'Gönderildi', 'Tamamlandı', 'İptal')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at  TIMESTAMPTZ
);

CREATE TABLE refill_order_items (
  order_id    UUID NOT NULL REFERENCES refill_orders(id) ON DELETE CASCADE,
  cylinder_id UUID NOT NULL REFERENCES cylinders(id) ON DELETE RESTRICT,
  PRIMARY KEY (order_id, cylinder_id)
);

-- ----------------------------------------------------------------------------
-- 6. OTOMATİK updated_at TETİKLEYİCİSİ
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cylinders_updated_at
BEFORE UPDATE ON cylinders
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. CANLI SANAL GERİ SAYIM GÖRÜNÜMÜ (VIRTUAL GAUGING VIEW)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_cylinder_live_telemetry AS
SELECT
  c.id,
  c.qr_code,
  c.gas_type,
  c.category,
  c.status,
  c.location,
  c.has_anomaly,
  CASE
    WHEN c.category = 'compressed' THEN
      GREATEST(
        0,
        ((COALESCE(c.recorded_pressure_bar, 0) * c.water_volume_liters) / c.z_factor)
        - CASE
            WHEN c.status = 'Kullanımda' AND c.session_started_at IS NOT NULL THEN
              c.flow_rate_lpm * GREATEST(0, EXTRACT(EPOCH FROM (NOW() - c.session_started_at)) / 60.0)
            ELSE 0
          END
      )
    ELSE NULL
  END AS live_gas_liters,
  CASE
    WHEN c.category = 'liquefied' THEN
      GREATEST(
        0,
        GREATEST(0, COALESCE(c.recorded_gross_weight_kg, c.tare_weight_kg) - c.tare_weight_kg)
        - CASE
            WHEN c.status = 'Kullanımda' AND c.session_started_at IS NOT NULL THEN
              COALESCE(c.flow_rate_kg_per_hour, 0) * GREATEST(0, EXTRACT(EPOCH FROM (NOW() - c.session_started_at)) / 3600.0)
            ELSE 0
          END
      )
    ELSE NULL
  END AS live_net_weight_kg
FROM cylinders c;

-- ----------------------------------------------------------------------------
-- 8. ÖRNEK BAŞLANGIÇ VERİLERİ (SEED)
-- ----------------------------------------------------------------------------
INSERT INTO locations (name, zone_group, facility_type) VALUES
  ('Acil Servis',           'Acil Servis',     'medikal'),
  ('Yoğun Bakım',           'Yoğun Bakım',     'medikal'),
  ('Ameliyathane',          'Yoğun Bakım',     'medikal'),
  ('1. Kaynak İstasyonu',   'Kaynak Atölyesi', 'endustriyel'),
  ('2. Kaynak İstasyonu',   'Kaynak Atölyesi', 'endustriyel'),
  ('Kaynak Atölyesi',       'Kaynak Atölyesi', 'endustriyel'),
  ('Ana Depo',              'Ana Depo',        'depo')
ON CONFLICT (name) DO NOTHING;

INSERT INTO cylinders (
  qr_code, gas_type, category, water_volume_liters, max_pressure_bar,
  tare_weight_kg, z_factor, status, location,
  recorded_pressure_bar, recorded_gross_weight_kg, flow_rate_lpm, flow_rate_kg_per_hour, session_started_at
) VALUES
  ('TR-O2-1042',  'O2 (Medikal Oksijen)', 'compressed', 10, 200, 14.5, 0.93, 'Kullanımda',  'Acil Servis',         32,   NULL, 15.0, NULL, NOW() - INTERVAL '5 minutes'),
  ('TR-O2-1088',  'O2 (Medikal Oksijen)', 'compressed', 40, 200, 52.0, 0.93, 'Kullanımda',  'Yoğun Bakım',         145,  NULL, 6.0,  NULL, NOW() - INTERVAL '40 minutes'),
  ('TR-AR-3010',  'Argon',                'compressed', 50, 200, 62.0, 1.00, 'Kullanımda',  '2. Kaynak İstasyonu', 118,  NULL, 12.0, NULL, NOW() - INTERVAL '25 minutes'),
  ('TR-CO2-2085', 'CO2 (Karbondioksit)',  'liquefied',  40, 60,  46.5, 1.00, 'Kullanımda',  '1. Kaynak İstasyonu', NULL, 64.2, 16.4, 1.80, NOW() - INTERVAL '35 minutes'),
  ('TR-N2-6021',  'Azot',                 'compressed', 50, 300, 68.0, 1.00, 'Depoda Dolu', 'Ana Depo',            300,  NULL, 0,    NULL, NULL),
  ('TR-O2-1019',  'O2 (Medikal Oksijen)', 'compressed', 10, 200, 14.5, 0.93, 'Boş',         'Acil Servis',         0,    NULL, 0,    NULL, NULL)
ON CONFLICT (qr_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 9. SAHA MOBİL OPERASYON TABLOLARI (CARİ, TESLİM FİŞİ, İRSALİYE, TRANSFER)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(32) NOT NULL UNIQUE,
  name        VARCHAR(180) NOT NULL,
  category    VARCHAR(32) NOT NULL DEFAULT 'Endüstriyel',
  city        VARCHAR(96) NOT NULL DEFAULT '',
  phone       VARCHAR(32) NOT NULL DEFAULT '',
  balance_tl  NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS field_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type      VARCHAR(24) NOT NULL CHECK (doc_type IN ('teslim', 'satis', 'cari-sevk', 'alim', 'muhtelif')),
  doc_no        VARCHAR(48) NOT NULL,
  customer_id   TEXT NOT NULL,
  customer_code VARCHAR(32) NOT NULL,
  customer_name VARCHAR(180) NOT NULL,
  vehicle_plate VARCHAR(24) NOT NULL DEFAULT '34FIU772',
  operator_name VARCHAR(96) NOT NULL DEFAULT 'COŞKUN ÇİL - KARTAL',
  items_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  verilen_count INTEGER NOT NULL DEFAULT 0,
  alinan_count  INTEGER NOT NULL DEFAULT 0,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_field_documents_type_time ON field_documents (doc_type, created_at DESC);

CREATE TABLE IF NOT EXISTS depot_transfers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_no          VARCHAR(48) NOT NULL,
  source_location VARCHAR(96) NOT NULL,
  target_location VARCHAR(96) NOT NULL,
  operator_name   VARCHAR(96) NOT NULL DEFAULT 'COŞKUN ÇİL - KARTAL',
  items_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
