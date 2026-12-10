/* ==========================================================================
   Tüp Süre Hesaplayıcı — Gas Physics Engine & Interactive Controller
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. GAS CATALOG (TS EN 1089-3 Colors & NIST 20°C Compressibility Tables)
     ------------------------------------------------------------------------ */
  const Z_O2 = [[0, 1.000], [50, 0.967], [100, 0.941], [150, 0.928], [200, 0.927], [250, 0.940], [300, 0.963]];
  const Z_AR = [[0, 1.000], [50, 0.968], [100, 0.942], [150, 0.928], [200, 0.927], [250, 0.939], [300, 0.962]];
  const Z_MIX = [[0, 1.000], [50, 0.942], [100, 0.892], [150, 0.860], [200, 0.855], [250, 0.875], [300, 0.910]];
  const Z_N2 = [[0, 1.000], [50, 0.992], [100, 0.998], [150, 1.015], [200, 1.038], [250, 1.072], [300, 1.113]];
  const Z_HE = [[0, 1.000], [50, 1.024], [100, 1.048], [150, 1.071], [200, 1.095], [250, 1.118], [300, 1.142]];
  const Z_AIR = [[0, 1.000], [50, 0.990], [100, 0.990], [150, 1.004], [200, 1.028], [250, 1.063], [300, 1.106]];
  const Z_IDEAL = [[0, 1.000], [300, 1.000]];

  const GASES = [
    {
      id: 'o2_med',
      name: 'Medikal Oksijen',
      shortName: 'Medikal O₂',
      formula: 'O₂',
      desc: 'Hastane · Evde Bakım · Ambulans',
      shoulderColor: '#F8FAFC',
      shoulderText: '#0F172A',
      shoulderLabel: 'Beyaz',
      striped: false,
      accent: '#0284C7',
      fillGrad: ['#38BDF8', '#0284C7'],
      standardLiters: [2, 5, 10, 20, 40, 50],
      defaultLiters: 10,
      nominalBar: 200,
      defaultBar: 150,
      defaultReserve: 20,
      defaultFlow: 4,
      flowSliderMax: 20,
      flowPresets: [
        { label: '2 L/dk · Nazal', val: 2 },
        { label: '4 L/dk · Orta', val: 4 },
        { label: '6 L/dk · Maske', val: 6 },
        { label: '10 L/dk · Yüksek', val: 10 },
        { label: '15 L/dk · Acil', val: 15 }
      ],
      zTable: Z_O2,
      infoNote: null
    },
    {
      id: 'o2_ind',
      name: 'Endüstriyel Oksijen',
      shortName: 'Sanayi O₂',
      formula: 'O₂',
      desc: 'Oksijen Kesme · Şaloma · Lehim',
      shoulderColor: '#F8FAFC',
      shoulderText: '#0F172A',
      shoulderLabel: 'Beyaz',
      striped: false,
      accent: '#0369A1',
      fillGrad: ['#60A5FA', '#0369A1'],
      standardLiters: [10, 20, 40, 50],
      defaultLiters: 50,
      nominalBar: 200,
      defaultBar: 180,
      defaultReserve: 10,
      defaultFlow: 30,
      flowSliderMax: 100,
      flowPresets: [
        { label: '15 L/dk · İnce', val: 15 },
        { label: '30 L/dk · Kesme', val: 30 },
        { label: '50 L/dk · Kalın', val: 50 },
        { label: '80 L/dk · Ağır', val: 80 }
      ],
      zTable: Z_O2,
      infoNote: null
    },
    {
      id: 'argon',
      name: 'Argon',
      shortName: 'Argon',
      formula: 'Ar',
      desc: 'TIG / MIG Kaynak Koruyucu',
      shoulderColor: '#15803D',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Koyu Yeşil',
      striped: false,
      accent: '#15803D',
      fillGrad: ['#4ADE80', '#15803D'],
      standardLiters: [10, 20, 40, 50],
      defaultLiters: 50,
      nominalBar: 200,
      defaultBar: 180,
      defaultReserve: 10,
      defaultFlow: 10,
      flowSliderMax: 30,
      flowPresets: [
        { label: '7 L/dk · İnce TIG', val: 7 },
        { label: '10 L/dk · Standart', val: 10 },
        { label: '14 L/dk · Kalın', val: 14 },
        { label: '18 L/dk · MIG', val: 18 }
      ],
      zTable: Z_AR,
      infoNote: null
    },
    {
      id: 'mix',
      name: 'Karışım / Mix Gaz',
      shortName: 'Mix (Ar+CO₂)',
      formula: 'MIX',
      desc: 'MAG Gazaltı Kaynak (%82/%18)',
      shoulderColor: '#22C55E',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Açık Yeşil',
      striped: false,
      accent: '#16A34A',
      fillGrad: ['#86EFAC', '#16A34A'],
      standardLiters: [10, 20, 40, 50],
      defaultLiters: 50,
      nominalBar: 200,
      defaultBar: 180,
      defaultReserve: 10,
      defaultFlow: 14,
      flowSliderMax: 30,
      flowPresets: [
        { label: '10 L/dk · İnce', val: 10 },
        { label: '14 L/dk · Standart', val: 14 },
        { label: '18 L/dk · Kalın', val: 18 },
        { label: '22 L/dk · Yoğun', val: 22 }
      ],
      zTable: Z_MIX,
      infoNote: null
    },
    {
      id: 'n2',
      name: 'Azot / Nitrojen',
      shortName: 'Azot (N₂)',
      formula: 'N₂',
      desc: 'Basınç Testi · Süpürme · Lazer',
      shoulderColor: '#1E293B',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Siyah',
      striped: false,
      accent: '#475569',
      fillGrad: ['#94A3B8', '#334155'],
      standardLiters: [10, 20, 40, 50],
      defaultLiters: 50,
      nominalBar: 200,
      defaultBar: 180,
      defaultReserve: 10,
      defaultFlow: 15,
      flowSliderMax: 60,
      flowPresets: [
        { label: '5 L/dk · Süpürme', val: 5 },
        { label: '15 L/dk · Standart', val: 15 },
        { label: '30 L/dk · Yüksek', val: 30 },
        { label: '50 L/dk · Lazer', val: 50 }
      ],
      zTable: Z_N2,
      infoNote: null
    },
    {
      id: 'he',
      name: 'Helyum',
      shortName: 'Helyum (He)',
      formula: 'He',
      desc: 'Kaçak Testi · Balon · Özel Kaynak',
      shoulderColor: '#92400E',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Kahverengi',
      striped: false,
      accent: '#B45309',
      fillGrad: ['#FBBF24', '#B45309'],
      standardLiters: [10, 20, 40, 50],
      defaultLiters: 50,
      nominalBar: 200,
      defaultBar: 180,
      defaultReserve: 10,
      defaultFlow: 15,
      flowSliderMax: 60,
      flowPresets: [
        { label: '10 L/dk · Kaynak', val: 10 },
        { label: '20 L/dk · Test', val: 20 },
        { label: '40 L/dk · Dolum', val: 40 }
      ],
      zTable: Z_HE,
      infoNote: null
    },
    {
      id: 'co2',
      name: 'Karbondioksit',
      shortName: 'CO₂',
      formula: 'CO₂',
      desc: 'Sıvılaştırılmış · Kaynak · İçecek',
      shoulderColor: '#64748B',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Gri',
      striped: false,
      accent: '#64748B',
      fillGrad: ['#94A3B8', '#475569'],
      isLiquefied: true,
      fillRatioKgPerL: 0.75,
      litersPerKg: 546,
      standardLiters: [2, 5, 10, 20, 40, 50],
      defaultLiters: 10,
      nominalBar: 57,
      defaultBar: 40,
      defaultReserve: 5,
      defaultFlow: 12,
      flowSliderMax: 30,
      flowPresets: [
        { label: '2 L/dk · İçecek/Akvaryum', val: 2 },
        { label: '10 L/dk · İnce Kaynak', val: 10 },
        { label: '14 L/dk · Standart MAG', val: 14 },
        { label: '20 L/dk · Yoğun', val: 20 }
      ],
      zTable: Z_IDEAL,
      infoNote: 'CO₂ tüp içinde sıvı haldedir; sıvı bitene kadar manometre sabit ~50–60 bar gösterir. Doğru süre hesabı için net gaz ağırlığı (kg) kullanın. Sıvı bittikten sonra (<50 bar) "Gaz Fazı (bar)" moduna geçebilirsiniz.'
    },
    {
      id: 'scuba',
      name: 'Dalış Tüpü (SCUBA)',
      shortName: 'Dalış (SCUBA)',
      formula: 'AIR',
      desc: 'Sualtı Dalış · Basınçlı Hava',
      shoulderColor: '#F8FAFC',
      shoulderText: '#0F172A',
      shoulderLabel: 'Beyaz-Siyah',
      striped: true,
      accent: '#0891B2',
      fillGrad: ['#22D3EE', '#0891B2'],
      hasDepth: true,
      standardLiters: [7, 10, 12, 15, 18],
      defaultLiters: 12,
      nominalBar: 200,
      defaultBar: 200,
      defaultReserve: 50,
      defaultDepth: 10,
      defaultFlow: 20,
      flowSliderMax: 35,
      flowPresets: [
        { label: '15 L/dk · Sakin', val: 15 },
        { label: '20 L/dk · Normal SAC', val: 20 },
        { label: '25 L/dk · Eforlu', val: 25 },
        { label: '30 L/dk · Yoğun', val: 30 }
      ],
      zTable: Z_AIR,
      infoNote: 'Dalışta her 10 m derinlik ortam basıncını +1 bar artırır. Yüzey tüketiminiz (SAC) derinlik faktörüyle çarpılarak gerçek dip süresi hesaplanır (standart rezerv: 50 bar).'
    },
    {
      id: 'scba',
      name: 'Solunum Tüpü (SCBA)',
      shortName: 'İtfaiye (SCBA)',
      formula: 'AIR',
      desc: 'İtfaiye · Arama Kurtarma (300 bar)',
      shoulderColor: '#F8FAFC',
      shoulderText: '#0F172A',
      shoulderLabel: 'Beyaz-Siyah',
      striped: true,
      accent: '#DC2626',
      fillGrad: ['#F87171', '#DC2626'],
      standardLiters: [6, 6.8, 9, 10],
      defaultLiters: 6.8,
      nominalBar: 300,
      defaultBar: 300,
      defaultReserve: 55,
      defaultFlow: 40,
      flowSliderMax: 80,
      flowPresets: [
        { label: '30 L/dk · Hafif', val: 30 },
        { label: '40 L/dk · Standart EN', val: 40 },
        { label: '50 L/dk · Orta Efor', val: 50 },
        { label: '65 L/dk · Ağır Efor', val: 65 }
      ],
      zTable: Z_AIR,
      infoNote: 'EN 137 standartlarına göre solunum cihazlarında referans tüketim 40 L/dk, uyarı düdüğü eşiği ~55 bar alınır. 300 bar dolumlarda gerçek gaz (Z) faktörü açıldığında ~%10 daha gerçekçi süre görünür.'
    },
    {
      id: 'custom',
      name: 'Diğer Basınçlı Gaz',
      shortName: 'Diğer Gaz',
      formula: 'GAZ',
      desc: 'Genel / Özel Sıkıştırılmış Tüp',
      shoulderColor: '#0EA5E9',
      shoulderText: '#FFFFFF',
      shoulderLabel: 'Özel',
      striped: false,
      accent: '#6366F1',
      fillGrad: ['#818CF8', '#4F46E5'],
      standardLiters: [2, 5, 10, 20, 40, 50],
      defaultLiters: 10,
      nominalBar: 200,
      defaultBar: 150,
      defaultReserve: 10,
      defaultFlow: 5,
      flowSliderMax: 50,
      flowPresets: [
        { label: '2 L/dk', val: 2 },
        { label: '5 L/dk', val: 5 },
        { label: '10 L/dk', val: 10 },
        { label: '20 L/dk', val: 20 }
      ],
      zTable: Z_IDEAL,
      infoNote: null
    }
  ];

  const GAS_MAP = Object.fromEntries(GASES.map((g) => [g.id, g]));

  /* ------------------------------------------------------------------------
     2. APPLICATION STATE
     ------------------------------------------------------------------------ */
  const DEFAULT_STATE = {
    gasId: 'o2_med',
    liters: 10,
    count: 1,
    currentBar: 150,
    reserveBar: 20,
    co2Mode: 'weight', // 'weight' | 'pressure'
    co2WeightKg: 7.5,
    divingDepth: 10,
    rateUnit: 'lpm', // 'lpm' | 'bar_h' | 'bar_m'
    flowRate: 4,
    useRealGasZ: false
  };

  let state = { ...DEFAULT_STATE };
  let savedScenarios = [];
  const STORAGE_KEY = 'tup_sure_saved_v1';
  const THEME_KEY = 'tup_sure_theme_v1';

  /* ------------------------------------------------------------------------
     3. PURE PHYSICS & FORMATTING ENGINE
     ------------------------------------------------------------------------ */

  /** Piecewise-linear interpolation of NIST compressibility factor Z(P) */
  function interpolateZ(table, pressureBar) {
    if (!table || table.length === 0) return 1.0;
    const p = Math.max(0, pressureBar);
    if (p <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) {
      const [p0, z0] = table[i - 1];
      const [p1, z1] = table[i];
      if (p <= p1) {
        const t = (p - p0) / (p1 - p0);
        return z0 + t * (z1 - z0);
      }
    }
    // Linear extrapolation slightly above 300 bar if needed
    const n = table.length;
    if (n >= 2) {
      const [p0, z0] = table[n - 2];
      const [p1, z1] = table[n - 1];
      return z1 + ((z1 - z0) / (p1 - p0)) * (p - p1);
    }
    return table[n - 1][1];
  }

  /** Free atmospheric gas volume (Litres) delivered when draining from gauge pressure P to 0 bar */
  function freeGasLiters(volumeL, gaugeBar, zTable, useZ) {
    if (volumeL <= 0 || gaugeBar <= 0) return 0;
    if (!useZ) {
      return volumeL * gaugeBar;
    }
    const z = interpolateZ(zTable, gaugeBar);
    return Math.max(0, volumeL * ((gaugeBar + 1) / z - 1));
  }

  /** Core duration calculator (returns comprehensive telemetry object) */
  function calculateTelemetry(st) {
    const gas = GAS_MAP[st.gasId] || GASES[0];
    const liters = Math.max(0, Number(st.liters) || 0);
    const count = Math.max(1, Math.round(Number(st.count) || 1));
    const totalVolumeL = liters * count;
    const rateVal = Math.max(0, Number(st.flowRate) || 0);

    // Special branch: CO2 in liquefied weight mode
    if (gas.isLiquefied && st.co2Mode === 'weight') {
      const weightKg = Math.max(0, Number(st.co2WeightKg) || 0);
      const totalWeightKg = weightKg * count;
      const maxWeightSingle = liters * gas.fillRatioKgPerL;
      const fillPct = maxWeightSingle > 0 ? Math.min(100, (weightKg / maxWeightSingle) * 100) : 0;

      const totalGasL = totalWeightKg * gas.litersPerKg;
      const usableGasL = totalGasL;
      const effectiveLpm = rateVal; // Locked to L/dk in weight mode
      const usableMinutes = effectiveLpm > 0 ? usableGasL / effectiveLpm : 0;
      const totalMinutes = usableMinutes;
      const kgPerHour = effectiveLpm > 0 ? (effectiveLpm * 60) / gas.litersPerKg : 0;

      const formulaText =
        `${formatNum(totalWeightKg, 2)} kg × ${gas.litersPerKg} L/kg ÷ ${formatNum(effectiveLpm, 2)} L/dk = ${formatNum(usableMinutes, 1)} dk`;

      return {
        gas,
        mode: 'co2_weight',
        liters,
        count,
        totalVolumeL,
        fillPct,
        totalGasL,
        usableGasL,
        usableMinutes,
        totalMinutes,
        effectiveLpm,
        barDropPerMin: null,
        kgPerHour,
        zCurrent: 1.0,
        ambientBar: 1.0,
        currentBar: null,
        reserveBar: 0,
        maxWeightSingle,
        totalWeightKg,
        formulaMethod: 'Sıvılaştırılmış CO₂ (Ağırlık)',
        formulaText,
        warning:
          totalWeightKg <= 0
            ? 'Tüp net CO₂ ağırlığı 0 kg görünüyor.'
            : effectiveLpm <= 0
            ? 'Süre hesabı için tüketim hızı 0’dan büyük olmalıdır.'
            : null
      };
    }

    // Standard compressed gas (including SCUBA, SCBA, and CO2 gas-phase <50 bar)
    const currentBar = Math.max(0, Number(st.currentBar) || 0);
    const reserveBar = Math.max(0, Number(st.reserveBar) || 0);
    const usableBar = Math.max(0, currentBar - reserveBar);
    const useZ = Boolean(st.useRealGasZ) && !gas.isLiquefied;

    const zCurrent = useZ ? interpolateZ(gas.zTable, currentBar) : 1.0;
    const totalGasL = freeGasLiters(totalVolumeL, currentBar, gas.zTable, useZ);
    const reserveGasL = freeGasLiters(totalVolumeL, Math.min(currentBar, reserveBar), gas.zTable, useZ);
    const usableGasL = Math.max(0, totalGasL - reserveGasL);

    const depth = gas.hasDepth ? Math.max(0, Number(st.divingDepth) || 0) : 0;
    const ambientBar = gas.hasDepth ? 1 + depth / 10 : 1.0;

    let effectiveLpm = 0;
    let barDropPerMin = 0;
    let usableMinutes = 0;
    let totalMinutes = 0;
    let formulaText = '';

    if (st.rateUnit === 'lpm') {
      effectiveLpm = rateVal * ambientBar;
      usableMinutes = effectiveLpm > 0 ? usableGasL / effectiveLpm : 0;
      totalMinutes = effectiveLpm > 0 ? totalGasL / effectiveLpm : 0;
      barDropPerMin = usableMinutes > 0 ? usableBar / usableMinutes : (totalVolumeL > 0 ? effectiveLpm / totalVolumeL : 0);

      if (gas.hasDepth && depth > 0) {
        formulaText = `${formatNum(totalVolumeL, 1)} L × (${formatNum(currentBar, 0)} − ${formatNum(reserveBar, 0)}) bar ÷ (${formatNum(rateVal, 1)} L/dk × ${formatNum(ambientBar, 1)} ATA) = ${formatNum(usableMinutes, 1)} dk`;
      } else if (useZ) {
        formulaText = `Kullanılabilir Gaz ${formatNum(usableGasL, 0)} L (Z=${formatNum(zCurrent, 3)}) ÷ ${formatNum(effectiveLpm, 2)} L/dk = ${formatNum(usableMinutes, 1)} dk`;
      } else {
        formulaText = `${formatNum(totalVolumeL, 1)} L × (${formatNum(currentBar, 0)} − ${formatNum(reserveBar, 0)}) bar ÷ ${formatNum(effectiveLpm, 2)} L/dk = ${formatNum(usableMinutes, 1)} dk`;
      }
    } else {
      // bar/saat or bar/dk entered directly
      barDropPerMin = st.rateUnit === 'bar_h' ? rateVal / 60 : rateVal;
      usableMinutes = barDropPerMin > 0 ? usableBar / barDropPerMin : 0;
      totalMinutes = barDropPerMin > 0 ? currentBar / barDropPerMin : 0;
      effectiveLpm = usableMinutes > 0 ? usableGasL / usableMinutes : barDropPerMin * totalVolumeL;

      const unitLabel = st.rateUnit === 'bar_h' ? 'bar/sa' : 'bar/dk';
      const factorNote = st.rateUnit === 'bar_h' ? ' × 60' : '';
      formulaText = `(${formatNum(currentBar, 0)} − ${formatNum(reserveBar, 0)}) bar ÷ ${formatNum(rateVal, 2)} ${unitLabel}${factorNote} = ${formatNum(usableMinutes, 1)} dk`;
    }

    const maxRefBar = gas.isLiquefied ? 57 : gas.nominalBar;
    const fillPct = maxRefBar > 0 ? Math.min(100, (currentBar / maxRefBar) * 100) : 0;

    let warning = null;
    if (totalVolumeL <= 0) {
      warning = 'Tüp hacmi 0 litreden büyük olmalıdır.';
    } else if (rateVal <= 0) {
      warning = 'Süre hesabı için tüketim hızı 0’dan büyük olmalıdır.';
    } else if (currentBar <= 0) {
      warning = 'Tüp basıncı 0 bar — tüp boş görünüyor.';
    } else if (currentBar <= reserveBar) {
      warning = `Mevcut basınç (${formatNum(currentBar, 0)} bar), belirlediğiniz ${formatNum(reserveBar, 0)} bar emniyet rezervinin altında veya eşit. Tüpü değiştirin ya da rezerv sınırını düşürün.`;
    } else if (gas.isLiquefied && currentBar >= 50) {
      warning = '50 bar ve üzerinde CO₂ tüpünde hâlâ sıvı bulunabilir; manometre tek başına kalan miktarı doğru göstermez. "Ağırlık (kg)" modunu kullanmanız önerilir.';
    }

    const formulaMethod = useZ
      ? 'Gerçek Gaz (NIST Z Faktörü)'
      : st.rateUnit === 'lpm'
      ? gas.hasDepth
        ? 'Boyle-Mariotte + Derinlik (ATA)'
        : 'Boyle-Mariotte Yasası'
      : 'Doğrudan Basınç Düşüşü';

    return {
      gas,
      mode: 'pressure',
      liters,
      count,
      totalVolumeL,
      fillPct,
      totalGasL,
      usableGasL,
      usableMinutes,
      totalMinutes,
      effectiveLpm,
      barDropPerMin,
      kgPerHour: null,
      zCurrent,
      ambientBar,
      currentBar,
      reserveBar,
      usableBar,
      maxRefBar,
      formulaMethod,
      formulaText,
      warning
    };
  }

  /* ------------------------------------------------------------------------
     4. TURKISH NUMBER & TIME FORMATTERS
     ------------------------------------------------------------------------ */

  function formatNum(val, maxDec = 1) {
    if (!Number.isFinite(val)) return '0';
    return new Intl.NumberFormat('tr-TR', {
      maximumFractionDigits: maxDec,
      minimumFractionDigits: 0
    }).format(val);
  }

  function formatDuration(totalMinutes, compact = false) {
    if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
      return '0 dk';
    }
    if (totalMinutes < 1) {
      const secs = Math.max(1, Math.round(totalMinutes * 60));
      return `${secs} sn`;
    }
    const roundedMin = Math.round(totalMinutes);
    const days = Math.floor(roundedMin / 1440);
    const hours = Math.floor((roundedMin % 1440) / 60);
    const mins = roundedMin % 60;

    if (days >= 1) {
      if (hours === 0) return `${days} gün`;
      return compact ? `${days}g ${hours}sa` : `${days} gün ${hours} sa`;
    }
    if (hours >= 1) {
      if (mins === 0) return `${hours} sa`;
      return `${hours} sa ${mins} dk`;
    }
    return `${mins} dk`;
  }

  function formatFinishTime(minutesFromNow) {
    if (!Number.isFinite(minutesFromNow) || minutesFromNow <= 0) return '—';
    const now = new Date();
    const target = new Date(now.getTime() + minutesFromNow * 60 * 1000);

    const sameDay =
      now.getFullYear() === target.getFullYear() &&
      now.getMonth() === target.getMonth() &&
      now.getDate() === target.getDate();

    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const isTomorrow =
      tomorrow.getFullYear() === target.getFullYear() &&
      tomorrow.getMonth() === target.getMonth() &&
      tomorrow.getDate() === target.getDate();

    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');

    if (sameDay) return `Bugün ${hh}:${mm}`;
    if (isTomorrow) return `Yarın ${hh}:${mm}`;

    const dayStr = new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'short'
    }).format(target);
    return `${dayStr} ${hh}:${mm}`;
  }

  /** SVG semicircle arc path helper (0..1 fraction from left to right through top) */
  function describeGaugeArc(cx, cy, r, startFrac, endFrac) {
    const s = Math.max(0, Math.min(1, startFrac));
    const e = Math.max(0, Math.min(1, endFrac));
    if (e - s < 0.002) return '';
    const startRad = Math.PI * (1 - s);
    const endRad = Math.PI * (1 - e);
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy - r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy - r * Math.sin(endRad);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  /* ------------------------------------------------------------------------
     5. DOM REFERENCES
     ------------------------------------------------------------------------ */
  const el = {
    gasGrid: document.getElementById('gasGrid'),
    gasInfoBanner: document.getElementById('gasInfoBanner'),
    gasInfoText: document.getElementById('gasInfoText'),

    cylinderCount: document.getElementById('cylinderCount'),
    qtyDec: document.getElementById('qtyDec'),
    qtyInc: document.getElementById('qtyInc'),
    cylinderLiters: document.getElementById('cylinderLiters'),
    literHint: document.getElementById('literHint'),
    literChips: document.getElementById('literChips'),

    pressureCardTitle: document.getElementById('pressureCardTitle'),
    co2ModeToggle: document.getElementById('co2ModeToggle'),
    compressedPressureGroup: document.getElementById('compressedPressureGroup'),
    nominalMaxLabel: document.getElementById('nominalMaxLabel'),
    currentBar: document.getElementById('currentBar'),
    currentBarSlider: document.getElementById('currentBarSlider'),
    pressureChips: document.getElementById('pressureChips'),
    reserveBar: document.getElementById('reserveBar'),
    reserveChips: document.getElementById('reserveChips'),

    co2WeightGroup: document.getElementById('co2WeightGroup'),
    co2MaxWeightLabel: document.getElementById('co2MaxWeightLabel'),
    co2WeightKg: document.getElementById('co2WeightKg'),
    co2FillSlider: document.getElementById('co2FillSlider'),
    co2FillChips: document.getElementById('co2FillChips'),

    scubaDepthGroup: document.getElementById('scubaDepthGroup'),
    divingDepth: document.getElementById('divingDepth'),
    divingDepthSlider: document.getElementById('divingDepthSlider'),
    ambientBarLabel: document.getElementById('ambientBarLabel'),

    rateUnitToggle: document.getElementById('rateUnitToggle'),
    flowRateLabel: document.getElementById('flowRateLabel'),
    flowRateHint: document.getElementById('flowRateHint'),
    flowRate: document.getElementById('flowRate'),
    flowRateUnitSuffix: document.getElementById('flowRateUnitSuffix'),
    flowRateSlider: document.getElementById('flowRateSlider'),
    flowPresets: document.getElementById('flowPresets'),

    advancedBar: document.getElementById('advancedBar'),
    useRealGasZ: document.getElementById('useRealGasZ'),
    zFactorBadge: document.getElementById('zFactorBadge'),

    // Result panel
    heroGasDot: document.getElementById('heroGasDot'),
    heroGasTitle: document.getElementById('heroGasTitle'),
    heroQtyBadge: document.getElementById('heroQtyBadge'),
    statusPill: document.getElementById('statusPill'),
    heroEyebrow: document.getElementById('heroEyebrow'),
    heroDuration: document.getElementById('heroDuration'),
    heroSubline: document.getElementById('heroSubline'),
    finishBanner: document.getElementById('finishBanner'),
    finishTimeText: document.getElementById('finishTimeText'),
    warningBox: document.getElementById('warningBox'),
    warningText: document.getElementById('warningText'),

    // Mobile sticky bar
    mobileGasLabel: document.getElementById('mobileGasLabel'),
    mobileMetaLabel: document.getElementById('mobileMetaLabel'),
    mobileDurationLabel: document.getElementById('mobileDurationLabel'),

    // Cylinder SVG
    tankFillRect: document.getElementById('tankFillRect'),
    tankMeniscus: document.getElementById('tankMeniscus'),
    tankReserveLine: document.getElementById('tankReserveLine'),
    tankShoulder: document.getElementById('tankShoulder'),
    tankShoulderStripes: document.getElementById('tankShoulderStripes'),
    tankFormulaText: document.getElementById('tankFormulaText'),
    fillGradTop: document.getElementById('fillGradTop'),
    fillGradBot: document.getElementById('fillGradBot'),
    fillPctText: document.getElementById('fillPctText'),
    fillSubText: document.getElementById('fillSubText'),
    shoulderSwatch: document.getElementById('shoulderSwatch'),
    shoulderColorName: document.getElementById('shoulderColorName'),

    // Manometer SVG
    gaugeTitle: document.getElementById('gaugeTitle'),
    gaugeDangerArc: document.getElementById('gaugeDangerArc'),
    gaugeValueArc: document.getElementById('gaugeValueArc'),
    gaugeQ1Tick: document.getElementById('gaugeQ1Tick'),
    gaugeMidTick: document.getElementById('gaugeMidTick'),
    gaugeQ3Tick: document.getElementById('gaugeQ3Tick'),
    gaugeMaxTick: document.getElementById('gaugeMaxTick'),
    gaugeNeedleGroup: document.getElementById('gaugeNeedleGroup'),
    gaugeReadoutNum: document.getElementById('gaugeReadoutNum'),
    gaugeReadoutUnit: document.getElementById('gaugeReadoutUnit'),

    // KPIs & Timeline
    kpiUsableGas: document.getElementById('kpiUsableGas'),
    kpiUsableM3: document.getElementById('kpiUsableM3'),
    kpiTotalGas: document.getElementById('kpiTotalGas'),
    kpiTotalM3: document.getElementById('kpiTotalM3'),
    kpiFlowLpm: document.getElementById('kpiFlowLpm'),
    kpiBarDrop: document.getElementById('kpiBarDrop'),
    timelineBlock: document.getElementById('timelineBlock'),
    timelineRateBadge: document.getElementById('timelineRateBadge'),
    milestoneTrack: document.getElementById('milestoneTrack'),

    whatIfList: document.getElementById('whatIfList'),
    formulaMethodTag: document.getElementById('formulaMethodTag'),
    formulaBox: document.getElementById('formulaBox'),

    // Saved comparisons
    savedSection: document.getElementById('savedSection'),
    savedCountText: document.getElementById('savedCountText'),
    savedTableBody: document.getElementById('savedTableBody'),
    btnSaveScenario: document.getElementById('btnSaveScenario'),
    btnClearSaved: document.getElementById('btnClearSaved'),

    // Header actions
    btnShare: document.getElementById('btnShare'),
    btnReset: document.getElementById('btnReset'),
    btnTheme: document.getElementById('btnTheme'),
    btnPrint: document.getElementById('btnPrint'),
    toast: document.getElementById('toast')
  };

  /* ------------------------------------------------------------------------
     6. RENDERING FUNCTIONS
     ------------------------------------------------------------------------ */

  function renderGasGrid() {
    el.gasGrid.innerHTML = GASES.map((g) => {
      const swatchClass = g.striped ? 'gas-swatch swatch-striped' : 'gas-swatch';
      const swatchStyle = g.striped
        ? ''
        : `background-color:${g.shoulderColor};color:${g.shoulderText};`;
      const isActive = g.id === state.gasId;
      return `
        <button type="button"
          class="gas-card${isActive ? ' active' : ''}"
          data-gas="${g.id}"
          role="radio"
          aria-checked="${isActive ? 'true' : 'false'}">
          <span class="${swatchClass}" style="${swatchStyle}">${g.formula}</span>
          <span class="gas-card-body">
            <span class="gas-card-name">${g.name}</span>
            <span class="gas-card-desc">${g.desc}</span>
          </span>
        </button>
      `;
    }).join('');
  }

  function renderLiterChips(gas) {
    el.literChips.innerHTML = gas.standardLiters
      .map((L) => {
        const active = Math.abs(Number(state.liters) - L) < 0.01;
        return `<button type="button" class="chip${active ? ' active' : ''}" data-liter="${L}">${formatNum(L, 1)} L</button>`;
      })
      .join('');
  }

  function renderFlowPresets(gas) {
    if (state.rateUnit !== 'lpm') {
      const presets =
        state.rateUnit === 'bar_h'
          ? [
              { label: '5 bar/sa', val: 5 },
              { label: '15 bar/sa', val: 15 },
              { label: '30 bar/sa', val: 30 },
              { label: '60 bar/sa', val: 60 }
            ]
          : [
              { label: '0,5 bar/dk', val: 0.5 },
              { label: '1 bar/dk', val: 1 },
              { label: '2 bar/dk', val: 2 },
              { label: '5 bar/dk', val: 5 }
            ];
      el.flowPresets.innerHTML = presets
        .map((p) => {
          const active = Math.abs(Number(state.flowRate) - p.val) < 0.01;
          return `<button type="button" class="chip${active ? ' active' : ''}" data-flow="${p.val}">${p.label}</button>`;
        })
        .join('');
      return;
    }

    el.flowPresets.innerHTML = gas.flowPresets
      .map((p) => {
        const active = Math.abs(Number(state.flowRate) - p.val) < 0.01;
        return `<button type="button" class="chip${active ? ' active' : ''}" data-flow="${p.val}">${p.label}</button>`;
      })
      .join('');
  }

  function applyGasTheme(gas) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    // Keep high contrast in dark mode for dark accents like black/slate
    const darkAdjusted =
      gas.id === 'n2' || gas.id === 'co2'
        ? '#94A3B8'
        : gas.id === 'he'
        ? '#F59E0B'
        : gas.accent;
    const accent = isDark ? darkAdjusted : gas.accent;
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-soft', `color-mix(in srgb, ${accent} 12%, transparent)`);
    document.documentElement.style.setProperty('--accent-border', `color-mix(in srgb, ${accent} 32%, transparent)`);
  }

  function syncInputsToState() {
    const gas = GAS_MAP[state.gasId] || GASES[0];
    applyGasTheme(gas);

    // Gas active state
    el.gasGrid.querySelectorAll('.gas-card').forEach((card) => {
      const isMatch = card.dataset.gas === state.gasId;
      card.classList.toggle('active', isMatch);
      card.setAttribute('aria-checked', String(isMatch));
    });

    // Gas info note banner
    if (gas.infoNote) {
      el.gasInfoText.textContent = gas.infoNote;
      el.gasInfoBanner.hidden = false;
    } else {
      el.gasInfoBanner.hidden = true;
    }

    // Liters & Count
    if (document.activeElement !== el.cylinderLiters) {
      el.cylinderLiters.value = state.liters;
    }
    if (document.activeElement !== el.cylinderCount) {
      el.cylinderCount.value = state.count;
    }
    el.literHint.textContent =
      state.count > 1
        ? `Toplam su hacmi: ${formatNum(state.liters * state.count, 1)} L (${state.count} tüp)`
        : 'Standart su hacmi (L)';
    renderLiterChips(gas);

    // Pressure / CO2 weight mode visibility
    const isCo2 = Boolean(gas.isLiquefied);
    el.co2ModeToggle.hidden = !isCo2;
    el.co2ModeToggle.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.co2Mode === state.co2Mode);
    });

    const showWeightMode = isCo2 && state.co2Mode === 'weight';
    el.compressedPressureGroup.hidden = showWeightMode;
    el.co2WeightGroup.hidden = !showWeightMode;
    el.pressureCardTitle.textContent = showWeightMode ? 'Dolum Miktarı (kg)' : 'Basınç Bilgileri (bar)';

    if (showWeightMode) {
      const maxKg = Math.max(0.1, state.liters * gas.fillRatioKgPerL);
      el.co2MaxWeightLabel.textContent = `Tam dolum (~0,75 kg/L): ${formatNum(maxKg, 2)} kg`;
      if (document.activeElement !== el.co2WeightKg) {
        el.co2WeightKg.value = Number(state.co2WeightKg.toFixed(2));
      }
      const pct = Math.max(0, Math.min(100, Math.round((state.co2WeightKg / maxKg) * 100)));
      el.co2FillSlider.value = pct;
      el.co2FillChips.querySelectorAll('.chip').forEach((c) => {
        c.classList.toggle('active', Math.abs(pct - Number(c.dataset.co2Pct)) <= 2);
      });
    } else {
      const maxSlider = isCo2 ? 70 : 300;
      el.currentBarSlider.max = maxSlider;
      el.nominalMaxLabel.textContent = isCo2
        ? 'Gaz fazı (<50 bar)'
        : `Nominal dolu basınç: ${gas.nominalBar} bar`;

      if (document.activeElement !== el.currentBar) {
        el.currentBar.value = state.currentBar;
      }
      el.currentBarSlider.value = Math.min(maxSlider, Math.max(0, state.currentBar));

      if (document.activeElement !== el.reserveBar) {
        el.reserveBar.value = state.reserveBar;
      }

      el.pressureChips.querySelectorAll('.chip').forEach((c) => {
        const b = Number(c.dataset.bar);
        c.hidden = isCo2 && b > 50;
        c.classList.toggle('active', Math.abs(state.currentBar - b) < 0.01);
      });

      el.reserveChips.querySelectorAll('.chip').forEach((c) => {
        const r = Number(c.dataset.reserve);
        c.classList.toggle('active', Math.abs(state.reserveBar - r) < 0.01);
      });
    }

    // SCUBA depth group
    el.scubaDepthGroup.hidden = !gas.hasDepth;
    if (gas.hasDepth) {
      if (document.activeElement !== el.divingDepth) {
        el.divingDepth.value = state.divingDepth;
      }
      el.divingDepthSlider.value = Math.min(40, Math.max(0, state.divingDepth));
      const ata = 1 + Math.max(0, state.divingDepth) / 10;
      el.ambientBarLabel.textContent = `Ortam basıncı: ${formatNum(ata, 1)} bar (ATA)`;
    }

    // Consumption unit buttons (lock bar/sa & bar/dk when CO2 is in weight mode)
    if (showWeightMode && state.rateUnit !== 'lpm') {
      state.rateUnit = 'lpm';
    }
    el.rateUnitToggle.querySelectorAll('.seg-btn').forEach((btn) => {
      const unit = btn.dataset.unit;
      const disabled = showWeightMode && unit !== 'lpm';
      btn.disabled = disabled;
      btn.style.opacity = disabled ? '0.4' : '1';
      btn.style.cursor = disabled ? 'not-allowed' : 'pointer';
      const active = unit === state.rateUnit;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Flow rate labels & slider bounds
    if (state.rateUnit === 'lpm') {
      el.flowRateLabel.textContent = gas.hasDepth
        ? 'Yüzey Hava Tüketimi — SAC (L/dk)'
        : 'Akış Debisi (Litre / Dakika)';
      el.flowRateHint.textContent = gas.hasDepth
        ? 'Yüzeydeki ortalama solunum hızı'
        : 'Debimetreden okunan çıkış akışı';
      el.flowRateUnitSuffix.textContent = 'L/dk';
      el.flowRateSlider.min = 0.5;
      el.flowRateSlider.max = gas.flowSliderMax;
      el.flowRateSlider.step = gas.flowSliderMax > 40 ? 1 : 0.5;
    } else if (state.rateUnit === 'bar_h') {
      el.flowRateLabel.textContent = 'Saatlik Basınç Tüketimi (bar / saat)';
      el.flowRateHint.textContent = '1 saatte düşen manometre basıncı';
      el.flowRateUnitSuffix.textContent = 'bar/sa';
      el.flowRateSlider.min = 1;
      el.flowRateSlider.max = 120;
      el.flowRateSlider.step = 1;
    } else {
      el.flowRateLabel.textContent = 'Dakikalık Basınç Tüketimi (bar / dk)';
      el.flowRateHint.textContent = '1 dakikada düşen manometre basıncı';
      el.flowRateUnitSuffix.textContent = 'bar/dk';
      el.flowRateSlider.min = 0.1;
      el.flowRateSlider.max = 15;
      el.flowRateSlider.step = 0.1;
    }

    if (document.activeElement !== el.flowRate) {
      el.flowRate.value = state.flowRate;
    }
    el.flowRateSlider.value = Math.min(
      Number(el.flowRateSlider.max),
      Math.max(Number(el.flowRateSlider.min), state.flowRate)
    );
    renderFlowPresets(gas);

    // Advanced Z factor toggle
    el.advancedBar.hidden = isCo2;
    el.useRealGasZ.checked = state.useRealGasZ;
  }

  function renderResults() {
    const res = calculateTelemetry(state);
    const { gas } = res;

    // 1. Header pill & status badge
    el.heroGasTitle.textContent = `${gas.name} (${gas.formula})`;
    if (gas.striped) {
      el.heroGasDot.style.background =
        'repeating-linear-gradient(-45deg, #f8fafc 0px, #f8fafc 4px, #1e293b 4px, #1e293b 8px)';
    } else {
      el.heroGasDot.style.background = gas.shoulderColor;
    }
    el.heroQtyBadge.hidden = res.count <= 1;
    el.heroQtyBadge.textContent = `×${res.count}`;

    // Status pill classification
    let statusText = 'Yeterli Seviye';
    let statusClass = 'status-ok';
    if (res.usableMinutes <= 0) {
      statusText = res.mode === 'pressure' && res.currentBar > 0 ? 'Rezerv Altında' : 'Tüp Boş';
      statusClass = 'status-danger';
    } else if (res.fillPct <= 25 || res.usableMinutes < 20) {
      statusText = 'Kritik Seviye';
      statusClass = 'status-danger';
    } else if (res.fillPct <= 45 || res.usableMinutes < 60) {
      statusText = 'Düşük Seviye';
      statusClass = 'status-warn';
    }
    el.statusPill.textContent = statusText;
    el.statusPill.className = `status-pill ${statusClass}`;

    // 2. Hero duration readout
    const durStr = formatDuration(res.usableMinutes);
    el.heroDuration.textContent = durStr;
    el.heroDuration.classList.toggle('is-empty', res.usableMinutes <= 0);

    if (res.mode === 'co2_weight') {
      el.heroEyebrow.textContent = 'Tahmini Kalan Kullanım Süresi';
      el.heroSubline.innerHTML = `Toplam <strong>${formatNum(res.usableMinutes, 0)} dk</strong> · Saatlik tüketim: <strong>${formatNum(res.kgPerHour, 2)} kg/sa</strong>`;
    } else if (res.reserveBar > 0) {
      el.heroEyebrow.textContent = `Kalan Kullanım Süresi (${formatNum(res.reserveBar, 0)} bar Rezerve Kadar)`;
      el.heroSubline.innerHTML = `Toplam <strong>${formatNum(res.usableMinutes, 0)} dk</strong> · 0 bar'a tam bitiş: <strong>${formatDuration(res.totalMinutes)}</strong>`;
    } else {
      el.heroEyebrow.textContent = 'Kalan Kullanım Süresi (0 bar’a Tam Bitiş)';
      const workDays = res.usableMinutes >= 480 ? ` · ~${formatNum(res.usableMinutes / 480, 1)} iş günü (8 sa)` : '';
      el.heroSubline.innerHTML = `Toplam <strong>${formatNum(res.usableMinutes, 0)} dk</strong>${workDays}`;
    }

    // Mobile sticky summary bar
    el.mobileGasLabel.textContent = gas.shortName + (res.count > 1 ? ` ×${res.count}` : '');
    el.mobileMetaLabel.textContent =
      res.mode === 'co2_weight'
        ? `${formatNum(res.liters, 1)} L · ${formatNum(state.co2WeightKg, 1)} kg`
        : `${formatNum(res.liters, 1)} L · ${formatNum(res.currentBar, 0)} bar`;
    el.mobileDurationLabel.textContent = durStr;

    // 3. Finish time & warnings
    if (res.usableMinutes > 0) {
      el.finishBanner.hidden = false;
      el.finishTimeText.textContent = formatFinishTime(res.usableMinutes);
    } else {
      el.finishBanner.hidden = true;
    }

    if (res.warning) {
      el.warningBox.hidden = false;
      el.warningText.textContent = res.warning;
    } else {
      el.warningBox.hidden = true;
    }

    // 4. Real-gas Z badge
    el.zFactorBadge.textContent = state.useRealGasZ
      ? `Aktif (Z = ${formatNum(res.zCurrent, 3)})`
      : 'Standart (Z = 1,00)';

    // 5. SVG Cylinder Graphic
    // Body fill region runs from y=210 (0%) up to y=78 (100%) -> span = 132px
    const fillSpan = 132;
    const fillH = (Math.max(0, Math.min(100, res.fillPct)) / 100) * fillSpan;
    const fillY = 210 - fillH;
    el.tankFillRect.setAttribute('y', fillY.toFixed(1));
    el.tankFillRect.setAttribute('height', fillH.toFixed(1));
    el.tankMeniscus.setAttribute('y', fillY.toFixed(1));
    el.tankMeniscus.setAttribute('opacity', fillH > 4 ? '0.55' : '0');

    // Reserve line on tank
    if (res.mode === 'pressure' && res.reserveBar > 0 && res.maxRefBar > 0) {
      const resFrac = Math.min(1, res.reserveBar / res.maxRefBar);
      const resY = 210 - resFrac * fillSpan;
      el.tankReserveLine.setAttribute('y1', resY.toFixed(1));
      el.tankReserveLine.setAttribute('y2', resY.toFixed(1));
      el.tankReserveLine.setAttribute('opacity', '0.9');
    } else {
      el.tankReserveLine.setAttribute('opacity', '0');
    }

    // TS EN 1089-3 Shoulder styling
    el.tankShoulder.setAttribute('fill', gas.shoulderColor);
    el.tankShoulderStripes.setAttribute('opacity', gas.striped ? '1' : '0');
    el.tankFormulaText.textContent = gas.formula;
    el.fillGradTop.setAttribute('stop-color', gas.fillGrad[0]);
    el.fillGradBot.setAttribute('stop-color', gas.fillGrad[1]);

    el.fillPctText.textContent = `%${Math.round(res.fillPct)}`;
    el.fillSubText.textContent =
      res.mode === 'co2_weight'
        ? `${formatNum(state.co2WeightKg, 1)} / ${formatNum(res.maxWeightSingle, 1)} kg`
        : `${formatNum(res.currentBar, 0)} / ${formatNum(res.maxRefBar, 0)} bar`;

    el.shoulderColorName.textContent = `Omuz: ${gas.shoulderLabel}`;
    if (gas.striped) {
      el.shoulderSwatch.style.background =
        'repeating-linear-gradient(-45deg, #f8fafc 0px, #f8fafc 3px, #1e293b 3px, #1e293b 6px)';
    } else {
      el.shoulderSwatch.style.background = gas.shoulderColor;
    }

    // 6. SVG Analog Manometer Gauge
    const gaugeMax = res.mode === 'co2_weight' ? 100 : gas.isLiquefied ? 80 : 300;
    const gaugeVal = res.mode === 'co2_weight' ? res.fillPct : res.currentBar;
    const gaugeFrac = Math.max(0, Math.min(1, gaugeVal / gaugeMax));
    const dangerFrac =
      res.mode === 'co2_weight'
        ? 0.2
        : Math.max(0.05, Math.min(0.6, (res.reserveBar > 0 ? res.reserveBar : 30) / gaugeMax));

    el.gaugeTitle.textContent =
      res.mode === 'co2_weight'
        ? 'Doluluk Göstergesi (%0 – %100)'
        : `Manometre (0 – ${gaugeMax} bar)`;
    el.gaugeQ1Tick.textContent = res.mode === 'co2_weight' ? '%25' : String(gaugeMax * 0.25);
    el.gaugeMidTick.textContent = res.mode === 'co2_weight' ? '%50' : String(gaugeMax * 0.5);
    el.gaugeQ3Tick.textContent = res.mode === 'co2_weight' ? '%75' : String(gaugeMax * 0.75);
    el.gaugeMaxTick.textContent = res.mode === 'co2_weight' ? '%100' : String(gaugeMax);

    el.gaugeDangerArc.setAttribute('d', describeGaugeArc(100, 112, 76, 0, dangerFrac));
    el.gaugeValueArc.setAttribute('d', describeGaugeArc(100, 112, 76, 0, gaugeFrac));
    el.gaugeValueArc.setAttribute(
      'stroke',
      res.usableMinutes <= 0 || res.fillPct <= 20 ? '#EF4444' : gas.fillGrad[1]
    );

    const needleAngle = -90 + gaugeFrac * 180;
    el.gaugeNeedleGroup.setAttribute('transform', `rotate(${needleAngle.toFixed(1)} 100 112)`);

    el.gaugeReadoutNum.textContent =
      res.mode === 'co2_weight' ? `%${Math.round(res.fillPct)}` : formatNum(res.currentBar, 0);
    el.gaugeReadoutUnit.textContent = res.mode === 'co2_weight' ? 'dolu' : 'bar';

    // 7. KPI Cards
    el.kpiUsableGas.textContent = `${formatNum(res.usableGasL, 0)} L`;
    el.kpiUsableM3.textContent = `${formatNum(res.usableGasL / 1000, 2)} m³`;
    el.kpiTotalGas.textContent = `${formatNum(res.totalGasL, 0)} L`;
    el.kpiTotalM3.textContent = `${formatNum(res.totalGasL / 1000, 2)} m³`;
    el.kpiFlowLpm.textContent = `${formatNum(res.effectiveLpm, 1)} L/dk`;

    if (res.mode === 'co2_weight') {
      el.kpiBarDrop.textContent = `${formatNum(res.kgPerHour, 2)} kg/sa`;
    } else {
      el.kpiBarDrop.textContent = `${formatNum(res.barDropPerMin, 2)} bar/dk`;
    }

    // 8. Depletion Milestones Timeline
    renderMilestones(res);

    // 9. What-If Quick Comparison
    renderWhatIf(res);

    // 10. Formula Box
    el.formulaMethodTag.textContent = res.formulaMethod;
    el.formulaBox.textContent = res.formulaText;
  }

  function renderMilestones(res) {
    if (res.usableMinutes <= 0) {
      el.timelineBlock.hidden = true;
      return;
    }
    el.timelineBlock.hidden = false;

    let items = [];
    if (res.mode === 'co2_weight') {
      el.timelineRateBadge.textContent = `Saatte ~${formatNum(res.kgPerHour, 2)} kg tüketim`;
      const w = res.totalWeightKg;
      items = [
        { tag: 'Şimdi', val: `${formatNum(w, 2)} kg`, time: '0 dk', cls: '' },
        { tag: '%50 Kalan', val: `${formatNum(w * 0.5, 2)} kg`, time: formatDuration(res.usableMinutes * 0.5, true), cls: '' },
        { tag: '%20 Uyarı', val: `${formatNum(w * 0.2, 2)} kg`, time: formatDuration(res.usableMinutes * 0.8, true), cls: 'is-reserve' },
        { tag: 'Boş', val: '0 kg', time: formatDuration(res.usableMinutes, true), cls: 'is-zero' }
      ];
    } else {
      const barPerHour = (res.barDropPerMin || 0) * 60;
      el.timelineRateBadge.textContent = `Saatte ~${formatNum(barPerHour, 1)} bar düşüş`;

      if (res.reserveBar > 0) {
        const midBar = res.reserveBar + (res.currentBar - res.reserveBar) * 0.5;
        items = [
          { tag: 'Başlangıç', val: `${formatNum(res.currentBar, 0)} bar`, time: '0 dk', cls: '' },
          { tag: 'Yarı Yol', val: `${formatNum(midBar, 0)} bar`, time: formatDuration(res.usableMinutes * 0.5, true), cls: '' },
          { tag: 'Rezerv', val: `${formatNum(res.reserveBar, 0)} bar`, time: formatDuration(res.usableMinutes, true), cls: 'is-reserve' },
          { tag: 'Tam Boş', val: '0 bar', time: formatDuration(res.totalMinutes, true), cls: 'is-zero' }
        ];
      } else {
        items = [
          { tag: 'Başlangıç', val: `${formatNum(res.currentBar, 0)} bar`, time: '0 dk', cls: '' },
          { tag: '%50 Basınç', val: `${formatNum(res.currentBar * 0.5, 0)} bar`, time: formatDuration(res.totalMinutes * 0.5, true), cls: '' },
          { tag: '%25 Basınç', val: `${formatNum(res.currentBar * 0.25, 0)} bar`, time: formatDuration(res.totalMinutes * 0.75, true), cls: 'is-reserve' },
          { tag: 'Tam Boş', val: '0 bar', time: formatDuration(res.totalMinutes, true), cls: 'is-zero' }
        ];
      }
    }

    el.milestoneTrack.innerHTML = items
      .map(
        (m) => `
        <div class="milestone-item ${m.cls}">
          <span class="ms-tag">${m.tag}</span>
          <strong class="ms-bar">${m.val}</strong>
          <span class="ms-time">${m.time}</span>
        </div>
      `
      )
      .join('');
  }

  function renderWhatIf(res) {
    const cur = Math.max(0.1, Number(state.flowRate) || 1);
    const multipliers = [0.5, 0.75, 1, 1.5, 2];
    const unitLabel =
      state.rateUnit === 'lpm' ? 'L/dk' : state.rateUnit === 'bar_h' ? 'bar/sa' : 'bar/dk';

    // Deduplicate & round cleanly
    const rates = [];
    multipliers.forEach((m) => {
      let r = cur * m;
      r = r >= 10 ? Math.round(r) : Math.round(r * 10) / 10;
      if (r <= 0) r = 0.1;
      if (!rates.some((x) => Math.abs(x - r) < 0.01)) {
        rates.push(r);
      }
    });
    if (!rates.some((x) => Math.abs(x - cur) < 0.01)) {
      rates.push(cur);
    }
    rates.sort((a, b) => a - b);

    const rows = rates.map((r) => {
      const sim = calculateTelemetry({ ...state, flowRate: r });
      return { rate: r, minutes: sim.usableMinutes, isCurrent: Math.abs(r - cur) < 0.01 };
    });

    const maxMin = Math.max(1, ...rows.map((x) => x.minutes));

    el.whatIfList.innerHTML = rows
      .map((row) => {
        const widthPct = row.minutes > 0 ? Math.max(4, (row.minutes / maxMin) * 100) : 0;
        return `
          <button type="button" class="whatif-row${row.isCurrent ? ' active' : ''}" data-whatif-rate="${row.rate}">
            <span class="whatif-rate">${formatNum(row.rate, 1)} ${unitLabel}</span>
            <span class="whatif-bar-track">
              <span class="whatif-bar-fill" style="width:${widthPct.toFixed(1)}%"></span>
            </span>
            <span class="whatif-dur">${formatDuration(row.minutes, true)}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderSavedTable() {
    el.savedSection.hidden = savedScenarios.length === 0;
    el.savedCountText.textContent = `${savedScenarios.length} kayıt`;

    el.savedTableBody.innerHTML = savedScenarios
      .map(
        (item, idx) => `
        <tr>
          <td><strong>${item.gasName}</strong>${item.count > 1 ? ` <span class="mono">×${item.count}</span>` : ''}</td>
          <td class="mono">${item.volumeLabel}</td>
          <td class="mono">${item.fillLabel}</td>
          <td class="mono">${item.rateLabel}</td>
          <td class="mono">${item.usableGasLabel}</td>
          <td class="mono"><strong>${item.durationLabel}</strong></td>
          <td>
            <button type="button" class="btn-row-del" data-del-idx="${idx}" title="Kaydı sil" aria-label="Kaydı sil">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function updateAll() {
    syncInputsToState();
    renderResults();
  }

  /* ------------------------------------------------------------------------
     7. ACTIONS, URL SYNC, THEME & STORAGE
     ------------------------------------------------------------------------ */

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
  }

  function selectGas(gasId) {
    const gas = GAS_MAP[gasId];
    if (!gas) return;
    state.gasId = gas.id;
    state.liters = gas.defaultLiters;
    state.currentBar = gas.defaultBar;
    state.reserveBar = gas.defaultReserve;
    state.flowRate = gas.defaultFlow;
    state.rateUnit = 'lpm';
    if (gas.isLiquefied) {
      state.co2Mode = 'weight';
      state.co2WeightKg = Number((gas.defaultLiters * gas.fillRatioKgPerL).toFixed(2));
    }
    if (gas.hasDepth) {
      state.divingDepth = gas.defaultDepth;
    }
    updateAll();
  }

  function saveCurrentScenario() {
    const res = calculateTelemetry(state);
    const unitLabel =
      state.rateUnit === 'lpm' ? 'L/dk' : state.rateUnit === 'bar_h' ? 'bar/sa' : 'bar/dk';
    const depthSuffix = res.gas.hasDepth ? ` (${formatNum(state.divingDepth, 0)}m)` : '';

    savedScenarios.unshift({
      gasName: res.gas.shortName,
      count: res.count,
      volumeLabel: `${formatNum(res.liters, 1)} L`,
      fillLabel:
        res.mode === 'co2_weight'
          ? `${formatNum(state.co2WeightKg, 1)} kg`
          : `${formatNum(res.currentBar, 0)} bar (rez: ${formatNum(res.reserveBar, 0)})`,
      rateLabel: `${formatNum(state.flowRate, 1)} ${unitLabel}${depthSuffix}`,
      usableGasLabel: `${formatNum(res.usableGasL, 0)} L`,
      durationLabel: formatDuration(res.usableMinutes)
    });

    if (savedScenarios.length > 12) savedScenarios.pop();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch (_) {}

    renderSavedTable();
    showToast('Karşılaştırma listesine eklendi');
  }

  function buildShareUrl() {
    const url = new URL(window.location.href);
    const p = url.searchParams;
    p.set('gaz', state.gasId);
    p.set('hacim', String(state.liters));
    p.set('adet', String(state.count));
    p.set('bar', String(state.currentBar));
    p.set('rezerv', String(state.reserveBar));
    p.set('debi', String(state.flowRate));
    p.set('birim', state.rateUnit);
    if (GAS_MAP[state.gasId]?.hasDepth) {
      p.set('derinlik', String(state.divingDepth));
    } else {
      p.delete('derinlik');
    }
    if (GAS_MAP[state.gasId]?.isLiquefied) {
      p.set('co2mod', state.co2Mode);
      p.set('co2kg', String(state.co2WeightKg));
    } else {
      p.delete('co2mod');
      p.delete('co2kg');
    }
    p.set('z', state.useRealGasZ ? '1' : '0');
    return url.toString();
  }

  function loadStateFromUrl() {
    const p = new URLSearchParams(window.location.search);
    if (!p.has('gaz')) return;
    const gId = p.get('gaz');
    if (GAS_MAP[gId]) {
      selectGas(gId);
    }
    const num = (k, fallback) => {
      const v = parseFloat(p.get(k));
      return Number.isFinite(v) ? v : fallback;
    };
    state.liters = Math.max(0.5, num('hacim', state.liters));
    state.count = Math.max(1, Math.round(num('adet', state.count)));
    state.currentBar = Math.max(0, num('bar', state.currentBar));
    state.reserveBar = Math.max(0, num('rezerv', state.reserveBar));
    state.flowRate = Math.max(0.1, num('debi', state.flowRate));
    const unit = p.get('birim');
    if (['lpm', 'bar_h', 'bar_m'].includes(unit)) state.rateUnit = unit;
    if (p.has('derinlik')) state.divingDepth = Math.max(0, num('derinlik', 10));
    if (p.has('co2mod') && ['weight', 'pressure'].includes(p.get('co2mod'))) {
      state.co2Mode = p.get('co2mod');
    }
    if (p.has('co2kg')) state.co2WeightKg = Math.max(0, num('co2kg', state.co2WeightKg));
    if (p.has('z')) state.useRealGasZ = p.get('z') === '1';
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {}
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {}
    applyGasTheme(GAS_MAP[state.gasId] || GASES[0]);
  }

  /* ------------------------------------------------------------------------
     8. EVENT BINDINGS
     ------------------------------------------------------------------------ */

  function bindEvents() {
    // Gas selection
    el.gasGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.gas-card');
      if (!card) return;
      selectGas(card.dataset.gas);
    });

    // Liters input & chips
    el.cylinderLiters.addEventListener('input', () => {
      const val = parseFloat(el.cylinderLiters.value);
      state.liters = Number.isFinite(val) ? Math.max(0, val) : 0;
      const gas = GAS_MAP[state.gasId];
      if (gas && gas.isLiquefied && state.co2Mode === 'weight') {
        state.co2WeightKg = Number((state.liters * gas.fillRatioKgPerL).toFixed(2));
      }
      updateAll();
    });

    el.literChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.liters = parseFloat(btn.dataset.liter);
      const gas = GAS_MAP[state.gasId];
      if (gas && gas.isLiquefied && state.co2Mode === 'weight') {
        state.co2WeightKg = Number((state.liters * gas.fillRatioKgPerL).toFixed(2));
      }
      updateAll();
    });

    // Quantity stepper
    el.qtyDec.addEventListener('click', () => {
      state.count = Math.max(1, state.count - 1);
      updateAll();
    });
    el.qtyInc.addEventListener('click', () => {
      state.count = Math.min(100, state.count + 1);
      updateAll();
    });
    el.cylinderCount.addEventListener('input', () => {
      const val = parseInt(el.cylinderCount.value, 10);
      state.count = Number.isFinite(val) ? Math.min(100, Math.max(1, val)) : 1;
      updateAll();
    });

    // Pressure inputs
    el.currentBar.addEventListener('input', () => {
      const val = parseFloat(el.currentBar.value);
      state.currentBar = Number.isFinite(val) ? Math.max(0, val) : 0;
      updateAll();
    });
    el.currentBarSlider.addEventListener('input', () => {
      state.currentBar = parseFloat(el.currentBarSlider.value);
      updateAll();
    });
    el.pressureChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.currentBar = parseFloat(btn.dataset.bar);
      updateAll();
    });

    // Reserve bar
    el.reserveBar.addEventListener('input', () => {
      const val = parseFloat(el.reserveBar.value);
      state.reserveBar = Number.isFinite(val) ? Math.max(0, val) : 0;
      updateAll();
    });
    el.reserveChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.reserveBar = parseFloat(btn.dataset.reserve);
      updateAll();
    });

    // CO2 mode toggle & weight inputs
    el.co2ModeToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.co2Mode = btn.dataset.co2Mode;
      updateAll();
    });
    el.co2WeightKg.addEventListener('input', () => {
      const val = parseFloat(el.co2WeightKg.value);
      state.co2WeightKg = Number.isFinite(val) ? Math.max(0, val) : 0;
      updateAll();
    });
    el.co2FillSlider.addEventListener('input', () => {
      const gas = GAS_MAP[state.gasId];
      const pct = parseFloat(el.co2FillSlider.value) / 100;
      state.co2WeightKg = Number((state.liters * gas.fillRatioKgPerL * pct).toFixed(2));
      updateAll();
    });
    el.co2FillChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const gas = GAS_MAP[state.gasId];
      const pct = parseFloat(btn.dataset.co2Pct) / 100;
      state.co2WeightKg = Number((state.liters * gas.fillRatioKgPerL * pct).toFixed(2));
      updateAll();
    });

    // SCUBA depth
    el.divingDepth.addEventListener('input', () => {
      const val = parseFloat(el.divingDepth.value);
      state.divingDepth = Number.isFinite(val) ? Math.max(0, val) : 0;
      updateAll();
    });
    el.divingDepthSlider.addEventListener('input', () => {
      state.divingDepth = parseFloat(el.divingDepthSlider.value);
      updateAll();
    });

    // Consumption unit toggle
    el.rateUnitToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      const newUnit = btn.dataset.unit;
      if (newUnit === state.rateUnit) return;

      // Smart unit conversion so duration stays continuous when switching!
      const res = calculateTelemetry(state);
      state.rateUnit = newUnit;
      if (newUnit === 'lpm') {
        const gas = GAS_MAP[state.gasId];
        const ambient = gas.hasDepth ? 1 + state.divingDepth / 10 : 1;
        state.flowRate = Number(Math.max(0.5, res.effectiveLpm / ambient).toFixed(1));
      } else if (newUnit === 'bar_h') {
        state.flowRate = Number(Math.max(0.5, (res.barDropPerMin || 0.4) * 60).toFixed(1));
      } else {
        state.flowRate = Number(Math.max(0.1, res.barDropPerMin || 0.4).toFixed(2));
      }
      updateAll();
    });

    // Flow rate inputs & presets
    el.flowRate.addEventListener('input', () => {
      const val = parseFloat(el.flowRate.value);
      state.flowRate = Number.isFinite(val) ? Math.max(0, val) : 0;
      updateAll();
    });
    el.flowRateSlider.addEventListener('input', () => {
      state.flowRate = parseFloat(el.flowRateSlider.value);
      updateAll();
    });
    el.flowPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.flowRate = parseFloat(btn.dataset.flow);
      updateAll();
    });

    // What-If row click
    el.whatIfList.addEventListener('click', (e) => {
      const row = e.target.closest('.whatif-row');
      if (!row) return;
      state.flowRate = parseFloat(row.dataset.whatifRate);
      updateAll();
    });

    // Real-gas Z toggle
    el.useRealGasZ.addEventListener('change', () => {
      state.useRealGasZ = el.useRealGasZ.checked;
      updateAll();
    });

    // Save / delete scenarios
    el.btnSaveScenario.addEventListener('click', saveCurrentScenario);
    el.savedTableBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-row-del');
      if (!btn) return;
      const idx = parseInt(btn.dataset.delIdx, 10);
      savedScenarios.splice(idx, 1);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
      } catch (_) {}
      renderSavedTable();
    });
    el.btnClearSaved.addEventListener('click', () => {
      savedScenarios = [];
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      renderSavedTable();
      showToast('Karşılaştırma listesi temizlendi');
    });

    // Header actions
    el.btnReset.addEventListener('click', () => {
      state = { ...DEFAULT_STATE };
      updateAll();
      showToast('Varsayılan değerlere sıfırlandı');
    });

    el.btnTheme.addEventListener('click', toggleTheme);

    el.btnPrint.addEventListener('click', () => window.print());

    el.btnShare.addEventListener('click', async () => {
      const link = buildShareUrl();
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(link);
        } else {
          const ta = document.createElement('textarea');
          ta.value = link;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        showToast('Ayar bağlantısı panoya kopyalandı!');
      } catch (_) {
        showToast('Bağlantı kopyalanamadı');
      }
    });
  }

  /* ------------------------------------------------------------------------
     9. INITIALIZATION
     ------------------------------------------------------------------------ */
  function init() {
    initTheme();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) savedScenarios = JSON.parse(raw) || [];
    } catch (_) {
      savedScenarios = [];
    }

    renderGasGrid();
    loadStateFromUrl();
    bindEvents();
    updateAll();
    renderSavedTable();

    // Keep estimated finish clock fresh every 30 seconds
    setInterval(() => {
      const res = calculateTelemetry(state);
      if (res.usableMinutes > 0) {
        el.finishTimeText.textContent = formatFinishTime(res.usableMinutes);
      }
    }, 30000);
  }

  init();
})();
