import { Cylinder, GAS_SPECS } from '../types/cylinder';

export interface LiveTelemetry {
  category: 'compressed' | 'liquefied';
  /** Maksimum kapasite (sıkıştırılmış: L, sıvılaştırılmış: eşdeğer L) */
  maxGasLiters: number;
  /** Son kayıttaki gaz hacmi (L) */
  recordedGasLiters: number;
  /** Canlı (sanal geri sayım düşülmüş) kalan gaz hacmi (L) */
  liveGasLiters: number;
  /** Sıkıştırılmış: tahmini anlık basınç (bar) */
  estimatedPressureBar: number | null;
  /** Sıvılaştırılmış: canlı net gaz ağırlığı (kg) */
  liveNetWeightKg: number | null;
  /** Sıvılaştırılmış: tahmini brüt kantar ağırlığı (kg) */
  estimatedGrossWeightKg: number | null;
  /** Sıvılaştırılmış: maksimum net gaz ağırlığı (kg) */
  maxNetWeightKg: number | null;
  /** Efektif tüketim (L/dk) */
  effectiveFlowLpm: number;
  /** Efektif tüketim (kg/saat - sıvılaştırılmış gazlar için) */
  effectiveKgPerHour: number | null;
  /** Tahmini kalan süre (dakika); akış 0 ise null */
  remainingMinutes: number | null;
  /** Doluluk yüzdesi (0 - 100) */
  fillPercent: number;
  /** Oturum başladığından beri geçen dakika */
  elapsedMinutes: number;
  /** Kritik seviye: Kullanımda ve (<30 dk veya <%15) */
  isCritical: boolean;
  /** Tükenmiş kabul edilsin mi */
  isDepleted: boolean;
  /** Tahmini bitiş tarihi */
  estimatedFinishDate: Date | null;
}

export interface AnomalyCheckResult {
  isAnomaly: boolean;
  expectedValue: number;
  actualValue: number;
  deviationPercent: number;
  unit: 'bar' | 'kg';
  message: string | null;
}

/**
 * 1. Sıkıştırılmış Gazlar (Boyle + Z + Sanal Geri Sayım):
 *    V_kayitli = (P_bar * V_su) / Z
 *    V_canli   = max(0, V_kayitli - flow_rate_lpm * delta_t)
 *    P_tahmini = (V_canli * Z) / V_su
 *    t_kalan   = V_canli / flow_rate_lpm
 *
 * 2. Sıvılaştırılmış Gazlar (Gravimetrik Ağırlık Hesabı — basınçsız):
 *    m_net     = max(0, m_brut - tare_weight_kg)
 *    m_canli   = max(0, m_net - rate_kg_h * (delta_t / 60))
 *    t_kalan   = (m_canli / rate_kg_h) * 60
 */
