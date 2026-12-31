export type GasCategory = 'compressed' | 'liquefied';

export type OpticalFormatLabel =
  | 'QR'
  | 'Data Matrix'
  | 'Code 128'
  | 'Code 39'
  | 'EAN-13'
  | 'OCR'
  | 'Manuel';

export type GasType =
  | 'O2 (Medikal Oksijen)'
  | 'Medikal Hava'
  | 'Argon'
  | 'Azot'
  | 'CO2 (Karbondioksit)'
  | 'N2O (Azot Protoksit)'
  | 'Asetilen';

export type CylinderStatus = 'Depoda Dolu' | 'Kullanımda' | 'Boş';

export type LogEventType =
  | 'created'
  | 'session_start'
  | 'measurement'
  | 'status_change'
  | 'location_change'
  | 'anomaly_alert'
  | 'anomaly_resolved'
  | 'refill_completed';

export interface CylinderLog {
  id: string;
  timestamp: string; // ISO
  type: LogEventType;
  title: string;
  details: string;
  recordedPressureBar?: number;
  recordedGrossWeightKg?: number;
  expectedValue?: number;
  deviationPercent?: number;
  isAnomaly?: boolean;
  location?: string;
}

export interface Cylinder {
  id: string;
  qr_code: string;
  /** Optik okuyucudan (QR, Data Matrix, Barkod) dönen son ham değer */
  raw_qr_value?: string;
  /** Son okunan optik format türü (QR, Data Matrix, Code 128, Code 39, EAN-13) */
  last_scan_format?: OpticalFormatLabel;
  gas_type: GasType;
  category: GasCategory;
  water_volume_liters: number; // 10, 40, 50 L
  max_pressure_bar: number; // 200 veya 300 bar (liquefied için referans buhar basıncı)
  tare_weight_kg: number; // Dara ağırlığı (TW - kg)
  z_factor: number; // 200 bar O2 için 0.93, diğerleri 1.0
  status: CylinderStatus;
  location: string;
  recorded_pressure_bar: number | null; // Sıkıştırılmış gazlar
  recorded_gross_weight_kg: number | null; // Sıvılaştırılmış gazlar
  flow_rate_lpm: number; // L/dk (sıkıştırılmış veya eşdeğer L/dk)
  flow_rate_kg_per_hour?: number; // Sıvılaştırılmış gazlarda kg/saat
  session_started_at: string | null; // ISO timestamp
  has_anomaly?: boolean;
  anomaly_detail?: string | null;
  notes?: string;
  logs: CylinderLog[];
}

export interface FlowPreset {
  label: string;
  sublabel: string;
  lpm: number;
  kgPerHour?: number;
  group: 'Medikal' | 'Endüstriyel';
}

export interface GasSpec {
  type: GasType;
  shortName: string;
  formula: string;
  qrPrefix: string;
  category: GasCategory;
  defaultZFactor: number;
  defaultMaxBar: number;
  /** TS EN 1089-3 omuz renk kodu */
  shoulderColor: string;
  shoulderText: string;
  shoulderLabel: string;
  striped?: boolean;
  /** Sıvılaştırılmış gaz sabitleri (1 kg sıvı -> 20°C atmosferik L gaz) */
  litersPerKg?: number;
  /** Standart dolum oranı (kg net gaz / L su hacmi) */
  fillRatioKgPerLiter?: number;
  /** Ortalama dara tahmini (10L, 40L, 50L için) */
  defaultTareByVolume: Record<number, number>;
  defaultFlowLpm: number;
  defaultFlowKgPerHour?: number;
  flowPresets: FlowPreset[];
}

