import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  ArrowRightLeft,
  Barcode,
  ChevronRight,
  ExternalLink,
  History,
  PlusCircle,
  Printer,
  Save,
  Trash2,
  X
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { OpticalScannerModal, OpticalScanResultPayload } from '../components/OpticalScannerModal';
import { useCylinders } from '../store/CylinderContext';
import { useField } from '../store/FieldContext';
import { computeLiveTelemetry, formatTimestampTR, formatTR } from '../lib/physics';
import { Cylinder, OpticalFormatLabel } from '../types/cylinder';
import {
  DEPOT_AND_VEHICLE_LOCATIONS,
  DepotTransferItem,
  FieldFilterCondition
} from '../types/field';

function toTransferItem(cyl: Cylinder, scanFormat?: OpticalFormatLabel): DepotTransferItem {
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
    condition,
    fill_percent: Math.round(telemetry.fillPercent),
    reading_summary: readingSummary,
    has_anomaly: Boolean(cyl.has_anomaly),
    scan_format: scanFormat ?? cyl.last_scan_format
  };
}

export const DepotTransferPage: React.FC = () => {
  const { cylinders, getByQr, recordOpticalScan, pushToast } = useCylinders();
  const { operatorProfile, transfers, saveDepotTransfer } = useField();

  const [sourceLocation, setSourceLocation] = useState<string>(operatorProfile.vehicle_plate);
  const [targetLocation, setTargetLocation] = useState<string>(operatorProfile.default_depot);
  const [conditionFilter, setConditionFilter] = useState<FieldFilterCondition>('Dolu');
  const [items, setItems] = useState<DepotTransferItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [locationPickerFor, setLocationPickerFor] = useState<'source' | 'target' | null>(null);
  const [showCylinderPicker, setShowCylinderPicker] = useState(false);
  const [cylSearch, setCylSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const allLocations = useMemo(() => {
    const set = new Set<string>([
      operatorProfile.vehicle_plate,
      ...DEPOT_AND_VEHICLE_LOCATIONS,
      ...cylinders.map((c) => c.location)
    ]);
    return Array.from(set).filter(Boolean);
  }, [operatorProfile.vehicle_plate, cylinders]);

  const visibleItems = useMemo(
    () =>
      items.filter((i) => {
        if (conditionFilter !== 'Tümü' && i.condition !== conditionFilter) return false;
        return true;
      }),
    [items, conditionFilter]
  );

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

  const addCylinder = (
    cyl: Cylinder,
    scanFormat?: OpticalFormatLabel
  ): { ok: boolean; message: string } => {
    if (items.some((i) => i.qr_code === cyl.qr_code)) {
      return { ok: false, message: `${cyl.qr_code} zaten transfer listesinde.` };
    }
    setItems((prev) => [toTransferItem(cyl, scanFormat), ...prev]);
    return { ok: true, message: `${cyl.qr_code} transfer listesine eklendi` };
  };

  const handleOpticalScan = (payload: OpticalScanResultPayload) => {
    const found = getByQr(payload.normalizedCode) ?? getByQr(payload.raw_qr_value);
    if (!found) {
      return { ok: false, message: `${payload.normalizedCode} envanterde bulunamadı.` };
    }
    recordOpticalScan(found.qr_code, payload.raw_qr_value, payload.formatLabel);
    return addCylinder(found, payload.formatLabel);
  };

  const handleSaveTransfer = async () => {
    if (sourceLocation === targetLocation) {
      pushToast({
        tone: 'warning',
        title: 'Hedef Depo Farklı Olmalı',
        description: 'Kaynak ve hedef konum aynı seçilmiş.'
      });
      return;
    }
    if (items.length === 0) {
      pushToast({
        tone: 'warning',
        title: 'Tüp Eklenmedi',
        description: 'EKLE veya BARKOD ile transfer edilecek tüpleri seçin.'
      });
      return;
    }
    setSaving(true);
    try {
      await saveDepotTransfer({
        source_location: sourceLocation,
        target_location: targetLocation,
        items
      });
      setItems([]);
      setShowHistory(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F5]">
      <MobileHeader
        title="Depo Transfer"
        backTo="/"
        rightSlot={
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-label="Transfer Geçmişi"
            className="w-9 h-9 rounded-full bg-white text-[#F05A14] grid place-items-center shadow-xs"
          >
            <History className="w-5 h-5" />
          </button>
        }
      />

      {/* 4'lü Turuncu İşlem Araç Çubuğu: EKLE | BARKOD | YAZDIR | KAYDET (Screenshot 2) */}
      <div className="no-print grid grid-cols-4 bg-[#F56A18] text-white select-none">
        <button
          type="button"
          onClick={() => setShowCylinderPicker(true)}
          className="py-3.5 px-1 flex flex-col items-center justify-center gap-1 bg-[#F56A18] hover:brightness-105 active:brightness-90 border-r border-white/10"
        >
          <PlusCircle className="w-8 h-8 fill-white text-[#F56A18]" />
          <span className="text-[11px] font-bold tracking-wide">EKLE</span>
        </button>

        <button
          type="button"
          onClick={() => setShowScanner(true)}
          className="py-3.5 px-1 flex flex-col items-center justify-center gap-1 bg-[#F56A18] hover:brightness-105 active:brightness-90 border-r border-white/10"
        >
          <Barcode className="w-8 h-8" />
          <span className="text-[11px] font-bold tracking-wide">BARKOD</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="py-3.5 px-1 flex flex-col items-center justify-center gap-1 bg-[#F56A18] hover:brightness-105 active:brightness-90 border-r border-white/10"
        >
          <Printer className="w-8 h-8" />
          <span className="text-[11px] font-bold tracking-wide">YAZDIR</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveTransfer()}
          className="py-3.5 px-1 flex flex-col items-center justify-center gap-1 bg-[#E53E08] hover:brightness-105 active:brightness-90 border-t-[3px] border-yellow-300 disabled:opacity-60"
        >
          <Save className="w-8 h-8" />
          <span className="text-[11px] font-bold tracking-wide">
            {saving ? '...' : 'KAYDET'}
          </span>
        </button>
      </div>

      {/* Kırmızı Kaynak > Hedef Transfer Şeridi (Screenshot 2: 34FIU772  >  Hedef) */}
      <div className="no-print bg-white p-1.5">
        <div className="bg-[#E02401] text-white rounded-[2px] flex items-center justify-between px-2 py-2.5 gap-1">
          <button
            type="button"
            onClick={() => setLocationPickerFor('source')}
            className="flex-1 text-left px-2 py-1 rounded hover:bg-white/10 transition min-w-0"
          >
            <div className="text-[10px] uppercase tracking-wider text-red-100/90 font-semibold">
              Kaynak
            </div>
            <div className="text-[16px] font-extrabold font-mono truncate">{sourceLocation}</div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSourceLocation(targetLocation);
              setTargetLocation(sourceLocation);
            }}
            title="Kaynak ve Hedefi Değiştir"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center shrink-0 active:scale-95"
          >
            <ChevronRight className="w-6 h-6 text-white stroke-[3]" />
          </button>

          <button
            type="button"
            onClick={() => setLocationPickerFor('target')}
            className="flex-1 text-right px-2 py-1 rounded hover:bg-white/10 transition min-w-0"
          >
            <div className="text-[10px] uppercase tracking-wider text-red-100/90 font-semibold">
              Hedef
            </div>
            <div className="text-[16px] font-extrabold truncate">{targetLocation}</div>
          </button>
        </div>
      </div>

      {/* Toplam Sayaç Şeridi */}
      <div className="no-print bg-[#EA510E] text-white px-4 py-1.5 flex items-center justify-between text-[13.5px] font-bold">
        <span>Toplam : {items.length}</span>
        <span className="text-xs font-semibold text-orange-100">
          {sourceLocation} → {targetLocation}
        </span>
      </div>

      {/* Radyo Filtre: Tümü / Dolu / Boş (Screenshot 2'de Dolu varsayılan) */}
      <div className="no-print bg-[#FA8C16] px-4 py-2.5 flex items-center gap-6 text-[14px] font-semibold text-slate-950">
        {(['Tümü', 'Dolu', 'Boş'] as FieldFilterCondition[]).map((cond) => {
          const checked = conditionFilter === cond;
          return (
            <button
              key={cond}
              type="button"
              onClick={() => setConditionFilter(cond)}
              className="inline-flex items-center gap-2 focus:outline-none"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 grid place-items-center transition ${
                  checked ? 'border-sky-600 bg-sky-100' : 'border-slate-900/75 bg-transparent'
                }`}
              >
                {checked && <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />}
              </span>
              <span>{cond}</span>
            </button>
          );
        })}
      </div>

      {/* Transfer Kuyruğu veya Geçmiş */}
      <div className="no-print flex-1 p-3 space-y-2.5">
        {visibleItems.length === 0 ? (
          <div className="py-8 text-center space-y-2 text-slate-500">
            <p className="text-xs font-bold">Transfer listesi boş</p>
            <p className="text-[11px] max-w-xs mx-auto">
              <strong>BARKOD</strong> ile tüp etiketlerini seri okutun veya <strong>EKLE</strong> ile
              tüp seçip <strong>KAYDET</strong>&apos;e basın.
            </p>
          </div>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.qr_code}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GasBadge gasType={item.gas_type} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-xs text-slate-900">
                      {item.qr_code}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {item.condition}
                    </span>
                    {item.has_anomaly && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 inline-flex items-center gap-0.5">
                        <AlertOctagon className="w-3 h-3" /> Sızıntı
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5">
                    {item.gas_type} • {item.reading_summary}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  to={`/t/${encodeURIComponent(item.qr_code)}`}
                  className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                  title="Tüp Detayı"
                >
                  <ExternalLink className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((i) => i.qr_code !== item.qr_code))}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600"
                  aria-label="Kaldır"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}

        {/* Son Depo Transferleri */}
        {(showHistory || transfers.length > 0) && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-extrabold text-slate-600"
            >
              <span className="flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#F05A14]" />
                Son Depo Transferleri ({transfers.length})
              </span>
              <span className="text-[11px] text-[#F05A14]">{showHistory ? 'Gizle' : 'Göster'}</span>
            </button>
            {showHistory &&
              transfers.slice(0, 8).map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">{t.doc_no}</span>
                    <span className="text-[11px] text-slate-500">
                      {formatTimestampTR(t.created_at)}
                    </span>
                  </div>
                  <div className="font-bold text-[#F05A14] flex items-center gap-1.5">
                    <span>{t.source_location}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>{t.target_location}</span>
                    <span className="ml-auto px-2 py-0.5 rounded bg-orange-50 text-orange-800 text-[10.5px]">
                      {t.total_count} Tüp
                    </span>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Yazdırma Görünümü */}
      <div className="hidden print-only receipt-print-sheet p-4 space-y-3 text-slate-900">
        <h2 className="text-lg font-extrabold border-b-2 border-slate-900 pb-2">
          TüpTakip Mobil — Depo Transfer Fişi
        </h2>
        <div className="text-xs space-y-0.5">
          <div>
            <strong>Rota:</strong> {sourceLocation} → {targetLocation}
          </div>
          <div>
            <strong>Operatör:</strong> {operatorProfile.name} - {operatorProfile.branch} |{' '}
            <strong>Tarih:</strong> {new Date().toLocaleString('tr-TR')}
          </div>
          <div>
            <strong>Toplam Tüp:</strong> {items.length}
          </div>
        </div>
        <ul className="text-xs list-disc pl-5 space-y-1">
          {items.map((i) => (
            <li key={i.qr_code}>
              <strong>{i.qr_code}</strong> — {i.gas_type} ({i.water_volume_liters} L) [{i.condition} —{' '}
              {i.reading_summary}]
            </li>
          ))}
        </ul>
      </div>

      {/* Kaynak / Hedef Depo Seçici Modalı */}
      {locationPickerFor && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl max-h-[80dvh] flex flex-col">
            <div className="bg-[#E02401] text-white px-4 py-3 flex items-center justify-between">
              <h2 className="font-bold text-sm">
                {locationPickerFor === 'source' ? 'Kaynak Depo / Araç Seçin' : 'Hedef Depo / Araç Seçin'}
              </h2>
              <button
                type="button"
                onClick={() => setLocationPickerFor(null)}
                className="w-8 h-8 rounded-full bg-white text-[#E02401] grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100">
              {allLocations.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    if (locationPickerFor === 'source') setSourceLocation(loc);
                    else setTargetLocation(loc);
                    setLocationPickerFor(null);
                  }}
                  className="w-full text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-orange-50 flex items-center justify-between"
                >
                  <span>{loc}</span>
                  {((locationPickerFor === 'source' && loc === sourceLocation) ||
                    (locationPickerFor === 'target' && loc === targetLocation)) && (
                    <span className="text-xs font-extrabold text-[#F05A14]">Seçili</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Stoktan Tüp Seçici Modalı */}
      {showCylinderPicker && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl max-h-[85dvh] flex flex-col">
            <div className="bg-[#F05A14] text-white px-4 py-3 flex items-center justify-between">
              <h2 className="font-bold text-sm">Transfer Edilecek Tüp Seç ({conditionFilter})</h2>
              <button
                type="button"
                onClick={() => setShowCylinderPicker(false)}
                className="w-8 h-8 rounded-full bg-white text-[#F05A14] grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-200">
              <input
                type="text"
                value={cylSearch}
                onChange={(e) => setCylSearch(e.target.value)}
                placeholder="Tüp kodu, gaz veya konum ara..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold outline-none focus:border-[#F05A14]"
              />
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100">
              {pickerCylinders.map((cyl) => {
                const alreadyIn = items.some((i) => i.qr_code === cyl.qr_code);
                const telemetry = computeLiveTelemetry(cyl);
                return (
                  <button
                    key={cyl.id}
                    type="button"
                    disabled={alreadyIn}
                    onClick={() => {
                      const res = addCylinder(cyl);
                      if (res.ok) pushToast({ tone: 'success', title: res.message });
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-orange-50 disabled:opacity-45 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={cyl.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="font-mono font-extrabold text-xs text-slate-900">
                          {cyl.qr_code}{' '}
                          <span className="font-sans font-semibold text-slate-500">
                            • {cyl.location}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          {cyl.gas_type} • %{Math.round(telemetry.fillPercent)} • {cyl.status}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#F05A14] shrink-0">
                      {alreadyIn ? 'Listede' : '+ Ekle'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Barkod / QR / Data Matrix Kamera Tarayıcı Modalı */}
      <OpticalScannerModal
        open={showScanner}
        title="Depo Transfer — Kod Okut"
        subtitle={`${sourceLocation} → ${targetLocation} transferine seri tüp ekle`}
        continuous
        onScan={handleOpticalScan}
        onClose={() => setShowScanner(false)}
      />
    </div>
  );
};