export function computeLiveTelemetry(cylinder: Cylinder, nowMs: number = Date.now()): LiveTelemetry {
  const spec = GAS_SPECS[cylinder.gas_type];
  const isActive = cylinder.status === 'Kullanımda';
  const isEmpty = cylinder.status === 'Boş';

  const elapsedMinutes =
    isActive && cylinder.session_started_at
      ? Math.max(0, (nowMs - Date.parse(cylinder.session_started_at)) / 60000)
      : 0;

  if (cylinder.category === 'compressed') {
    const z = cylinder.z_factor > 0 ? cylinder.z_factor : 1.0;
    const vWater = Math.max(0.1, cylinder.water_volume_liters);
    const maxGasLiters = (cylinder.max_pressure_bar * vWater) / z;
    const recordedBar = isEmpty ? 0 : Math.max(0, cylinder.recorded_pressure_bar ?? 0);
    const recordedGasLiters = (recordedBar * vWater) / z;
    const flowLpm = Math.max(0, cylinder.flow_rate_lpm || 0);

    const liveGasLiters = isEmpty
      ? 0
      : isActive
      ? Math.max(0, recordedGasLiters - flowLpm * elapsedMinutes)
      : recordedGasLiters;

    const estimatedPressureBar = (liveGasLiters * z) / vWater;
    const remainingMinutes =
      isEmpty || liveGasLiters <= 0
        ? 0
        : flowLpm > 0
        ? liveGasLiters / flowLpm
        : null;

    const fillPercent =
      maxGasLiters > 0 ? Math.min(100, Math.max(0, (liveGasLiters / maxGasLiters) * 100)) : 0;

    const isCritical =
      isActive && ((remainingMinutes !== null && remainingMinutes < 30) || fillPercent < 15);

    const estimatedFinishDate =
      isActive && remainingMinutes !== null && remainingMinutes > 0
        ? new Date(nowMs + remainingMinutes * 60000)
        : null;

    return {
      category: 'compressed',
      maxGasLiters,
      recordedGasLiters,
      liveGasLiters,
      estimatedPressureBar,
      liveNetWeightKg: null,
      estimatedGrossWeightKg: null,
      maxNetWeightKg: null,
      effectiveFlowLpm: flowLpm,
      effectiveKgPerHour: null,
      remainingMinutes,
      fillPercent,
      elapsedMinutes,
      isCritical,
      isDepleted: liveGasLiters <= 0.01,
      estimatedFinishDate
    };
  }

  // Sıvılaştırılmış gazlar — yalnızca ağırlık (kantar) bazlı gravimetrik hesap
  const litersPerKg = spec.litersPerKg ?? 546;
  const fillRatio = spec.fillRatioKgPerLiter ?? 0.75;
  const maxNetWeightKg = cylinder.water_volume_liters * fillRatio;
  const maxGasLiters = maxNetWeightKg * litersPerKg;

  const grossKg = isEmpty
    ? cylinder.tare_weight_kg
    : Math.max(cylinder.tare_weight_kg, cylinder.recorded_gross_weight_kg ?? cylinder.tare_weight_kg);

  const recordedNetKg = isEmpty ? 0 : Math.max(0, grossKg - cylinder.tare_weight_kg);

  // Tüketim hızı: kg/saat öncelikli, yoksa flow_rate_lpm'den türetilir
  const kgPerHour =
    cylinder.flow_rate_kg_per_hour !== undefined && cylinder.flow_rate_kg_per_hour > 0
      ? cylinder.flow_rate_kg_per_hour
      : cylinder.flow_rate_lpm > 0
      ? (cylinder.flow_rate_lpm * 60) / litersPerKg
      : 0;

  const effectiveFlowLpm = (kgPerHour * litersPerKg) / 60;

  const liveNetWeightKg = isEmpty
    ? 0
    : isActive
    ? Math.max(0, recordedNetKg - kgPerHour * (elapsedMinutes / 60))
    : recordedNetKg;

  const estimatedGrossWeightKg = cylinder.tare_weight_kg + liveNetWeightKg;
  const recordedGasLiters = recordedNetKg * litersPerKg;
  const liveGasLiters = liveNetWeightKg * litersPerKg;

  const remainingMinutes =
    isEmpty || liveNetWeightKg <= 0
      ? 0
      : kgPerHour > 0
      ? (liveNetWeightKg / kgPerHour) * 60
      : null;

  const fillPercent =
    maxNetWeightKg > 0 ? Math.min(100, Math.max(0, (liveNetWeightKg / maxNetWeightKg) * 100)) : 0;

  const isCritical =
    isActive && ((remainingMinutes !== null && remainingMinutes < 30) || fillPercent < 15);

  const estimatedFinishDate =
    isActive && remainingMinutes !== null && remainingMinutes > 0
      ? new Date(nowMs + remainingMinutes * 60000)
      : null;

  return {
    category: 'liquefied',
    maxGasLiters,
    recordedGasLiters,
    liveGasLiters,
    estimatedPressureBar: null,
    liveNetWeightKg,
    estimatedGrossWeightKg,
    maxNetWeightKg,
    effectiveFlowLpm,
    effectiveKgPerHour: kgPerHour,
    remainingMinutes,
    fillPercent,
    elapsedMinutes,
    isCritical,
    isDepleted: liveNetWeightKg <= 0.005,
    estimatedFinishDate
  };
}

/**
 * Kaçak / Açık Vana Anomali Tespiti:
 * Aktif kullanımdaki tüpte yeni girilen gerçek değer (basınç veya net ağırlık),
 * sanal geri sayım tahmininden %15'ten fazla düşükse alarm üretir.
 */
