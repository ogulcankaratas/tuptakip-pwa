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
import {
  createSeedCustomers,
  createSeedDocuments,
  createSeedTransfers
} from '../src/lib/fieldSeedData';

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

interface WorkerEnv {
  DB: D1DatabaseLike;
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

async function seedFieldTables(db: D1DatabaseLike): Promise<void> {
  const custCount = await db.prepare('SELECT COUNT(*) AS cnt FROM customers').first<{ cnt: number }>();
  if (!custCount || Number(custCount.cnt) === 0) {
    await db.batch(createSeedCustomers().map((c) => buildInsertCustomerStmt(db, c)));
  }

  const docCount = await db
    .prepare('SELECT COUNT(*) AS cnt FROM field_documents')
    .first<{ cnt: number }>();
  if (!docCount || Number(docCount.cnt) === 0) {
    await db.batch(createSeedDocuments().map((d) => buildInsertDocumentStmt(db, d)));
  }

  const trfCount = await db
    .prepare('SELECT COUNT(*) AS cnt FROM depot_transfers')
    .first<{ cnt: number }>();
  if (!trfCount || Number(trfCount.cnt) === 0) {
    await db.batch(createSeedTransfers().map((t) => buildInsertTransferStmt(db, t)));
  }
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
      vehicle_plate TEXT NOT NULL DEFAULT '34FIU772',
      operator_name TEXT NOT NULL DEFAULT 'COŞKUN ÇİL - KARTAL',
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
      operator_name TEXT NOT NULL DEFAULT 'COŞKUN ÇİL - KARTAL',
      items_json TEXT NOT NULL DEFAULT '[]',
      total_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`)
  ]);

  const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM cylinders').first<{ cnt: number }>();
  if (!countRow || Number(countRow.cnt) === 0) {
    await seedDatabase(db);
  }
  await seedFieldTables(db);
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
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (!path.startsWith('/api/')) {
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
        const vehiclePlate = body.vehicle_plate?.trim() || '34FIU772';
        const operatorName = body.operator_name?.trim() || 'COŞKUN ÇİL - KARTAL';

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
          operator_name: body.operator_name?.trim() || 'COŞKUN ÇİL - KARTAL',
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
        await seedFieldTables(env.DB);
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
