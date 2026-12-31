import {
  CylinderStatus,
  GAS_SPECS,
  GasType,
  OpticalFormatLabel
} from '../types/cylinder';
import type { CreateCylinderInput } from '../store/CylinderContext';

export interface ParsedOpticalCylinder {
  /** NUL byte ve gereksiz kontrol karakterlerinden temizlenmiş ham veri */
  rawValue: string;
  /** Ana tüp kodu (örn. OGTN41104, OGTN37114, TR-O2-1042) */
  normalizedCode: string;
  /** Seri / imalat numarası (örn. JD0524796164) */
  serialNumber?: string;
  /** ERP / ürün stok kodu (örn. IAM|05GMOKS005150) */
  productCode?: string;
  /** Algılanan gaz türü */
  gasType?: GasType;
  /** Ham gaz açıklama satırı (örn. 5/150 MEDİKAL OKSİJEN 1M3) */
  gasLabelRaw?: string;
  /** Su hacmi (Litre) */
  volumeLiters?: number;
  /** Maksimum dolum basıncı (bar) */
  maxPressureBar?: number;
  /** Son Test Tarihi (STT) */
  stt?: string;
  /** Gelecek Test Tarihi (GTT) */
  gtt?: string;
  /** Kart notlarına yazılacak özet etiket bilgisi */
  notes?: string;
  /** Etiket tek satırlık barkod yerine zengin üst veri (gaz, seri, tarih vb.) içeriyor mu? */
  hasRichMetadata: boolean;
}

function foldTurkishAscii(input: string): string {
  return input
    .replace(/[İIı]/g, 'I')
    .replace(/[Ğğ]/g, 'G')
    .replace(/[Üü]/g, 'U')
    .replace(/[Şş]/g, 'S')
    .replace(/[Öö]/g, 'O')
    .replace(/[Çç]/g, 'C')
    .toUpperCase();
}

