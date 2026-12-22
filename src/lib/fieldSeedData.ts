import { Customer, DepotTransfer, FieldDocument } from '../types/field';

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600000).toISOString();
}

export function createSeedCustomers(): Customer[] {
  return [
    {
      id: 'cust-m0001501',
      code: 'M0001501',
      name: 'VEFA DAMAR',
      category: 'Bireysel',
      city: 'Kartal / İstanbul',
      phone: '0532 418 15 01',
      balance_tl: 1850
    },
    {
      id: 'cust-m0003123',
      code: 'M0003123',
      name: 'EMRE CAN KILIÇ',
      category: 'Bireysel',
      city: 'Pendik / İstanbul',
      phone: '0533 642 31 23',
      balance_tl: 920
    },
    {
      id: 'cust-500-341',
      code: '500.341',
      name: 'ASLAN GRUP MEKANİK İNŞAAT DOĞALGAZ SAN. TİC.',
      category: 'Endüstriyel',
      city: 'Tuzla / İstanbul',
      phone: '0216 491 34 10',
      balance_tl: 14250
    },
    {
      id: 'cust-120-01-176',
      code: '120.01.176',
      name: 'EKOM SOĞUTMA VE ELEKTRİK SAN. TİC. LTD.',
      category: 'Endüstriyel',
      city: 'Ümraniye / İstanbul',
      phone: '0216 527 17 60',
      balance_tl: 22600
    },
    {
      id: 'cust-120-01-344',
      code: '120.01.344',
      name: 'ANADOLU TEKNİK KLİMA İNŞ. TURZ. TİC. LTD.',
      category: 'Endüstriyel',
      city: 'Kartal / İstanbul',
      phone: '0216 389 34 40',
      balance_tl: 18900
    },
    {
      id: 'cust-120-01-377',
      code: '120.01.377',
      name: 'BARAN MOBİL SAĞLIK HİZMETLERİ TİC. A.Ş.',
      category: 'Medikal',
      city: 'Kadıköy / İstanbul',
      phone: '0216 414 37 70',
      balance_tl: 31400
    },
    {
      id: 'cust-120-01-441',
      code: '120.01.441',
      name: 'SPS PLUS MÜHENDİSLİK SAN. TİC. LTD. ŞTİ.',
      category: 'Endüstriyel',
      city: 'Gebze / Kocaeli',
      phone: '0262 658 44 10',
      balance_tl: 9750
    },
    {
      id: 'cust-320-01-010',
      code: '320.01.010',
      name: 'MARMARA MEDİKAL & ENDÜSTRİYEL GAZ DOLUM A.Ş.',
      category: 'Endüstriyel',
      city: 'Dilovası / Kocaeli',
      phone: '0262 754 10 00',
      balance_tl: -42000
    }
  ];
}

