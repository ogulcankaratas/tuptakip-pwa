import { GasType, OpticalFormatLabel } from './cylinder';

export type FieldDocumentType =
  | 'teslim'
  | 'satis'
  | 'cari-sevk'
  | 'alim'
  | 'muhtelif';

export type FieldDocumentDirection = 'verilen' | 'alinan';

export type FieldFilterCondition = 'Tümü' | 'Dolu' | 'Boş';

export interface Customer {
  id: string;
  code: string;
  name: string;
  category: 'Medikal' | 'Endüstriyel' | 'Bireysel';
  city: string;
  phone: string;
  balance_tl: number;
}

export interface FieldDocumentItem {
  qr_code: string;
  gas_type: GasType;
  water_volume_liters: number;
  direction: FieldDocumentDirection;
  condition: 'Dolu' | 'Boş';
  fill_percent: number;
  reading_summary: string;
  has_anomaly?: boolean;
  scan_format?: OpticalFormatLabel;
}

export interface FieldDocument {
  id: string;
  doc_type: FieldDocumentType;
  doc_no: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  vehicle_plate: string;
  operator_name: string;
  items: FieldDocumentItem[];
  verilen_count: number;
  alinan_count: number;
  notes?: string;
  created_at: string; // ISO timestamp
}

export interface DepotTransferItem {
  qr_code: string;
  gas_type: GasType;
  water_volume_liters: number;
  condition: 'Dolu' | 'Boş';
  fill_percent: number;
  reading_summary: string;
  has_anomaly?: boolean;
  scan_format?: OpticalFormatLabel;
}

export interface DepotTransfer {
  id: string;
  doc_no: string;
  source_location: string;
  target_location: string;
  operator_name: string;
  items: DepotTransferItem[];
  total_count: number;
  created_at: string; // ISO timestamp
}

export interface OperatorProfile {
  name: string;
  branch: string;
  vehicle_plate: string;
  default_depot: string;
}

export const DEFAULT_OPERATOR_PROFILE: OperatorProfile = {
  name: 'COŞKUN ÇİL',
  branch: 'KARTAL',
  vehicle_plate: '34FIU772',
  default_depot: 'Ana Depo'
};

export interface DocumentTypeMeta {
  type: FieldDocumentType;
  listTitle: string;
  formTitle: string;
  shortLabel: string;
  docPrefix: string;
  verilenLabel: string;
  alinanLabel: string;
}

export const DOCUMENT_TYPE_META: Record<FieldDocumentType, DocumentTypeMeta> = {
  teslim: {
    type: 'teslim',
    listTitle: 'Teslim Fişi Listesi',
    formTitle: 'Teslim Fişi',
    shortLabel: 'Teslim Fişi',
    docPrefix: 'TF',
    verilenLabel: 'VERİLEN',
    alinanLabel: 'ALINAN'
  },
  satis: {
    type: 'satis',
    listTitle: 'E-İrsaliye Listesi',
    formTitle: 'E-Satış İrsaliyesi',
    shortLabel: 'Satış İrsaliyesi',
    docPrefix: 'OEI',
    verilenLabel: 'VERİLEN',
    alinanLabel: 'ALINAN'
  },
  'cari-sevk': {
    type: 'cari-sevk',
    listTitle: 'Cari Sevk İrsaliyesi Listesi',
    formTitle: 'Cari Sevk İrsaliyesi',
    shortLabel: 'Cari Sevk',
    docPrefix: 'CSI',
    verilenLabel: 'VERİLEN',
    alinanLabel: 'ALINAN'
  },
  alim: {
    type: 'alim',
    listTitle: 'Alım İrsaliyesi Listesi',
    formTitle: 'Alım İrsaliyesi',
    shortLabel: 'Alım İrsaliyesi',
    docPrefix: 'ALM',
    verilenLabel: 'VERİLEN',
    alinanLabel: 'ALINAN'
  },
  muhtelif: {
    type: 'muhtelif',
    listTitle: 'Muhtelif Sevk Listesi',
    formTitle: 'Muhtelif Sevk',
    shortLabel: 'Muhtelif Sevk',
    docPrefix: 'MSV',
    verilenLabel: 'VERİLEN',
    alinanLabel: 'ALINAN'
  }
};

export const DEPOT_AND_VEHICLE_LOCATIONS: string[] = [
  '34FIU772',
  'Ana Depo',
  'Kartal Şube Deposu',
  'Dolum Tesisi',
  'Acil Servis',
  'Yoğun Bakım',
  'Ameliyathane',
  '1. Kaynak İstasyonu',
  '2. Kaynak İstasyonu',
  'Kaynak Atölyesi'
];
