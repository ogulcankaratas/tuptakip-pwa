/**
 * Gaz Tüpü Fizik ve Mühendislik Veri Modeli
 * Standart omuz renkleri: TS EN 1089-3
 * Sıkıştırılabilirlik faktörleri (Z): 20°C (293.15 K) NIST referans eğrileri
 */

(function (global) {
  'use strict';

  const GAS_TYPES = [
  {
    id: 'medical_o2',
    name: 'Medikal Oksijen',
    shortName: 'Medikal O₂',
    formula: 'O₂',
    category: 'Medikal',
    model: 'compressed',
    shoulderColor: '#FFFFFF',
    shoulderBorder: '#CBD5E1',
    bodyColor: '#F8FAFC',
    accentColor: '#0284C7',
    accentSoft: 'rgba(2, 132, 199, 0.12)',
    colorCodeLabel: 'Beyaz Omuz & Gövde (TS EN 1089-3)',
    defaultLiters: 10,
    literPresets: [2, 5, 10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 150,
    defaultReserveBar: 15,
    defaultWorkingBar: 0,
    defaultFlow: 3,
    flowMin: 0.5,
    flowMax: 25,
    flowStep: 0.5,
    flowPresets: [
      { label: '2 L/dk', desc: 'Nazal Kanül (Hafif)', value: 2 },
      { label: '4 L/dk', desc: 'Nazal Kanül (Orta)', value: 4 },
      { label: '6 L/dk', desc: 'Basit Maske', value: 6 },
      { label: '10 L/dk', desc: 'Rezervuarlı Maske', value: 10 },
      { label: '15 L/dk', desc: 'Yüksek Akış / Acil', value: 15 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 0.999],
      [50, 0.968],
      [100, 0.946],
      [150, 0.931],
      [200, 0.927],
      [250, 0.934],
      [300, 0.950]
    ],
    safetyNote:
      'Medikal oksijen tüplerinde regülatör performansı ve hasta güvenliği için en az 15–20 bar rezerv bırakılması önerilir. Yağ ve gres temasından kesinlikle kaçının.'
  },
  {
    id: 'industrial_o2',
    name: 'Sanayi Oksijen',
    shortName: 'Sanayi O₂',
    formula: 'O₂',
    category: 'Kaynak & Kesim',
    model: 'compressed',
    shoulderColor: '#FFFFFF',
    shoulderBorder: '#CBD5E1',
    bodyColor: '#1D4ED8',
    accentColor: '#2563EB',
    accentSoft: 'rgba(37, 99, 235, 0.12)',
    colorCodeLabel: 'Beyaz Omuz (TS EN 1089-3)',
    defaultLiters: 40,
    literPresets: [10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 10,
    defaultWorkingBar: 4,
    defaultFlow: 25,
    flowMin: 2,
    flowMax: 150,
    flowStep: 1,
    flowPresets: [
      { label: '10 L/dk', desc: 'İnce Kaynak', value: 10 },
      { label: '25 L/dk', desc: 'Standart Kesim', value: 25 },
      { label: '50 L/dk', desc: 'Kalın Sac Kesim', value: 50 },
      { label: '90 L/dk', desc: 'Ağır Oksijen Kesim', value: 90 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 0.999],
      [50, 0.968],
      [100, 0.946],
      [150, 0.931],
      [200, 0.927],
      [250, 0.934],
      [300, 0.950]
    ],
    safetyNote:
      'Oksi-yakıt kesiminde çalışma basıncı düştüğünde kesim kalitesi bozulur. Tüp içinde nem girişini önlemek için en az 5–10 bar pozitif basınç bırakın.'
  },
  {
    id: 'argon',
    name: 'Argon (TIG / MIG)',
    shortName: 'Argon',
    formula: 'Ar',
    category: 'Kaynak',
    model: 'compressed',
    shoulderColor: '#15803D',
    shoulderBorder: '#166534',
    bodyColor: '#166534',
    accentColor: '#15803D',
    accentSoft: 'rgba(21, 128, 61, 0.12)',
    colorCodeLabel: 'Koyu Yeşil Omuz (TS EN 1089-3)',
    defaultLiters: 40,
    literPresets: [10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 10,
    defaultWorkingBar: 2,
    defaultFlow: 12,
    flowMin: 3,
    flowMax: 35,
    flowStep: 0.5,
    flowPresets: [
      { label: '8 L/dk', desc: 'İnce TIG Kaynak', value: 8 },
      { label: '12 L/dk', desc: 'Standart TIG', value: 12 },
      { label: '16 L/dk', desc: 'Alüminyum MIG', value: 16 },
      { label: '22 L/dk', desc: 'Yüksek Akım / Rüzgarlı', value: 22 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 0.999],
      [50, 0.967],
      [100, 0.942],
      [150, 0.927],
      [200, 0.925],
      [250, 0.935],
      [300, 0.955]
    ],
    safetyNote:
      'Argon koruyucu gaz olarak sadece kaynak arkı açıkken tüketilir. Kesikli çalışıyorsanız İleri Ayarlar altından "Çalışma Verimi (%)" değerini ayarlayabilirsiniz.'
  },
  {
    id: 'mix_gas',
    name: 'Karışım Gaz (Ar/CO₂)',
    shortName: 'Karışım Gaz',
    formula: 'Ar + CO₂',
    category: 'Gazaltı Kaynak',
    model: 'compressed',
    shoulderColor: '#65A30D',
    shoulderBorder: '#4D7C0F',
    bodyColor: '#3F6212',
    accentColor: '#4D7C0F',
    accentSoft: 'rgba(101, 163, 13, 0.14)',
    colorCodeLabel: 'Açık Yeşil Omuz (TS EN 1089-3)',
    defaultLiters: 50,
    literPresets: [10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 10,
    defaultWorkingBar: 2,
    defaultFlow: 15,
    flowMin: 5,
    flowMax: 35,
    flowStep: 0.5,
    flowPresets: [
      { label: '10 L/dk', desc: '0.8 mm Tel', value: 10 },
      { label: '14 L/dk', desc: '1.0 mm Tel (Standart)', value: 14 },
      { label: '18 L/dk', desc: '1.2 mm Tel', value: 18 },
      { label: '24 L/dk', desc: 'Ağır İmalat', value: 24 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 0.999],
      [50, 0.942],
      [100, 0.892],
      [150, 0.858],
      [200, 0.848],
      [250, 0.862],
      [300, 0.890]
    ],
    safetyNote:
      '%82 Argon + %18 CO₂ karışımı yüksek basınçta ideal gazdan daha fazla sıkışır; gerçek gaz (Z) hesabı açıldığında ~%15 daha fazla efektif gaz hacmi görülür.'
  },
  {
    id: 'nitrogen',
    name: 'Azot (Nitrojen)',
    shortName: 'Azot',
    formula: 'N₂',
    category: 'Endüstriyel & Test',
    model: 'compressed',
    shoulderColor: '#1E293B',
    shoulderBorder: '#0F172A',
    bodyColor: '#334155',
    accentColor: '#334155',
    accentSoft: 'rgba(51, 65, 85, 0.12)',
    colorCodeLabel: 'Siyah Omuz (TS EN 1089-3)',
    defaultLiters: 40,
    literPresets: [10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 10,
    defaultWorkingBar: 5,
    defaultFlow: 15,
    flowMin: 1,
    flowMax: 100,
    flowStep: 1,
    flowPresets: [
      { label: '5 L/dk', desc: 'Klima Kaynak Süpürme', value: 5 },
      { label: '15 L/dk', desc: 'Hat Temizleme / Test', value: 15 },
      { label: '30 L/dk', desc: 'Gıda Paketleme', value: 30 },
      { label: '60 L/dk', desc: 'Lazer / Yüksek Akış', value: 60 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 1.000],
      [50, 0.992],
      [100, 1.000],
      [150, 1.024],
      [200, 1.061],
      [250, 1.108],
      [300, 1.163]
    ],
    safetyNote:
      'Yüksek basınçlı azot testlerinde çalışma basıncınız yüksekse (örn. 25–40 bar) tüp bu basıncın altına düştüğünde hat beslemesi duracaktır.'
  },
  {
    id: 'co2',
    name: 'Karbondioksit',
    shortName: 'CO₂',
    formula: 'CO₂',
    category: 'Sıvılaştırılmış Gaz',
    model: 'liquefied_co2',
    shoulderColor: '#64748B',
    shoulderBorder: '#475569',
    bodyColor: '#475569',
    accentColor: '#475569',
    accentSoft: 'rgba(71, 85, 105, 0.13)',
    colorCodeLabel: 'Gri Omuz (TS EN 1089-3)',
    defaultLiters: 40,
    literPresets: [5, 10, 20, 40, 50],
    maxBar: 60,
    gaugeMax: 100,
    defaultBar: 55,
    defaultReserveBar: 5,
    defaultWorkingBar: 2,
    defaultFlow: 14,
    flowMin: 0.5,
    flowMax: 40,
    flowStep: 0.5,
    fillRatioKgPerLiter: 0.75,
    litersPerKgAt20C: 543,
    flowPresets: [
      { label: '2 L/dk', desc: 'Akvaryum / İçecek', value: 2 },
      { label: '10 L/dk', desc: 'Hafif Kaynak', value: 10 },
      { label: '15 L/dk', desc: 'MAG Kaynak', value: 15 },
      { label: '22 L/dk', desc: 'Yüksek Akış', value: 22 }
    ],
    barPresets: [15, 30, 45, 57],
    zTable: [
      [1, 0.994],
      [20, 0.895],
      [40, 0.770],
      [55, 0.630]
    ],
    safetyNote:
      'CO₂ tüp içinde sıvı haldedir. 20°C ortamda sıvı bitene kadar basınç ~57 bar civarında sabit kalır; bu yüzden doluluk en doğru net gaz ağırlığı (kg) ile ölçülür. Basınç 50 bar altına indiyse sıvı bitmiştir.'
  },
  {
    id: 'scba',
    name: 'Solunum / İtfaiye (SCBA)',
    shortName: 'SCBA Hava',
    formula: 'Hava',
    category: 'Güvenlik & İtfaiye',
    model: 'compressed',
    shoulderColor: '#0F172A',
    shoulderBorder: '#94A3B8',
    bodyColor: '#FACC15',
    shoulderDual: true,
    accentColor: '#D97706',
    accentSoft: 'rgba(217, 119, 6, 0.13)',
    colorCodeLabel: 'Siyah-Beyaz Omuz (TS EN 1089-3)',
    defaultLiters: 6.8,
    literPresets: [6, 6.8, 7, 9],
    maxBar: 300,
    gaugeMax: 350,
    defaultBar: 300,
    defaultReserveBar: 55,
    defaultWorkingBar: 0,
    defaultFlow: 40,
    flowMin: 20,
    flowMax: 100,
    flowStep: 5,
    flowPresets: [
      { label: '30 L/dk', desc: 'Hafif Hareket', value: 30 },
      { label: '40 L/dk', desc: 'Standart Çalışma', value: 40 },
      { label: '60 L/dk', desc: 'Ağır Müdahale', value: 60 },
      { label: '85 L/dk', desc: 'Yüksek Efor / Stres', value: 85 }
    ],
    barPresets: [100, 150, 200, 300],
    zTable: [
      [1, 1.000],
      [50, 0.986],
      [100, 0.988],
      [150, 1.005],
      [200, 1.033],
      [250, 1.072],
      [300, 1.119]
    ],
    safetyNote:
      'SCBA solunum setlerinde düdük/alarm basıncı genellikle 50–55 bar seviyesindedir. Güvenli tahliye süresi bu rezerv basınca göre hesaplanır.'
  },
  {
    id: 'scuba',
    name: 'Dalış Tüpü (Scuba)',
    shortName: 'Dalış Tüpü',
    formula: 'Hava / EAN',
    category: 'Su Altı & Dalış',
    model: 'scuba',
    shoulderColor: '#EAB308',
    shoulderBorder: '#CA8A04',
    bodyColor: '#0284C7',
    accentColor: '#0891B2',
    accentSoft: 'rgba(8, 145, 178, 0.13)',
    colorCodeLabel: 'Dalış Tüpü (Hava / Nitrox)',
    defaultLiters: 12,
    literPresets: [10, 12, 15, 18],
    maxBar: 232,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 50,
    defaultWorkingBar: 0,
    defaultFlow: 20,
    defaultDepth: 18,
    flowMin: 10,
    flowMax: 35,
    flowStep: 1,
    flowPresets: [
      { label: '15 L/dk', desc: 'Tecrübeli (Düşük RMV)', value: 15 },
      { label: '20 L/dk', desc: 'Standart Dalgıç', value: 20 },
      { label: '25 L/dk', desc: 'Orta Efor / Akıntı', value: 25 },
      { label: '30 L/dk', desc: 'Yeni Başlayan / Stres', value: 30 }
    ],
    barPresets: [100, 150, 200, 230],
    zTable: [
      [1, 1.000],
      [50, 0.986],
      [100, 0.988],
      [150, 1.005],
      [200, 1.033],
      [250, 1.072],
      [300, 1.119]
    ],
    safetyNote:
      'Dalışta her 10 metre derinlik ortam basıncını +1 bar artırır. Bu hesaplama yalnızca gaz tüketimi içindir; dekompresyon / NDL limitleri ayrıca dalış bilgisayarı ile takip edilmelidir.'
  },
  {
    id: 'helium',
    name: 'Helyum',
    shortName: 'Helyum',
    formula: 'He',
    category: 'Balon & Laboratuvar',
    model: 'compressed',
    shoulderColor: '#78350F',
    shoulderBorder: '#451A03',
    bodyColor: '#92400E',
    accentColor: '#B45309',
    accentSoft: 'rgba(180, 83, 9, 0.12)',
    colorCodeLabel: 'Kahverengi Omuz (TS EN 1089-3)',
    defaultLiters: 10,
    literPresets: [2.2, 5, 10, 20, 40, 50],
    maxBar: 200,
    gaugeMax: 300,
    defaultBar: 200,
    defaultReserveBar: 10,
    defaultWorkingBar: 0,
    defaultFlow: 10,
    flowMin: 1,
    flowMax: 50,
    flowStep: 0.5,
    flowPresets: [
      { label: '2 L/dk', desc: 'Laboratuvar / Analiz', value: 2 },
      { label: '10 L/dk', desc: 'Standart Dolum', value: 10 },
      { label: '20 L/dk', desc: 'Hızlı Balon Dolumu', value: 20 },
      { label: '35 L/dk', desc: 'Sürekli Kaçak Testi', value: 35 }
    ],
    barPresets: [50, 100, 150, 200],
    zTable: [
      [1, 1.000],
      [50, 1.024],
      [100, 1.048],
      [150, 1.072],
      [200, 1.095],
      [250, 1.119],
      [300, 1.142]
    ],
    safetyNote:
      'Helyum yüksek basınçta (200 bar) gerçek gaz sıkıştırılabilirliği nedeniyle (Z ≈ 1.095) ideal gaza kıyasla yaklaşık %8–9 daha az hacim verir. 12" bir lateks balon ortalama ~14 L helyum alır.'
  },
  {
    id: 'acetylene',
    name: 'Asetilen',
    shortName: 'Asetilen',
    formula: 'C₂H₂',
    category: 'Çözünmüş Gaz',
    model: 'dissolved_acetylene',
    shoulderColor: '#881337',
    shoulderBorder: '#4C0519',
    bodyColor: '#9F1239',
    accentColor: '#BE123C',
    accentSoft: 'rgba(190, 18, 60, 0.12)',
    colorCodeLabel: 'Bordo Omuz (TS EN 1089-3)',
    defaultLiters: 40,
    literPresets: [10, 20, 40, 50],
    maxBar: 18,
    gaugeMax: 25,
    defaultBar: 15,
    defaultReserveBar: 1.5,
    defaultWorkingBar: 0.5,
    defaultFlow: 10,
    flowMin: 1,
    flowMax: 40,
    flowStep: 0.5,
    // 40L standart asetilen tüpü ~15 bar @ 15°C'de ~5600 L gaz (140 L gaz / L tüp hacmi)
    gasLitersPerCylinderLiterAt15Bar: 140,
    flowPresets: [
      { label: '5 L/dk', desc: 'Küçük Şaloma', value: 5 },
      { label: '10 L/dk', desc: 'Standart Kaynak', value: 10 },
      { label: '16 L/dk', desc: 'Kalın Kesim Isıtma', value: 16 },
      { label: '25 L/dk', desc: 'Yüksek Alev', value: 25 }
    ],
    barPresets: [5, 10, 15, 18],
    zTable: [
      [1, 0.993],
      [10, 0.920],
      [15, 0.880],
      [18, 0.855]
    ],
    safetyNote:
      'Asetilen tüp içinde asetonda çözünmüş haldedir! Çalışma basıncı ASLA 1.5 barı geçmemeli ve saatlik çekiş hızı tüp içeriğinin 1/7’sini aşmamalıdır.'
  }
];

/**
 * Verilen basınç (bar) için doğrusal interpolasyon ile Z faktörünü döndürür.
 */
function interpolateZ(zTable, pressureBar) {
  if (!zTable || zTable.length === 0) return 1.0;
  const p = Math.max(0, pressureBar);
  if (p <= zTable[0][0]) return zTable[0][1];
  for (let i = 1; i < zTable.length; i++) {
    const [p1, z1] = zTable[i - 1];
    const [p2, z2] = zTable[i];
    if (p <= p2) {
      const ratio = (p - p1) / (p2 - p1);
      return z1 + ratio * (z2 - z1);
    }
  }
  const [pLast, zLast] = zTable[zTable.length - 1];
  const [pPrev, zPrev] = zTable[zTable.length - 2];
  const slope = (zLast - zPrev) / (pLast - pPrev);
  return Math.max(0.5, zLast + slope * (p - pLast));
}

/**
 * Ana Gaz Süresi Hesaplama Motoru
 */
function calculateCylinderDuration(params) {
  const {
    gas,
    liters,
    cylinderCount,
    currentBar,
    reserveBar,
    workingBar,
    consumptionMode, // 'flow' | 'bar_rate' | 'scuba'
    flowRateLpm,
    barDropRate,
    barDropUnit, // 'hour' | 'minute'
    depthMeters,
    scubaRmvLpm,
    co2InputMode, // 'weight' | 'pressure'
    co2WeightKg,
    useRealGasZ,
    temperatureC,
    dutyCyclePercent,
    dailyHours
  } = params;

  const totalWaterLiters = Math.max(0, liters) * Math.max(1, cylinderCount);
  const warnings = [];
  const notes = [];

  // Efektif alt basınç sınırı: rezerv basıncı ile çalışma (çıkış) basıncının büyük olanı
  const effectiveMinBar = Math.max(
    Math.max(0, reserveBar),
    Math.max(0, workingBar)
  );
  const usableBarDelta = Math.max(0, currentBar - effectiveMinBar);

  // Güvenlik ve sınır uyarıları
  if (currentBar > gas.maxBar * 1.05) {
    warnings.push({
      level: 'warning',
      text: `${gas.name} tüpleri standartta en fazla ${gas.maxBar} bar civarında doldurulur. Girdiğiniz ${currentBar} bar değerini kontrol edin.`
    });
  }

  if (gas.id === 'acetylene' && workingBar > 1.5) {
    warnings.push({
      level: 'danger',
      text: 'TEHLİKE: Asetilen çıkış/çalışma basıncı 1.5 barı geçmemelidir! Yüksek basınçta asetilen kendiliğinden ayrışıp patlayabilir.'
    });
  }

  if (workingBar > reserveBar && workingBar > 0 && gas.model !== 'scuba') {
    notes.push(
      `Çalışma basıncınız (${workingBar} bar), rezerv sınırından (${reserveBar} bar) büyük olduğu için efektif alt sınır ${effectiveMinBar} bar alındı.`
    );
  }

  // Sıcaklık faktörü (referans 20°C = 293.15 K)
  const tempK = temperatureC + 273.15;
  const tempFactor = 293.15 / Math.max(200, tempK);
  const zCurrent = interpolateZ(gas.zTable, currentBar);
  const zMin = interpolateZ(gas.zTable, effectiveMinBar);

  // Toplam ve kullanılabilir gaz hacmi (standart ortamda Litre)
  let totalGasLiters = 0;
  let usableGasLiters = 0;
  let formulaLines = [];
  let effectiveBarSpan = usableBarDelta;
  let isCo2WeightMode = gas.model === 'liquefied_co2' && co2InputMode === 'weight';

  if (isCo2WeightMode) {
    // Sıvılaştırılmış CO2: ağırlık bazlı hesap
    const totalKg = Math.max(0, co2WeightKg) * Math.max(1, cylinderCount);
    const lPerKg = gas.litersPerKgAt20C * (tempK / 293.15);
    totalGasLiters = totalKg * lPerKg;
    // Emniyet olarak ağırlığın ~%5'i veya 0.2 kg tüp dibinde bırakılabilir; kullanıcıya net gösterelim
    usableGasLiters = totalGasLiters;
    effectiveBarSpan = Math.max(0, currentBar);
    formulaLines.push(
      `Toplam CO₂ Gazı = ${totalKg.toFixed(1)} kg × ${Math.round(lPerKg)} L/kg = ${Math.round(totalGasLiters).toLocaleString('tr-TR')} L`
    );
    notes.push(
      'CO₂ sıvı fazdayken basınç sabit kaldığı için hesaplama net gaz ağırlığı üzerinden yapılmıştır.'
    );
  } else if (gas.model === 'dissolved_acetylene') {
    // Asetonda çözünmüş asetilen: 15 bar'da 1 L su hacmi ≈ 140 L gaz
    const factorPerBar = gas.gasLitersPerCylinderLiterAt15Bar / 15;
    totalGasLiters = totalWaterLiters * currentBar * factorPerBar * tempFactor;
    usableGasLiters = totalWaterLiters * usableBarDelta * factorPerBar * tempFactor;
    formulaLines.push(
      `Çözünmüş Asetilen Katsayısı ≈ ${factorPerBar.toFixed(2)} L gaz / (L tüp · bar)`
    );
    formulaLines.push(
      `Kullanılabilir Gaz = ${totalWaterLiters} L × (${currentBar} − ${effectiveMinBar}) bar × ${factorPerBar.toFixed(2)} = ${Math.round(usableGasLiters).toLocaleString('tr-TR')} L`
    );
  } else {
    // Sıkıştırılmış gazlar (O2, Ar, Mix, N2, He, SCBA, Dalış, veya gaz fazındaki CO2)
    if (useRealGasZ) {
      const pAtm = 1.01325;
      const volAtCurrent =
        totalWaterLiters * ((currentBar + pAtm) / pAtm) * (1 / zCurrent) * tempFactor;
      const volAtMin =
        totalWaterLiters * ((effectiveMinBar + pAtm) / pAtm) * (1 / zMin) * tempFactor;
      const volAtZero = totalWaterLiters * (1 / 1.0) * tempFactor;
      totalGasLiters = Math.max(0, volAtCurrent - volAtZero);
      usableGasLiters = Math.max(0, volAtCurrent - volAtMin);
      formulaLines.push(
        `Gerçek Gaz (Z) Düzeltmesi (${temperatureC}°C): Z(${currentBar} bar) = ${zCurrent.toFixed(3)}, Z(${effectiveMinBar} bar) = ${zMin.toFixed(3)}`
      );
      formulaLines.push(
        `V_kullanılabilir = ${totalWaterLiters} L × [(${currentBar}+1.01)/(1.01×${zCurrent.toFixed(3)}) − (${effectiveMinBar}+1.01)/(1.01×${zMin.toFixed(3)})] = ${Math.round(usableGasLiters).toLocaleString('tr-TR')} L`
      );
    } else {
      totalGasLiters = totalWaterLiters * currentBar;
      usableGasLiters = totalWaterLiters * usableBarDelta;
      formulaLines.push(
        `Kullanılabilir Basınç = ${currentBar} − ${effectiveMinBar} = ${usableBarDelta.toFixed(1)} bar`
      );
      formulaLines.push(
        `Kullanılabilir Gaz (Boyle) = ${totalWaterLiters} L × ${usableBarDelta.toFixed(1)} bar = ${Math.round(usableGasLiters).toLocaleString('tr-TR')} L`
      );
    }

    if (gas.model === 'liquefied_co2' && currentBar > 50) {
      warnings.push({
        level: 'warning',
        text: 'CO₂ basıncı 50 barın üzerinde olduğundan tüpte hâlâ sıvı faz bulunabilir; kesin sonuç için "Ağırlık (kg)" moduna geçin.'
      });
    }
  }

  // Tüketim hızı (L/dk ve bar/saat) belirleme
  let effectiveFlowLpm = 0;
  let barPerMinute = 0;
  let ambientBar = 1;

  const activeDuty = Math.min(100, Math.max(5, dutyCyclePercent || 100)) / 100;

  if (gas.model === 'scuba' || consumptionMode === 'scuba') {
    ambientBar = 1 + Math.max(0, depthMeters) / 10;
    effectiveFlowLpm = Math.max(0, scubaRmvLpm) * ambientBar;
    barPerMinute = totalWaterLiters > 0 ? effectiveFlowLpm / totalWaterLiters : 0;
    formulaLines.push(
      `Ortam Basıncı (${depthMeters} m) = 1 + ${depthMeters}/10 = ${ambientBar.toFixed(1)} bar`
    );
    formulaLines.push(
      `Derinlik Tüketimi = ${scubaRmvLpm} L/dk × ${ambientBar.toFixed(1)} bar = ${effectiveFlowLpm.toFixed(1)} L/dk`
    );
  } else if (consumptionMode === 'bar_rate' && !isCo2WeightMode) {
    barPerMinute =
      barDropUnit === 'minute'
        ? Math.max(0, barDropRate)
        : Math.max(0, barDropRate) / 60;
    // Bar düşüş hızı doğrudan efektif L/dk'ya çevrilir
    const avgLitersPerBar =
      usableBarDelta > 0 ? usableGasLiters / usableBarDelta : totalWaterLiters;
    effectiveFlowLpm = barPerMinute * avgLitersPerBar;
    formulaLines.push(
      `Basınç Tüketimi = ${barDropRate} bar/${barDropUnit === 'minute' ? 'dk' : 'saat'} (≈ ${effectiveFlowLpm.toFixed(1)} L/dk)`
    );
  } else {
    effectiveFlowLpm = Math.max(0, flowRateLpm);
    const avgLitersPerBar =
      usableBarDelta > 0 ? usableGasLiters / usableBarDelta : totalWaterLiters;
    barPerMinute = avgLitersPerBar > 0 ? effectiveFlowLpm / avgLitersPerBar : 0;
    formulaLines.push(`Akış Hızı = ${effectiveFlowLpm.toFixed(1)} L/dk (${(effectiveFlowLpm * 60).toFixed(0)} L/saat)`);
  }

  // Asetilen 1/7 saatlik maksimum çekiş kontrolü
  if (gas.id === 'acetylene' && totalGasLiters > 0) {
    const maxSafeLph = totalGasLiters / 7;
    const currentLph = effectiveFlowLpm * 60;
    if (currentLph > maxSafeLph) {
      warnings.push({
        level: 'warning',
        text: `Asetilen için saatlik çekiş (${Math.round(currentLph)} L/saat), güvenli 1/7 sınırını (~${Math.round(maxSafeLph)} L/saat) aşıyor. Tüpten aseton çekme riski vardır.`
      });
    }
  }

  // Kesintisiz süre (dakika)
  let continuousMinutes = 0;
  let totalZeroMinutes = 0;

  if (consumptionMode === 'bar_rate' && !isCo2WeightMode) {
    continuousMinutes = barPerMinute > 0 ? usableBarDelta / barPerMinute : 0;
    totalZeroMinutes = barPerMinute > 0 ? currentBar / barPerMinute : 0;
  } else {
    continuousMinutes = effectiveFlowLpm > 0 ? usableGasLiters / effectiveFlowLpm : 0;
    totalZeroMinutes = effectiveFlowLpm > 0 ? totalGasLiters / effectiveFlowLpm : 0;
  }

  // Çalışma verimi / duty cycle (örn. kaynakta %40 ark açık kalma süresi)
  const workingMinutes = activeDuty > 0 ? continuousMinutes / activeDuty : continuousMinutes;

  // Günlük kullanım planı (örn. günde 8 saat kullanım)
  const effectiveDailyHours = dailyHours > 0 ? dailyHours : 0;
  const estimatedDays =
    effectiveDailyHours > 0 ? workingMinutes / (effectiveDailyHours * 60) : null;

  // Özel bonus metrik: Helyum için 12" balon sayısı (~14 L / balon)
  const heliumBalloons = gas.id === 'helium' ? Math.floor(usableGasLiters / 14) : null;

  // Durum seviyesi (status)
  let status = 'ok';
  let statusLabel = 'Kullanıma Hazır';

  if (isCo2WeightMode) {
    if (co2WeightKg <= 0) {
      status = 'empty';
      statusLabel = 'Gaz Yok';
    } else if (continuousMinutes < 30) {
      status = 'low';
      statusLabel = 'Kısa Süre Kaldı';
    }
  } else if (currentBar <= effectiveMinBar) {
    status = 'empty';
    statusLabel = 'Alt Sınırda / Doldurulmalı';
  } else if (usableBarDelta <= Math.max(15, gas.maxBar * 0.12) || continuousMinutes < 25) {
    status = 'low';
    statusLabel = 'Düşük Basınç / Rezerve Yakın';
  }

  if (warnings.some((w) => w.level === 'danger')) {
    status = 'danger';
    statusLabel = 'Güvenlik Uyarısı!';
  }

  if (activeDuty < 1) {
    formulaLines.push(
      `Kesintisiz Süre = ${Math.round(continuousMinutes)} dk → %${Math.round(activeDuty * 100)} verimle ≈ ${Math.round(workingMinutes)} dk`
    );
  } else {
    formulaLines.push(
      `Tahmini Süre = ${Math.round(usableGasLiters).toLocaleString('tr-TR')} L ÷ ${effectiveFlowLpm.toFixed(1)} L/dk = ${continuousMinutes.toFixed(1)} dk`
    );
  }

  return {
    totalWaterLiters,
    effectiveMinBar,
    usableBarDelta,
    totalGasLiters,
    usableGasLiters,
    effectiveFlowLpm,
    flowPerHourL: effectiveFlowLpm * 60,
    barPerHour: barPerMinute * 60,
    barPerMinute,
    ambientBar,
    continuousMinutes,
    workingMinutes,
    totalZeroMinutes,
    estimatedDays,
    heliumBalloons,
    zCurrent,
    zMin,
    isCo2WeightMode,
    status,
    statusLabel,
    warnings,
    notes,
    formulaLines
  };
}

/**
 * Dakikayı okunabilir Türkçe süre formatına çevirir.
 */
function formatDurationTR(totalMinutes, options = {}) {
  const { compact = false, showSeconds = false } = options;
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    return compact ? '0 dk' : '0 dakika';
  }

  const totalSeconds = Math.round(totalMinutes * 60);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const parts = [];
  if (days > 0) parts.push(`${days} ${compact ? 'gün' : 'gün'}`);
  if (hours > 0) parts.push(`${hours} ${compact ? 'sa' : 'saat'}`);
  if (mins > 0 || (days === 0 && hours === 0 && !showSeconds)) {
    parts.push(`${mins} ${compact ? 'dk' : 'dakika'}`);
  }
  if (showSeconds && days === 0 && hours === 0 && secs > 0) {
    parts.push(`${secs} ${compact ? 'sn' : 'saniye'}`);
  }

  return parts.join(' ');
}

/**
 * Saniyeyi HH:MM:SS formatında döndürür (canlı geri sayım için).
 */
function formatClockHMS(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

  global.GasCalc = {
    GAS_TYPES,
    interpolateZ,
    calculateCylinderDuration,
    formatDurationTR,
    formatClockHMS
  };
})(window);
