import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  ChevronDown,
  Download,
  ExternalLink,
  PackageCheck,
  Plus,
  PlusCircle,
  Printer,
  QrCode,
  RotateCcw,
  Square,
  Trash2,
  Truck,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import {
  ALL_GAS_TYPES,
  CylinderStatus,
  GAS_SPECS,
  GasType,
  OpticalFormatLabel,
  PRESET_LOCATIONS,
  STANDARD_VOLUMES
} from '../types/cylinder';
import { computeLiveTelemetry, formatTR } from '../lib/physics';
import { estimateTareWeight } from '../lib/barcodeParser';
import { GasBadge } from '../components/GasBadge';
import { MobileHeader } from '../components/MobileHeader';
import { shareCsvNative } from '../lib/nativeBridge';

const QrLabelGrid = lazy(() =>
  import('../components/QrLabelGrid').then((m) => ({ default: m.QrLabelGrid }))
);

type AdminTab = 'inventory' | 'labels' | 'refill';

export const AdminPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AdminTab) || 'inventory';
  const [activeTab, setActiveTab] = useState<AdminTab>(
    ['inventory', 'labels', 'refill'].includes(initialTab) ? initialTab : 'inventory'
  );

  const {
    cylinders,
    addCylinder,
    deleteCylinder,
    markAsFullInStock,
    bulkRestockEmpty,
    resetSeedData,
    pushToast
  } = useCylinders();

  const [showAddForm, setShowAddForm] = useState<boolean>(() =>
    Boolean(searchParams.get('prefill_qr'))
  );
  const [gasType, setGasType] = useState<GasType>('O2 (Medikal Oksijen)');
  const [volumeL, setVolumeL] = useState<number>(40);
  const [maxBar, setMaxBar] = useState<number>(200);
  const [tareKg, setTareKg] = useState<number>(52.0);
  const [zFactor, setZFactor] = useState<number>(0.93);
  const [status, setStatus] = useState<CylinderStatus>('Depoda Dolu');
  const [location, setLocation] = useState<string>('Ana Depo');
  const [customQr, setCustomQr] = useState<string>(() => searchParams.get('prefill_qr') ?? '');
  const [rawScannedQr, setRawScannedQr] = useState<string | undefined>(
    () => searchParams.get('prefill_raw') ?? undefined
  );
  const [prefillFormat, setPrefillFormat] = useState<OpticalFormatLabel | undefined>(
    () => (searchParams.get('prefill_format') as OpticalFormatLabel | null) ?? undefined
  );
  const [notes, setNotes] = useState<string>(() => searchParams.get('prefill_notes') ?? '');

  const [selectedQrs, setSelectedQrs] = useState<string[]>(() => cylinders.map((c) => c.qr_code));
  const [includeCriticalInRefill, setIncludeCriticalInRefill] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as AdminTab | null;
    if (paramTab && ['inventory', 'labels', 'refill'].includes(paramTab)) {
      setActiveTab(paramTab);
    }
    const pQr = searchParams.get('prefill_qr');
    const pRaw = searchParams.get('prefill_raw');
    const pGas = searchParams.get('prefill_gas') as GasType | null;
    const pVol = Number(searchParams.get('prefill_vol'));
    const pBar = Number(searchParams.get('prefill_bar'));
    const pNotes = searchParams.get('prefill_notes');
    const pFmt = searchParams.get('prefill_format') as OpticalFormatLabel | null;

    if (pQr) {
      setCustomQr(pQr);
      setShowAddForm(true);
    }
    if (pRaw) setRawScannedQr(pRaw);
    if (pFmt) setPrefillFormat(pFmt);
    if (pNotes) setNotes(pNotes);

    const resolvedGas = pGas && pGas in GAS_SPECS ? pGas : undefined;
    const resolvedVol = Number.isFinite(pVol) && pVol > 0 ? pVol : undefined;

    if (resolvedGas) {
      const spec = GAS_SPECS[resolvedGas];
      setGasType(resolvedGas);
      setZFactor(spec.defaultZFactor);
      setMaxBar(Number.isFinite(pBar) && pBar > 0 ? pBar : spec.defaultMaxBar);
      setTareKg(estimateTareWeight(resolvedGas, resolvedVol ?? volumeL));
    } else if (Number.isFinite(pBar) && pBar > 0) {
      setMaxBar(pBar);
    }

    if (resolvedVol) {
      setVolumeL(resolvedVol);
      setTareKg(estimateTareWeight(resolvedGas ?? gasType, resolvedVol));
    }
  }, [searchParams]);

  const handleGasTypeChange = (nextGas: GasType) => {
    const spec = GAS_SPECS[nextGas];
    setGasType(nextGas);
    setMaxBar(spec.defaultMaxBar);
    setZFactor(spec.defaultZFactor);
    setTareKg(spec.defaultTareByVolume[volumeL] ?? 50);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolumeL(nextVol);
    const spec = GAS_SPECS[gasType];
    setTareKg(spec.defaultTareByVolume[nextVol] ?? tareKg);
  };

  const handleCreateCylinder = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addCylinder({
      qr_code: customQr || undefined,
      raw_qr_value: rawScannedQr || (customQr ? customQr.trim() : undefined),
      last_scan_format: prefillFormat,
      gas_type: gasType,
      water_volume_liters: volumeL,
      max_pressure_bar: maxBar,
      tare_weight_kg: tareKg,
      z_factor: zFactor,
      status,
      location,
      notes: notes.trim() || undefined
    });
    setSelectedQrs((prev) => [created.qr_code, ...prev]);
    setCustomQr('');
    setRawScannedQr(undefined);
    setPrefillFormat(undefined);
    setNotes('');
    setShowAddForm(false);
  };

  const toggleSelectQr = (code: string) => {
    setSelectedQrs((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const nowSnapshot = useMemo(() => Date.now(), [cylinders, activeTab, includeCriticalInRefill]);

  const labelCylinders = useMemo(
    () => cylinders.filter((c) => selectedQrs.includes(c.qr_code)),
    [cylinders, selectedQrs]
  );

  const refillCylinders = useMemo(() => {
    return cylinders.filter((c) => {
      if (c.status === 'Boş') return true;
      if (includeCriticalInRefill) {
        return computeLiveTelemetry(c, nowSnapshot).isCritical;
      }
      return false;
    });
  }, [cylinders, includeCriticalInRefill, nowSnapshot]);

  const refillSummary = useMemo(() => {
    const map = new Map<string, { gas: GasType; volume: number; count: number }>();
    for (const c of refillCylinders) {
      const key = `${c.gas_type}|${c.water_volume_liters}`;
      const cur = map.get(key);
      if (cur) cur.count++;
      else map.set(key, { gas: c.gas_type, volume: c.water_volume_liters, count: 1 });
    }
    return Array.from(map.values());
  }, [refillCylinders]);

  const handleDownloadCsv = () => {
    if (refillCylinders.length === 0) {
      pushToast({
        tone: 'warning',
        title: 'Sipariş Listesi Boş',
        description: 'İndirilecek boş tüp yok.'
      });
      return;
    }
    const headers = [
      'QR Kodu',
      'Gaz Türü',
      'Kategori',
      'Su Hacmi (L)',
      'Dara (kg)',
      'Maks Basınç (bar)',
      'Durum',
      'Konum',
      'Not'
    ];
    const rows = refillCylinders.map((c) => [
      c.qr_code,
      c.gas_type,
      c.category === 'compressed' ? 'Sıkıştırılmış' : 'Sıvılaştırılmış',
      String(c.water_volume_liters),
      String(c.tare_weight_kg),
      String(c.max_pressure_bar),
      c.status,
      c.location,
      (c.notes ?? '').replace(/"/g, '""')
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(';')).join('\r\n');
    const filename = `dolum-siparis-listesi-${new Date().toISOString().slice(0, 10)}.csv`;
    if (shareCsvNative(filename, csv)) {
      pushToast({
        tone: 'success',
        title: 'Sipariş Listesi Paylaşıma Hazır',
        description: `${refillCylinders.length} tüp iOS paylaşım ekranına aktarıldı.`
      });
      return;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: 'success',
      title: 'Sipariş Listesi İndirildi',
      description: `${refillCylinders.length} tüp dışa aktarıldı.`
    });
  };

  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const emptyCount = useMemo(
    () => cylinders.filter((c) => c.status === 'Boş').length,
    [cylinders]
  );
  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title="Tüp Kartı & Etiket"
        subtitle={`${cylinders.length} kayıtlı tüp`}
        backTo="/"
        onAdd={() => {
          switchTab('inventory');
          setShowAddForm(true);
        }}
        addLabel="Yeni Tüp Kartı Ekle"
      />

      <div className="flex-1 px-2.5 pt-1 pb-6 space-y-2.5">
        {/* 3 Sekmeli Editorial Segmented Switcher + Sıfırla */}
        <div className="no-print flex items-center gap-2">
          <div className="flex-1 grid grid-cols-3 p-1 rounded-full bg-white/[0.08]">
            <button
              type="button"
              onClick={() => switchTab('inventory')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 rounded-full text-xs font-extrabold transition ${
                activeTab === 'inventory' ? 'bg-white text-[#0D0E12]' : 'text-slate-300'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Tüpler ({cylinders.length})
            </button>

            <button
              type="button"
              onClick={() => switchTab('labels')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 rounded-full text-xs font-extrabold transition ${
                activeTab === 'labels' ? 'bg-white text-[#0D0E12]' : 'text-slate-300'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              QR Etiket
            </button>

            <button
              type="button"
              onClick={() => switchTab('refill')}
              className={`inline-flex items-center justify-center gap-1 py-2 px-2 rounded-full text-xs font-extrabold transition ${
                activeTab === 'refill' ? 'bg-white text-[#0D0E12]' : 'text-slate-300'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              Sipariş ({emptyCount})
            </button>
          </div>

          <button
            type="button"
            onClick={resetSeedData}
            title="Başlangıç verilerini sıfırla"
            className="shrink-0 w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 grid place-items-center"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* TAB 1: TÜPLER & YENİ TÜP EKLE */}
        {activeTab === 'inventory' && (
          <div className="space-y-2.5">
            <div className="no-print">
              {!showAddForm ? (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="w-full py-3.5 px-5 rounded-[24px] bg-[#1A3BF5] hover:bg-[#142FD1] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#1A3BF5]/25 active:scale-[0.99] transition"
                >
                  <Plus className="w-4.5 h-4.5" />
                  Yeni Tüp Kartı Oluştur
                </button>
              ) : (
                <section className="rounded-[28px] bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-[#0D0E12]">Yeni Tüp Ekle</h2>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="w-8 h-8 rounded-full bg-[#EEF0FA] text-[#0D0E12] grid place-items-center"
                      aria-label="Formu kapat"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form onSubmit={handleCreateCylinder} className="space-y-4">
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          1. Gaz Türü
                        </label>
                        <select
                          value={gasType}
                          onChange={(e) => handleGasTypeChange(e.target.value as GasType)}
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/60 text-sm font-bold outline-none focus:bg-white focus:border-[#1A3BF5]"
                        >
                          {ALL_GAS_TYPES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          2. Tüp Litresi
                        </label>
                        <div className="grid grid-cols-4 gap-2">
                          {STANDARD_VOLUMES.map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => handleVolumeChange(v)}
                              className={`py-2.5 rounded-2xl font-mono text-sm font-extrabold transition ${
                                volumeL === v
                                  ? 'bg-[#1A3BF5] text-white shadow-md shadow-[#1A3BF5]/25'
                                  : 'bg-[#EEF0FA] text-[#0D0E12]'
                              }`}
                            >
                              {v} L
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          3. Bulunduğu Yer
                        </label>
                        <select
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/60 text-sm font-bold outline-none focus:bg-white focus:border-[#1A3BF5]"
                        >
                          {PRESET_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <details
                      open={Boolean(customQr)}
                      className="rounded-2xl bg-[#EEF0FA]/75 p-3.5"
                    >
                      <summary className="text-xs font-extrabold text-[#0D0E12] cursor-pointer select-none flex items-center gap-1.5">
                        <ChevronDown className="w-4 h-4 text-[#1A3BF5]" />
                        İnce ayarlar (QR kodu, boş ağırlık, durum)
                      </summary>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            QR / Barkod Kodu
                          </label>
                          <input
                            type="text"
                            value={customQr}
                            onChange={(e) => setCustomQr(e.target.value)}
                            placeholder={`Otomatik: TR-${GAS_SPECS[gasType].qrPrefix}-XXXX`}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs uppercase outline-none focus:border-[#1A3BF5]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Boş Ağırlık / Dara (kg)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="1"
                            value={tareKg}
                            onChange={(e) => setTareKg(Number(e.target.value) || 10)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold outline-none focus:border-[#1A3BF5]"
                          />
                        </div>

                        {GAS_SPECS[gasType].category === 'compressed' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                Maks bar
                              </label>
                              <select
                                value={maxBar}
                                onChange={(e) => setMaxBar(Number(e.target.value))}
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold"
                              >
                                <option value={150}>150</option>
                                <option value={200}>200</option>
                                <option value={300}>300</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                Z Faktörü
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.5"
                                max="1.3"
                                value={zFactor}
                                onChange={(e) => setZFactor(Number(e.target.value) || 1.0)}
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold"
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">
                              Ölçüm Tipi
                            </label>
                            <div className="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-900">
                              Tartı / Kantar (kg)
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Başlangıç Durumu
                          </label>
                          <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as CylinderStatus)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                          >
                            <option value="Depoda Dolu">Depoda Dolu</option>
                            <option value="Kullanımda">Kullanımda</option>
                            <option value="Boş">Boş</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Not (isteğe bağlı)
                          </label>
                          <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Örn: Yatak 3 veya 1. Kaynak Masası"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#1A3BF5]"
                          />
                        </div>
                      </div>
                    </details>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-4 py-2.5 rounded-full bg-[#EEF0FA] text-[#0D0E12] text-xs font-extrabold"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25"
                      >
                        <PlusCircle className="w-4 h-4" />
                        Tüpü Kaydet
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </div>

            {/* Mobil Dostu Tüp Kartları Listesi */}
            <section className="rounded-[28px] bg-[#EEF0FA] p-3.5 space-y-2">
              {cylinders.map((c) => {
                const t = computeLiveTelemetry(c, nowSnapshot);
                return (
                  <div
                    key={c.id}
                    className="rounded-[22px] bg-white p-3.5 flex items-center justify-between gap-2.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={c.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                            {c.qr_code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              c.has_anomaly
                                ? 'bg-red-100 text-red-800'
                                : c.status === 'Kullanımda'
                                ? 'bg-[#EEF0FA] text-[#1A3BF5]'
                                : c.status === 'Depoda Dolu'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {c.has_anomaly ? 'Sızıntı' : c.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate mt-0.5">
                          {c.gas_type} · {c.water_volume_liters} L · {c.location}
                        </div>
                        <div className="text-[10.5px] font-mono font-bold text-[#1A3BF5] mt-0.5">
                          {c.category === 'compressed'
                            ? `${formatTR(t.estimatedPressureBar ?? 0, 0)} bar`
                            : `${formatTR(t.liveNetWeightKg ?? 0, 1)} kg`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        to={`/t/${encodeURIComponent(c.qr_code)}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF0FA] hover:bg-[#1A3BF5] text-[#0D0E12] hover:text-white text-xs font-extrabold transition"
                      >
                        Aç
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteCylinder(c.qr_code)}
                        className="w-8 h-8 rounded-full bg-red-50 text-red-600 grid place-items-center"
                        title="Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {/* TAB 2: QR ETİKET BASIMI */}
        {activeTab === 'labels' && (
          <div className="space-y-2.5">
            <section className="no-print rounded-[28px] bg-white p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h2 className="text-base font-extrabold text-[#0D0E12]">QR Etiket Yazdır</h2>
                  <p className="text-xs text-slate-500">
                    Yazdırmak istediğiniz tüpleri seçip Yazdır&apos;a basın.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedQrs(cylinders.map((c) => c.qr_code))}
                    className="px-3 py-2 rounded-full bg-[#EEF0FA] text-xs font-extrabold text-[#0D0E12]"
                  >
                    Tümü
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedQrs([])}
                    className="px-3 py-2 rounded-full bg-[#EEF0FA] text-xs font-extrabold text-[#0D0E12]"
                  >
                    Temizle
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={labelCylinders.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A3BF5] hover:bg-[#142FD1] disabled:opacity-40 text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25"
                  >
                    <Printer className="w-4 h-4" />
                    Yazdır ({labelCylinders.length})
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {cylinders.map((c) => {
                  const checked = selectedQrs.includes(c.qr_code);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleSelectQr(c.qr_code)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold transition ${
                        checked
                          ? 'bg-[#1A3BF5] text-white'
                          : 'bg-[#EEF0FA] text-slate-700'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      {c.qr_code}
                    </button>
                  );
                })}
              </div>
            </section>

            <Suspense
              fallback={
                <div className="rounded-[26px] bg-white p-8 text-center text-sm text-slate-500">
                  QR etiketler hazırlanıyor...
                </div>
              }
            >
              <QrLabelGrid cylinders={labelCylinders} baseOrigin={baseOrigin} />
            </Suspense>
          </div>
        )}

        {/* TAB 3: BOŞ TÜP SİPARİŞ LİSTESİ */}
        {activeTab === 'refill' && (
          <section className="rounded-[28px] bg-white p-4 space-y-4">
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0D0E12] flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#1A3BF5]" />
                  Boş Tüp Dolum Siparişi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tarih:{' '}
                  <span className="font-mono font-semibold">
                    {new Date().toLocaleDateString('tr-TR')}
                  </span>
                </p>
              </div>

              <div className="no-print flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={refillCylinders.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1A3BF5] hover:bg-[#142FD1] disabled:opacity-40 text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25"
                >
                  <Download className="w-4 h-4" />
                  Excel (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={refillCylinders.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EEF0FA] disabled:opacity-40 text-[#0D0E12] text-xs font-extrabold"
                >
                  <Printer className="w-4 h-4" />
                  Yazdır
                </button>
                <button
                  type="button"
                  onClick={() => bulkRestockEmpty()}
                  disabled={emptyCount === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold"
                >
                  <PackageCheck className="w-4 h-4" />
                  Dolu Teslim Al
                </button>
              </div>
            </div>

            <label className="no-print inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCriticalInRefill}
                onChange={(e) => setIncludeCriticalInRefill(e.target.checked)}
                className="rounded border-slate-300 text-[#1A3BF5]"
              />
              Az kalan (&lt;30 dk) aktif tüpleri de listeye ekle
            </label>

            {refillSummary.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#EEF0FA] flex flex-wrap gap-2">
                {refillSummary.map((item) => (
                  <span
                    key={`${item.gas}-${item.volume}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-xs font-extrabold text-[#0D0E12]"
                  >
                    <span className="font-mono text-[#1A3BF5]">{item.count}×</span>
                    {item.gas} ({item.volume} L)
                  </span>
                ))}
              </div>
            )}

            {refillCylinders.length > 0 ? (
              <div className="space-y-2">
                {refillCylinders.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-[#EEF0FA]/60 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-extrabold text-xs text-[#0D0E12]">
                        {c.qr_code}{' '}
                        <span className="font-sans font-semibold text-slate-500">
                          · {c.water_volume_liters} L
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {c.gas_type} · {c.location}
                      </div>
                    </div>
                    {c.status === 'Boş' && (
                      <button
                        type="button"
                        onClick={() => markAsFullInStock(c.qr_code, 'Ana Depo')}
                        className="no-print shrink-0 px-3 py-1.5 rounded-full bg-[#DCFCE7] hover:bg-emerald-200 text-[#15803D] text-xs font-extrabold"
                      >
                        Dolu İşaretle
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center rounded-2xl bg-[#DCFCE7]/50">
                <PackageCheck className="w-7 h-7 text-[#16A34A] mx-auto mb-1.5" />
                <p className="font-extrabold text-sm text-[#14532D]">
                  Dolum bekleyen boş tüp yok.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
