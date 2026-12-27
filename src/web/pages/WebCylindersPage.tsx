import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useCylinders } from '../../store/CylinderContext';
import {
  ALL_GAS_TYPES,
  Cylinder,
  CylinderStatus,
  GAS_SPECS,
  GasType,
  PRESET_LOCATIONS,
  STANDARD_VOLUMES
} from '../../types/cylinder';
import {
  computeLiveTelemetry,
  formatDurationHuman,
  formatTimestampTR,
  formatTR
} from '../../lib/physics';
import { useLiveNow } from '../../hooks/useLiveNow';

function downloadCsv(filename: string, rows: string[][]) {
  const bom = '\uFEFF';
  const csv =
    bom +
    rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const WebCylindersPage: React.FC = () => {
  const {
    cylinders,
    addCylinder,
    updateCylinder,
    deleteCylinder,
    markAsEmpty,
    markAsFullInStock,
    resolveAnomaly
  } = useCylinders();

  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CylinderStatus | 'ALERT'>(() => {
    if (searchParams.get('filter') === 'alert') return 'ALERT';
    const s = searchParams.get('status');
    if (s === 'Depoda Dolu' || s === 'Kullanımda' || s === 'Boş') return s;
    return 'ALL';
  });

  const [editingCyl, setEditingCyl] = useState<Cylinder | null>(null);
  const [logCyl, setLogCyl] = useState<Cylinder | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form alanları (hem yeni oluşturma hem düzenleme için)
  const [formQr, setFormQr] = useState('');
  const [formGas, setFormGas] = useState<GasType>('O2 (Medikal Oksijen)');
  const [formVol, setFormVol] = useState<number>(40);
  const [formMaxBar, setFormMaxBar] = useState<number>(200);
  const [formTare, setFormTare] = useState<number>(52);
  const [formZ, setFormZ] = useState<number>(0.93);
  const [formStatus, setFormStatus] = useState<CylinderStatus>('Depoda Dolu');
  const [formLocation, setFormLocation] = useState('Ana Depo');
  const [formPressure, setFormPressure] = useState<string>('200');
  const [formGrossWeight, setFormGrossWeight] = useState<string>('76');
  const [formNotes, setFormNotes] = useState('');

  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 10000);

  const enriched = useMemo(
    () =>
      cylinders.map((c) => ({
        cylinder: c,
        telemetry: computeLiveTelemetry(c, nowMs)
      })),
    [cylinders, nowMs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return enriched.filter(({ cylinder, telemetry }) => {
      if (statusFilter === 'ALERT' && !cylinder.has_anomaly && !telemetry.isCritical) return false;
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'ALERT' &&
        cylinder.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        cylinder.qr_code.toLocaleLowerCase('tr-TR').includes(q) ||
        cylinder.gas_type.toLocaleLowerCase('tr-TR').includes(q) ||
        cylinder.location.toLocaleLowerCase('tr-TR').includes(q) ||
        (cylinder.notes ?? '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [enriched, query, statusFilter]);

  const openCreateModal = () => {
    const spec = GAS_SPECS['O2 (Medikal Oksijen)'];
    setFormQr('');
    setFormGas('O2 (Medikal Oksijen)');
    setFormVol(40);
    setFormMaxBar(spec.defaultMaxBar);
    setFormTare(spec.defaultTareByVolume[40] ?? 52);
    setFormZ(spec.defaultZFactor);
    setFormStatus('Depoda Dolu');
    setFormLocation('Ana Depo');
    setFormPressure(String(spec.defaultMaxBar));
    setFormGrossWeight('76');
    setFormNotes('');
    setShowCreateModal(true);
  };

  const openEditModal = (c: Cylinder) => {
    setEditingCyl(c);
    setFormQr(c.qr_code);
    setFormGas(c.gas_type);
    setFormVol(c.water_volume_liters);
    setFormMaxBar(c.max_pressure_bar);
    setFormTare(c.tare_weight_kg);
    setFormZ(c.z_factor);
    setFormStatus(c.status);
    setFormLocation(c.location);
    setFormPressure(c.recorded_pressure_bar !== null ? String(c.recorded_pressure_bar) : '');
    setFormGrossWeight(c.recorded_gross_weight_kg !== null ? String(c.recorded_gross_weight_kg) : '');
    setFormNotes(c.notes ?? '');
  };

  const handleGasChange = (nextGas: GasType) => {
    setFormGas(nextGas);
    const spec = GAS_SPECS[nextGas];
    setFormMaxBar(spec.defaultMaxBar);
    setFormZ(spec.defaultZFactor);
    const nextTare = spec.defaultTareByVolume[formVol] ?? formTare;
    setFormTare(nextTare);
    if (spec.category === 'compressed') {
      setFormPressure(String(spec.defaultMaxBar));
    } else {
      const fullGross = Number(
        (nextTare + formVol * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(1)
      );
      setFormGrossWeight(String(fullGross));
    }
  };

  const handleSaveCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const spec = GAS_SPECS[formGas];
    addCylinder({
      qr_code: formQr.trim() || undefined,
      gas_type: formGas,
      water_volume_liters: formVol,
      max_pressure_bar: formMaxBar,
      tare_weight_kg: formTare,
      z_factor: formZ,
      status: formStatus,
      location: formLocation.trim() || 'Ana Depo',
      initial_pressure_bar:
        spec.category === 'compressed' && formPressure !== '' ? Number(formPressure) : undefined,
      initial_gross_weight_kg:
        spec.category === 'liquefied' && formGrossWeight !== '' ? Number(formGrossWeight) : undefined,
      notes: formNotes
    });
    setShowCreateModal(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCyl) return;
    setSaving(true);
    try {
      const spec = GAS_SPECS[formGas];
      await updateCylinder(editingCyl.qr_code, {
        gas_type: formGas,
        water_volume_liters: formVol,
        max_pressure_bar: formMaxBar,
        tare_weight_kg: formTare,
        z_factor: formZ,
        status: formStatus,
        location: formLocation.trim() || editingCyl.location,
        recorded_pressure_bar:
          spec.category === 'compressed' && formPressure !== '' ? Number(formPressure) : undefined,
        recorded_gross_weight_kg:
          spec.category === 'liquefied' && formGrossWeight !== ''
            ? Number(formGrossWeight)
            : undefined,
        notes: formNotes
      });
      setEditingCyl(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const header = [
      'QR / Barkod',
      'Gaz Türü',
      'Durum',
      'Konum',
      'Hacim (L)',
      'Dara (kg)',
      'Doluluk (%)',
      'Kalan Ölçüm',
      'Kalan Süre',
      'Anomali',
      'Notlar'
    ];
    const rows = filtered.map(({ cylinder: c, telemetry: t }) => [
      c.qr_code,
      c.gas_type,
      c.status,
      c.location,
      String(c.water_volume_liters),
      String(c.tare_weight_kg),
      formatTR(t.fillPercent, 0),
      t.category === 'compressed'
        ? `${formatTR(t.estimatedPressureBar ?? 0, 1)} bar`
        : `${formatTR(t.liveNetWeightKg ?? 0, 2)} kg net`,
      formatDurationHuman(t.remainingMinutes),
      c.has_anomaly ? 'Sızıntı Alarmı' : 'Normal',
      c.notes ?? ''
    ]);
    downloadCsv(`tuptakip-envanter-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  const activeSpec = GAS_SPECS[formGas];

  return (
    <div className="space-y-5">
      {/* Üst Filtre ve Aksiyon Barı */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Kullanımda', 'Depoda Dolu', 'Boş', 'ALERT'] as const).map((st) => {
            const label =
              st === 'ALL' ? 'Tümü' : st === 'ALERT' ? 'Kritik / Sızıntı' : st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  statusFilter === st
                    ? st === 'ALERT'
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="QR kod, gaz, konum, not ara..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <Download className="w-4 h-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Yeni Tüp
          </button>
        </div>
      </div>

      {/* Envanter Tablosu */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Filtreye uyan tüp kaydı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold">Tüp Kodu</th>
                  <th className="px-4 py-3 font-bold">Gaz / Hacim</th>
                  <th className="px-4 py-3 font-bold">Durum</th>
                  <th className="px-4 py-3 font-bold">Konum</th>
                  <th className="px-4 py-3 font-bold">Canlı Seviye</th>
                  <th className="px-4 py-3 font-bold text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ cylinder: c, telemetry: t }) => {
                  const statusColor =
                    c.status === 'Kullanımda'
                      ? 'bg-blue-50 text-blue-700'
                      : c.status === 'Depoda Dolu'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600';
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          {c.qr_code}
                          {c.has_anomaly && (
                            <span
                              title={c.anomaly_detail ?? 'Sızıntı / Anomali'}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-extrabold"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              SIZINTI
                            </span>
                          )}
                        </div>
                        {c.notes && (
                          <div className="text-[11px] text-slate-400 max-w-[180px] truncate mt-0.5">
                            {c.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{c.gas_type}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.water_volume_liters} L • Dara {c.tare_weight_kg} kg
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md font-bold ${statusColor}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 max-w-[180px] truncate">
                        {c.location}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                t.fillPercent < 15
                                  ? 'bg-red-500'
                                  : t.fillPercent < 40
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, t.fillPercent))}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-800">
                            %{formatTR(t.fillPercent, 0)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {t.category === 'compressed'
                            ? `${formatTR(t.estimatedPressureBar ?? 0, 1)} bar`
                            : `${formatTR(t.liveNetWeightKg ?? 0, 2)} kg net`}
                          {c.status === 'Kullanımda' &&
                            ` • ${formatDurationHuman(t.remainingMinutes)}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {c.has_anomaly && (
                            <button
                              type="button"
                              onClick={() => resolveAnomaly(c.qr_code)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold"
                              title="Anomaliyi Kapat"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {c.status === 'Boş' ? (
                            <button
                              type="button"
                              onClick={() => markAsFullInStock(c.qr_code)}
                              className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold"
                            >
                              Dolu Yap
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => markAsEmpty(c.qr_code)}
                              className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold"
                            >
                              Boş Yap
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLogCyl(c)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                            title="Geçmiş Kayıtları"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(`${c.qr_code} tüpü kalıcı olarak silinsin mi?`)
                              ) {
                                deleteCylinder(c.qr_code);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Tüpü Sil"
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
        )}
      </div>

      {/* Oluşturma / Düzenleme Modalı */}
      {(showCreateModal || editingCyl) && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingCyl ? `Tüp Düzenle — ${editingCyl.qr_code}` : 'Yeni Tüp Kaydı Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingCyl(null);
                  setShowCreateModal(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={editingCyl ? handleSaveEdit : handleSaveCreate}
              className="overflow-y-auto p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {!editingCyl && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      QR / Barkod (boş bırakılırsa otomatik üretilir)
                    </label>
                    <input
                      type="text"
                      value={formQr}
                      onChange={(e) => setFormQr(e.target.value)}
                      placeholder="Örn: TR-O2-1099"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gaz Türü</label>
                  <select
                    value={formGas}
                    onChange={(e) => handleGasChange(e.target.value as GasType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {ALL_GAS_TYPES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Durum</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as CylinderStatus)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="Depoda Dolu">Depoda Dolu</option>
                    <option value="Kullanımda">Kullanımda</option>
                    <option value="Boş">Boş</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Su Hacmi (L)
                  </label>
                  <select
                    value={formVol}
                    onChange={(e) => setFormVol(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {STANDARD_VOLUMES.map((v) => (
                      <option key={v} value={v}>
                        {v} Litre
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Konum</label>
                  <input
                    list="web-preset-locations"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <datalist id="web-preset-locations">
                    {PRESET_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dara Ağırlığı (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={formTare}
                    onChange={(e) => setFormTare(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                {activeSpec.category === 'compressed' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Kayıtlı Basınç (bar)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="350"
                      value={formPressure}
                      onChange={(e) => setFormPressure(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Brüt Kantar Ağırlığı (kg)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={formGrossWeight}
                      onChange={(e) => setFormGrossWeight(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Notlar</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Tüp ile ilgili özel açıklama veya takip notu..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCyl(null);
                    setShowCreateModal(false);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-60"
                >
                  {saving ? 'Kaydediliyor...' : editingCyl ? 'Güncelle' : 'Tüpü Ekle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Geçmiş Log Modalı */}
      {logCyl && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Hareket Geçmişi — {logCyl.qr_code}
                </h3>
                <p className="text-xs text-slate-500">
                  {logCyl.gas_type} • {logCyl.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLogCyl(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 p-4">
              {logCyl.logs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">Geçmiş kaydı yok.</div>
              ) : (
                logCyl.logs.map((log) => (
                  <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          log.isAnomaly ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {log.title}
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {formatTimestampTR(log.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{log.details}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