export function createSeedDocuments(): FieldDocument[] {
  return [
    {
      id: 'doc-tf-1116',
      doc_type: 'teslim',
      doc_no: '11/12/2026/1116',
      customer_id: 'cust-m0001501',
      customer_code: 'M0001501',
      customer_name: 'VEFA DAMAR',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-O2-1042',
          gas_type: 'O2 (Medikal Oksijen)',
          water_volume_liters: 10,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: '200 bar • 10 L',
          scan_format: 'QR'
        },
        {
          qr_code: 'TR-O2-1019',
          gas_type: 'O2 (Medikal Oksijen)',
          water_volume_liters: 10,
          direction: 'alinan',
          condition: 'Boş',
          fill_percent: 0,
          reading_summary: '0 bar • Boş iade',
          scan_format: 'Data Matrix'
        }
      ],
      verilen_count: 1,
      alinan_count: 1,
      notes: 'Evde bakım medikal O2 değişimi',
      created_at: hoursAgo(2)
    },
    {
      id: 'doc-tf-1029',
      doc_type: 'teslim',
      doc_no: '11/12/2026/1029',
      customer_id: 'cust-m0003123',
      customer_code: 'M0003123',
      customer_name: 'EMRE CAN KILIÇ',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-O2-1088',
          gas_type: 'O2 (Medikal Oksijen)',
          water_volume_liters: 40,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 96,
          reading_summary: '192 bar • 40 L',
          scan_format: 'QR'
        }
      ],
      verilen_count: 1,
      alinan_count: 0,
      notes: 'Kapıda manometre kontrolü yapıldı',
      created_at: hoursAgo(3)
    },
    {
      id: 'doc-tf-0948',
      doc_type: 'teslim',
      doc_no: '11/12/2026/0948',
      customer_id: 'cust-500-341',
      customer_code: '500.341',
      customer_name: 'ASLAN GRUP MEKANİK İNŞAAT DOĞALGAZ SAN. TİC.',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-AR-3010',
          gas_type: 'Argon',
          water_volume_liters: 50,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 98,
          reading_summary: '195 bar • 50 L',
          scan_format: 'Code 128'
        },
        {
          qr_code: 'TR-C2H2-7004',
          gas_type: 'Asetilen',
          water_volume_liters: 40,
          direction: 'alinan',
          condition: 'Boş',
          fill_percent: 0,
          reading_summary: '58,0 kg (Dara) • Boş',
          scan_format: 'QR'
        }
      ],
      verilen_count: 1,
      alinan_count: 1,
      notes: 'Şantiye kaynak hattı teslimi',
      created_at: hoursAgo(4)
    },
    {
      id: 'doc-oei-18359',
      doc_type: 'satis',
      doc_no: 'OEI2026000018359',
      customer_id: 'cust-120-01-176',
      customer_code: '120.01.176',
      customer_name: 'EKOM SOĞUTMA VE ELEKTRİK SAN. TİC. LTD.',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-N2-6021',
          gas_type: 'Azot',
          water_volume_liters: 50,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: '300 bar • 50 L',
          scan_format: 'QR'
        }
      ],
      verilen_count: 1,
      alinan_count: 0,
      notes: 'Chiller basınç testi için 300 bar Azot',
      created_at: hoursAgo(2.5)
    },
    {
      id: 'doc-oei-18350',
      doc_type: 'satis',
      doc_no: 'OEI2026000018350',
      customer_id: 'cust-120-01-344',
      customer_code: '120.01.344',
      customer_name: 'ANADOLU TEKNİK KLİMA İNŞ. TURZ. TİC. LTD.',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-CO2-2085',
          gas_type: 'CO2 (Karbondioksit)',
          water_volume_liters: 40,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 60,
          reading_summary: 'Net 18,0 kg • Kantarlı',
          scan_format: 'Data Matrix'
        }
      ],
      verilen_count: 1,
      alinan_count: 0,
      notes: 'Kantar brüt ağırlık onaylı',
      created_at: hoursAgo(3.2)
    },
    {
      id: 'doc-oei-18349',
      doc_type: 'satis',
      doc_no: 'OEI2026000018349',
      customer_id: 'cust-120-01-377',
      customer_code: '120.01.377',
      customer_name: 'BARAN MOBİL SAĞLIK HİZMETLERİ TİC. A.Ş.',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-HV-4012',
          gas_type: 'Medikal Hava',
          water_volume_liters: 10,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: '200 bar • 10 L',
          scan_format: 'QR'
        },
        {
          qr_code: 'TR-N2O-5003',
          gas_type: 'N2O (Azot Protoksit)',
          water_volume_liters: 10,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: 'Net 7,5 kg • Kantarlı',
          scan_format: 'QR'
        }
      ],
      verilen_count: 2,
      alinan_count: 0,
      notes: 'Ambulans & mobil sağlık medikal gaz ikmali',
      created_at: hoursAgo(3.7)
    },
    {
      id: 'doc-oei-18347',
      doc_type: 'satis',
      doc_no: 'OEI2026000018347',
      customer_id: 'cust-120-01-441',
      customer_code: '120.01.441',
      customer_name: 'SPS PLUS MÜHENDİSLİK SAN. TİC. LTD. ŞTİ.',
      vehicle_plate: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-AR-3010',
          gas_type: 'Argon',
          water_volume_liters: 50,
          direction: 'verilen',
          condition: 'Dolu',
          fill_percent: 95,
          reading_summary: '190 bar • 50 L',
          scan_format: 'Code 128'
        }
      ],
      verilen_count: 1,
      alinan_count: 0,
      created_at: hoursAgo(4.1)
    }
  ];
}

export function createSeedTransfers(): DepotTransfer[] {
  return [
    {
      id: 'trf-seed-1',
      doc_no: 'TRF-2026-0104',
      source_location: 'Ana Depo',
      target_location: '34FIU772',
      operator_name: 'COŞKUN ÇİL - KARTAL',
      items: [
        {
          qr_code: 'TR-N2-6021',
          gas_type: 'Azot',
          water_volume_liters: 50,
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: '300 bar • 50 L',
          scan_format: 'QR'
        },
        {
          qr_code: 'TR-N2O-5003',
          gas_type: 'N2O (Azot Protoksit)',
          water_volume_liters: 10,
          condition: 'Dolu',
          fill_percent: 100,
          reading_summary: 'Net 7,5 kg',
          scan_format: 'QR'
        }
      ],
      total_count: 2,
      created_at: hoursAgo(5)
    }
  ];
}