export const GAS_SPECS: Record<GasType, GasSpec> = {
  'O2 (Medikal Oksijen)': {
    type: 'O2 (Medikal Oksijen)',
    shortName: 'Medikal O₂',
    formula: 'O₂',
    qrPrefix: 'O2',
    category: 'compressed',
    defaultZFactor: 0.93,
    defaultMaxBar: 200,
    shoulderColor: '#FFFFFF',
    shoulderText: '#0F172A',
    shoulderLabel: 'Beyaz Omuz (EN 1089-3)',
    defaultTareByVolume: { 5: 8.5, 10: 14.5, 40: 52.0, 50: 64.0 },
    defaultFlowLpm: 6,
    flowPresets: [
      { label: '2 L/dk', sublabel: 'Nazal Kanül', lpm: 2, group: 'Medikal' },
      { label: '6 L/dk', sublabel: 'Basit Maske', lpm: 6, group: 'Medikal' },
      { label: '15 L/dk', sublabel: 'Rezervuarlı', lpm: 15, group: 'Medikal' },
      { label: '12 L/dk', sublabel: 'TIG Referans', lpm: 12, group: 'Endüstriyel' },
      { label: '16 L/dk', sublabel: 'MIG Referans', lpm: 16, group: 'Endüstriyel' }
    ]
  },
  'Medikal Hava': {
    type: 'Medikal Hava',
    shortName: 'Medikal Hava',
    formula: 'AIR',
    qrPrefix: 'HV',
    category: 'compressed',
    defaultZFactor: 1.0,
    defaultMaxBar: 200,
    shoulderColor: '#FFFFFF',
    shoulderText: '#0F172A',
    shoulderLabel: 'Beyaz-Siyah Omuz (EN 1089-3)',
    striped: true,
    defaultTareByVolume: { 5: 8.2, 10: 14.2, 40: 51.0, 50: 63.0 },
    defaultFlowLpm: 8,
    flowPresets: [
      { label: '2 L/dk', sublabel: 'Nazal', lpm: 2, group: 'Medikal' },
      { label: '6 L/dk', sublabel: 'Maske / Nebül', lpm: 6, group: 'Medikal' },
      { label: '15 L/dk', sublabel: 'Rezervuarlı / CPAP', lpm: 15, group: 'Medikal' },
      { label: '12 L/dk', sublabel: 'TIG', lpm: 12, group: 'Endüstriyel' },
      { label: '16 L/dk', sublabel: 'MIG', lpm: 16, group: 'Endüstriyel' }
    ]
  },
  Argon: {
    type: 'Argon',
    shortName: 'Argon',
    formula: 'Ar',
    qrPrefix: 'AR',
    category: 'compressed',
    defaultZFactor: 1.0,
    defaultMaxBar: 200,
    shoulderColor: '#15803D',
    shoulderText: '#FFFFFF',
    shoulderLabel: 'Koyu Yeşil Omuz (EN 1089-3)',
    defaultTareByVolume: { 5: 8.8, 10: 15.0, 40: 54.0, 50: 65.0 },
    defaultFlowLpm: 12,
    flowPresets: [
      { label: '12 L/dk', sublabel: 'TIG Kaynak', lpm: 12, group: 'Endüstriyel' },
      { label: '16 L/dk', sublabel: 'MIG Kaynak', lpm: 16, group: 'Endüstriyel' },
      { label: '22 L/dk', sublabel: 'Ağır İmalat', lpm: 22, group: 'Endüstriyel' },
      { label: '2 L/dk', sublabel: 'Nazal (Medikal)', lpm: 2, group: 'Medikal' },
      { label: '6 L/dk', sublabel: 'Maske (Medikal)', lpm: 6, group: 'Medikal' }
    ]
  },
  Azot: {
    type: 'Azot',
    shortName: 'Azot',
    formula: 'N₂',
    qrPrefix: 'N2',
    category: 'compressed',
    defaultZFactor: 1.0,
    defaultMaxBar: 300,
    shoulderColor: '#1E293B',
    shoulderText: '#FFFFFF',
    shoulderLabel: 'Siyah Omuz (EN 1089-3)',
    defaultTareByVolume: { 5: 9.0, 10: 15.5, 40: 55.0, 50: 68.0 },
    defaultFlowLpm: 16,
    flowPresets: [
      { label: '12 L/dk', sublabel: 'TIG / Süpürme', lpm: 12, group: 'Endüstriyel' },
      { label: '16 L/dk', sublabel: 'MIG / Basınç Testi', lpm: 16, group: 'Endüstriyel' },
      { label: '30 L/dk', sublabel: 'Lazer Kesim', lpm: 30, group: 'Endüstriyel' },
      { label: '6 L/dk', sublabel: 'Hafif Akış', lpm: 6, group: 'Medikal' }
    ]
  },
  'CO2 (Karbondioksit)': {
    type: 'CO2 (Karbondioksit)',
    shortName: 'CO₂',
    formula: 'CO₂',
    qrPrefix: 'CO2',
    category: 'liquefied',
    defaultZFactor: 1.0,
    defaultMaxBar: 60,
    shoulderColor: '#64748B',
    shoulderText: '#FFFFFF',
    shoulderLabel: 'Gri Omuz — Sıvılaştırılmış',
    litersPerKg: 546,
    fillRatioKgPerLiter: 0.75,
    defaultTareByVolume: { 5: 9.2, 10: 15.5, 40: 46.5, 50: 58.0 },
    defaultFlowLpm: 14.5,
    defaultFlowKgPerHour: 1.6,
    flowPresets: [
      { label: '0,6 kg/sa', sublabel: '≈ 5,5 L/dk (İnce)', lpm: 5.5, kgPerHour: 0.6, group: 'Endüstriyel' },
      { label: '1,3 kg/sa', sublabel: '≈ 12 L/dk (TIG/MAG)', lpm: 12, kgPerHour: 1.32, group: 'Endüstriyel' },
      { label: '1,8 kg/sa', sublabel: '≈ 16 L/dk (MIG)', lpm: 16.4, kgPerHour: 1.8, group: 'Endüstriyel' },
      { label: '2,6 kg/sa', sublabel: '≈ 24 L/dk (Yoğun)', lpm: 23.7, kgPerHour: 2.6, group: 'Endüstriyel' }
    ]
  },
  'N2O (Azot Protoksit)': {
    type: 'N2O (Azot Protoksit)',
    shortName: 'N₂O',
    formula: 'N₂O',
    qrPrefix: 'N2O',
    category: 'liquefied',
    defaultZFactor: 1.0,
    defaultMaxBar: 52,
    shoulderColor: '#1D4ED8',
    shoulderText: '#FFFFFF',
    shoulderLabel: 'Mavi Omuz — Sıvılaştırılmış',
    litersPerKg: 546,
    fillRatioKgPerLiter: 0.75,
    defaultTareByVolume: { 5: 8.4, 10: 14.0, 40: 48.0, 50: 60.0 },
    defaultFlowLpm: 4.0,
    defaultFlowKgPerHour: 0.44,
    flowPresets: [
      { label: '0,22 kg/sa', sublabel: '≈ 2 L/dk (Düşük)', lpm: 2, kgPerHour: 0.22, group: 'Medikal' },
      { label: '0,44 kg/sa', sublabel: '≈ 4 L/dk (Anestezi)', lpm: 4, kgPerHour: 0.44, group: 'Medikal' },
      { label: '0,66 kg/sa', sublabel: '≈ 6 L/dk (Maske)', lpm: 6, kgPerHour: 0.66, group: 'Medikal' },
      { label: '1,10 kg/sa', sublabel: '≈ 10 L/dk (Yüksek)', lpm: 10, kgPerHour: 1.1, group: 'Medikal' }
    ]
  },
  Asetilen: {
    type: 'Asetilen',
    shortName: 'Asetilen',
    formula: 'C₂H₂',
    qrPrefix: 'C2H2',
    category: 'liquefied',
    defaultZFactor: 1.0,
    defaultMaxBar: 18,
    shoulderColor: '#881337',
    shoulderText: '#FFFFFF',
    shoulderLabel: 'Bordo Omuz — Çözünmüş/Ağırlık',
    litersPerKg: 905,
    fillRatioKgPerLiter: 0.16,
    defaultTareByVolume: { 5: 10.5, 10: 18.0, 40: 58.0, 50: 71.0 },
    defaultFlowLpm: 12,
    defaultFlowKgPerHour: 0.8,
    flowPresets: [
      { label: '0,4 kg/sa', sublabel: '≈ 6 L/dk (İnce Şaloma)', lpm: 6, kgPerHour: 0.4, group: 'Endüstriyel' },
      { label: '0,8 kg/sa', sublabel: '≈ 12 L/dk (Kaynak)', lpm: 12.1, kgPerHour: 0.8, group: 'Endüstriyel' },
      { label: '1,1 kg/sa', sublabel: '≈ 16,5 L/dk (Kesme)', lpm: 16.6, kgPerHour: 1.1, group: 'Endüstriyel' }
    ]
  }
};

export const ALL_GAS_TYPES = Object.keys(GAS_SPECS) as GasType[];

export const LOCATION_GROUPS = [
  'Tümü',
  'Acil Servis',
  'Yoğun Bakım',
  'Kaynak Atölyesi',
  'Ana Depo'
] as const;

export const PRESET_LOCATIONS = [
  'ARAÇ-01',
  'Ana Depo',
  'Şube Deposu',
  'Dolum Tesisi',
  'Acil Servis',
  'Yoğun Bakım',
  'Ameliyathane',
  '1. Kaynak İstasyonu',
  '2. Kaynak İstasyonu',
  'Kaynak Atölyesi'
];

export const STANDARD_VOLUMES = [5, 10, 40, 50] as const;