export function evaluateReadingAnomaly(
  cylinder: Cylinder,
  actualMeasuredValue: number, // compressed: bar | liquefied: brüt kg
  nowMs: number = Date.now()
): AnomalyCheckResult {
  const telemetry = computeLiveTelemetry(cylinder, nowMs);

  if (cylinder.status !== 'Kullanımda') {
    return {
      isAnomaly: false,
      expectedValue:
        cylinder.category === 'compressed'
          ? telemetry.estimatedPressureBar ?? 0
          : telemetry.liveNetWeightKg ?? 0,
      actualValue:
        cylinder.category === 'compressed'
          ? actualMeasuredValue
          : Math.max(0, actualMeasuredValue - cylinder.tare_weight_kg),
      deviationPercent: 0,
      unit: cylinder.category === 'compressed' ? 'bar' : 'kg',
      message: null
    };
  }

  if (cylinder.category === 'compressed') {
    const expected = telemetry.estimatedPressureBar ?? 0;
    const actual = Math.max(0, actualMeasuredValue);
    if (expected <= 5) {
      return { isAnomaly: false, expectedValue: expected, actualValue: actual, deviationPercent: 0, unit: 'bar', message: null };
    }
    const dropPct = ((expected - actual) / expected) * 100;
    const isAnomaly = dropPct > 15;
    return {
      isAnomaly,
      expectedValue: expected,
      actualValue: actual,
      deviationPercent: dropPct,
      unit: 'bar',
      message: isAnomaly
        ? `Anormal Tüketim / Sızıntı Şüphesi: Sanal tahmin ${formatTR(expected, 1)} bar iken gerçek ölçüm ${formatTR(actual, 1)} bar (%${formatTR(dropPct, 1)} daha düşük). Vana ve bağlantıları kontrol edin.`
        : null
    };
  }

  // Liquefied: net gaz ağırlığı kıyaslaması
  const expectedNet = telemetry.liveNetWeightKg ?? 0;
  const actualNet = Math.max(0, actualMeasuredValue - cylinder.tare_weight_kg);
  if (expectedNet <= 0.4) {
    return { isAnomaly: false, expectedValue: expectedNet, actualValue: actualNet, deviationPercent: 0, unit: 'kg', message: null };
  }
  const dropPct = ((expectedNet - actualNet) / expectedNet) * 100;
  const isAnomaly = dropPct > 15;
  return {
    isAnomaly,
    expectedValue: expectedNet,
    actualValue: actualNet,
    deviationPercent: dropPct,
    unit: 'kg',
    message: isAnomaly
      ? `Anormal Tüketim / Sızıntı Şüphesi: Sanal tahmin ${formatTR(expectedNet, 2)} kg net gaz iken kantar ölçümü ${formatTR(actualNet, 2)} kg (%${formatTR(dropPct, 1)} daha düşük). Regülatör ve hortumları kontrol edin.`
      : null
  };
}

/** Konum grup eşleştirici (örn: '2. Kaynak İstasyonu' -> 'Kaynak Atölyesi') */
export function matchesLocationGroup(location: string, group: string): boolean {
  if (group === 'Tümü') return true;
  const loc = location.toLocaleLowerCase('tr-TR');
  const grp = group.toLocaleLowerCase('tr-TR');
  if (loc === grp || loc.includes(grp)) return true;
  if (group === 'Kaynak Atölyesi' && loc.includes('kaynak')) return true;
  if (group === 'Yoğun Bakım' && (loc.includes('yoğun') || loc.includes('ameliyat'))) return true;
  return false;
}

export function formatTR(val: number, maxDecimals = 1): string {
  if (!Number.isFinite(val)) return '0';
  return new Intl.NumberFormat('tr-TR', {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0
  }).format(val);
}

export function formatCountdownHMS(totalMinutes: number | null): string {
  if (totalMinutes === null) return '—';
  if (totalMinutes <= 0) return '00:00:00';
  const totalSec = Math.floor(totalMinutes * 60);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}g ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export function formatDurationHuman(totalMinutes: number | null): string {
  if (totalMinutes === null) return 'Akış bekleniyor';
  if (totalMinutes <= 0) return 'Tükendi (0 dk)';
  if (totalMinutes < 1) return `${Math.max(1, Math.round(totalMinutes * 60))} sn`;
  const rounded = Math.round(totalMinutes);
  const days = Math.floor(rounded / 1440);
  const hours = Math.floor((rounded % 1440) / 60);
  const mins = rounded % 60;
  if (days >= 1) return hours > 0 ? `${days} gün ${hours} sa` : `${days} gün`;
  if (hours >= 1) return mins > 0 ? `${hours} sa ${mins} dk` : `${hours} saat`;
  return `${mins} dk`;
}

export function formatClockTR(date: Date | null): string {
  if (!date) return '—';
  const now = new Date();
  const sameDay =
    now.getFullYear() === date.getFullYear() &&
    now.getMonth() === date.getMonth() &&
    now.getDate() === date.getDate();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    tomorrow.getFullYear() === date.getFullYear() &&
    tomorrow.getMonth() === date.getMonth() &&
    tomorrow.getDate() === date.getDate();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (sameDay) return `Bugün ${hh}:${mm}`;
  if (isTomorrow) return `Yarın ${hh}:${mm}`;
  return `${new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(date)} ${hh}:${mm}`;
}

export function formatTimestampTR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}