export function cleanRawOpticalText(rawText: string): string {
  // Remove NUL (\x00) and non-printable ASCII control bytes except \r, \n, \t
  // eslint-disable-next-line no-control-regex
  return rawText.replace(/\u0000/g, '').replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

function detectGasType(foldedText: string): GasType | undefined {
  if (
    foldedText.includes('OKSIJEN') ||
    foldedText.includes('GMOKS') ||
    foldedText.includes('UN 1072') ||
    /\bO2\b/.test(foldedText)
  ) {
    return 'O2 (Medikal Oksijen)';
  }
  if (
    foldedText.includes('MEDIKAL HAVA') ||
    foldedText.includes('KURU HAVA') ||
    foldedText.includes('GMLHV') ||
    /\bAIR\b/.test(foldedText)
  ) {
    return 'Medikal Hava';
  }
  if (foldedText.includes('AZOT PROTOKSI') || foldedText.includes('N2O')) {
    return 'N2O (Azot Protoksit)';
  }
  if (foldedText.includes('ARGON') || foldedText.includes('GMARG')) {
    return 'Argon';
  }
  if (
    foldedText.includes('KARBONDIOKSIT') ||
    foldedText.includes('CO2') ||
    foldedText.includes('GMCO2')
  ) {
    return 'CO2 (Karbondioksit)';
  }
  if (foldedText.includes('ASETILEN') || foldedText.includes('C2H2')) {
    return 'Asetilen';
  }
  if (
    foldedText.includes('AZOT') ||
    foldedText.includes('NITROJEN') ||
    /\bN2\b/.test(foldedText)
  ) {
    return 'Azot';
  }
  return undefined;
}

const SKIP_CODE_PREFIXES = new Set([
  'CN',
  'STT',
  'GTT',
  'UN',
  'ISO',
  'TS',
  'EN',
  'TEL',
  'FAX',
  'WWW',
  'HTTP',
  'HTTPS'
]);

function extractCylinderIdFromLines(lines: string[]): string {
  const first = lines[0] ?? '';

  // 1. Standard TüpTakip URL format: https://.../t/<CODE>
  for (const line of lines) {
    const urlMatch = line.match(/\/t\/([A-Za-z0-9_.-]+)/i);
    if (urlMatch?.[1]) {
      return decodeURIComponent(urlMatch[1]).toUpperCase();
    }
  }

  // 2. If first line is a clean single code token (e.g. "OGTN41104" or "TR-O2-1042")
  const firstClean = first.trim();
  if (
    firstClean.length >= 3 &&
    firstClean.length <= 32 &&
    !/\s/.test(firstClean) &&
    !firstClean.includes('|') &&
    !/^\d{4}[/-]\d{2}$/.test(firstClean)
  ) {
    const foldedFirst = foldTurkishAscii(firstClean);
    if (!SKIP_CODE_PREFIXES.has(foldedFirst)) {
      return foldedFirst;
    }
  }

  // 3. Search lines for known cylinder code patterns (OGTN..., TR-..., alphanumeric IDs)
  const patterns = [
    /\b(OGT[A-Z0-9]{3,16})\b/,
    /\b(TR-[A-Z0-9]{1,6}-[A-Z0-9]{2,12})\b/,
    /\b([A-Z]{2,6}[-_]?\d{4,10})\b/
  ];

  for (const line of lines) {
    const folded = foldTurkishAscii(line);
    const firstWord = folded.split(/[\s:]+/)[0] ?? '';
    if (SKIP_CODE_PREFIXES.has(firstWord) || folded.startsWith('IAM|')) continue;

    for (const pat of patterns) {
      const m = folded.match(pat);
      if (m?.[1] && !m[1].startsWith('JD') && !m[1].startsWith('UN') && !m[1].startsWith('ISO')) {
        return m[1];
      }
    }
  }

  // 4. Fallback: sanitize first line
  return foldTurkishAscii(firstClean).replace(/\s+/g, '-').slice(0, 32) || 'TUP-KOD';
}

export function parseOpticalCylinderPayload(rawText: string): ParsedOpticalCylinder {
  const cleaned = cleanRawOpticalText(rawText);
  if (!cleaned) {
    return {
      rawValue: '',
      normalizedCode: '',
      hasRichMetadata: false
    };
  }

  const lines = cleaned
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const normalizedCode = extractCylinderIdFromLines(lines);
  const fullFolded = foldTurkishAscii(lines.join('\n'));

  // Serial number (e.g. "CN JD0524796164" or "CN: JD238187")
  let serialNumber: string | undefined;
  for (const line of lines) {
    const cnMatch = line.match(/\bCN[:\s]+([A-Za-z0-9-]{4,24})/i);
    if (cnMatch?.[1]) {
      serialNumber = cnMatch[1].toUpperCase();
      break;
    }
  }

  // Product / ERP code (e.g. "IAM|05GMOKS005150")
  let productCode: string | undefined;
  for (const line of lines) {
    const iamMatch = line.match(/\b(IAM\|[A-Za-z0-9_-]+)/i);
    if (iamMatch?.[1]) {
      productCode = iamMatch[1].toUpperCase();
      break;
    }
  }

  // Test dates (STT & GTT)
  let stt: string | undefined;
  let gtt: string | undefined;
  const standaloneDates: string[] = [];

  for (const line of lines) {
    const sttMatch = line.match(/\bSTT[:\s]+(\d{4}[/-]\d{2}|\d{2}[/-]\d{4})/i);
    if (sttMatch?.[1]) {
      stt = sttMatch[1].replace('-', '/');
      continue;
    }
    const gttMatch = line.match(/\bGTT[:\s]+(\d{4}[/-]\d{2}|\d{2}[/-]\d{4})/i);
    if (gttMatch?.[1]) {
      gtt = gttMatch[1].replace('-', '/');
      continue;
    }
    const bareDate = line.match(/^(\d{4}[/-]\d{2})$/);
    if (bareDate?.[1]) {
      const normalizedDate = bareDate[1].replace('-', '/');
      if (!standaloneDates.includes(normalizedDate)) {
        standaloneDates.push(normalizedDate);
      }
    }
  }

  if (!stt && standaloneDates.length >= 1) {
    stt = standaloneDates[0];
  }
  if (!gtt && standaloneDates.length >= 2) {
    gtt = standaloneDates[standaloneDates.length - 1];
  }

  // Gas description line + volume/pressure (e.g. "5/150 MEDİKAL OKSİJEN 1M3")
  let volumeLiters: number | undefined;
  let maxPressureBar: number | undefined;
  let gasLabelRaw: string | undefined;

  for (const line of lines) {
    const specMatch = line.match(/\b(\d{1,3})\s*\/\s*(150|200|230|250|300)\b/);
    if (specMatch) {
      const vol = Number(specMatch[1]);
      const bar = Number(specMatch[2]);
      if (vol >= 1 && vol <= 100) volumeLiters = vol;
      if (bar >= 100 && bar <= 350) maxPressureBar = bar;
      gasLabelRaw = line;
      break;
    }
  }

  // Fallback parse from Signera/IAM item code (e.g. IAM|05GMOKS005150 -> 005 L / 150 bar)
  if ((volumeLiters === undefined || maxPressureBar === undefined) && productCode) {
    const iamSpec = productCode.match(/IAM\|\d{2}[A-Z]+(\d{3})(\d{3})$/);
    if (iamSpec) {
      const vol = Number(iamSpec[1]);
      const bar = Number(iamSpec[2]);
      if (volumeLiters === undefined && vol >= 1 && vol <= 100) volumeLiters = vol;
      if (maxPressureBar === undefined && bar >= 50 && bar <= 350) maxPressureBar = bar;
    }
  }

  // Fallback explicit L / bar tokens
  if (volumeLiters === undefined) {
    const volMatch = fullFolded.match(/\b(\d{1,3})\s*(?:LT|LITRE|L)\b/);
    if (volMatch?.[1]) {
      const vol = Number(volMatch[1]);
      if (vol >= 1 && vol <= 100) volumeLiters = vol;
    }
  }
  if (maxPressureBar === undefined) {
    const barMatch = fullFolded.match(/\b(150|200|230|250|300)\s*BAR\b/);
    if (barMatch?.[1]) {
      maxPressureBar = Number(barMatch[1]);
    }
  }

  const gasType = detectGasType(fullFolded);

  if (!gasLabelRaw) {
    gasLabelRaw = lines.find((l) => {
      const f = foldTurkishAscii(l);
      return (
        f.includes('OKSIJEN') ||
        f.includes('ARGON') ||
        f.includes('AZOT') ||
        f.includes('KARBONDIOKSIT') ||
        f.includes('ASETILEN') ||
        f.includes('MEDIKAL HAVA')
      );
    });
  }

  const noteParts: string[] = [];
  if (serialNumber) noteParts.push(`CN: ${serialNumber}`);
  if (stt) noteParts.push(`STT: ${stt}`);
  if (gtt) noteParts.push(`GTT: ${gtt}`);
  if (gasLabelRaw) noteParts.push(gasLabelRaw);
  const notes = noteParts.length > 0 ? noteParts.join(' • ') : undefined;

  const hasRichMetadata = Boolean(
    lines.length > 1 ||
      serialNumber ||
      productCode ||
      gasType ||
      volumeLiters !== undefined ||
      stt ||
      gtt
  );

  return {
    rawValue: cleaned,
    normalizedCode,
    serialNumber,
    productCode,
    gasType,
    gasLabelRaw,
    volumeLiters,
    maxPressureBar,
    stt,
    gtt,
    notes,
    hasRichMetadata
  };
}

export function extractOpticalCode(rawText: string): string {
  return parseOpticalCylinderPayload(rawText).normalizedCode;
}

export function estimateTareWeight(gasType: GasType, volumeLiters: number): number {
  const spec = GAS_SPECS[gasType];
  if (spec.defaultTareByVolume[volumeLiters]) {
    return spec.defaultTareByVolume[volumeLiters];
  }
  if (volumeLiters <= 3) return 4.5;
  if (volumeLiters <= 6) return 8.5;
  if (volumeLiters <= 12) return spec.defaultTareByVolume[10] ?? 14.5;
  if (volumeLiters <= 25) return 28.0;
  if (volumeLiters <= 45) return spec.defaultTareByVolume[40] ?? 52.0;
  return spec.defaultTareByVolume[50] ?? 64.0;
}

export function buildAutoCreateInput(
  parsed: ParsedOpticalCylinder,
  formatLabel: OpticalFormatLabel,
  defaults?: { status?: CylinderStatus; location?: string }
): CreateCylinderInput {
  const gasType: GasType = parsed.gasType ?? 'O2 (Medikal Oksijen)';
  const spec = GAS_SPECS[gasType];
  const volumeLiters = parsed.volumeLiters ?? 40;
  const maxPressureBar = parsed.maxPressureBar ?? spec.defaultMaxBar;
  const tareKg = estimateTareWeight(gasType, volumeLiters);

  return {
    qr_code: parsed.normalizedCode,
    raw_qr_value: parsed.rawValue || parsed.normalizedCode,
    last_scan_format: formatLabel,
    gas_type: gasType,
    water_volume_liters: volumeLiters,
    max_pressure_bar: maxPressureBar,
    tare_weight_kg: tareKg,
    z_factor: spec.defaultZFactor,
    status: defaults?.status ?? 'Depoda Dolu',
    location: defaults?.location ?? 'Ana Depo',
    notes: parsed.notes
  };
}

export function buildAdminPrefillUrl(
  parsed: ParsedOpticalCylinder,
  formatLabel: OpticalFormatLabel
): string {
  const params = new URLSearchParams();
  params.set('tab', 'inventory');
  params.set('prefill_qr', parsed.normalizedCode);
  params.set('prefill_format', formatLabel);
  if (parsed.rawValue && parsed.rawValue !== parsed.normalizedCode) {
    params.set('prefill_raw', parsed.rawValue);
  }
  if (parsed.gasType) params.set('prefill_gas', parsed.gasType);
  if (parsed.volumeLiters) params.set('prefill_vol', String(parsed.volumeLiters));
  if (parsed.maxPressureBar) params.set('prefill_bar', String(parsed.maxPressureBar));
  if (parsed.notes) params.set('prefill_notes', parsed.notes);
  return `/admin?${params.toString()}`;
}
