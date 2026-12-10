import { Cylinder } from '../types/cylinder';

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60000).toISOString();
}

/**
 * İlk açılışta yüklü gelen gerçekçi hastane + kaynak atölyesi örnek verileri.
 * Aktif geri sayan, kritik (<30 dk), sızıntı uyarılı, sıvılaştırılmış kantarlı,
 * depoda dolu ve boş tüp örneklerinin tamamını içerir.
 */
export function createSeedCylinders(): Cylinder[] {
  return [
    {
      id: 'cyl-o2-1042',
      qr_code: 'TR-O2-1042',
      gas_type: 'O2 (Medikal Oksijen)',
      category: 'compressed',
      water_volume_liters: 10,
      max_pressure_bar: 200,
      tare_weight_kg: 14.5,
      z_factor: 0.93,
      status: 'Kullanımda',
      location: 'Acil Servis',
      // 32 bar * 10 / 0.93 = 344 L; 5 dk * 15 L/dk = 75 L harcandı -> ~269 L -> ~18 dk kaldı (KRİTİK!)
      recorded_pressure_bar: 32,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 15,
      session_started_at: minutesAgo(5),
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'Resüsitasyon Odası — Yatak 2',
      logs: [
        {
          id: 'log-1042-2',
          timestamp: minutesAgo(5),
          type: 'session_start',
          title: 'Yüksek Akış Başlatıldı (15 L/dk)',
          details: 'Manometre 32 bar olarak okundu, rezervuarlı maske (15 L/dk) ile tüketim başlatıldı.',
          recordedPressureBar: 32,
          location: 'Acil Servis'
        },
        {
          id: 'log-1042-1',
          timestamp: minutesAgo(140),
          type: 'location_change',
          title: 'Acil Servise Sevk Edildi',
          details: 'Ana Depo → Acil Servis transferi tamamlandı.',
          location: 'Acil Servis'
        }
      ]
    },
    {
      id: 'cyl-ar-3010',
      qr_code: 'TR-AR-3010',
      gas_type: 'Argon',
      category: 'compressed',
      water_volume_liters: 50,
      max_pressure_bar: 200,
      tare_weight_kg: 65.0,
      z_factor: 1.0,
      status: 'Kullanımda',
      location: '2. Kaynak İstasyonu',
      recorded_pressure_bar: 118,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 12,
      session_started_at: minutesAgo(22),
      has_anomaly: true,
      anomaly_detail:
        'Anormal Tüketim / Sızıntı Şüphesi: Sanal tahmin 155 bar iken gerçek ölçüm 118 bar (%23,9 daha düşük). Vana ve bağlantıları kontrol edin.',
      notes: 'Paslanmaz TIG Üretim Hattı',
      logs: [
        {
          id: 'log-3010-2',
          timestamp: minutesAgo(22),
          type: 'anomaly_alert',
          title: 'Anormal Tüketim / Sızıntı Şüphesi',
          details:
            'Sanal geri sayım tahmini 155 bar iken manometrede 118 bar ölçüldü (%23,9 sapma). Hortum ve regülatör kaçak kontrolü önerilir.',
          recordedPressureBar: 118,
          expectedValue: 155,
          deviationPercent: 23.9,
          isAnomaly: true,
          location: '2. Kaynak İstasyonu'
        },
        {
          id: 'log-3010-1',
          timestamp: minutesAgo(210),
          type: 'session_start',
          title: 'TIG Kaynak Oturumu Başlatıldı',
          details: '195 bar başlangıç basıncı, 12 L/dk TIG akışı ayarlandı.',
          recordedPressureBar: 195,
          location: '2. Kaynak İstasyonu'
        }
      ]
    },
    {
      id: 'cyl-hv-4012',
      qr_code: 'TR-HV-4012',
      gas_type: 'Medikal Hava',
      category: 'compressed',
      water_volume_liters: 10,
      max_pressure_bar: 200,
      tare_weight_kg: 14.2,
      z_factor: 1.0,
      status: 'Kullanımda',
      location: 'Yoğun Bakım',
      // 25 bar * 10 = 250 L; 8 dk * 6 L/dk = 48 L -> 202 L -> ~33 dk? Make 21 bar -> 210 - 48 = 162 L -> 27 dk (KRİTİK!)
      recorded_pressure_bar: 21,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 6,
      session_started_at: minutesAgo(8),
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'YBÜ Solunum Destek Ünitesi #4',
      logs: [
        {
          id: 'log-4012-1',
          timestamp: minutesAgo(8),
          type: 'measurement',
          title: 'Basınç Güncellendi (21 bar)',
          details: '6 L/dk maske/nebül akışı ile sanal geri sayım aktif.',
          recordedPressureBar: 21,
          location: 'Yoğun Bakım'
        }
      ]
    },
    {
      id: 'cyl-o2-1088',
      qr_code: 'TR-O2-1088',
      gas_type: 'O2 (Medikal Oksijen)',
      category: 'compressed',
      water_volume_liters: 40,
      max_pressure_bar: 200,
      tare_weight_kg: 52.0,
      z_factor: 0.93,
      status: 'Kullanımda',
      location: 'Yoğun Bakım',
      recorded_pressure_bar: 150,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 6,
      session_started_at: minutesAgo(45),
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'Merkezi Yedek Manifold #1',
      logs: [
        {
          id: 'log-1088-1',
          timestamp: minutesAgo(45),
          type: 'session_start',
          title: 'Tüketim Başlatıldı (6 L/dk)',
          details: '150 bar ölçüldü, Z=0.93 katsayısı ile sanal takip başlatıldı.',
          recordedPressureBar: 150,
          location: 'Yoğun Bakım'
        }
      ]
    },
    {
      id: 'cyl-co2-2085',
      qr_code: 'TR-CO2-2085',
      gas_type: 'CO2 (Karbondioksit)',
      category: 'liquefied',
      water_volume_liters: 40,
      max_pressure_bar: 60,
      tare_weight_kg: 46.5,
      z_factor: 1.0,
      status: 'Kullanımda',
      location: '1. Kaynak İstasyonu',
      recorded_pressure_bar: null,
      // Brüt 64.5 kg - Dara 46.5 kg = 18.0 kg net gaz (~9.828 L CO2)
      recorded_gross_weight_kg: 64.5,
      flow_rate_lpm: 16.4,
      flow_rate_kg_per_hour: 1.8,
      session_started_at: minutesAgo(38),
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'Gazaltı (MAG) Robotik Hücre — Kantarlı Takip',
      logs: [
        {
          id: 'log-2085-1',
          timestamp: minutesAgo(38),
          type: 'session_start',
          title: 'Kantar Ölçümü & Tüketim Başlatıldı',
          details: 'Brüt ağırlık 64,5 kg (Net 18,0 kg CO₂). Tüketim 1,8 kg/saat (≈16,4 L/dk).',
          recordedGrossWeightKg: 64.5,
          location: '1. Kaynak İstasyonu'
        }
      ]
    },
    {
      id: 'cyl-n2o-5003',
      qr_code: 'TR-N2O-5003',
      gas_type: 'N2O (Azot Protoksit)',
      category: 'liquefied',
      water_volume_liters: 10,
      max_pressure_bar: 52,
      tare_weight_kg: 14.0,
      z_factor: 1.0,
      status: 'Depoda Dolu',
      location: 'Ana Depo',
      recorded_pressure_bar: null,
      recorded_gross_weight_kg: 21.5, // 7.5 kg net
      flow_rate_lpm: 4.0,
      flow_rate_kg_per_hour: 0.44,
      session_started_at: null,
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'Ameliyathane yedek stoğu',
      logs: [
        {
          id: 'log-5003-1',
          timestamp: minutesAgo(420),
          type: 'refill_completed',
          title: 'Dolumdan Depoya Alındı',
          details: 'Kantar brüt 21,5 kg (Net 7,5 kg N₂O) doğrulandı.',
          recordedGrossWeightKg: 21.5,
          location: 'Ana Depo'
        }
      ]
    },
    {
      id: 'cyl-n2-6021',
      qr_code: 'TR-N2-6021',
      gas_type: 'Azot',
      category: 'compressed',
      water_volume_liters: 50,
      max_pressure_bar: 300,
      tare_weight_kg: 68.0,
      z_factor: 1.0,
      status: 'Depoda Dolu',
      location: 'Ana Depo',
      recorded_pressure_bar: 300,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 16,
      session_started_at: null,
      has_anomaly: false,
      anomaly_detail: null,
      notes: '300 bar yüksek basınç test tüpü',
      logs: [
        {
          id: 'log-6021-1',
          timestamp: minutesAgo(780),
          type: 'created',
          title: 'Envantere Eklendi',
          details: '300 bar tam dolu olarak Ana Depo kaydı açıldı.',
          recordedPressureBar: 300,
          location: 'Ana Depo'
        }
      ]
    },
    {
      id: 'cyl-o2-1019',
      qr_code: 'TR-O2-1019',
      gas_type: 'O2 (Medikal Oksijen)',
      category: 'compressed',
      water_volume_liters: 10,
      max_pressure_bar: 200,
      tare_weight_kg: 14.5,
      z_factor: 0.93,
      status: 'Boş',
      location: 'Acil Servis',
      recorded_pressure_bar: 0,
      recorded_gross_weight_kg: null,
      flow_rate_lpm: 0,
      session_started_at: null,
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'İkmal toplama noktasında bekliyor',
      logs: [
        {
          id: 'log-1019-1',
          timestamp: minutesAgo(95),
          type: 'status_change',
          title: 'Boş Olarak İşaretlendi',
          details: 'Tüp boşaldığı için ikmal / dolum listesine aktarıldı.',
          recordedPressureBar: 0,
          location: 'Acil Servis'
        }
      ]
    },
    {
      id: 'cyl-c2h2-7004',
      qr_code: 'TR-C2H2-7004',
      gas_type: 'Asetilen',
      category: 'liquefied',
      water_volume_liters: 40,
      max_pressure_bar: 18,
      tare_weight_kg: 58.0,
      z_factor: 1.0,
      status: 'Boş',
      location: 'Kaynak Atölyesi',
      recorded_pressure_bar: null,
      recorded_gross_weight_kg: 58.0,
      flow_rate_lpm: 0,
      flow_rate_kg_per_hour: 0,
      session_started_at: null,
      has_anomaly: false,
      anomaly_detail: null,
      notes: 'Dolu değişim bekliyor',
      logs: [
        {
          id: 'log-7004-1',
          timestamp: minutesAgo(190),
          type: 'status_change',
          title: 'Boş Olarak İşaretlendi',
          details: 'Kantar ağırlığı dara (58,0 kg) seviyesinde. Dolum siparişine eklendi.',
          recordedGrossWeightKg: 58.0,
          location: 'Kaynak Atölyesi'
        }
      ]
    }
  ];
}
