import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  ArrowRightLeft,
  Barcode,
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
import { buildAutoCreateInput } from '../lib/barcodeParser';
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
  const {
    cylinders,
    getByQr,
    addCylinder: createCylinder,
    recordOpticalScan,
    pushToast
  } = useCylinders();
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
    if (found) {
      recordOpticalScan(found.qr_code, payload.raw_qr_value, payload.formatLabel);
      return addCylinder(found, payload.formatLabel);
    }

    const created = createCylinder(
      buildAutoCreateInput(payload.parsed, payload.formatLabel, {
        status: conditionFilter === 'Boş' ? 'Boş' : 'Depoda Dolu',
        location: sourceLocation
      })
    );
    const added = addCylinder(created, payload.formatLabel);
    return {
      ok: added.ok,
      message: `${created.qr_code} (${created.gas_type}, ${created.water_volume_liters} L) kaydedildi ve transfer listesine eklendi`
    };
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
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title="Depo Transfer"
        subtitle={`${items.length} tüp kuyrukta`}
        backTo="/"
        rightSlot={
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-label="Transfer Geçmişi"
            className={`w-10 h-10 rounded-full grid place-items-center transition ${
              showHistory ? 'bg-[#1A3BF5] text-white' : 'bg-white/10 text-white'
            }`}
          >
            <History className="w-4.5 h-4.5" />
          </button>
        }
      />

      <div className="no-print flex-1 px-2.5 pt-1 pb-6 space-y-2.5">
        {/* 1. Elektrik Kobalt Rota Kartı (Kaynak ⇄ Hedef) */}
        <section className="rounded-[28px] bg-[#1A3BF5] text-white p-4 space-y-3 shadow-[0_12px_30px_rgba(26,59,245,0.3)]">
          <div className="flex items-center justify-between text-[11px] font-bold text-blue-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
              Transfer Rotası
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-white font-extrabold tabular-nums">
              Toplam: {items.length} Tüp
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setLocationPickerFor('source')}
              className="flex-1 text-left rounded-2xl bg-white/12 hover:bg-white/18 px-3.5 py-2.5 transition min-w-0"
            >
              <div className="text-[10px] uppercase tracking-wider text-blue-100 font-bold">
                Kaynak
              </div>
              <div className="text-[15px] font-extrabold font-mono truncate mt-0.5">
                {sourceLocation}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceLocation(targetLocation);
                setTargetLocation(sourceLocation);
              }}
              title="Kaynak ve Hedefi Değiştir"
              className="w-10 h-10 rounded-full bg-white text-[#1A3BF5] grid place-items-center shrink-0 shadow-md active:scale-95 transition"
            >
              <ArrowRightLeft className="w-4.5 h-4.5 stroke-[2.5]" />
            </button>

            <button
              type="button"
              onClick={() => setLocationPickerFor('target')}
              className="flex-1 text-right rounded-2xl bg-white/12 hover:bg-white/18 px-3.5 py-2.5 transition min-w-0"
            >
              <div className="text-[10px] uppercase tracking-wider text-blue-100 font-bold">
                Hedef
              </div>
              <div className="text-[15px] font-extrabold truncate mt-0.5">{targetLocation}</div>
            </button>
          </div>
        </section>

        {/* 2. 4'lü İşlem Komut Deck & Filtreler */}
        <section className="rounded-[26px] bg-white p-2.5 space-y-2.5">
          <div className="grid grid-cols-4 gap-1.5 select-none">
            <button
              type="button"
              onClick={() => setShowCylinderPicker(true)}
              className="py-2.5 px-1 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              <PlusCircle className="w-5 h-5 text-[#1A3BF5]" />
              <span className="text-[10.5px] font-extrabold">EKLE</span>
            </button>

            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="py-2.5 px-1 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] text-white flex flex-col items-center justify-center gap-1 active:scale-95 transition shadow-md shadow-[#1A3BF5]/25"
            >
              <Barcode className="w-5 h-5" />
              <span className="text-[10.5px] font-extrabold">BARKOD</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-1 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] flex flex-col items-center justify-center gap-1 active:scale-95 transition"
            >
              <Printer className="w-5 h-5 text-slate-700" />
              <span className="text-[10.5px] font-extrabold">YAZDIR</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveTransfer()}
              className="py-2.5 px-1 rounded-2xl bg-[#0D0E12] hover:bg-slate-800 text-white flex flex-col items-center justify-center gap-1 active:scale-95 transition disabled:opacity-60"
            >
              <Save className="w-5 h-5 text-[#4ADE80]" />
              <span className="text-[10.5px] font-extrabold">{saving ? '...' : 'KAYDET'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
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
            <span className="text-[11px] font-bold text-slate-500">
              {visibleItems.length} seçili
            </span>
          </div>
        </section>

        {/* 3. Transfer Kuyruğu Bento */}
        <section className="rounded-[28px] bg-[#EEF0FA] p-3.5 space-y-2.5">
          {visibleItems.length === 0 ? (
            <div className="rounded-[22px] bg-white py-8 px-4 text-center space-y-1.5">
              <p className="text-xs font-extrabold text-[#0D0E12]">Transfer listesi boş</p>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                <strong>BARKOD</strong> ile tüp etiketlerini seri okutun veya <strong>EKLE</strong>{' '}
                ile tüp seçip <strong>KAYDET</strong>&apos;e basın.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.qr_code}
                className="rounded-[22px] bg-white p-3.5 shadow-2xs flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GasBadge gasType={item.gas_type} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                        {item.qr_code}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EEF0FA] text-slate-700">
                        {item.condition}
                      </span>
                      {item.has_anomaly && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 inline-flex items-center gap-0.5">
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
                    className="w-8 h-8 rounded-full bg-[#EEF0FA] text-[#0D0E12] grid place-items-center"
                    title="Tüp Detayı"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => prev.filter((i) => i.qr_code !== item.qr_code))
                    }
                    className="w-8 h-8 rounded-full bg-red-50 text-red-600 grid place-items-center"
                    aria-label="Kaldır"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* 4. Son Depo Transferleri Bento */}
        {(showHistory || transfers.length > 0) && (
          <section className="rounded-[28px] bg-white p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-extrabold text-[#0D0E12]"
            >
              <span className="flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-[#1A3BF5]" />
                Son Depo Transferleri ({transfers.length})
              </span>
              <span className="text-[11px] font-extrabold text-[#1A3BF5]">
                {showHistory ? 'Gizle' : 'Göster'}
              </span>
            </button>

            {showHistory &&
              transfers.slice(0, 8).map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl bg-[#EEF0FA]/70 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-[#0D0E12]">{t.doc_no}</span>
                    <span className="text-[10.5px] text-slate-500">
                      {formatTimestampTR(t.created_at)}
                    </span>
                  </div>
                  <div className="font-bold text-[#1A3BF5] flex items-center gap-1.5 flex-wrap">
                    <span>{t.source_location}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>{t.target_location}</span>
                    <span className="ml-auto px-2.5 py-0.5 rounded-full bg-white text-[#0D0E12] text-[10.5px] font-extrabold">
                      {t.total_count} Tüp
                    </span>
                  </div>
                </div>
              ))}
          </section>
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
              <strong>{i.qr_code}</strong> — {i.gas_type} ({i.water_volume_liters} L) [{i.condition}{' '}
              — {i.reading_summary}]
            </li>
          ))}
        </ul>
      </div>

      {/* Kaynak / Hedef Depo Seçici Modalı */}
      {locationPickerFor && (
        <div className="no-print fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[80dvh] flex flex-col">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="font-extrabold text-sm">
                {locationPickerFor === 'source'
                  ? 'Kaynak Depo / Araç Seçin'
                  : 'Hedef Depo / Araç Seçin'}
              </h2>
              <button
                type="button"
                onClick={() => setLocationPickerFor(null)}
                className="w-8 h-8 rounded-full bg-white/10 text-white grid place-items-center"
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
                  className="w-full text-left px-5 py-3.5 text-sm font-bold text-[#0D0E12] hover:bg-[#EEF0FA]/70 flex items-center justify-between"
                >
                  <span>{loc}</span>
                  {((locationPickerFor === 'source' && loc === sourceLocation) ||
                    (locationPickerFor === 'target' && loc === targetLocation)) && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#1A3BF5] text-white text-[11px] font-extrabold">
                      Seçili
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Stoktan Tüp Seçici Modalı */}
      {showCylinderPicker && (
        <div className="no-print fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[85dvh] flex flex-col">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="font-extrabold text-sm">
                Transfer Edilecek Tüp Seç ({conditionFilter})
              </h2>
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
                placeholder="Tüp kodu, gaz veya konum ara..."
                className="w-full px-4 py-2.5 rounded-full border border-slate-200 bg-[#EEF0FA]/60 text-xs font-semibold outline-none focus:border-[#1A3BF5] focus:bg-white"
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
                    className="w-full text-left px-4 py-3 hover:bg-[#EEF0FA]/60 disabled:opacity-45 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={cyl.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="font-mono font-extrabold text-xs text-[#0D0E12]">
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
                    <span className="text-xs font-extrabold text-[#1A3BF5] shrink-0">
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
