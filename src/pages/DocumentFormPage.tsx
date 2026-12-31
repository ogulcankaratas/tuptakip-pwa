import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Barcode,
  Building2,
  CheckCircle2,
  ExternalLink,
  History,
  Phone,
  Plus,
  PlusCircle,
  Printer,
  Save,
  Search,
  Trash2,
  User,
  X
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { OpticalScannerModal, OpticalScanResultPayload } from '../components/OpticalScannerModal';
import { useCylinders } from '../store/CylinderContext';
import { useField } from '../store/FieldContext';
import { computeLiveTelemetry, formatTR } from '../lib/physics';
import { buildAutoCreateInput } from '../lib/barcodeParser';
import { Cylinder, OpticalFormatLabel } from '../types/cylinder';
import {
  Customer,
  DOCUMENT_TYPE_META,
  FieldDocumentDirection,
  FieldDocumentItem,
  FieldDocumentType,
  FieldFilterCondition
} from '../types/field';

function buildItemFromCylinder(
  cyl: Cylinder,
  direction: FieldDocumentDirection,
  scanFormat?: OpticalFormatLabel
): FieldDocumentItem {
  const telemetry = computeLiveTelemetry(cyl);
  const condition: 'Dolu' | 'Boş' =
    cyl.status === 'Boş' || telemetry.isDepleted ? 'Boş' : 'Dolu';
  const readingSummary =
    cyl.category === 'compressed'
      ? `${formatTR(telemetry.estimatedPressureBar ?? 0, 0)} bar • %${Math.round(telemetry.fillPercent)}`
      : `Net ${formatTR(telemetry.liveNetWeightKg ?? 0, 1)} kg • %${Math.round(telemetry.fillPercent)}`;

  return {
    qr_code: cyl.qr_code,
    gas_type: cyl.gas_type,
    water_volume_liters: cyl.water_volume_liters,
    direction,
    condition,
    fill_percent: Math.round(telemetry.fillPercent),
    reading_summary: readingSummary,
    has_anomaly: Boolean(cyl.has_anomaly),
    scan_format: scanFormat ?? cyl.last_scan_format
  };
}

