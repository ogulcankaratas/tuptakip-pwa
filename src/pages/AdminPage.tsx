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

  // Yeni tüp formu (sade başlangıç: yalnızca tıklandığında veya kayıtsız kod geldiğinde açılır)
  const [showAddForm, setShowAddForm] = useState<boolean>(() => Boolean(searchParams.get('prefill_qr')));
  const [gasType, setGasType] = useState<GasType>('O2 (Medikal Oksijen)');
  const [volumeL, setVolumeL] = useState<number>(40);
  const [maxBar, setMaxBar] = useState<number>(200);
  const [tareKg, setTareKg] = useState<number>(52.0);
  const [zFactor, setZFactor] = useState<number>(0.93);
  const [status, setStatus] = useState<CylinderStatus>('Depoda Dolu');
  const [location, setLocation] = useState<string>('Ana Depo');
  const [customQr, setCustomQr] = useState<string>(() => searchParams.get('prefill_qr') ?? '');
  const [prefillFormat, setPrefillFormat] = useState<OpticalFormatLabel | undefined>(
    () => (searchParams.get('prefill_format') as OpticalFormatLabel | null) ?? undefined
  );
  const [notes, setNotes] = useState<string>('');

  const [selectedQrs, setSelectedQrs] = useState<string[]>(() => cylinders.map((c) => c.qr_code));
  const [includeCriticalInRefill, setIncludeCriticalInRefill] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as AdminTab | null;
    if (paramTab && ['inventory', 'labels', 'refill'].includes(paramTab)) {
      setActiveTab(paramTab);
    }
    const pQr = searchParams.get('prefill_qr');
    if (pQr) {
      setCustomQr(pQr);
      setShowAddForm(true);
    }
    const pFmt = searchParams.get('prefill_format') as OpticalFormatLabel | null;
    if (pFmt) setPrefillFormat(pFmt);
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
      raw_qr_value: customQr ? customQr.trim() : undefined,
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
      pushToast({ tone: 'warning', title: 'Sipariş Listesi Boş', description: 'İndirilecek boş tüp yok.' });
      return;
    }
    const headers = ['QR Kodu', 'Gaz Türü', 'Kategori', 'Su Hacmi (L)', 'Dara (kg)', 'Maks Basınç (bar)', 'Durum', 'Konum', 'Not'];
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
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(';')).join('\r\n');
    const filename = `dolum-siparis-listesi-${new Date().toISOString().slice(0, 10)}.csv`;
    if (shareCsvNative(filename, csv)) {
      pushToast({ tone: 'success', title: 'Sipariş Listesi Paylaşıma Hazır', description: `${refillCylinders.length} tüp iOS paylaşım ekranına aktarıldı.` });
      return;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: 'success', title: 'Sipariş Listesi İndirildi', description: `${refillCylinders.length} tüp dışa aktarıldı.` });
  };

  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const emptyCount = useMemo(() => cylinders.filter((c) => c.status === 'Boş').length, [cylinders]);
  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F5]">
      <MobileHeader
        title="Tüp Kartı Oluşturma"
        backTo="/"
        onAdd={() => {
          switchTab('inventory');
          setShowAddForm(true);
        }}
        addLabel="Yeni Tüp Kartı Ekle"
      />

      <div className="p-3 pb-8 space-y-4">
        <div className="no-print flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600">
            Yeni tüp tanımlayın, QR etiket yazdırın veya boş sipariş listesini alın.
          </p>
          <button
            type="button"
            onClick={resetSeedData}
            className="shrink-0 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-bold"
          >
            <RotateCcw className="w-3 h-3" />
            Sıfırla
          </button>
        </div>

        {/* 3 Sade Sekme */}
        <div className="no-print flex gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 overflow-x-auto">
          <button
            type="button"
            onClick={() => switchTab('inventory')}
            className={`flex-1 min-w-[100px] inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'inventory' ? 'bg-[#F05A14] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Tüpler ({cylinders.length})
          </button>

          <button
            type="button"
            onClick={() => switchTab('labels')}
            className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'labels' ? 'bg-[#F05A14] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            QR Etiket
          </button>

          <button
            type="button"
            onClick={() => switchTab('refill')}
            className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'refill' ? 'bg-[#F05A14] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Sipariş ({emptyCount})
          </button>
        </div>

      {/* TAB 1: TÜPLER & YENİ TÜP EKLE */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          {/* Yeni Tüp Ekle Aç/Kapa */}
          <div className="no-print">
            {!showAddForm ? (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Yeni Tüp Ekle
              </button>
            ) : (
              <section className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900">Yeni Tüp Ekle</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Formu kapat"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateCylinder} className="space-y-4">
                  {/* Yalnızca 3 temel alan */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">1. Gaz Türü</label>
                      <select
                        value={gasType}
                        onChange={(e) => handleGasTypeChange(e.target.value as GasType)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold outline-none focus:bg-white focus:border-sky-500"
                      >
                        {ALL_GAS_TYPES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">2. Tüp Litresi</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {STANDARD_VOLUMES.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleVolumeChange(v)}
                            className={`py-2.5 rounded-xl font-mono text-sm font-bold border ${
                              volumeL === v
                                ? 'bg-sky-600 text-white border-sky-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {v} L
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">3. Bulunduğu Yer</label>
                      <select
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold outline-none focus:bg-white focus:border-sky-500"
                      >
                        {PRESET_LOCATIONS.map((loc) => (
                          <option key={loc} value={loc}>
                            {loc}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* İsteğe Bağlı Teknik Ayarlar */}
                  <details
                    open={Boolean(customQr)}
                    className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5"
                  >
                    <summary className="text-xs font-bold text-slate-600 cursor-pointer select-none flex items-center gap-1.5">
                      <ChevronDown className="w-4 h-4" />
                      İnce ayarlar (QR kodu, boş ağırlık, durum — otomatik doldurulur)
                    </summary>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">QR / Barkod Kodu</label>
                        <input
                          type="text"
                          value={customQr}
                          onChange={(e) => setCustomQr(e.target.value)}
                          placeholder={`Otomatik: TR-${GAS_SPECS[gasType].qrPrefix}-XXXX`}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs uppercase outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Boş Ağırlık / Dara (kg)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          value={tareKg}
                          onChange={(e) => setTareKg(Number(e.target.value) || 10)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold outline-none focus:border-sky-500"
                        />
                      </div>

                      {GAS_SPECS[gasType].category === 'compressed' ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Maks bar</label>
                            <select
                              value={maxBar}
                              onChange={(e) => setMaxBar(Number(e.target.value))}
                              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold"
                            >
                              <option value={200}>200</option>
                              <option value={300}>300</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Z Faktörü</label>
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
                          <label className="block text-xs font-bold text-slate-600 mb-1">Ölçüm Tipi</label>
                          <div className="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-900">
                            Tartı / Kantar (kg)
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Başlangıç Durumu</label>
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

                      <div className="sm:col-span-2 lg:col-span-4">
                        <label className="block text-xs font-bold text-slate-600 mb-1">Not (isteğe bağlı)</label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Örn: Yatak 3 veya 1. Kaynak Masası"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  </details>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Tüpü Kaydet
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>

          {/* Tüp Listesi */}
          <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-2">Tüp</th>
                    <th className="py-2.5 px-2">Hacim</th>
                    <th className="py-2.5 px-2">Konum</th>
                    <th className="py-2.5 px-2">Durum</th>
                    <th className="py-2.5 px-2">Seviye</th>
                    <th className="py-2.5 px-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cylinders.map((c) => {
                    const t = computeLiveTelemetry(c, nowSnapshot);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2.5">
                            <GasBadge gasType={c.gas_type} size="sm" />
                            <div>
                              <div className="font-mono font-bold text-slate-900">{c.qr_code}</div>
                              <div className="text-xs text-slate-500">{c.gas_type}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {c.water_volume_liters} L
                        </td>
                        <td className="py-3 px-2 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {c.location}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              c.has_anomaly
                                ? 'bg-red-100 text-red-800'
                                : c.status === 'Kullanımda'
                                ? 'bg-sky-100 text-sky-800'
                                : c.status === 'Depoda Dolu'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {c.has_anomaly ? 'Sızıntı' : c.status}
                          </span>
                        </td>
                        <td className="py-3 px-2 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                          {c.category === 'compressed'
                            ? `${formatTR(t.estimatedPressureBar ?? 0, 0)} bar`
                            : `${formatTR(t.liveNetWeightKg ?? 0, 1)} kg`}
                        </td>
                        <td className="py-3 px-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              to={`/t/${encodeURIComponent(c.qr_code)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold"
                            >
                              Aç
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => deleteCylinder(c.qr_code)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                              title="Sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: QR ETİKET BASIMI */}
      {activeTab === 'labels' && (
        <div className="space-y-4">
          <section className="no-print bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">QR Etiket Yazdır</h2>
                <p className="text-xs text-slate-500">
                  Yazdırmak istediğiniz tüpleri seçip Yazdır butonuna basın.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedQrs(cylinders.map((c) => c.qr_code))}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                >
                  Tümü
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedQrs([])}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
                >
                  Temizle
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={labelCylinders.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold"
                >
                  <Printer className="w-4 h-4" />
                  Yazdır ({labelCylinders.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {cylinders.map((c) => {
                const checked = selectedQrs.includes(c.qr_code);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleSelectQr(c.qr_code)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold ${
                      checked
                        ? 'bg-sky-50 border-sky-400 text-sky-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-sky-600" />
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
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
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
        <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-sky-600" />
                Boş Tüp Dolum Siparişi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tarih: <span className="font-mono font-semibold">{new Date().toLocaleDateString('tr-TR')}</span>
              </p>
            </div>

            <div className="no-print flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={refillCylinders.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                Excel (CSV) İndir
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={refillCylinders.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 text-slate-800 text-xs font-bold"
              >
                <Printer className="w-4 h-4" />
                Yazdır
              </button>
              <button
                type="button"
                onClick={() => bulkRestockEmpty()}
                disabled={emptyCount === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                <PackageCheck className="w-4 h-4" />
                Dolu Teslim Al
              </button>
            </div>
          </div>

          <label className="no-print inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCriticalInRefill}
              onChange={(e) => setIncludeCriticalInRefill(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            Az kalan (&lt;30 dk) aktif tüpleri de listeye ekle
          </label>

          {refillSummary.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap gap-2">
              {refillSummary.map((item) => (
                <span
                  key={`${item.gas}-${item.volume}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
                >
                  <span className="font-mono text-sky-700">{item.count}×</span>
                  {item.gas} ({item.volume} L)
                </span>
              ))}
            </div>
          )}

          {refillCylinders.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-2">Kod</th>
                    <th className="py-2.5 px-2">Gaz</th>
                    <th className="py-2.5 px-2">Litre</th>
                    <th className="py-2.5 px-2">Konum</th>
                    <th className="no-print py-2.5 px-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refillCylinders.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-2 font-mono font-bold text-slate-900">{c.qr_code}</td>
                      <td className="py-2.5 px-2 font-semibold text-slate-800">{c.gas_type}</td>
                      <td className="py-2.5 px-2 font-mono text-xs">{c.water_volume_liters} L</td>
                      <td className="py-2.5 px-2 text-xs text-slate-600">{c.location}</td>
                      <td className="no-print py-2.5 px-2 text-right">
                        {c.status === 'Boş' && (
                          <button
                            type="button"
                            onClick={() => markAsFullInStock(c.qr_code, 'Ana Depo')}
                            className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold"
                          >
                            Dolu İşaretle
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-emerald-50/50 border border-emerald-200">
              <PackageCheck className="w-7 h-7 text-emerald-600 mx-auto mb-1.5" />
              <p className="font-bold text-sm text-emerald-900">Dolum bekleyen boş tüp yok.</p>
            </div>
          )}
        </section>
      )}
      </div>
    </div>
  );
};
