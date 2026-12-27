import {
  Cylinder,
  CylinderLog,
  CylinderStatus,
  GAS_SPECS,
  GasType,
  OpticalFormatLabel
} from '../src/types/cylinder';
import {
  Customer,
  DepotTransfer,
  DepotTransferItem,
  DOCUMENT_TYPE_META,
  FieldDocument,
  FieldDocumentItem,
  FieldDocumentType
} from '../src/types/field';
import { evaluateReadingAnomaly, formatTR } from '../src/lib/physics';
import { createSeedCylinders } from '../src/lib/seedData';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

interface AssetsFetcherLike {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  DB: D1DatabaseLike;
  ASSETS?: AssetsFetcherLike;
  WEB_ALLOWED_IPS?: string;
}

const RESTRICTED_WEB_HOSTS = new Set(['tuptakip.app', 'www.tuptakip.app']);

function parseAllowedIps(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .map((ip) => ip.trim().toLowerCase())
    .filter(Boolean);
}

function renderForbiddenHtml(clientIp: string): Response {
  const safeIp = clientIp.replace(/[<>&"']/g, '');
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Erişim Kısıtlı — TüpTakip</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 20px; padding: 32px; text-align: center; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; background: rgba(239,68,68,0.18); color: #fca5a5; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; }
    h1 { margin: 16px 0 8px; font-size: 22px; font-weight: 800; }
    p { margin: 0; color: #94a3b8; font-size: 14px; line-height: 1.6; }
    .ip { margin-top: 20px; padding: 10px 14px; border-radius: 12px; background: #0f172a; border: 1px solid #334155; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">403 • ERİŞİM KISITLI</span>
    <h1>Yetkisiz Erişim</h1>
    <p>TüpTakip Web Yönetim Paneli yalnızca yetkili bilgisayar IP adresinden erişime açıktır.</p>
    <div class="ip">İstek IP: ${safeIp || 'Bilinmiyor'}</div>
  </div>
</body>
</html>`;
  return new Response(html, {
    status: 403,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function renderStaticPublicInfoPage(kind: 'privacy' | 'support'): Response {
  const title =
    kind === 'privacy'
      ? 'Gizlilik Politikası / Privacy Policy — TüpTakip'
      : 'Teknik Destek / Support — TüpTakip';
  const description =
    kind === 'privacy'
      ? 'TüpTakip iOS ve mobil uygulaması gizlilik politikası, kamera erişim beyanı ve veri koruma ilkeleri.'
      : 'TüpTakip iOS ve mobil uygulaması teknik destek, iletişim ve sık sorulan sorular.';
  const heading =
    kind === 'privacy'
      ? 'TüpTakip Gizlilik Politikası / Privacy Policy'
      : 'TüpTakip Teknik Destek / Support';
  const body =
    kind === 'privacy'
      ? `<p class="meta">Uygulama: TüpTakip (<code>app.tuptakip.ios</code> • <code>app.tuptakip.app</code>) • Son güncelleme: 27 Aralık 2026</p>
<h2>1. Genel Bakış</h2>
<p>TüpTakip, medikal ve endüstriyel gaz tüplerinin QR kod, Data Matrix ve barkod tabanlı envanter, basınç/ağırlık ölçümü, depo transferi ve dolum ikmal takibini sağlayan bir operasyon uygulamasıdır.</p>
<h2>2. Kamera Erişimi</h2>
<p>Uygulama kamera erişimini yalnızca gaz tüpleri üzerindeki QR kod, Data Matrix ve barkod etiketlerini okumak için kullanır. Kamera görüntüsü cihaz üzerinde anlık olarak işlenir; <strong>hiçbir fotoğraf veya video kaydedilmez, saklanmaz ve üçüncü taraflarla paylaşılmaz.</strong></p>
<h2>3. Veri Toplama ve Takip</h2>
<ul>
  <li>Kişisel kullanıcı hesabı, kimlik bilgisi, konum verisi veya reklam kimliği toplanmaz.</li>
  <li>Yalnızca operasyonel tüp kayıtları (tüp kodu, gaz türü, basınç/ağırlık ölçümü, lokasyon, transfer ve dolum kayıtları) güvenli HTTPS bağlantısı üzerinden bulut veritabanında (Cloudflare D1) saklanır.</li>
  <li>Üçüncü parti reklam ağı, veri komisyoncusu veya kullanıcı takip (tracking) SDK&apos;sı kullanılmaz.</li>
</ul>
<h2>4. İletişim</h2>
<p>Gizlilik ve veri talepleri için e-posta: <a href="mailto:ogulcankaratas185@gmail.com">ogulcankaratas185@gmail.com</a></p>
<hr />
<h2>English Summary</h2>
<p><strong>TüpTakip</strong> (<code>app.tuptakip.ios</code>) is a gas cylinder QR, Data Matrix, and barcode inventory tracking app. Camera access is used strictly on-device to scan cylinder labels; no photos or videos are recorded, stored, or transmitted. TüpTakip does not collect personal user data, does not track users across apps or websites, and does not integrate third-party advertising SDKs. Operational cylinder records synchronize securely over HTTPS via Cloudflare Workers and D1. Contact: <a href="mailto:ogulcankaratas185@gmail.com">ogulcankaratas185@gmail.com</a>.</p>`
      : `<p class="meta">TüpTakip Mobil &amp; iOS (<code>app.tuptakip.ios</code>) • Yardım ve İletişim</p>
<h2>İletişim / Contact</h2>
<p>Teknik destek, hata bildirimi ve geri bildirimleriniz için bizimle doğrudan iletişime geçebilirsiniz:</p>
<p><strong>E-posta / Email:</strong> <a href="mailto:ogulcankaratas185@gmail.com">ogulcankaratas185@gmail.com</a></p>
<p><strong>Mobil Uygulama:</strong> <a href="https://app.tuptakip.app">https://app.tuptakip.app</a> • <strong>Gizlilik Politikası:</strong> <a href="https://tuptakip.app/privacy">https://tuptakip.app/privacy</a></p>
<h2>Sık Sorulanlar / FAQ</h2>
<ul>
  <li><strong>Kamera tarayıcı açılmıyor:</strong> iPhone Ayarlar &rarr; TüpTakip &rarr; Kamera iznini etkinleştirin veya Tarama ekranındaki manuel kod girişini kullanın.</li>
  <li><strong>Desteklenen barkod formatları:</strong> QR Kod, Data Matrix, Code 128, Code 39 ve EAN-13.</li>
  <li><strong>Veri eşitleme:</strong> Tüm ölçümler, teslim fişleri, depo transferleri ve dolum kayıtları HTTPS üzerinden bulut veritabanı ile anlık eşitlenir.</li>
</ul>`;
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="${description}" />
  <title>${title}</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; padding: 32px 16px; }
    main { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; line-height: 1.7; }
    h1 { margin-top: 0; font-size: 24px; line-height: 1.3; }
    h2 { margin-top: 24px; font-size: 17px; }
    .meta { color: #64748b; font-size: 13px; margin-top: -8px; }
    a { color: #c2410c; font-weight: 600; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 6px; font-size: 0.9em; }
    hr { border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0; }
  </style>
</head>
<body>
  <main><h1>${heading}</h1>${body}</main>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

interface CylinderRow {
  id: string;
  qr_code: string;
  raw_qr_value: string | null;
  last_scan_format: string | null;
  gas_type: GasType;
  category: 'compressed' | 'liquefied';
  water_volume_liters: number;
  max_pressure_bar: number;
  tare_weight_kg: number;
  z_factor: number;
  status: CylinderStatus;
  location: string;
  recorded_pressure_bar: number | null;
  recorded_gross_weight_kg: number | null;
  flow_rate_lpm: number;
  flow_rate_kg_per_hour: number | null;
  session_started_at: string | null;
  has_anomaly: number;
  anomaly_detail: string | null;
  notes: string | null;
}

interface CylinderLogRow {
  id: string;
  cylinder_id: string;
  timestamp: string;
  type: CylinderLog['type'];
  title: string;
  details: string;
  recorded_pressure_bar: number | null;
  recorded_gross_weight_kg: number | null;
  expected_value: number | null;
  deviation_percent: number | null;
  is_anomaly: number;
  location: string | null;
}

interface CustomerRow {
  id: string;
  code: string;
  name: string;
  category: Customer['category'];
  city: string;
  phone: string;
  balance_tl: number;
}

interface FieldDocumentRow {
  id: string;
  doc_type: FieldDocumentType;
  doc_no: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  vehicle_plate: string;
  operator_name: string;
  items_json: string;
  verilen_count: number;
  alinan_count: number;
  notes: string | null;
  created_at: string;
}

interface DepotTransferRow {
  id: string;
  doc_no: string;
  source_location: string;
  target_location: string;
  operator_name: string;
  items_json: string;
  total_count: number;
  created_at: string;
}

function rowToCustomer(r: CustomerRow): Customer {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    category: r.category,
    city: r.city,
    phone: r.phone,
    balance_tl: Number(r.balance_tl || 0)
  };
}

function safeParseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function rowToFieldDocument(r: FieldDocumentRow): FieldDocument {
  return {
    id: r.id,
    doc_type: r.doc_type,
    doc_no: r.doc_no,
    customer_id: r.customer_id,
    customer_code: r.customer_code,
    customer_name: r.customer_name,
    vehicle_plate: r.vehicle_plate,
    operator_name: r.operator_name,
    items: safeParseJsonArray<FieldDocumentItem>(r.items_json),
    verilen_count: Number(r.verilen_count || 0),
    alinan_count: Number(r.alinan_count || 0),
    notes: r.notes ?? undefined,
    created_at: r.created_at
  };
}

function rowToDepotTransfer(r: DepotTransferRow): DepotTransfer {
  return {
    id: r.id,
    doc_no: r.doc_no,
    source_location: r.source_location,
    target_location: r.target_location,
    operator_name: r.operator_name,
    items: safeParseJsonArray<DepotTransferItem>(r.items_json),
    total_count: Number(r.total_count || 0),
    created_at: r.created_at
  };
}

function buildInsertCustomerStmt(db: D1DatabaseLike, c: Customer): D1PreparedStatementLike {
  return db
    .prepare(
      `INSERT INTO customers (id, code, name, category, city, phone, balance_tl)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(c.id, c.code, c.name, c.category, c.city, c.phone, c.balance_tl);
}

function buildInsertDocumentStmt(db: D1DatabaseLike, doc: FieldDocument): D1PreparedStatementLike {
  return db
    .prepare(
      `INSERT INTO field_documents (
        id, doc_type, doc_no, customer_id, customer_code, customer_name,
        vehicle_plate, operator_name, items_json, verilen_count, alinan_count, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      doc.id,
      doc.doc_type,
      doc.doc_no,
      doc.customer_id,
      doc.customer_code,
      doc.customer_name,
      doc.vehicle_plate,
      doc.operator_name,
      JSON.stringify(doc.items),
      doc.verilen_count,
      doc.alinan_count,
      doc.notes ?? null,
      doc.created_at
    );
}

function buildInsertTransferStmt(db: D1DatabaseLike, trf: DepotTransfer): D1PreparedStatementLike {
  return db
    .prepare(
      `INSERT INTO depot_transfers (
        id, doc_no, source_location, target_location, operator_name, items_json, total_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      trf.id,
      trf.doc_no,
      trf.source_location,
      trf.target_location,
      trf.operator_name,
      JSON.stringify(trf.items),
      trf.total_count,
      trf.created_at
    );
}

function generateDocNo(docType: FieldDocumentType): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const rand = new Uint16Array(1);
  crypto.getRandomValues(rand);
  const seq = String(18400 + (rand[0] % 80000)).padStart(9, '0');
  if (docType === 'teslim') {
    return `${dd}/${mm}/${yyyy}/${hh}${min}`;
  }
  if (docType === 'satis') {
    return `OEI${yyyy}${seq}`;
  }
  const prefix = DOCUMENT_TYPE_META[docType]?.docPrefix ?? 'EVR';
  return `${prefix}${yyyy}${mm}${dd}-${hh}${min}`;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function rowToLog(r: CylinderLogRow): CylinderLog {
  return {
    id: r.id,
    timestamp: r.timestamp,
    type: r.type,
    title: r.title,
    details: r.details,
    recordedPressureBar: r.recorded_pressure_bar ?? undefined,
    recordedGrossWeightKg: r.recorded_gross_weight_kg ?? undefined,
    expectedValue: r.expected_value ?? undefined,
    deviationPercent: r.deviation_percent ?? undefined,
    isAnomaly: Boolean(r.is_anomaly),
    location: r.location ?? undefined
  };
}

function rowToCylinder(r: CylinderRow, logs: CylinderLog[]): Cylinder {
  return {
    id: r.id,
    qr_code: r.qr_code,
    raw_qr_value: r.raw_qr_value ?? undefined,
    last_scan_format: (r.last_scan_format as OpticalFormatLabel | null) ?? undefined,
    gas_type: r.gas_type,
    category: r.category,
    water_volume_liters: Number(r.water_volume_liters),
    max_pressure_bar: Number(r.max_pressure_bar),
    tare_weight_kg: Number(r.tare_weight_kg),
    z_factor: Number(r.z_factor),
    status: r.status,
    location: r.location,
    recorded_pressure_bar: r.recorded_pressure_bar !== null ? Number(r.recorded_pressure_bar) : null,
    recorded_gross_weight_kg:
      r.recorded_gross_weight_kg !== null ? Number(r.recorded_gross_weight_kg) : null,
    flow_rate_lpm: Number(r.flow_rate_lpm || 0),
    flow_rate_kg_per_hour:
      r.flow_rate_kg_per_hour !== null ? Number(r.flow_rate_kg_per_hour) : undefined,
    session_started_at: r.session_started_at,
    has_anomaly: Boolean(r.has_anomaly),
    anomaly_detail: r.anomaly_detail,
    notes: r.notes ?? undefined,
    logs
  };
}

function buildInsertCylinderStmt(db: D1DatabaseLike, c: Cylinder): D1PreparedStatementLike {
  return db
    .prepare(
      `INSERT INTO cylinders (
        id, qr_code, raw_qr_value, last_scan_format, gas_type, category,
        water_volume_liters, max_pressure_bar, tare_weight_kg, z_factor,
        status, location, recorded_pressure_bar, recorded_gross_weight_kg,
        flow_rate_lpm, flow_rate_kg_per_hour, session_started_at,
        has_anomaly, anomaly_detail, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      c.id,
      c.qr_code,
      c.raw_qr_value ?? null,
      c.last_scan_format ?? null,
      c.gas_type,
      c.category,
      c.water_volume_liters,
      c.max_pressure_bar,
      c.tare_weight_kg,
      c.z_factor,
      c.status,
      c.location,
      c.recorded_pressure_bar,
      c.recorded_gross_weight_kg,
      c.flow_rate_lpm,
      c.flow_rate_kg_per_hour ?? null,
      c.session_started_at,
      c.has_anomaly ? 1 : 0,
      c.anomaly_detail ?? null,
      c.notes ?? null
    );
}

function buildInsertLogStmt(
  db: D1DatabaseLike,
  cylinderId: string,
  log: CylinderLog
): D1PreparedStatementLike {
  return db
    .prepare(
      `INSERT INTO cylinder_logs (
        id, cylinder_id, timestamp, type, title, details,
        recorded_pressure_bar, recorded_gross_weight_kg,
        expected_value, deviation_percent, is_anomaly, location
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      log.id,
      cylinderId,
      log.timestamp,
      log.type,
      log.title,
      log.details,
      log.recordedPressureBar ?? null,
      log.recordedGrossWeightKg ?? null,
      log.expectedValue ?? null,
      log.deviationPercent ?? null,
      log.isAnomaly ? 1 : 0,
      log.location ?? null
    );
}

async function seedDatabase(db: D1DatabaseLike): Promise<void> {
  const seeds = createSeedCylinders();
  const stmts: D1PreparedStatementLike[] = [];
  for (const c of seeds) {
    stmts.push(buildInsertCylinderStmt(db, c));
    for (const log of c.logs) {
      stmts.push(buildInsertLogStmt(db, c.id, log));
    }
  }
  await db.batch(stmts);
}

async function fetchFieldBootstrap(db: D1DatabaseLike): Promise<{
  customers: Customer[];
  documents: FieldDocument[];
  transfers: DepotTransfer[];
}> {
  const [custRes, docRes, trfRes] = await Promise.all([
    db.prepare('SELECT * FROM customers ORDER BY name ASC').all<CustomerRow>(),
    db.prepare('SELECT * FROM field_documents ORDER BY created_at DESC LIMIT 200').all<FieldDocumentRow>(),
    db.prepare('SELECT * FROM depot_transfers ORDER BY created_at DESC LIMIT 100').all<DepotTransferRow>()
  ]);
  return {
    customers: custRes.results.map(rowToCustomer),
    documents: docRes.results.map(rowToFieldDocument),
    transfers: trfRes.results.map(rowToDepotTransfer)
  };
}

async function ensureSchemaAndSeed(db: D1DatabaseLike): Promise<void> {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cylinders (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cylinder_logs (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Endüstriyel',
      city TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      balance_tl REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS field_documents (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL CHECK (doc_type IN ('teslim', 'satis', 'cari-sevk', 'alim', 'muhtelif')),
      doc_no TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      customer_code TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      vehicle_plate TEXT NOT NULL DEFAULT 'ARAÇ-01',
      operator_name TEXT NOT NULL DEFAULT 'OPERATÖR - MERKEZ',
      items_json TEXT NOT NULL DEFAULT '[]',
      verilen_count INTEGER NOT NULL DEFAULT 0,
      alinan_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS depot_transfers (
      id TEXT PRIMARY KEY,
      doc_no TEXT NOT NULL,
      source_location TEXT NOT NULL,
      target_location TEXT NOT NULL,
      operator_name TEXT NOT NULL DEFAULT 'OPERATÖR - MERKEZ',
      items_json TEXT NOT NULL DEFAULT '[]',
      total_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`)
  ]);

  const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM cylinders').first<{ cnt: number }>();
  if (!countRow || Number(countRow.cnt) === 0) {
    await seedDatabase(db);
  }
}

async function fetchAllCylinders(db: D1DatabaseLike): Promise<Cylinder[]> {
  const [cylRes, logRes] = await Promise.all([
    db.prepare('SELECT * FROM cylinders ORDER BY updated_at DESC, created_at DESC').all<CylinderRow>(),
    db.prepare('SELECT * FROM cylinder_logs ORDER BY timestamp DESC LIMIT 500').all<CylinderLogRow>()
  ]);

  const logsByCyl = new Map<string, CylinderLog[]>();
  for (const row of logRes.results) {
    const arr = logsByCyl.get(row.cylinder_id);
    const log = rowToLog(row);
    if (arr) {
      if (arr.length < 40) arr.push(log);
    } else {
      logsByCyl.set(row.cylinder_id, [log]);
    }
  }

  return cylRes.results.map((r) => rowToCylinder(r, logsByCyl.get(r.id) ?? []));
}

async function fetchCylinderByQr(db: D1DatabaseLike, qrOrRaw: string): Promise<Cylinder | null> {
  const upper = qrOrRaw.trim().toUpperCase();
  const row = await db
    .prepare('SELECT * FROM cylinders WHERE UPPER(qr_code) = ? OR UPPER(raw_qr_value) = ? LIMIT 1')
    .bind(upper, upper)
    .first<CylinderRow>();
  if (!row) return null;

  const logRes = await db
    .prepare('SELECT * FROM cylinder_logs WHERE cylinder_id = ? ORDER BY timestamp DESC LIMIT 40')
    .bind(row.id)
    .all<CylinderLogRow>();

  return rowToCylinder(row, logRes.results.map(rowToLog));
}

async function readJsonBody<T>(request: Request): Promise<T> {
  const raw = await request.text();
  if (raw.length > 64 * 1024) {
    throw new Error('İstek boyutu çok büyük.');
  }
  return (raw ? JSON.parse(raw) : {}) as T;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const startMs = Date.now();
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const path = url.pathname;
    const method = request.method.toUpperCase();

    // tuptakip.app / www.tuptakip.app IP kısıtlaması (app.tuptakip.app mobil erişimi açık kalır)
    if (RESTRICTED_WEB_HOSTS.has(hostname)) {
      const allowedIps = parseAllowedIps(env.WEB_ALLOWED_IPS);
      if (allowedIps.length > 0) {
        const clientIp = (request.headers.get('CF-Connecting-IP') ?? '').trim().toLowerCase();
        if (!clientIp || !allowedIps.includes(clientIp)) {
          if (path === '/privacy' || path === '/privacy/') {
            return renderStaticPublicInfoPage('privacy');
          }
          if (path === '/support' || path === '/support/') {
            return renderStaticPublicInfoPage('support');
          }
          if (path.startsWith('/api/')) {
            return jsonResponse(
              { error: 'Erişim reddedildi: Bu IP adresi web paneli için yetkili değil.' },
              403
            );
          }
          return renderForbiddenHtml(clientIp);
        }
      }
    }

    if (!path.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return jsonResponse({ error: 'Not Found' }, 404);
    }

    let status = 200;
    try {
      await ensureSchemaAndSeed(env.DB);

      // GET /api/health
      if (method === 'GET' && path === '/api/health') {
        const [cylCnt, custCnt, docCnt, trfCnt] = await Promise.all([
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM cylinders').first<{ cnt: number }>(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM customers').first<{ cnt: number }>(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM field_documents').first<{ cnt: number }>(),
          env.DB.prepare('SELECT COUNT(*) AS cnt FROM depot_transfers').first<{ cnt: number }>()
        ]);
        return jsonResponse({
          ok: true,
          database: 'cloudflare-d1',
          cylinders: Number(cylCnt?.cnt ?? 0),
          customers: Number(custCnt?.cnt ?? 0),
          documents: Number(docCnt?.cnt ?? 0),
          transfers: Number(trfCnt?.cnt ?? 0)
        });
      }

      // GET /api/field/bootstrap
      if (method === 'GET' && path === '/api/field/bootstrap') {
        const bootstrap = await fetchFieldBootstrap(env.DB);
        return jsonResponse(bootstrap);
      }

      // GET /api/customers
      if (method === 'GET' && path === '/api/customers') {
        const res = await env.DB.prepare('SELECT * FROM customers ORDER BY name ASC').all<CustomerRow>();
        return jsonResponse({ customers: res.results.map(rowToCustomer) });
      }

      // POST /api/customers
      if (method === 'POST' && path === '/api/customers') {
        const body = await readJsonBody<{
          code?: string;
          name: string;
          category?: Customer['category'];
          city?: string;
          phone?: string;
          balance_tl?: number;
        }>(request);

        const cleanName = (body.name ?? '').trim().toLocaleUpperCase('tr-TR');
        if (!cleanName) {
          status = 400;
          return jsonResponse({ error: 'Müşteri adı boş olamaz.' }, 400);
        }
        const rand = new Uint16Array(1);
        crypto.getRandomValues(rand);
        const code = (body.code?.trim().toUpperCase() || `M${1000000 + (rand[0] % 899999)}`).replace(
          /\s+/g,
          ''
        );
        const customer: Customer = {
          id: `cust-${crypto.randomUUID()}`,
          code,
          name: cleanName,
          category: body.category ?? 'Endüstriyel',
          city: body.city?.trim() || 'İstanbul',
          phone: body.phone?.trim() || '',
          balance_tl: Number(body.balance_tl ?? 0)
        };
        await buildInsertCustomerStmt(env.DB, customer).run();
        status = 201;
        return jsonResponse({ customer }, 201);
      }

      // PATCH /api/customers/:id
      if (method === 'PATCH' && path.startsWith('/api/customers/')) {
        const custId = decodeURIComponent(path.replace(/^\/api\/customers\//, '')).trim();
        const existing = await env.DB
          .prepare('SELECT * FROM customers WHERE id = ?')
          .bind(custId)
          .first<CustomerRow>();
        if (!existing) {
          status = 404;
          return jsonResponse({ error: 'Cari kayıt bulunamadı.' }, 404);
        }
        const body = await readJsonBody<{
          code?: string;
          name?: string;
          category?: Customer['category'];
          city?: string;
          phone?: string;
          balance_tl?: number;
        }>(request);

        const nextCode = (body.code?.trim().toUpperCase() || existing.code).replace(/\s+/g, '');
        const nextName = (body.name?.trim().toLocaleUpperCase('tr-TR') || existing.name);
        const nextCategory: Customer['category'] =
          body.category === 'Medikal' || body.category === 'Endüstriyel' || body.category === 'Bireysel'
            ? body.category
            : existing.category;
        const nextCity = body.city !== undefined ? body.city.trim() : existing.city;
        const nextPhone = body.phone !== undefined ? body.phone.trim() : existing.phone;
        const nextBalance =
          body.balance_tl !== undefined && Number.isFinite(Number(body.balance_tl))
            ? Number(body.balance_tl)
            : Number(existing.balance_tl || 0);

        await env.DB
          .prepare(
            `UPDATE customers SET code = ?, name = ?, category = ?, city = ?, phone = ?, balance_tl = ? WHERE id = ?`
          )
          .bind(nextCode, nextName, nextCategory, nextCity, nextPhone, nextBalance, custId)
          .run();

        const updated: Customer = {
          id: custId,
          code: nextCode,
          name: nextName,
          category: nextCategory,
          city: nextCity,
          phone: nextPhone,
          balance_tl: nextBalance
        };
        return jsonResponse({ customer: updated });
      }

      // DELETE /api/customers/:id
      if (method === 'DELETE' && path.startsWith('/api/customers/')) {
        const custId = decodeURIComponent(path.replace(/^\/api\/customers\//, '')).trim();
        await env.DB.prepare('DELETE FROM customers WHERE id = ?').bind(custId).run();
        return jsonResponse({ deleted: custId });
      }

      // GET /api/documents
      if (method === 'GET' && path === '/api/documents') {
        const typeFilter = url.searchParams.get('type');
        const res = typeFilter
          ? await env.DB
              .prepare('SELECT * FROM field_documents WHERE doc_type = ? ORDER BY created_at DESC LIMIT 200')
              .bind(typeFilter)
              .all<FieldDocumentRow>()
          : await env.DB
              .prepare('SELECT * FROM field_documents ORDER BY created_at DESC LIMIT 200')
              .all<FieldDocumentRow>();
        return jsonResponse({ documents: res.results.map(rowToFieldDocument) });
      }

      // POST /api/documents (save Teslim Fişi / E-Satış / Cari Sevk / Alım / Muhtelif + update cylinders atomically)
      if (method === 'POST' && path === '/api/documents') {
        const body = await readJsonBody<{
          doc_type: FieldDocumentType;
          doc_no?: string;
          customer_id: string;
          customer_code: string;
          customer_name: string;
          vehicle_plate?: string;
          operator_name?: string;
          items: FieldDocumentItem[];
          notes?: string;
        }>(request);

        if (!DOCUMENT_TYPE_META[body.doc_type]) {
          status = 400;
          return jsonResponse({ error: 'Geçersiz evrak türü.' }, 400);
        }
        if (!body.customer_name?.trim()) {
          status = 400;
          return jsonResponse({ error: 'Lütfen bir müşteri seçin.' }, 400);
        }

        const items = Array.isArray(body.items) ? body.items : [];
        const timestamp = new Date().toISOString();
        const docNo = body.doc_no?.trim() || generateDocNo(body.doc_type);
        const vehiclePlate = body.vehicle_plate?.trim() || 'ARAÇ-01';
        const operatorName = body.operator_name?.trim() || 'OPERATÖR - MERKEZ';

        const doc: FieldDocument = {
          id: `doc-${crypto.randomUUID()}`,
          doc_type: body.doc_type,
          doc_no: docNo,
          customer_id: body.customer_id || 'cust-custom',
          customer_code: body.customer_code?.trim() || 'M0000',
          customer_name: body.customer_name.trim(),
          vehicle_plate: vehiclePlate,
          operator_name: operatorName,
          items,
          verilen_count: items.filter((i) => i.direction === 'verilen').length,
          alinan_count: items.filter((i) => i.direction === 'alinan').length,
          notes: body.notes?.trim() || undefined,
          created_at: timestamp
        };

        const stmts: D1PreparedStatementLike[] = [buildInsertDocumentStmt(env.DB, doc)];
        const docLabel = DOCUMENT_TYPE_META[body.doc_type].formTitle;
        const customerLocationLabel = `${doc.customer_code}-${doc.customer_name}`.slice(0, 48);

        for (const item of items) {
          const cyl = await fetchCylinderByQr(env.DB, item.qr_code);
          if (!cyl) continue;
          const spec = GAS_SPECS[cyl.gas_type];

          if (body.doc_type === 'alim') {
            if (item.direction === 'alinan' && item.condition === 'Dolu') {
              const fullGross =
                cyl.category === 'liquefied'
                  ? Number(
                      (cyl.tare_weight_kg + cyl.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2)
                    )
                  : null;
              stmts.push(
                env.DB
                  .prepare(
                    `UPDATE cylinders SET
                      status = 'Depoda Dolu',
                      location = 'Ana Depo',
                      recorded_pressure_bar = ?,
                      recorded_gross_weight_kg = ?,
                      flow_rate_lpm = ?,
                      flow_rate_kg_per_hour = ?,
                      session_started_at = NULL,
                      has_anomaly = 0,
                      anomaly_detail = NULL,
                      updated_at = ?
                    WHERE id = ?`
                  )
                  .bind(
                    cyl.category === 'compressed' ? cyl.max_pressure_bar : null,
                    fullGross,
                    spec.defaultFlowLpm,
                    spec.defaultFlowKgPerHour ?? null,
                    timestamp,
                    cyl.id
                  ),
                buildInsertLogStmt(env.DB, cyl.id, {
                  id: `log-${crypto.randomUUID()}`,
                  timestamp,
                  type: 'refill_completed',
                  title: `${docLabel} (${docNo}) — Dolu Alındı`,
                  details: `${doc.customer_name} tedarikçisinden dolu teslim alındı → Ana Depo.`,
                  recordedPressureBar: cyl.category === 'compressed' ? cyl.max_pressure_bar : undefined,
                  recordedGrossWeightKg: fullGross ?? undefined,
                  location: 'Ana Depo'
                })
              );
            } else if (item.direction === 'verilen') {
              stmts.push(
                env.DB
                  .prepare('UPDATE cylinders SET location = ?, updated_at = ? WHERE id = ?')
                  .bind('Dolum Tesisi', timestamp, cyl.id),
                buildInsertLogStmt(env.DB, cyl.id, {
                  id: `log-${crypto.randomUUID()}`,
                  timestamp,
                  type: 'location_change',
                  title: `${docLabel} (${docNo}) — Doluma Verildi`,
                  details: `${doc.customer_name} tesisine dolum için teslim edildi.`,
                  location: 'Dolum Tesisi'
                })
              );
            }
          } else {
            if (item.direction === 'verilen') {
              stmts.push(
                env.DB
                  .prepare('UPDATE cylinders SET location = ?, updated_at = ? WHERE id = ?')
                  .bind(customerLocationLabel, timestamp, cyl.id),
                buildInsertLogStmt(env.DB, cyl.id, {
                  id: `log-${crypto.randomUUID()}`,
                  timestamp,
                  type: 'location_change',
                  title: `${docLabel} (${docNo}) — Müşteriye Verildi`,
                  details: `${doc.customer_code}-${doc.customer_name} carisine ${item.condition.toLowerCase()} olarak teslim edildi (${vehiclePlate}).`,
                  location: customerLocationLabel
                })
              );
            } else if (item.direction === 'alinan') {
              if (item.condition === 'Boş') {
                stmts.push(
                  env.DB
                    .prepare(
                      `UPDATE cylinders SET
                        status = 'Boş',
                        location = ?,
                        recorded_pressure_bar = ?,
                        recorded_gross_weight_kg = ?,
                        flow_rate_lpm = 0,
                        flow_rate_kg_per_hour = ?,
                        session_started_at = NULL,
                        has_anomaly = 0,
                        anomaly_detail = NULL,
                        updated_at = ?
                      WHERE id = ?`
                    )
                    .bind(
                      vehiclePlate,
                      cyl.category === 'compressed' ? 0 : null,
                      cyl.category === 'liquefied' ? cyl.tare_weight_kg : null,
                      cyl.category === 'liquefied' ? 0 : null,
                      timestamp,
                      cyl.id
                    ),
                  buildInsertLogStmt(env.DB, cyl.id, {
                    id: `log-${crypto.randomUUID()}`,
                    timestamp,
                    type: 'status_change',
                    title: `${docLabel} (${docNo}) — Boş İade Alındı`,
                    details: `${doc.customer_name} carisinden boş tüp teslim alındı → ${vehiclePlate}.`,
                    recordedPressureBar: cyl.category === 'compressed' ? 0 : undefined,
                    recordedGrossWeightKg: cyl.category === 'liquefied' ? cyl.tare_weight_kg : undefined,
                    location: vehiclePlate
                  })
                );
              } else {
                stmts.push(
                  env.DB
                    .prepare('UPDATE cylinders SET location = ?, updated_at = ? WHERE id = ?')
                    .bind(vehiclePlate, timestamp, cyl.id),
                  buildInsertLogStmt(env.DB, cyl.id, {
                    id: `log-${crypto.randomUUID()}`,
                    timestamp,
                    type: 'location_change',
                    title: `${docLabel} (${docNo}) — İade Alındı`,
                    details: `${doc.customer_name} carisinden ${vehiclePlate} aracına geri alındı.`,
                    location: vehiclePlate
                  })
                );
              }
            }
          }
        }

        await env.DB.batch(stmts);
        status = 201;
        return jsonResponse(
          {
            document: doc,
            cylinders: await fetchAllCylinders(env.DB)
          },
          201
        );
      }

      // PATCH /api/documents/:id
      if (method === 'PATCH' && path.startsWith('/api/documents/')) {
        const docId = decodeURIComponent(path.replace(/^\/api\/documents\//, '')).trim();
        const existing = await env.DB
          .prepare('SELECT * FROM field_documents WHERE id = ?')
          .bind(docId)
          .first<FieldDocumentRow>();
        if (!existing) {
          status = 404;
          return jsonResponse({ error: 'Evrak kaydı bulunamadı.' }, 404);
        }
        const body = await readJsonBody<{
          doc_type?: FieldDocumentType;
          doc_no?: string;
          customer_id?: string;
          customer_code?: string;
          customer_name?: string;
          vehicle_plate?: string;
          operator_name?: string;
          items?: FieldDocumentItem[];
          notes?: string;
        }>(request);

        const nextType =
          body.doc_type && DOCUMENT_TYPE_META[body.doc_type] ? body.doc_type : existing.doc_type;
        const nextDocNo = body.doc_no?.trim() || existing.doc_no;
        const nextCustomerId = body.customer_id?.trim() || existing.customer_id;
        const nextCustomerCode = body.customer_code?.trim() || existing.customer_code;
        const nextCustomerName = body.customer_name?.trim() || existing.customer_name;
        const nextVehicle = body.vehicle_plate?.trim() || existing.vehicle_plate;
        const nextOperator = body.operator_name?.trim() || existing.operator_name;
        const nextItems = Array.isArray(body.items)
          ? body.items
          : safeParseJsonArray<FieldDocumentItem>(existing.items_json);
        const nextNotes = body.notes !== undefined ? body.notes.trim() || null : existing.notes;
        const verilenCount = nextItems.filter((i) => i.direction === 'verilen').length;
        const alinanCount = nextItems.filter((i) => i.direction === 'alinan').length;

        await env.DB
          .prepare(
            `UPDATE field_documents SET
              doc_type = ?, doc_no = ?, customer_id = ?, customer_code = ?, customer_name = ?,
              vehicle_plate = ?, operator_name = ?, items_json = ?,
              verilen_count = ?, alinan_count = ?, notes = ?
            WHERE id = ?`
          )
          .bind(
            nextType,
            nextDocNo,
            nextCustomerId,
            nextCustomerCode,
            nextCustomerName,
            nextVehicle,
            nextOperator,
            JSON.stringify(nextItems),
            verilenCount,
            alinanCount,
            nextNotes,
            docId
          )
          .run();

        const updated: FieldDocument = {
          id: docId,
          doc_type: nextType,
          doc_no: nextDocNo,
          customer_id: nextCustomerId,
          customer_code: nextCustomerCode,
          customer_name: nextCustomerName,
          vehicle_plate: nextVehicle,
          operator_name: nextOperator,
          items: nextItems,
          verilen_count: verilenCount,
          alinan_count: alinanCount,
          notes: nextNotes ?? undefined,
          created_at: existing.created_at
        };
        return jsonResponse({ document: updated });
      }

      // DELETE /api/documents/:id
      if (method === 'DELETE' && path.startsWith('/api/documents/')) {
        const docId = decodeURIComponent(path.replace(/^\/api\/documents\//, '')).trim();
        await env.DB.prepare('DELETE FROM field_documents WHERE id = ?').bind(docId).run();
        return jsonResponse({ deleted: docId });
      }

      // GET /api/transfers
      if (method === 'GET' && path === '/api/transfers') {
        const res = await env.DB
          .prepare('SELECT * FROM depot_transfers ORDER BY created_at DESC LIMIT 100')
          .all<DepotTransferRow>();
        return jsonResponse({ transfers: res.results.map(rowToDepotTransfer) });
      }

      // POST /api/transfers (Depo Transfer — atomic bulk location update + transfer slip)
      if (method === 'POST' && path === '/api/transfers') {
        const body = await readJsonBody<{
          source_location: string;
          target_location: string;
          operator_name?: string;
          items: DepotTransferItem[];
        }>(request);

        const sourceLoc = (body.source_location ?? '').trim();
        const targetLoc = (body.target_location ?? '').trim();
        if (!sourceLoc || !targetLoc) {
          status = 400;
          return jsonResponse({ error: 'Kaynak ve hedef depo/araç seçilmelidir.' }, 400);
        }
        if (sourceLoc === targetLoc) {
          status = 400;
          return jsonResponse({ error: 'Kaynak ve hedef depo aynı olamaz.' }, 400);
        }
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          status = 400;
          return jsonResponse({ error: 'Transfer edilecek en az 1 tüp ekleyin.' }, 400);
        }

        const timestamp = new Date().toISOString();
        const now = new Date();
        const docNo = `TRF-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(
          now.getDate()
        ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
          now.getMinutes()
        ).padStart(2, '0')}`;

        const transfer: DepotTransfer = {
          id: `trf-${crypto.randomUUID()}`,
          doc_no: docNo,
          source_location: sourceLoc,
          target_location: targetLoc,
          operator_name: body.operator_name?.trim() || 'OPERATÖR - MERKEZ',
          items,
          total_count: items.length,
          created_at: timestamp
        };

        const stmts: D1PreparedStatementLike[] = [buildInsertTransferStmt(env.DB, transfer)];
        for (const item of items) {
          const cyl = await fetchCylinderByQr(env.DB, item.qr_code);
          if (!cyl) continue;
          stmts.push(
            env.DB
              .prepare('UPDATE cylinders SET location = ?, updated_at = ? WHERE id = ?')
              .bind(targetLoc, timestamp, cyl.id),
            buildInsertLogStmt(env.DB, cyl.id, {
              id: `log-${crypto.randomUUID()}`,
              timestamp,
              type: 'location_change',
              title: `Depo Transferi (${docNo}): ${targetLoc}`,
              details: `${sourceLoc} → ${targetLoc} transfer edildi.`,
              location: targetLoc
            })
          );
        }

        await env.DB.batch(stmts);
        status = 201;
        return jsonResponse(
          {
            transfer,
            cylinders: await fetchAllCylinders(env.DB)
          },
          201
        );
      }

      // PATCH /api/transfers/:id
      if (method === 'PATCH' && path.startsWith('/api/transfers/')) {
        const trfId = decodeURIComponent(path.replace(/^\/api\/transfers\//, '')).trim();
        const existing = await env.DB
          .prepare('SELECT * FROM depot_transfers WHERE id = ?')
          .bind(trfId)
          .first<DepotTransferRow>();
        if (!existing) {
          status = 404;
          return jsonResponse({ error: 'Transfer kaydı bulunamadı.' }, 404);
        }
        const body = await readJsonBody<{
          doc_no?: string;
          source_location?: string;
          target_location?: string;
          operator_name?: string;
          items?: DepotTransferItem[];
        }>(request);

        const nextDocNo = body.doc_no?.trim() || existing.doc_no;
        const nextSource = body.source_location?.trim() || existing.source_location;
        const nextTarget = body.target_location?.trim() || existing.target_location;
        const nextOperator = body.operator_name?.trim() || existing.operator_name;
        const nextItems = Array.isArray(body.items)
          ? body.items
          : safeParseJsonArray<DepotTransferItem>(existing.items_json);

        await env.DB
          .prepare(
            `UPDATE depot_transfers SET
              doc_no = ?, source_location = ?, target_location = ?, operator_name = ?,
              items_json = ?, total_count = ?
            WHERE id = ?`
          )
          .bind(nextDocNo, nextSource, nextTarget, nextOperator, JSON.stringify(nextItems), nextItems.length, trfId)
          .run();

        const updated: DepotTransfer = {
          id: trfId,
          doc_no: nextDocNo,
          source_location: nextSource,
          target_location: nextTarget,
          operator_name: nextOperator,
          items: nextItems,
          total_count: nextItems.length,
          created_at: existing.created_at
        };
        return jsonResponse({ transfer: updated });
      }

      // DELETE /api/transfers/:id
      if (method === 'DELETE' && path.startsWith('/api/transfers/')) {
        const trfId = decodeURIComponent(path.replace(/^\/api\/transfers\//, '')).trim();
        await env.DB.prepare('DELETE FROM depot_transfers WHERE id = ?').bind(trfId).run();
        return jsonResponse({ deleted: trfId });
      }

      // GET /api/cylinders
      if (method === 'GET' && path === '/api/cylinders') {
        const cylinders = await fetchAllCylinders(env.DB);
        return jsonResponse({ cylinders });
      }

      // POST /api/cylinders (create new cylinder)
      if (method === 'POST' && path === '/api/cylinders') {
        const body = await readJsonBody<{
          qr_code?: string;
          raw_qr_value?: string;
          last_scan_format?: OpticalFormatLabel;
          gas_type: GasType;
          water_volume_liters: number;
          max_pressure_bar: number;
          tare_weight_kg: number;
          z_factor: number;
          status: CylinderStatus;
          location: string;
          initial_pressure_bar?: number;
          initial_gross_weight_kg?: number;
          notes?: string;
        }>(request);

        const spec = GAS_SPECS[body.gas_type];
        if (!spec) {
          status = 400;
          return jsonResponse({ error: 'Geçersiz gaz türü.' }, 400);
        }

        const randBytes = new Uint16Array(1);
        crypto.getRandomValues(randBytes);
        const random4 = 1000 + (randBytes[0] % 9000);
        const qr = (body.qr_code?.trim().toUpperCase() || `TR-${spec.qrPrefix}-${random4}`).replace(
          /\s+/g,
          '-'
        );

        const existing = await fetchCylinderByQr(env.DB, qr);
        if (existing) {
          status = 409;
          return jsonResponse({ error: `${qr} kodlu tüp zaten kayıtlı.` }, 409);
        }

        const timestamp = new Date().toISOString();
        const isCompressed = spec.category === 'compressed';
        const waterVol = Math.max(0.5, Number(body.water_volume_liters) || 10);
        const tareKg = Math.max(1, Number(body.tare_weight_kg) || 14.5);
        const maxBar = Math.max(1, Number(body.max_pressure_bar) || spec.defaultMaxBar);
        const zFactor = Math.max(0.5, Number(body.z_factor) || spec.defaultZFactor);
        const fullGrossDefault = Number(
          (tareKg + waterVol * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2)
        );

        const initPressure = isCompressed
          ? body.status === 'Boş'
            ? 0
            : body.initial_pressure_bar ?? maxBar
          : null;
        const initGross = !isCompressed
          ? body.status === 'Boş'
            ? tareKg
            : body.initial_gross_weight_kg ?? fullGrossDefault
          : null;

        const id = `cyl-${crypto.randomUUID()}`;
        const createdLog: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'created',
          title: 'Yeni Tüp Envantere Tanımlandı',
          details: `${body.gas_type}, ${waterVol} L, dara ${tareKg} kg (${body.location}).`,
          recordedPressureBar: initPressure ?? undefined,
          recordedGrossWeightKg: initGross ?? undefined,
          location: body.location
        };

        const created: Cylinder = {
          id,
          qr_code: qr,
          raw_qr_value: body.raw_qr_value ?? qr,
          last_scan_format: body.last_scan_format,
          gas_type: body.gas_type,
          category: spec.category,
          water_volume_liters: waterVol,
          max_pressure_bar: maxBar,
          tare_weight_kg: tareKg,
          z_factor: zFactor,
          status: body.status,
          location: body.location,
          recorded_pressure_bar: initPressure,
          recorded_gross_weight_kg: initGross,
          flow_rate_lpm: body.status === 'Kullanımda' ? spec.defaultFlowLpm : 0,
          flow_rate_kg_per_hour:
            !isCompressed && body.status === 'Kullanımda' ? spec.defaultFlowKgPerHour : undefined,
          session_started_at: body.status === 'Kullanımda' ? timestamp : null,
          has_anomaly: false,
          anomaly_detail: null,
          notes: body.notes?.trim() || undefined,
          logs: [createdLog]
        };

        await env.DB.batch([
          buildInsertCylinderStmt(env.DB, created),
          buildInsertLogStmt(env.DB, id, createdLog)
        ]);

        status = 201;
        return jsonResponse({ cylinder: created }, 201);
      }

      // POST /api/cylinders/bulk-restock
      if (method === 'POST' && path === '/api/cylinders/bulk-restock') {
        const emptyRes = await env.DB
          .prepare("SELECT * FROM cylinders WHERE status = 'Boş'")
          .all<CylinderRow>();
        if (emptyRes.results.length === 0) {
          return jsonResponse({ count: 0, cylinders: await fetchAllCylinders(env.DB) });
        }

        const timestamp = new Date().toISOString();
        const stmts: D1PreparedStatementLike[] = [];

        for (const r of emptyRes.results) {
          const spec = GAS_SPECS[r.gas_type];
          const fullGross =
            r.category === 'liquefied'
              ? Number(
                  (r.tare_weight_kg + r.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2)
                )
              : null;

          stmts.push(
            env.DB
              .prepare(
                `UPDATE cylinders SET
                  status = 'Depoda Dolu',
                  location = 'Ana Depo',
                  recorded_pressure_bar = ?,
                  recorded_gross_weight_kg = ?,
                  flow_rate_lpm = ?,
                  flow_rate_kg_per_hour = ?,
                  session_started_at = NULL,
                  has_anomaly = 0,
                  anomaly_detail = NULL,
                  updated_at = ?
                WHERE id = ?`
              )
              .bind(
                r.category === 'compressed' ? r.max_pressure_bar : null,
                fullGross,
                spec.defaultFlowLpm,
                spec.defaultFlowKgPerHour ?? null,
                timestamp,
                r.id
              )
          );

          stmts.push(
            buildInsertLogStmt(env.DB, r.id, {
              id: `log-${crypto.randomUUID()}`,
              timestamp,
              type: 'refill_completed',
              title: 'Toplu İkmal — Dolu Teslim Alındı',
              details: 'Tedarikçiden dolu teslim alınarak Ana Depo stoğuna eklendi.',
              recordedPressureBar: r.category === 'compressed' ? r.max_pressure_bar : undefined,
              recordedGrossWeightKg: fullGross ?? undefined,
              location: 'Ana Depo'
            })
          );
        }

        await env.DB.batch(stmts);
        return jsonResponse({
          count: emptyRes.results.length,
          cylinders: await fetchAllCylinders(env.DB)
        });
      }

      // POST /api/cylinders/reset-demo
      if (method === 'POST' && path === '/api/cylinders/reset-demo') {
        await env.DB.batch([
          env.DB.prepare('DELETE FROM cylinder_logs'),
          env.DB.prepare('DELETE FROM cylinders'),
          env.DB.prepare('DELETE FROM field_documents'),
          env.DB.prepare('DELETE FROM depot_transfers'),
          env.DB.prepare('DELETE FROM customers')
        ]);
        await seedDatabase(env.DB);
        const bootstrap = await fetchFieldBootstrap(env.DB);
        return jsonResponse({
          cylinders: await fetchAllCylinders(env.DB),
          ...bootstrap
        });
      }

      // Per-cylinder routes: /api/cylinders/:qr_code[/action]
      const segs = path.replace(/^\/api\/cylinders\//, '').split('/');
      const qrParam = decodeURIComponent(segs[0] ?? '').trim();
      const action = segs[1] ?? '';

      if (!qrParam) {
        status = 404;
        return jsonResponse({ error: 'Bulunamadı' }, 404);
      }

      const target = await fetchCylinderByQr(env.DB, qrParam);
      if (!target) {
        status = 404;
        return jsonResponse({ error: `${qrParam} kodlu tüp bulunamadı.` }, 404);
      }

      // PATCH /api/cylinders/:qr_code (general web backoffice edit)
      if (method === 'PATCH' && !action) {
        const body = await readJsonBody<{
          gas_type?: GasType;
          water_volume_liters?: number;
          max_pressure_bar?: number;
          tare_weight_kg?: number;
          z_factor?: number;
          status?: CylinderStatus;
          location?: string;
          recorded_pressure_bar?: number | null;
          recorded_gross_weight_kg?: number | null;
          notes?: string;
        }>(request);

        const nextGasType = body.gas_type && GAS_SPECS[body.gas_type] ? body.gas_type : target.gas_type;
        const spec = GAS_SPECS[nextGasType];
        const nextCategory = spec.category;
        const nextWaterVol =
          body.water_volume_liters !== undefined && Number(body.water_volume_liters) > 0
            ? Number(body.water_volume_liters)
            : target.water_volume_liters;
        const nextMaxBar =
          body.max_pressure_bar !== undefined && Number(body.max_pressure_bar) > 0
            ? Number(body.max_pressure_bar)
            : target.max_pressure_bar;
        const nextTare =
          body.tare_weight_kg !== undefined && Number(body.tare_weight_kg) > 0
            ? Number(body.tare_weight_kg)
            : target.tare_weight_kg;
        const nextZ =
          body.z_factor !== undefined && Number(body.z_factor) >= 0.5
            ? Number(body.z_factor)
            : target.z_factor;
        const nextStatus: CylinderStatus =
          body.status === 'Depoda Dolu' || body.status === 'Kullanımda' || body.status === 'Boş'
            ? body.status
            : target.status;
        const nextLocation = body.location?.trim() || target.location;
        const nextNotes = body.notes !== undefined ? body.notes.trim() || null : target.notes ?? null;

        const nextPressure =
          nextCategory === 'compressed'
            ? body.recorded_pressure_bar !== undefined
              ? body.recorded_pressure_bar
              : target.recorded_pressure_bar ?? (nextStatus === 'Boş' ? 0 : nextMaxBar)
            : null;
        const nextGross =
          nextCategory === 'liquefied'
            ? body.recorded_gross_weight_kg !== undefined
              ? body.recorded_gross_weight_kg
              : target.recorded_gross_weight_kg ?? nextTare
            : null;

        const timestamp = new Date().toISOString();
        const log: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'status_change',
          title: 'Web Yönetim Panelinden Düzenlendi',
          details: `${nextGasType}, ${nextWaterVol} L, ${nextStatus}, Konum: ${nextLocation}.`,
          recordedPressureBar: nextPressure ?? undefined,
          recordedGrossWeightKg: nextGross ?? undefined,
          location: nextLocation
        };

        await env.DB.batch([
          env.DB
            .prepare(
              `UPDATE cylinders SET
                gas_type = ?, category = ?, water_volume_liters = ?, max_pressure_bar = ?,
                tare_weight_kg = ?, z_factor = ?, status = ?, location = ?,
                recorded_pressure_bar = ?, recorded_gross_weight_kg = ?,
                session_started_at = ?, notes = ?, updated_at = ?
              WHERE id = ?`
            )
            .bind(
              nextGasType,
              nextCategory,
              nextWaterVol,
              nextMaxBar,
              nextTare,
              nextZ,
              nextStatus,
              nextLocation,
              nextPressure,
              nextGross,
              nextStatus === 'Kullanımda' ? target.session_started_at ?? timestamp : null,
              nextNotes,
              timestamp,
              target.id
            ),
          buildInsertLogStmt(env.DB, target.id, log)
        ]);

        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      // DELETE /api/cylinders/:qr_code
      if (method === 'DELETE' && !action) {
        await env.DB.batch([
          env.DB.prepare('DELETE FROM cylinder_logs WHERE cylinder_id = ?').bind(target.id),
          env.DB.prepare('DELETE FROM cylinders WHERE id = ?').bind(target.id)
        ]);
        return jsonResponse({ deleted: target.qr_code });
      }

      // PUT /api/cylinders/:qr_code/reading
      if (method === 'PUT' && action === 'reading') {
        const body = await readJsonBody<{
          measuredPressureBar?: number;
          measuredGrossWeightKg?: number;
          flowRateLpm: number;
          flowRateKgPerHour?: number;
          startOrKeepActive: boolean;
        }>(request);

        const timestamp = new Date().toISOString();
        const now = Date.parse(timestamp);
        const spec = GAS_SPECS[target.gas_type];

        const actualVal =
          target.category === 'compressed'
            ? Math.max(0, body.measuredPressureBar ?? target.recorded_pressure_bar ?? 0)
            : Math.max(
                target.tare_weight_kg,
                body.measuredGrossWeightKg ?? target.recorded_gross_weight_kg ?? target.tare_weight_kg
              );

        const anomalyCheck = evaluateReadingAnomaly(target, actualVal, now);

        const nextStatus: CylinderStatus =
          target.category === 'compressed' && actualVal <= 0
            ? 'Boş'
            : target.category === 'liquefied' && actualVal <= target.tare_weight_kg + 0.01
            ? 'Boş'
            : body.startOrKeepActive
            ? 'Kullanımda'
            : target.status;

        const litersPerKg = spec.litersPerKg ?? 546;
        const computedKgPerHour =
          target.category === 'liquefied'
            ? body.flowRateKgPerHour !== undefined
              ? Math.max(0, body.flowRateKgPerHour)
              : (Math.max(0, body.flowRateLpm) * 60) / litersPerKg
            : undefined;

        const computedLpm =
          target.category === 'liquefied' && computedKgPerHour !== undefined
            ? (computedKgPerHour * litersPerKg) / 60
            : Math.max(0, body.flowRateLpm);

        const newLogs: CylinderLog[] = [];
        if (anomalyCheck.isAnomaly && anomalyCheck.message) {
          newLogs.push({
            id: `log-${crypto.randomUUID()}`,
            timestamp,
            type: 'anomaly_alert',
            title: 'Anormal Tüketim / Sızıntı Şüphesi',
            details: anomalyCheck.message,
            recordedPressureBar: target.category === 'compressed' ? actualVal : undefined,
            recordedGrossWeightKg: target.category === 'liquefied' ? actualVal : undefined,
            expectedValue: Number(anomalyCheck.expectedValue.toFixed(2)),
            deviationPercent: Number(anomalyCheck.deviationPercent.toFixed(1)),
            isAnomaly: true,
            location: target.location
          });
        }

        const measurementDetails =
          target.category === 'compressed'
            ? `Manometre ${formatTR(actualVal, 1)} bar, akış ${formatTR(computedLpm, 1)} L/dk olarak kaydedildi.`
            : `Kantar brüt ${formatTR(actualVal, 2)} kg (Net ${formatTR(Math.max(0, actualVal - target.tare_weight_kg), 2)} kg), tüketim ${formatTR(computedKgPerHour ?? 0, 2)} kg/saat (≈${formatTR(computedLpm, 1)} L/dk).`;

        newLogs.push({
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type:
            target.status !== 'Kullanımda' && nextStatus === 'Kullanımda'
              ? 'session_start'
              : 'measurement',
          title:
            nextStatus === 'Boş'
              ? 'Tüp Tükendi — Boş İşaretlendi'
              : target.status !== 'Kullanımda' && nextStatus === 'Kullanımda'
              ? 'Tüketim Oturumu Başlatıldı'
              : 'Ölçüm ve Sanal Sayaç Güncellendi',
          details: measurementDetails,
          recordedPressureBar: target.category === 'compressed' ? actualVal : undefined,
          recordedGrossWeightKg: target.category === 'liquefied' ? actualVal : undefined,
          location: target.location
        });

        const nextHasAnomaly = anomalyCheck.isAnomaly ? 1 : target.has_anomaly ? 1 : 0;
        const nextAnomalyDetail = anomalyCheck.isAnomaly
          ? anomalyCheck.message
          : target.anomaly_detail ?? null;

        const stmts: D1PreparedStatementLike[] = [
          env.DB
            .prepare(
              `UPDATE cylinders SET
                status = ?,
                recorded_pressure_bar = ?,
                recorded_gross_weight_kg = ?,
                flow_rate_lpm = ?,
                flow_rate_kg_per_hour = ?,
                session_started_at = ?,
                has_anomaly = ?,
                anomaly_detail = ?,
                updated_at = ?
              WHERE id = ?`
            )
            .bind(
              nextStatus,
              target.category === 'compressed' ? actualVal : null,
              target.category === 'liquefied' ? actualVal : null,
              nextStatus === 'Boş' ? 0 : computedLpm,
              target.category === 'liquefied' ? (nextStatus === 'Boş' ? 0 : computedKgPerHour ?? 0) : null,
              nextStatus === 'Kullanımda' ? timestamp : null,
              nextHasAnomaly,
              nextAnomalyDetail,
              timestamp,
              target.id
            ),
          ...newLogs.map((l) => buildInsertLogStmt(env.DB, target.id, l))
        ];

        await env.DB.batch(stmts);
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated, anomaly: anomalyCheck });
      }

      // PATCH /api/cylinders/:qr_code/location
      if (method === 'PATCH' && action === 'location') {
        const body = await readJsonBody<{ location: string }>(request);
        const trimmed = (body.location ?? '').trim();
        if (!trimmed) {
          status = 400;
          return jsonResponse({ error: 'Konum boş olamaz.' }, 400);
        }
        const timestamp = new Date().toISOString();
        const log: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'location_change',
          title: `Lokasyon Değiştirildi: ${trimmed}`,
          details: `${target.location} → ${trimmed} transfer edildi.`,
          location: trimmed
        };
        await env.DB.batch([
          env.DB
            .prepare('UPDATE cylinders SET location = ?, updated_at = ? WHERE id = ?')
            .bind(trimmed, timestamp, target.id),
          buildInsertLogStmt(env.DB, target.id, log)
        ]);
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      // PATCH /api/cylinders/:qr_code/scan
      if (method === 'PATCH' && action === 'scan') {
        const body = await readJsonBody<{
          raw_qr_value: string;
          last_scan_format: OpticalFormatLabel;
        }>(request);
        const timestamp = new Date().toISOString();
        await env.DB
          .prepare(
            'UPDATE cylinders SET raw_qr_value = ?, last_scan_format = ?, updated_at = ? WHERE id = ?'
          )
          .bind(body.raw_qr_value, body.last_scan_format, timestamp, target.id)
          .run();
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      // POST /api/cylinders/:qr_code/empty
      if (method === 'POST' && action === 'empty') {
        const timestamp = new Date().toISOString();
        const log: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'status_change',
          title: 'Boş Olarak İşaretlendi',
          details: 'Tüp ikmal / dolum sipariş listesine eklendi.',
          recordedPressureBar: target.category === 'compressed' ? 0 : undefined,
          recordedGrossWeightKg: target.category === 'liquefied' ? target.tare_weight_kg : undefined,
          location: target.location
        };
        await env.DB.batch([
          env.DB
            .prepare(
              `UPDATE cylinders SET
                status = 'Boş',
                recorded_pressure_bar = ?,
                recorded_gross_weight_kg = ?,
                flow_rate_lpm = 0,
                flow_rate_kg_per_hour = ?,
                session_started_at = NULL,
                has_anomaly = 0,
                anomaly_detail = NULL,
                updated_at = ?
              WHERE id = ?`
            )
            .bind(
              target.category === 'compressed' ? 0 : null,
              target.category === 'liquefied' ? target.tare_weight_kg : null,
              target.category === 'liquefied' ? 0 : null,
              timestamp,
              target.id
            ),
          buildInsertLogStmt(env.DB, target.id, log)
        ]);
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      // POST /api/cylinders/:qr_code/restock
      if (method === 'POST' && action === 'restock') {
        const body = await readJsonBody<{ location?: string }>(request);
        const nextLoc = (body.location ?? 'Ana Depo').trim() || 'Ana Depo';
        const timestamp = new Date().toISOString();
        const spec = GAS_SPECS[target.gas_type];
        const fullGross =
          target.category === 'liquefied'
            ? Number(
                (target.tare_weight_kg + target.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2)
              )
            : null;
        const log: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'refill_completed',
          title: 'Dolu Olarak Depoya Alındı',
          details:
            target.category === 'compressed'
              ? `${target.max_pressure_bar} bar tam dolu olarak ${nextLoc} stoğuna işlendi.`
              : `Kantar brüt ${formatTR(fullGross ?? target.tare_weight_kg, 1)} kg tam dolu olarak ${nextLoc} stoğuna işlendi.`,
          recordedPressureBar: target.category === 'compressed' ? target.max_pressure_bar : undefined,
          recordedGrossWeightKg: fullGross ?? undefined,
          location: nextLoc
        };
        await env.DB.batch([
          env.DB
            .prepare(
              `UPDATE cylinders SET
                status = 'Depoda Dolu',
                location = ?,
                recorded_pressure_bar = ?,
                recorded_gross_weight_kg = ?,
                flow_rate_lpm = ?,
                flow_rate_kg_per_hour = ?,
                session_started_at = NULL,
                has_anomaly = 0,
                anomaly_detail = NULL,
                updated_at = ?
              WHERE id = ?`
            )
            .bind(
              nextLoc,
              target.category === 'compressed' ? target.max_pressure_bar : null,
              fullGross,
              spec.defaultFlowLpm,
              spec.defaultFlowKgPerHour ?? null,
              timestamp,
              target.id
            ),
          buildInsertLogStmt(env.DB, target.id, log)
        ]);
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      // POST /api/cylinders/:qr_code/resolve-anomaly
      if (method === 'POST' && action === 'resolve-anomaly') {
        const timestamp = new Date().toISOString();
        const log: CylinderLog = {
          id: `log-${crypto.randomUUID()}`,
          timestamp,
          type: 'anomaly_resolved',
          title: 'Anomali İncelendi ve Kapatıldı',
          details: 'Vana ve hat kontrolü tamamlandı; sızıntı alarmı temizlendi.',
          location: target.location
        };
        await env.DB.batch([
          env.DB
            .prepare(
              'UPDATE cylinders SET has_anomaly = 0, anomaly_detail = NULL, updated_at = ? WHERE id = ?'
            )
            .bind(timestamp, target.id),
          buildInsertLogStmt(env.DB, target.id, log)
        ]);
        const updated = await fetchCylinderByQr(env.DB, target.qr_code);
        return jsonResponse({ cylinder: updated });
      }

      status = 404;
      return jsonResponse({ error: 'Bilinmeyen API uç noktası.' }, 404);
    } catch (err) {
      status = 500;
      const message = err instanceof Error ? err.message : 'Sunucu hatası';
      console.error(JSON.stringify({ event: 'api_error', method, path, message }));
      return jsonResponse({ error: message }, 500);
    } finally {
      console.log(
        JSON.stringify({
          event: 'api_request',
          method,
          path,
          status,
          durationMs: Date.now() - startMs
        })
      );
    }
  }
};