export const DocumentFormPage: React.FC = () => {
  const { docType } = useParams<{ docType: string }>();
  const navigate = useNavigate();

  const { cylinders, getByQr, addCylinder, recordOpticalScan, pushToast } = useCylinders();
  const { customers, documents, operatorProfile, addCustomer, saveFieldDocument } = useField();

  const resolvedType: FieldDocumentType =
    docType && docType in DOCUMENT_TYPE_META ? (docType as FieldDocumentType) : 'teslim';
  const meta = DOCUMENT_TYPE_META[resolvedType];

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [items, setItems] = useState<FieldDocumentItem[]>([]);
  const [activeTab, setActiveTab] = useState<FieldDocumentDirection>('verilen');
  const [conditionFilter, setConditionFilter] = useState<FieldFilterCondition>('Tümü');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Modallar
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustCode, setNewCustCode] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustCat, setNewCustCat] = useState<Customer['category']>('Endüstriyel');
  const [newCustCity, setNewCustCity] = useState('İstanbul');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showCylinderPicker, setShowCylinderPicker] = useState(false);
  const [cylSearch, setCylSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);

  const verilenCount = useMemo(
    () => items.filter((i) => i.direction === 'verilen').length,
    [items]
  );
  const alinanCount = useMemo(
    () => items.filter((i) => i.direction === 'alinan').length,
    [items]
  );

  const visibleItems = useMemo(
    () =>
      items.filter((i) => {
        if (i.direction !== activeTab) return false;
        if (conditionFilter !== 'Tümü' && i.condition !== conditionFilter) return false;
        return true;
      }),
    [items, activeTab, conditionFilter]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLocaleLowerCase('tr-TR');
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.code.toLocaleLowerCase('tr-TR').includes(q) ||
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.city.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [customers, customerSearch]);

  const pickerCylinders = useMemo(() => {
    const q = cylSearch.trim().toLocaleLowerCase('tr-TR');
    return cylinders.filter((c) => {
      if (conditionFilter === 'Dolu' && c.status === 'Boş') return false;
      if (conditionFilter === 'Boş' && c.status !== 'Boş') return false;
      if (!q) return true;
      return (
        c.qr_code.toLocaleLowerCase('tr-TR').includes(q) ||
        c.gas_type.toLocaleLowerCase('tr-TR').includes(q) ||
        c.location.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [cylinders, conditionFilter, cylSearch]);

  const addCylinderToList = (
    cyl: Cylinder,
    direction: FieldDocumentDirection = activeTab,
    scanFormat?: OpticalFormatLabel
  ): { ok: boolean; message: string } => {
    const alreadyExists = items.some(
      (i) => i.qr_code === cyl.qr_code && i.direction === direction
    );
    if (alreadyExists) {
      return {
        ok: false,
        message: `${cyl.qr_code} zaten ${direction === 'verilen' ? 'VERİLEN' : 'ALINAN'} listesinde.`
      };
    }

    const item = buildItemFromCylinder(cyl, direction, scanFormat);
    if (direction === 'alinan' && conditionFilter === 'Boş') {
      item.condition = 'Boş';
    }

    setItems((prev) => [item, ...prev]);

    if (direction === 'verilen' && (item.condition === 'Boş' || item.has_anomaly)) {
      pushToast({
        tone: 'warning',
        title: `Dikkat: ${cyl.qr_code}`,
        description: item.has_anomaly
          ? 'Bu tüpte Sızıntı Şüphesi uyarısı var! Teslim öncesi kontrol edin.'
          : 'Bu tüp BOŞ görünüyor! Verilen listesinde olduğundan emin olun.'
      });
    }

    return {
      ok: true,
      message: `${cyl.qr_code} (${cyl.gas_type}) → ${direction === 'verilen' ? 'VERİLEN' : 'ALINAN'} eklendi`
    };
  };

  const handleOpticalScan = (payload: OpticalScanResultPayload) => {
    const found = getByQr(payload.normalizedCode) ?? getByQr(payload.raw_qr_value);
    if (found) {
      recordOpticalScan(found.qr_code, payload.raw_qr_value, payload.formatLabel);
      return addCylinderToList(found, activeTab, payload.formatLabel);
    }

    const defaultStatus =
      activeTab === 'alinan' && conditionFilter === 'Boş' ? 'Boş' : 'Depoda Dolu';
    const created = addCylinder(
      buildAutoCreateInput(payload.parsed, payload.formatLabel, {
        status: defaultStatus,
        location: operatorProfile.vehicle_plate
      })
    );
    const added = addCylinderToList(created, activeTab, payload.formatLabel);
    return {
      ok: added.ok,
      message: `${created.qr_code} (${created.gas_type}, ${created.water_volume_liters} L) kaydedildi ve ${
        activeTab === 'verilen' ? 'VERİLEN' : 'ALINAN'
      } listesine eklendi`
    };
  };

  const toggleItemCondition = (qrCode: string, direction: FieldDocumentDirection) => {
    setItems((prev) =>
      prev.map((item) =>
        item.qr_code === qrCode && item.direction === direction
          ? { ...item, condition: item.condition === 'Dolu' ? 'Boş' : 'Dolu' }
          : item
      )
    );
  };

  const removeItem = (qrCode: string, direction: FieldDocumentDirection) => {
    setItems((prev) =>
      prev.filter((i) => !(i.qr_code === qrCode && i.direction === direction))
    );
  };

  const handleSave = async () => {
    if (!selectedCustomer) {
      pushToast({
        tone: 'warning',
        title: 'Müşteri Seçilmedi',
        description: 'Kaydetmek için önce üstten bir müşteri seçin.'
      });
      setShowCustomerPicker(true);
      return;
    }
    if (items.length === 0) {
      pushToast({
        tone: 'warning',
        title: 'Tüp Eklenmedi',
        description: 'EKLE veya BARKOD ile en az bir tüp ekleyin.'
      });
      return;
    }
    setSaving(true);
    try {
      await saveFieldDocument({
        doc_type: resolvedType,
        customer_id: selectedCustomer.id,
        customer_code: selectedCustomer.code,
        customer_name: selectedCustomer.name,
        items,
        notes: notes.trim() || undefined
      });
      navigate(`/evrak/${resolvedType}`);
    } finally {
      setSaving(false);
    }
  };

  const customerDocs = useMemo(() => {
    if (!selectedCustomer) return [];
    return documents.filter((d) => d.customer_code === selectedCustomer.code).slice(0, 6);
  }, [documents, selectedCustomer]);

  const customerCylinders = useMemo(() => {
    if (!selectedCustomer) return [];
    const key = selectedCustomer.code.toUpperCase();
    return cylinders.filter((c) => c.location.toUpperCase().includes(key));
  }, [cylinders, selectedCustomer]);

  const typeDocCount = useMemo(
    () => documents.filter((d) => d.doc_type === resolvedType).length,
    [documents, resolvedType]
  );

  const canSave = Boolean(selectedCustomer && items.length > 0);

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title={meta.formTitle}
        subtitle={`Plaka: ${operatorProfile.vehicle_plate} • V:${verilenCount} / A:${alinanCount}`}
        backTo="/"
        rightSlot={
          <button
            type="button"
            onClick={() => navigate(`/evrak/${resolvedType}`)}
            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full bg-white/10 hover:bg-white/18 text-white text-[11px] font-extrabold active:scale-95 transition"
            title="Kayıtlı Evraklar"
          >
            <History className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>{typeDocCount}</span>
          </button>
        }
      />

      <div className="no-print flex-1 px-2.5 pt-1 pb-8 space-y-2.5">
        {/* 1. Müşteri Seçici Bento Kartı */}
        <button
          type="button"
          onClick={() => setShowCustomerPicker(true)}
          className={`w-full text-left rounded-[26px] p-4 flex items-center justify-between gap-3 transition active:scale-[0.99] ${
            selectedCustomer ? 'bg-white text-[#0D0E12]' : 'bg-[#EEF0FA] text-[#0D0E12]'
          }`}
        >
          <div className="min-w-0">
            {selectedCustomer ? (
              <>
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-extrabold text-[#1A3BF5]">
                  <span>{selectedCustomer.code}</span>
                  <span>•</span>
                  <span className="font-sans">{selectedCustomer.city}</span>
                </div>
                <div className="text-[15px] font-extrabold text-[#0D0E12] truncate mt-0.5">
                  {selectedCustomer.name}
                </div>
              </>
            ) : (
              <>
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#1A3BF5]">
                  1. Cari Hesap
                </div>
                <div className="text-[16px] font-extrabold text-[#0D0E12] mt-0.5">
                  Müşteri seçiniz...
                </div>
              </>
            )}
          </div>
          <div className="w-10 h-10 rounded-full bg-[#1A3BF5] text-white grid place-items-center shrink-0 shadow-md shadow-[#1A3BF5]/25">
            <Search className="w-4.5 h-4.5" />
          </div>
        </button>

        {/* 2. 5'li İşlem Komut Bento Kartı: HESAP | EKLE | BARKOD | YAZDIR | KAYDET */}
        <section className="rounded-[26px] bg-white p-2.5 space-y-2.5">
          <div className="grid grid-cols-5 gap-1.5 select-none">
            <button
              type="button"
              onClick={() => {
                if (!selectedCustomer) {
                  setShowCustomerPicker(true);
                } else {
                  setShowAccountModal(true);
                }
              }}
              className="py-2.5 px-1 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              <User className="w-5 h-5 text-[#1A3BF5]" />
              <span className="text-[10px] font-extrabold tracking-wide">HESAP</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCylinderPicker(true)}
              className="py-2.5 px-1 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              <PlusCircle className="w-5 h-5 text-[#1A3BF5]" />
              <span className="text-[10px] font-extrabold tracking-wide">EKLE</span>
            </button>

            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="py-2.5 px-1 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] text-white flex flex-col items-center justify-center gap-1 active:scale-95 transition shadow-md shadow-[#1A3BF5]/30"
            >
              <Barcode className="w-5 h-5" />
              <span className="text-[10px] font-extrabold tracking-wide">BARKOD</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-1 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              <Printer className="w-5 h-5 text-slate-700" />
              <span className="text-[10px] font-extrabold tracking-wide">YAZDIR</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className={`py-2.5 px-1 rounded-2xl text-white flex flex-col items-center justify-center gap-1 active:scale-95 transition disabled:opacity-60 ${
                canSave
                  ? 'bg-[#16A34A] hover:bg-emerald-700 shadow-md shadow-emerald-600/30'
                  : 'bg-[#0D0E12] hover:bg-slate-800'
              }`}
            >
              <Save className={`w-5 h-5 ${canSave ? 'text-white' : 'text-[#4ADE80]'}`} />
              <span className="text-[10px] font-extrabold tracking-wide">
                {saving ? '...' : 'KAYDET'}
              </span>
            </button>
          </div>

          {/* VERİLEN | ALINAN Editorial Segmented Toggle */}
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#0D0E12] text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setActiveTab('verilen')}
              className={`py-2.5 rounded-full text-center transition ${
                activeTab === 'verilen'
                  ? 'bg-white text-[#0D0E12] shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {meta.verilenLabel} ({verilenCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('alinan')}
              className={`py-2.5 rounded-full text-center transition ${
                activeTab === 'alinan'
                  ? 'bg-white text-[#0D0E12] shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {meta.alinanLabel} ({alinanCount})
            </button>
          </div>

          {/* Koşul Filtresi Pill Chips: Tümü / Dolu / Boş */}
          <div className="flex items-center justify-between gap-2 pt-0.5 px-1">
            <div className="flex items-center gap-1.5">
              {(['Tümü', 'Dolu', 'Boş'] as FieldFilterCondition[]).map((cond) => {
                const checked = conditionFilter === cond;
                return (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setConditionFilter(cond)}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition ${
                      checked
                        ? 'bg-[#1A3BF5] text-white'
                        : 'bg-[#EEF0FA] text-slate-700 hover:bg-[#E2E6F7]'
                    }`}
                  >
                    {cond}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-500">
              {visibleItems.length} satır
            </span>
          </div>
        </section>

        {/* 3. Kalem Listesi Bento Alanı */}
        <section className="rounded-[28px] bg-[#EEF0FA] p-3.5 space-y-2.5">
          {visibleItems.length === 0 ? (
            <div className="rounded-[22px] bg-white py-7 px-4 text-center space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-extrabold text-[#0D0E12]">
                  {activeTab === 'verilen' ? 'VERİLEN' : 'ALINAN'} listesinde henüz tüp yok
                </p>
                <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                  Hemen barkod/QR okutarak veya stok listesinden seçerek tüp ekleyin.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25 active:scale-95 transition"
                >
                  <Barcode className="w-4 h-4" />
                  Barkod Okut
                </button>
                <button
                  type="button"
                  onClick={() => setShowCylinderPicker(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EEF0FA] text-[#0D0E12] text-xs font-extrabold active:scale-95 transition"
                >
                  <PlusCircle className="w-4 h-4 text-[#1A3BF5]" />
                  Listeden Seç
                </button>
              </div>
            </div>
          ) : (
            visibleItems.map((item) => {
              const safetyWarning =
                item.direction === 'verilen' && (item.has_anomaly || item.condition === 'Boş');
              return (
                <div
                  key={`${item.qr_code}-${item.direction}`}
                  className={`rounded-[22px] p-3.5 bg-white shadow-2xs space-y-2 border ${
                    safetyWarning ? 'border-red-400 ring-1 ring-red-200' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={item.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                            {item.qr_code}
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#EEF0FA] text-slate-700">
                            {item.water_volume_liters} L
                          </span>
                          {item.scan_format && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#1A3BF5]/10 text-[#1A3BF5]">
                              {item.scan_format}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate mt-0.5">
                          {item.gas_type} • <strong>{item.reading_summary}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleItemCondition(item.qr_code, item.direction)}
                        title="Dolu / Boş durumunu değiştir"
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                          item.condition === 'Dolu'
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {item.condition}
                      </button>
                      <Link
                        to={`/t/${encodeURIComponent(item.qr_code)}`}
                        className="w-8 h-8 rounded-full bg-[#EEF0FA] text-[#0D0E12] hover:text-[#1A3BF5] grid place-items-center"
                        title="Tüp Detay & Fizik Kartı"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeItem(item.qr_code, item.direction)}
                        className="w-8 h-8 rounded-full bg-red-50 text-red-600 grid place-items-center"
                        aria-label="Kaldır"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {safetyWarning && (
                    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] font-bold text-red-800 flex items-center gap-1.5">
                      {item.has_anomaly ? (
                        <>
                          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                          <span>Sızıntı uyarılı tüp — müşteriye vermeden kontrol edin!</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Boş tüp VERİLEN sekmesinde — gerekirse ALINAN sekmesine ekleyin.</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Evrak Notu */}
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="İsteğe bağlı teslimat / şantiye notu..."
            className="w-full px-4 py-3 rounded-2xl bg-white border border-slate-200/80 text-xs font-medium text-[#0D0E12] placeholder:text-slate-400 focus:border-[#1A3BF5] outline-none"
          />
        </section>
      </div>

      {/* Yazdırma Görünümü (Print CSS ile YAZDIR butonunda çıkar) */}
      <div className="hidden print-only receipt-print-sheet p-4 space-y-3 text-slate-900">
        <div className="border-b-2 border-slate-900 pb-2 flex justify-between items-start">
          <div>
            <h2 className="text-lg font-extrabold">TüpTakip Mobil — {meta.formTitle}</h2>
            <p className="text-xs">
              Operatör: {operatorProfile.name} - {operatorProfile.branch} | Plaka:{' '}
              {operatorProfile.vehicle_plate}
            </p>
          </div>
          <div className="text-right text-xs">
            <div>Tarih: {new Date().toLocaleString('tr-TR')}</div>
            <div>
              Verilen: {verilenCount} / Alınan: {alinanCount}
            </div>
          </div>
        </div>
        <div className="text-sm font-bold">
          Cari: {selectedCustomer ? `${selectedCustomer.code} - ${selectedCustomer.name}` : 'Seçilmedi'}
        </div>
        <table className="w-full text-xs border-collapse border border-slate-400">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 p-1.5 text-left">Yön</th>
              <th className="border border-slate-400 p-1.5 text-left">Tüp Kodu</th>
              <th className="border border-slate-400 p-1.5 text-left">Gaz Türü</th>
              <th className="border border-slate-400 p-1.5 text-left">Durum / Ölçüm</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, idx) => (
              <tr key={`${i.qr_code}-${idx}`}>
                <td className="border border-slate-400 p-1.5 font-bold">
                  {i.direction === 'verilen' ? 'VERİLEN' : 'ALINAN'}
                </td>
                <td className="border border-slate-400 p-1.5 font-mono">{i.qr_code}</td>
                <td className="border border-slate-400 p-1.5">
                  {i.gas_type} ({i.water_volume_liters} L)
                </td>
                <td className="border border-slate-400 p-1.5">
                  {i.condition} — {i.reading_summary}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 1. Müşteri Seçici Modalı */}
      {showCustomerPicker && (
        <div className="no-print fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[88dvh] flex flex-col">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-sm">Müşteri / Cari Seçin</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomerForm((v) => !v)}
                  className="px-3 py-1.5 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Yeni Cari
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomerPicker(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white grid place-items-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showNewCustomerForm ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCustName.trim()) return;
                  const created = await addCustomer({
                    code: newCustCode.trim() || undefined,
                    name: newCustName.trim(),
                    category: newCustCat,
                    city: newCustCity.trim(),
                    phone: newCustPhone.trim()
                  });
                  setSelectedCustomer(created);
                  setShowNewCustomerForm(false);
                  setShowCustomerPicker(false);
                  setNewCustCode('');
                  setNewCustName('');
                  setNewCustPhone('');
                }}
                className="p-5 space-y-3 overflow-y-auto"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Cari Kodu (Opsiyonel)
                    </label>
                    <input
                      type="text"
                      value={newCustCode}
                      onChange={(e) => setNewCustCode(e.target.value)}
                      placeholder="Cari kodu (opsiyonel)"
                      className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-xs font-mono uppercase outline-none focus:border-[#1A3BF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Sektör</label>
                    <select
                      value={newCustCat}
                      onChange={(e) => setNewCustCat(e.target.value as Customer['category'])}
                      className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-xs font-bold outline-none focus:border-[#1A3BF5]"
                    >
                      <option value="Endüstriyel">Endüstriyel</option>
                      <option value="Medikal">Medikal</option>
                      <option value="Bireysel">Bireysel</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Firma / Kişi Adı *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="Firma veya kişi adı girin"
                    className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-xs font-bold uppercase outline-none focus:border-[#1A3BF5]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">İlçe / Şehir</label>
                    <input
                      type="text"
                      value={newCustCity}
                      onChange={(e) => setNewCustCity(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-xs outline-none focus:border-[#1A3BF5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Telefon</label>
                    <input
                      type="tel"
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      placeholder="05XX..."
                      className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-xs outline-none focus:border-[#1A3BF5]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-2xl bg-[#1A3BF5] text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25"
                >
                  Cariyi Kaydet ve Seç
                </button>
              </form>
            ) : (
              <>
                <div className="p-3.5 border-b border-slate-100">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Cari kodu, firma veya kişi adı ara..."
                      className="w-full pl-10 pr-3 py-2.5 rounded-full border border-slate-200 bg-[#EEF0FA]/60 text-xs font-semibold outline-none focus:border-[#1A3BF5] focus:bg-white"
                    />
                  </div>
                </div>
                <div className="overflow-y-auto divide-y divide-slate-100">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-6 text-center space-y-2">
                      <p className="text-xs font-bold text-slate-600">
                        {customers.length === 0
                          ? 'Henüz kayıtlı cari hesap yok'
                          : 'Aramanızla eşleşen cari bulunamadı'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowNewCustomerForm(true)}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Yeni Cari Ekle
                      </button>
                    </div>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(c);
                          setShowCustomerPicker(false);
                        }}
                        className="w-full text-left px-4 py-3.5 hover:bg-[#EEF0FA]/60 active:bg-[#EEF0FA] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono font-extrabold text-[#1A3BF5]">
                            {c.code} • {c.category}
                          </div>
                          <div className="text-xs font-extrabold text-[#0D0E12] truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-500">{c.city}</div>
                        </div>
                        {selectedCustomer?.id === c.id && (
                          <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                        )}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. HESAP (Cari Zimmet & Özet) Modalı */}
      {showAccountModal && selectedCustomer && (
        <div className="no-print fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[85dvh] flex flex-col">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="font-extrabold text-sm">Cari Hesap &amp; Tüp Zimmeti</h2>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 text-white grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="rounded-2xl bg-[#EEF0FA] p-3.5 space-y-1">
                <div className="text-xs font-mono font-extrabold text-[#1A3BF5]">
                  {selectedCustomer.code} ({selectedCustomer.category})
                </div>
                <div className="text-sm font-extrabold text-[#0D0E12]">{selectedCustomer.name}</div>
                <div className="flex flex-wrap gap-3 text-xs text-slate-600 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> {selectedCustomer.city}
                  </span>
                  {selectedCustomer.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> {selectedCustomer.phone}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-2xl bg-[#EEF0FA] p-3">
                  <div className="text-base font-black text-[#0D0E12] tabular-nums">
                    {formatTR(selectedCustomer.balance_tl, 0)} ₺
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Cari Bakiye</div>
                </div>
                <div className="rounded-2xl bg-[#1A3BF5] text-white p-3">
                  <div className="text-base font-black tabular-nums">
                    {customerCylinders.length}
                  </div>
                  <div className="text-[11px] font-bold text-blue-100">Zimmetli Tüp</div>
                </div>
              </div>

              {customerCylinders.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-extrabold text-slate-700">Müşterideki Aktif Tüpler</h3>
                  {customerCylinders.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono font-bold">{c.qr_code}</span>
                      <span className="text-slate-600">{c.gas_type}</span>
                      <span className="font-bold text-[#0D0E12]">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {customerDocs.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-extrabold text-slate-700">Son Evraklar</h3>
                  {customerDocs.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-[#EEF0FA]/60 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono font-bold text-[#0D0E12]">{d.doc_no}</span>
                      <span className="text-[11px] font-bold text-[#1A3BF5]">
                        V:{d.verilen_count} / A:{d.alinan_count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. EKLE (Stoktan Tüp Seçici) Modalı */}
      {showCylinderPicker && (
        <div className="no-print fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[86dvh] flex flex-col">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-extrabold text-sm">
                  {activeTab === 'verilen' ? 'VERİLEN' : 'ALINAN'} Listesine Tüp Ekle
                </h2>
                <p className="text-[11px] text-slate-400">Filtre: {conditionFilter}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCylinderPicker(false)}
                className="w-8 h-8 rounded-full bg-white/10 text-white grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 border-b border-slate-100">
              <input
                type="text"
                value={cylSearch}
                onChange={(e) => setCylSearch(e.target.value)}
                placeholder="Tüp kodu, gaz türü veya lokasyon ara..."
                className="w-full px-4 py-2.5 rounded-full border border-slate-200 bg-[#EEF0FA]/60 text-xs font-semibold outline-none focus:border-[#1A3BF5] focus:bg-white"
              />
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100">
              {pickerCylinders.map((cyl) => {
                const telemetry = computeLiveTelemetry(cyl);
                const alreadyIn = items.some(
                  (i) => i.qr_code === cyl.qr_code && i.direction === activeTab
                );
                return (
                  <button
                    key={cyl.id}
                    type="button"
                    disabled={alreadyIn}
                    onClick={() => {
                      const res = addCylinderToList(cyl, activeTab);
                      if (res.ok) {
                        pushToast({ tone: 'success', title: res.message });
                      }
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[#EEF0FA]/60 disabled:opacity-45 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={cyl.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                            {cyl.qr_code}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EEF0FA] font-bold text-slate-700">
                            {cyl.status}
                          </span>
                          {cyl.has_anomaly && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 font-extrabold text-red-700">
                              Sızıntı!
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          {cyl.gas_type} • {cyl.location} • %{Math.round(telemetry.fillPercent)}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#1A3BF5] shrink-0">
                      {alreadyIn ? 'Eklendi' : '+ Ekle'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 4. BARKOD — Canlı Çoklu Format Kamera Tarayıcı Modalı */}
      <OpticalScannerModal
        open={showScanner}
        title={`${activeTab === 'verilen' ? 'VERİLEN' : 'ALINAN'} İçin Kod Okut`}
        subtitle="QR, Data Matrix, Code 128, Code 39 ve EAN-13 — seri okuma açık"
        continuous
        onScan={handleOpticalScan}
        onClose={() => setShowScanner(false)}
      />
    </div>
  );
};
