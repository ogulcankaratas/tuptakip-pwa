import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Barcode,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Gauge,
  History,
  MapPin,
  Minus,
  PackageCheck,
  Play,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { Cylinder, GAS_SPECS, PRESET_LOCATIONS } from '../types/cylinder';
import {
  computeLiveTelemetry,
  evaluateReadingAnomaly,
  formatClockTR,
  formatCountdownHMS,
  formatDurationHuman,
  formatTimestampTR,
  formatTR
} from '../lib/physics';
import { GasBadge } from '../components/GasBadge';
import { MobileHeader } from '../components/MobileHeader';
import { useLiveNow } from '../hooks/useLiveNow';

/** İzole canlı üst telemetri şeridi: Sadece burası her saniye güncellenir, form sürgülerini yavaşlatmaz */
const LiveStatusStrip: React.FC<{ cylinder: Cylinder }> = React.memo(({ cylinder }) => {
  const nowMs = useLiveNow(cylinder.status === 'Kullanımda', 1000);
  const live = useMemo(() => computeLiveTelemetry(cylinder, nowMs), [cylinder, nowMs]);

  return (
    <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="p-4 rounded-2xl bg-slate-900 text-white">
        <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-sky-400" />
          {cylinder.status === 'Kullanımda' ? 'Şu An Kalan Süre' : 'Tüp Durumu'}
        </div>
        <div
          className={`mt-1 text-3xl font-extrabold font-mono tabular-nums ${
            live.isCritical ? 'text-orange-400' : 'text-white'
          }`}
        >
          {cylinder.status === 'Kullanımda'
            ? formatCountdownHMS(live.remainingMinutes)
            : cylinder.status}
        </div>
        <div className="text-xs text-slate-300 mt-1">
          {cylinder.status === 'Kullanımda' ? (
            <>
              Tahmini bitiş:{' '}
              <strong className="font-mono text-sky-300">
                {formatClockTR(live.estimatedFinishDate)}
              </strong>
            </>
          ) : (
            'Başlatmak için aşağıdan kaydedin'
          )}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
        <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
          {cylinder.category === 'compressed' ? (
            <>
              <Gauge className="w-3.5 h-3.5 text-sky-600" />
              Tahmini Anlık Basınç
            </>
          ) : (
            <>
              <Scale className="w-3.5 h-3.5 text-amber-600" />
              Kalan Net Gaz Ağırlığı
            </>
          )}
        </div>
        <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
          {cylinder.category === 'compressed'
            ? `${formatTR(live.estimatedPressureBar ?? 0, 1)} bar`
            : `${formatTR(live.liveNetWeightKg ?? 0, 2)} kg`}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          {cylinder.category === 'compressed'
            ? `Son girilen: ${formatTR(cylinder.recorded_pressure_bar ?? 0, 0)} bar`
            : `Tartı tahmini: ${formatTR(live.estimatedGrossWeightKg ?? cylinder.tare_weight_kg, 1)} kg`}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span className="flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-sky-600" />
              Doluluk
            </span>
            <span className="font-mono text-slate-900">%{Math.round(live.fillPercent)}</span>
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
            {formatTR(live.liveGasLiters, 0)} L
          </div>
        </div>
        <div className="mt-2 h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              live.fillPercent < 15 ? 'bg-red-600' : 'bg-sky-600'
            }`}
            style={{ width: `${Math.max(3, live.fillPercent)}%` }}
          />
        </div>
      </div>
    </div>
  );
});

export const CylinderControlPage: React.FC = () => {
  const { qr_code } = useParams<{ qr_code: string }>();
  const routerLocation = useLocation();
  const scanNavState = (routerLocation.state ?? null) as {
    raw_qr_value?: string;
    formatLabel?: string;
  } | null;

  const {
    getByQr,
    updateReadingAndSession,
    changeLocation,
    markAsEmpty,
    markAsFullInStock,
    resolveAnomaly
  } = useCylinders();

  const cylinder = qr_code ? getByQr(decodeURIComponent(qr_code)) : undefined;

  const [pressureInput, setPressureInput] = useState<number>(150);
  const [grossWeightInput, setGrossWeightInput] = useState<number>(55);
  const [flowLpmInput, setFlowLpmInput] = useState<number>(6);
  const [kgPerHourInput, setKgPerHourInput] = useState<number>(1.5);
  const [liquefiedUnit, setLiquefiedUnit] = useState<'kg_h' | 'lpm'>('kg_h');

  const [showOtherProfiles, setShowOtherProfiles] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [customLocation, setCustomLocation] = useState('');

  useEffect(() => {
    if (!cylinder) return;
    const spec = GAS_SPECS[cylinder.gas_type];
    const t = computeLiveTelemetry(cylinder, Date.now());
    if (cylinder.category === 'compressed') {
      const currentBar = Math.round(t.estimatedPressureBar ?? cylinder.recorded_pressure_bar ?? 0);
      setPressureInput(currentBar);
      setFlowLpmInput(cylinder.flow_rate_lpm > 0 ? cylinder.flow_rate_lpm : spec.defaultFlowLpm);
    } else {
      const currentGross = Number(
        (t.estimatedGrossWeightKg ?? cylinder.recorded_gross_weight_kg ?? cylinder.tare_weight_kg).toFixed(1)
      );
      setGrossWeightInput(currentGross);
      const defaultKgH =
        cylinder.flow_rate_kg_per_hour && cylinder.flow_rate_kg_per_hour > 0
          ? cylinder.flow_rate_kg_per_hour
          : spec.defaultFlowKgPerHour ?? 1.2;
      setKgPerHourInput(Number(defaultKgH.toFixed(2)));
      const lPerKg = spec.litersPerKg ?? 546;
      setFlowLpmInput(Number(((defaultKgH * lPerKg) / 60).toFixed(1)));
    }
    setShowOtherProfiles(false);
    setShowLocationPicker(false);
    setShowAllLogs(false);
    setCustomLocation('');
  }, [cylinder?.id]);

  if (!cylinder) {
    return (
      <div className="flex-1 flex flex-col bg-[#F4F4F5]">
        <MobileHeader title="Tüp Detayı" backTo="/scan" />
        <div className="p-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 grid place-items-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">Tüp Bulunamadı</h2>
            <p className="text-xs text-slate-500 mt-1.5">
              <span className="font-mono font-bold text-slate-800">{qr_code}</span> kodlu tüp sistemde kayıtlı değil.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link to="/scan" className="px-5 py-2.5 rounded-xl bg-[#F05A14] text-white text-xs font-extrabold">
                Kod Okutma Ekranı
              </Link>
              <Link to="/admin" className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">
                Tüp Kartı Oluştur
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const spec = GAS_SPECS[cylinder.gas_type];
  const isMedicalGas = cylinder.gas_type === 'O2 (Medikal Oksijen)' || cylinder.gas_type === 'Medikal Hava';
  const displayScanFormat = scanNavState?.formatLabel ?? cylinder.last_scan_format;
  const displayRawQrValue = scanNavState?.raw_qr_value ?? cylinder.raw_qr_value;

  // Anlık önizleme hesabı (yalnızca kullanıcı değeri değiştirdiğinde çalışır — 1 saniyelik tick'ten etkilenmez!)
  const previewTelemetry = useMemo(() => {
    const now = Date.now();
    const lPerKg = spec.litersPerKg ?? 546;
    const effectiveKgH =
      liquefiedUnit === 'kg_h' ? kgPerHourInput : (flowLpmInput * 60) / lPerKg;
    const effectiveLpm =
      cylinder.category === 'compressed'
        ? flowLpmInput
        : liquefiedUnit === 'lpm'
        ? flowLpmInput
        : (kgPerHourInput * lPerKg) / 60;

    return computeLiveTelemetry(
      {
        ...cylinder,
        status: 'Kullanımda',
        recorded_pressure_bar: cylinder.category === 'compressed' ? pressureInput : null,
        recorded_gross_weight_kg: cylinder.category === 'liquefied' ? grossWeightInput : null,
        flow_rate_lpm: effectiveLpm,
        flow_rate_kg_per_hour: cylinder.category === 'liquefied' ? effectiveKgH : undefined,
        session_started_at: new Date(now).toISOString()
      },
      now
    );
  }, [cylinder, spec, pressureInput, grossWeightInput, flowLpmInput, kgPerHourInput, liquefiedUnit]);

  const anomalyPreview = useMemo(() => {
    if (cylinder.status !== 'Kullanımda') return null;
    const measured = cylinder.category === 'compressed' ? pressureInput : grossWeightInput;
    const check = evaluateReadingAnomaly(cylinder, measured, Date.now());
    return check.isAnomaly ? check : null;
  }, [cylinder, pressureInput, grossWeightInput]);

  const handleSaveSession = () => {
    const lPerKg = spec.litersPerKg ?? 546;
    const finalKgH =
      cylinder.category === 'liquefied'
        ? liquefiedUnit === 'kg_h'
          ? kgPerHourInput
          : (flowLpmInput * 60) / lPerKg
        : undefined;
    const finalLpm =
      cylinder.category === 'compressed'
        ? flowLpmInput
        : liquefiedUnit === 'lpm'
        ? flowLpmInput
        : ((finalKgH ?? 0) * lPerKg) / 60;

    updateReadingAndSession({
      qr_code: cylinder.qr_code,
      measuredPressureBar: cylinder.category === 'compressed' ? pressureInput : undefined,
      measuredGrossWeightKg: cylinder.category === 'liquefied' ? grossWeightInput : undefined,
      flowRateLpm: finalLpm,
      flowRateKgPerHour: finalKgH,
      startOrKeepActive: true
    });
  };

  const quickBarButtons =
    cylinder.max_pressure_bar >= 300
      ? [300, 200, 150, 100, 50, 25]
      : [200, 150, 100, 50, 25];

  const medicalPresets = [
    { label: '2 L/dk', sub: 'Nazal', lpm: 2 },
    { label: '6 L/dk', sub: 'Maske', lpm: 6 },
    { label: '15 L/dk', sub: 'Rezervuarlı', lpm: 15 }
  ];

  const industrialPresets = [
    { label: '12 L/dk', sub: 'TIG Kaynak', lpm: 12 },
    { label: '16 L/dk', sub: 'MIG Kaynak', lpm: 16 },
    { label: '25 L/dk', sub: 'Yüksek Akış', lpm: 25 }
  ];

  const primaryPresets = isMedicalGas ? medicalPresets : industrialPresets;
  const secondaryPresets = isMedicalGas ? industrialPresets : medicalPresets;

  const maxGrossSlider = Number(
    (cylinder.tare_weight_kg + cylinder.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75) * 1.1).toFixed(1)
  );
  const netWeightDraft = Math.max(0, grossWeightInput - cylinder.tare_weight_kg);

  const visibleLogs = showAllLogs ? cylinder.logs : cylinder.logs.slice(0, 3);

  const statusPillClass =
    cylinder.has_anomaly
      ? 'bg-red-100 text-red-800 border-red-300'
      : cylinder.status === 'Kullanımda'
      ? 'bg-sky-100 text-sky-800 border-sky-300'
      : cylinder.status === 'Depoda Dolu'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : 'bg-slate-200 text-slate-700 border-slate-300';

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F5]">
      <MobileHeader title={`Tüp: ${cylinder.qr_code}`} backTo="/depo" />

      <div className="p-3 pb-8 space-y-4">
        {/* Konum Şeridi */}
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Başka Tüp Okut
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700">
            <MapPin className="w-3.5 h-3.5 text-[#F05A14]" />
            {cylinder.location}
          </span>
        </div>

      {/* Tüp Kimliği + Canlı Durum Kartı */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <GasBadge gasType={cylinder.gas_type} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-extrabold font-mono text-slate-900">
                {cylinder.qr_code}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${statusPillClass}`}>
                {cylinder.status}
              </span>
              {displayScanFormat && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-800 border border-violet-200 text-[11px] font-mono font-bold"
                  title={displayRawQrValue ? `Okunan kod: ${displayRawQrValue}` : undefined}
                >
                  <Barcode className="w-3 h-3" />
                  {displayScanFormat}
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-slate-700 mt-0.5">{cylinder.gas_type}</p>

            {/* Sade Teknik Rozetler */}
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-mono font-bold">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                {cylinder.water_volume_liters} L Tüp
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                Boş Ağırlık: {formatTR(cylinder.tare_weight_kg, 1)} kg
              </span>
              {cylinder.category === 'compressed' ? (
                <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-100">
                  Maks {cylinder.max_pressure_bar} bar · Z={cylinder.z_factor}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-sans">
                  Tartı / Kantar Ölçümü
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Aktif Sızıntı Alarmı */}
        {cylinder.has_anomaly && (
          <div className="mt-4 rounded-2xl bg-red-50 border-2 border-red-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-extrabold text-red-900">Sızıntı / Anormal Tüketim Uyarısı</p>
                <p className="text-xs text-red-800 mt-0.5 leading-relaxed">{cylinder.anomaly_detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => resolveAnomaly(cylinder.qr_code)}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-red-100 text-red-800 border border-red-300 text-xs font-bold"
            >
              <ShieldCheck className="w-4 h-4" />
              Kontrol Ettim, Kapat
            </button>
          </div>
        )}

        {/* İzole Canlı Sayaç */}
        <LiveStatusStrip cylinder={cylinder} />
      </section>

      {/* Adım Adım Basitleştirilmiş İşlem Kartı */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
        {cylinder.category === 'compressed' ? (
          <>
            {/* ADIM 1: BASINÇ */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-extrabold grid place-items-center">
                    1
                  </span>
                  <label htmlFor="pressureRange" className="text-sm sm:text-base font-extrabold text-slate-900">
                    Saat kaç bar gösteriyor?
                  </label>
                </div>
                <div className="flex items-baseline gap-1">
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={pressureInput}
                    onChange={(e) =>
                      setPressureInput(Math.max(0, Math.min(300, Number(e.target.value) || 0)))
                    }
                    className="w-20 text-right font-mono text-2xl font-extrabold text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-2.5 py-1 outline-none"
                    aria-label="Basınç bar"
                  />
                  <span className="font-mono text-xs font-bold text-slate-500">bar</span>
                </div>
              </div>

              {/* Hızlı Tek Dokunuş Bar Butonları */}
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                {quickBarButtons.map((b) => {
                  const active = pressureInput === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setPressureInput(b)}
                      className={`py-3 rounded-xl font-mono text-sm font-extrabold border transition-all active:scale-95 ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>

              <input
                id="pressureRange"
                type="range"
                min={0}
                max={300}
                step={5}
                value={pressureInput}
                onChange={(e) => setPressureInput(Number(e.target.value))}
                className="field-slider"
              />
            </div>

            {/* Sızıntı Önizleme Uyarısı */}
            {anomalyPreview && (
              <div className="rounded-2xl bg-red-50 border-2 border-red-300 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    Dikkat: Beklenenden %{formatTR(anomalyPreview.deviationPercent, 0)} daha düşük!
                  </p>
                  <p className="mt-0.5">
                    Tahmin <strong>{formatTR(anomalyPreview.expectedValue, 0)} bar</strong> iken{' '}
                    <strong>{formatTR(anomalyPreview.actualValue, 0)} bar</strong> girdiniz. Kaydederseniz sızıntı alarmı açılır.
                  </p>
                </div>
              </div>
            )}

            {/* ADIM 2: KULLANIM HIZI */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-extrabold grid place-items-center">
                    2
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-900">
                    Dakikada kaç litre kullanılıyor?
                  </span>
                </div>

                <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setFlowLpmInput((v) => Math.max(0.5, Number((v - 1).toFixed(1))))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 grid place-items-center text-slate-700 active:scale-95"
                    aria-label="Azalt"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-2.5 font-mono font-extrabold text-sm text-slate-900 min-w-[68px] text-center">
                    {formatTR(flowLpmInput, 1)} L/dk
                  </span>
                  <button
                    type="button"
                    onClick={() => setFlowLpmInput((v) => Math.min(100, Number((v + 1).toFixed(1))))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 grid place-items-center text-slate-700 active:scale-95"
                    aria-label="Artır"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* İlgili Hazır Profiller (Sade & Odaklı) */}
              <div className="grid grid-cols-3 gap-2">
                {primaryPresets.map((p) => {
                  const active = Math.abs(flowLpmInput - p.lpm) < 0.05;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setFlowLpmInput(p.lpm)}
                      className={`p-3 rounded-xl text-center border transition-all active:scale-95 ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-sky-400'
                      }`}
                    >
                      <div className="font-mono text-sm font-extrabold">{p.label}</div>
                      <div className={`text-[11px] font-semibold mt-0.5 ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                        {p.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Diğer Profiller (İsteğe Bağlı Açılır) */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowOtherProfiles((v) => !v)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                >
                  {showOtherProfiles ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {isMedicalGas ? 'Kaynak (TIG/MIG) hızlarını göster' : 'Medikal (Nazal/Maske) hızlarını göster'}
                </button>
                {showOtherProfiles && (
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {secondaryPresets.map((p) => {
                      const active = Math.abs(flowLpmInput - p.lpm) < 0.05;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setFlowLpmInput(p.lpm)}
                          className={`p-2.5 rounded-xl text-center border transition-all ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="font-mono text-xs font-extrabold">{p.label}</div>
                          <div className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                            {p.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          /* SIVILAŞTIRILMIŞ GAZ MODU (SADECE TARTI / KG) */
          <>
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 font-medium flex items-start gap-2">
              <Scale className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>{cylinder.gas_type}</strong> sıvı gaz olduğu için saat/basınç sabit kalır; doluluk <strong>tartı ağırlığı (kg)</strong> ile ölçülür.
              </span>
            </div>

            {/* ADIM 1: TARTI AĞIRLIĞI */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-extrabold grid place-items-center">
                    1
                  </span>
                  <label htmlFor="grossWeightInput" className="text-sm sm:text-base font-extrabold text-slate-900">
                    Tüp terazide kaç kg geliyor?
                  </label>
                </div>
                <div className="flex items-baseline gap-1">
                  <input
                    id="grossWeightInput"
                    type="number"
                    step="0.1"
                    min={cylinder.tare_weight_kg}
                    max={maxGrossSlider + 20}
                    value={grossWeightInput}
                    onChange={(e) => setGrossWeightInput(Math.max(0, Number(e.target.value) || 0))}
                    className="w-24 text-right font-mono text-2xl font-extrabold text-amber-800 bg-amber-50 border border-amber-300 rounded-xl px-2.5 py-1 outline-none"
                  />
                  <span className="font-mono text-xs font-bold text-slate-500">kg</span>
                </div>
              </div>

              {/* Net Gaz Özeti */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Tartı (Dolu)</div>
                  <div className="font-mono font-extrabold text-base text-slate-900">
                    {formatTR(grossWeightInput, 1)} kg
                  </div>
                </div>
                <div className="border-x border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">− Boş Tüp</div>
                  <div className="font-mono font-extrabold text-base text-slate-600">
                    {formatTR(cylinder.tare_weight_kg, 1)} kg
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-emerald-700">= İçindeki Gaz</div>
                  <div className="font-mono font-extrabold text-base text-emerald-700">
                    {formatTR(netWeightDraft, 1)} kg
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {[-5, -1, -0.5, 0.5, 1, 5].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      setGrossWeightInput((prev) =>
                        Number(Math.max(cylinder.tare_weight_kg, prev + delta).toFixed(1))
                      )
                    }
                    className="py-2.5 rounded-xl font-mono text-xs font-extrabold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 active:scale-95"
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={cylinder.tare_weight_kg}
                max={maxGrossSlider}
                step={0.5}
                value={Math.min(maxGrossSlider, Math.max(cylinder.tare_weight_kg, grossWeightInput))}
                onChange={(e) => setGrossWeightInput(Number(e.target.value))}
                className="field-slider"
                aria-label="Tartı ağırlığı"
              />
            </div>

            {anomalyPreview && (
              <div className="rounded-2xl bg-red-50 border-2 border-red-300 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    Dikkat: Beklenenden %{formatTR(anomalyPreview.deviationPercent, 0)} daha hafif!
                  </p>
                  <p className="mt-0.5">
                    Tahmin <strong>{formatTR(anomalyPreview.expectedValue, 1)} kg</strong> iken net{' '}
                    <strong>{formatTR(anomalyPreview.actualValue, 1)} kg</strong> ölçüldü. Kaydederseniz sızıntı alarmı açılır.
                  </p>
                </div>
              </div>
            )}

            {/* ADIM 2: TÜKETİM HIZI */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-extrabold grid place-items-center">
                    2
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-900">
                    Tüketim hızı nedir?
                  </span>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setLiquefiedUnit('kg_h')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                      liquefiedUnit === 'kg_h' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    kg/saat
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiquefiedUnit('lpm')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                      liquefiedUnit === 'lpm' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    L/dk
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {spec.flowPresets.map((p) => {
                  const targetKg = p.kgPerHour ?? Number(((p.lpm * 60) / (spec.litersPerKg ?? 546)).toFixed(2));
                  const active = Math.abs(kgPerHourInput - targetKg) < 0.05;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setKgPerHourInput(targetKg);
                        setFlowLpmInput(p.lpm);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all active:scale-95 ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-sky-400'
                      }`}
                    >
                      <div className="font-mono text-xs font-extrabold">{p.label}</div>
                      <div className={`text-[10px] mt-0.5 ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                        {p.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {liquefiedUnit === 'kg_h' ? (
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={kgPerHourInput}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setKgPerHourInput(v);
                      setFlowLpmInput(Number(((v * (spec.litersPerKg ?? 546)) / 60).toFixed(1)));
                    }}
                    className="w-28 font-mono text-lg font-extrabold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:border-sky-500"
                  />
                ) : (
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={flowLpmInput}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setFlowLpmInput(v);
                      setKgPerHourInput(Number(((v * 60) / (spec.litersPerKg ?? 546)).toFixed(2)));
                    }}
                    className="w-28 font-mono text-lg font-extrabold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:border-sky-500"
                  />
                )}
                <span className="text-xs font-mono font-semibold text-slate-500">
                  {liquefiedUnit === 'kg_h'
                    ? `kg/saat (≈ ${formatTR((kgPerHourInput * (spec.litersPerKg ?? 546)) / 60, 1)} L/dk)`
                    : `L/dk (≈ ${formatTR((flowLpmInput * 60) / (spec.litersPerKg ?? 546), 2)} kg/saat)`}
                </span>
              </div>
            </div>
          </>
        )}

        {/* ADIM 3: NET SONUÇ ÖNİZLEME VE KAYDET */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="rounded-2xl bg-sky-50 border border-sky-200 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs font-bold text-sky-900">
              Seçili değerlerle tahmini gidiş süresi:
            </span>
            <span className="font-mono text-base font-extrabold text-sky-700">
              {formatDurationHuman(previewTelemetry.remainingMinutes)}{' '}
              {previewTelemetry.estimatedFinishDate && (
                <span className="text-xs font-semibold text-sky-800/80">
                  (Bitiş: {formatClockTR(previewTelemetry.estimatedFinishDate)})
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleSaveSession}
              className="flex-1 inline-flex items-center justify-center gap-2 py-4 px-5 rounded-2xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] text-white font-extrabold text-sm sm:text-base shadow-md shadow-sky-600/20 transition-all"
            >
              {cylinder.status === 'Kullanımda' ? (
                <>
                  <RefreshCw className="w-5 h-5" />
                  Ölçümü Kaydet ve Güncelle
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  Tüketimi Başlat
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowLocationPicker((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm"
            >
              <MapPin className="w-4 h-4 text-sky-600" />
              Yer Değiştir
            </button>

            {cylinder.status !== 'Boş' ? (
              <button
                type="button"
                onClick={() => markAsEmpty(cylinder.qr_code)}
                className="inline-flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-sm"
              >
                <Trash2 className="w-4 h-4" />
                Boş İşaretle
              </button>
            ) : (
              <button
                type="button"
                onClick={() => markAsFullInStock(cylinder.qr_code, 'Ana Depo')}
                className="inline-flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
              >
                <PackageCheck className="w-4 h-4" />
                Dolu Teslim Al
              </button>
            )}
          </div>
        </div>

        {/* Yer Değiştirme Paneli */}
        {showLocationPicker && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="text-xs font-extrabold text-slate-600">Tüp nereye taşındı?</div>
            <div className="flex flex-wrap gap-2">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    changeLocation(cylinder.qr_code, loc);
                    setShowLocationPicker(false);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                    cylinder.location === loc
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-sky-400'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customLocation.trim()) return;
                changeLocation(cylinder.qr_code, customLocation.trim());
                setCustomLocation('');
                setShowLocationPicker(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="Özel birim yazın..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-sky-500"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">
                Kaydet
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Sade İşlem Geçmişi (Varsayılan son 3 kayıt) */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-400" />
            Son İşlemler ({cylinder.logs.length})
          </h2>
          {cylinder.logs.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllLogs((v) => !v)}
              className="text-xs font-bold text-sky-600 hover:underline"
            >
              {showAllLogs ? 'Daha az göster' : 'Tümünü göster'}
            </button>
          )}
        </div>

        <ol className="space-y-2.5">
          {visibleLogs.map((log) => (
            <li
              key={log.id}
              className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                log.isAnomaly
                  ? 'bg-red-50/80 border-red-200'
                  : log.type === 'anomaly_resolved' || log.type === 'refill_completed'
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-slate-50 border-slate-200/70'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {log.isAnomaly ? (
                    <AlertOctagon className="w-4 h-4 text-red-600" />
                  ) : log.type === 'anomaly_resolved' || log.type === 'refill_completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-bold ${log.isAnomaly ? 'text-red-900' : 'text-slate-900'}`}>
                    {log.title}
                  </p>
                  <p className={`text-xs mt-0.5 ${log.isAnomaly ? 'text-red-800' : 'text-slate-600'}`}>
                    {log.details}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                {formatTimestampTR(log.timestamp)}
              </span>
            </li>
          ))}
        </ol>
      </section>
      </div>
    </div>
  );
};
