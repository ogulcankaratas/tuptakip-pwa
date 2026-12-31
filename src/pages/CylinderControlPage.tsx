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
    <div className="mt-4 space-y-2.5">
      {/* Ana Kalan Süre */}
      <div className="rounded-2xl bg-white/14 p-4">
        <div className="flex items-center justify-between text-[11px] font-bold text-blue-100">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {cylinder.status === 'Kullanımda' ? 'Şu An Kalan Süre' : 'Tüp Durumu'}
          </span>
          <span className="font-mono">%{Math.round(live.fillPercent)} dolu</span>
        </div>
        <div
          className={`mt-1 text-3xl font-black font-mono tabular-nums tracking-tight ${
            live.isCritical ? 'text-amber-300' : 'text-white'
          }`}
        >
          {cylinder.status === 'Kullanımda'
            ? formatCountdownHMS(live.remainingMinutes)
            : cylinder.status}
        </div>
        <div className="mt-2 h-2 w-full rounded-full bg-white/20 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              live.fillPercent < 15 ? 'bg-amber-300' : 'bg-white'
            }`}
            style={{ width: `${Math.max(4, live.fillPercent)}%` }}
          />
        </div>
        <div className="text-[11px] text-blue-100 mt-2">
          {cylinder.status === 'Kullanımda' ? (
            <>
              Tahmini bitiş:{' '}
              <strong className="font-mono text-white">
                {formatClockTR(live.estimatedFinishDate)}
              </strong>
            </>
          ) : (
            'Başlatmak için aşağıdan ölçüm kaydedin'
          )}
        </div>
      </div>

      {/* İkili Alt Metrik */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white/12 p-3">
          <div className="text-[10.5px] font-bold text-blue-100 flex items-center gap-1">
            {cylinder.category === 'compressed' ? (
              <>
                <Gauge className="w-3.5 h-3.5" />
                Anlık Basınç
              </>
            ) : (
              <>
                <Scale className="w-3.5 h-3.5" />
                Net Gaz
              </>
            )}
          </div>
          <div className="mt-1 text-xl font-black font-mono tabular-nums text-white">
            {cylinder.category === 'compressed'
              ? `${formatTR(live.estimatedPressureBar ?? 0, 1)} bar`
              : `${formatTR(live.liveNetWeightKg ?? 0, 2)} kg`}
          </div>
          <div className="text-[10px] text-blue-100/85 mt-0.5 truncate">
            {cylinder.category === 'compressed'
              ? `Son: ${formatTR(cylinder.recorded_pressure_bar ?? 0, 0)} bar`
              : `Tartı: ${formatTR(live.estimatedGrossWeightKg ?? cylinder.tare_weight_kg, 1)} kg`}
          </div>
        </div>

        <div className="rounded-2xl bg-white/12 p-3">
          <div className="text-[10.5px] font-bold text-blue-100 flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5" />
            Kalan Hacim
          </div>
          <div className="mt-1 text-xl font-black font-mono tabular-nums text-white">
            {formatTR(live.liveGasLiters, 0)} L
          </div>
          <div className="text-[10px] text-blue-100/85 mt-0.5 truncate">
            {cylinder.water_volume_liters} L su hacmi
          </div>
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
      <div className="flex-1 flex flex-col bg-[#0D0E12]">
        <MobileHeader title="Tüp Detayı" backTo="/scan" />
        <div className="p-3">
          <div className="bg-white rounded-[28px] p-6 text-center shadow-xs">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 grid place-items-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold text-[#0D0E12]">Tüp Bulunamadı</h2>
            <p className="text-xs text-slate-500 mt-1.5">
              <span className="font-mono font-bold text-[#0D0E12]">{qr_code}</span> kodlu tüp sistemde kayıtlı değil.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link
                to="/scan"
                className="px-5 py-2.5 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold"
              >
                Kod Okutma Ekranı
              </Link>
              <Link
                to="/admin"
                className="px-5 py-2.5 rounded-full bg-[#EEF0FA] text-[#0D0E12] text-xs font-extrabold"
              >
                Tüp Kartı Oluştur
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const spec = GAS_SPECS[cylinder.gas_type];
  const isMedicalGas =
    cylinder.gas_type === 'O2 (Medikal Oksijen)' || cylinder.gas_type === 'Medikal Hava';
  const displayScanFormat = scanNavState?.formatLabel ?? cylinder.last_scan_format;
  const displayRawQrValue = scanNavState?.raw_qr_value ?? cylinder.raw_qr_value;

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

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title={`Tüp: ${cylinder.qr_code}`}
        subtitle={cylinder.gas_type}
        backTo="/depo"
      />

      <div className="flex-1 px-2.5 pt-1 pb-28 space-y-2.5">
        {/* Konum & Hızlı Dönüş Şeridi */}
        <div className="flex items-center justify-between gap-2 px-1">
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] text-slate-200 text-xs font-bold hover:bg-white/[0.14]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Başka Tüp Okut
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] text-white text-xs font-bold">
            <MapPin className="w-3.5 h-3.5 text-[#60A5FA]" />
            {cylinder.location}
          </span>
        </div>

        {/* 1. Elektrik Kobalt Canlı Telemetri Hero Kartı */}
        <section className="rounded-[28px] bg-[#1A3BF5] text-white p-5 shadow-[0_14px_34px_rgba(26,59,245,0.3)]">
          <div className="flex items-start gap-3">
            <GasBadge gasType={cylinder.gas_type} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-lg font-black font-mono text-white">{cylinder.qr_code}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-white/20 text-white">
                  {cylinder.status}
                </span>
                {displayScanFormat && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0D0E12]/40 text-blue-100 text-[10px] font-mono font-bold"
                    title={displayRawQrValue ? `Okunan kod: ${displayRawQrValue}` : undefined}
                  >
                    <Barcode className="w-3 h-3" />
                    {displayScanFormat}
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-blue-100 mt-0.5">{cylinder.gas_type}</p>

              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
                <span className="px-2 py-0.5 rounded-full bg-white/15">
                  {cylinder.water_volume_liters} L
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/15">
                  Dara {formatTR(cylinder.tare_weight_kg, 1)} kg
                </span>
                {cylinder.category === 'compressed' ? (
                  <span className="px-2 py-0.5 rounded-full bg-white/15">
                    Maks {cylinder.max_pressure_bar} bar · Z={cylinder.z_factor}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-100 font-sans">
                    Tartı / Kantar Ölçümü
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Aktif Sızıntı Alarmı */}
          {cylinder.has_anomaly && (
            <div className="mt-4 rounded-2xl bg-[#FEE2E2] text-[#991B1B] p-3.5 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-extrabold">Sızıntı / Anormal Tüketim Uyarısı</p>
                  <p className="text-[11px] mt-0.5 leading-snug">{cylinder.anomaly_detail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => resolveAnomaly(cylinder.qr_code)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white text-red-800 border border-red-200 text-xs font-extrabold"
              >
                <ShieldCheck className="w-4 h-4" />
                Kontrol Ettim, Kapat
              </button>
            </div>
          )}

          {/* İzole Canlı Sayaç */}
          <LiveStatusStrip cylinder={cylinder} />
        </section>

        {/* 2. Adım Adım Ölçüm & Tüketim Bento Kartı */}
        <section className="rounded-[28px] bg-white p-5 space-y-5">
          {cylinder.category === 'compressed' ? (
            <>
              {/* ADIM 1: BASINÇ */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold grid place-items-center">
                      1
                    </span>
                    <label
                      htmlFor="pressureRange"
                      className="text-sm font-extrabold text-[#0D0E12]"
                    >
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
                      className="w-20 text-right font-mono text-2xl font-black text-[#1A3BF5] bg-[#EEF0FA] rounded-2xl px-2.5 py-1 outline-none"
                      aria-label="Basınç bar"
                    />
                    <span className="font-mono text-xs font-bold text-slate-500">bar</span>
                  </div>
                </div>

                {/* Hızlı Tek Dokunuş Bar Butonları */}
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
                  {quickBarButtons.map((b) => {
                    const active = pressureInput === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setPressureInput(b)}
                        className={`py-3 rounded-2xl font-mono text-sm font-extrabold transition-all active:scale-95 ${
                          active
                            ? 'bg-[#1A3BF5] text-white shadow-md shadow-[#1A3BF5]/25'
                            : 'bg-[#EEF0FA] text-[#0D0E12] hover:bg-[#E2E6F7]'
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
                <div className="rounded-2xl bg-[#FEE2E2] border border-red-300 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                  <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">
                      Dikkat: Beklenenden %{formatTR(anomalyPreview.deviationPercent, 0)} daha düşük!
                    </p>
                    <p className="mt-0.5">
                      Tahmin <strong>{formatTR(anomalyPreview.expectedValue, 0)} bar</strong> iken{' '}
                      <strong>{formatTR(anomalyPreview.actualValue, 0)} bar</strong> girdiniz.
                      Kaydederseniz sızıntı alarmı açılır.
                    </p>
                  </div>
                </div>
              )}

              {/* ADIM 2: KULLANIM HIZI */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold grid place-items-center">
                      2
                    </span>
                    <span className="text-sm font-extrabold text-[#0D0E12]">
                      Dakikada kaç litre?
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1 bg-[#EEF0FA] p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() =>
                        setFlowLpmInput((v) => Math.max(0.5, Number((v - 1).toFixed(1))))
                      }
                      className="w-8 h-8 rounded-full bg-white grid place-items-center text-[#0D0E12] shadow-2xs active:scale-95"
                      aria-label="Azalt"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-2.5 font-mono font-extrabold text-sm text-[#0D0E12] min-w-[68px] text-center">
                      {formatTR(flowLpmInput, 1)} L/dk
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFlowLpmInput((v) => Math.min(100, Number((v + 1).toFixed(1))))
                      }
                      className="w-8 h-8 rounded-full bg-white grid place-items-center text-[#0D0E12] shadow-2xs active:scale-95"
                      aria-label="Artır"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {primaryPresets.map((p) => {
                    const active = Math.abs(flowLpmInput - p.lpm) < 0.05;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setFlowLpmInput(p.lpm)}
                        className={`p-3 rounded-2xl text-center transition-all active:scale-95 ${
                          active
                            ? 'bg-[#1A3BF5] text-white shadow-md shadow-[#1A3BF5]/25'
                            : 'bg-[#EEF0FA] text-[#0D0E12] hover:bg-[#E2E6F7]'
                        }`}
                      >
                        <div className="font-mono text-sm font-extrabold">{p.label}</div>
                        <div
                          className={`text-[10.5px] font-semibold mt-0.5 ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {p.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowOtherProfiles((v) => !v)}
                    className="text-xs font-bold text-slate-500 hover:text-[#1A3BF5] inline-flex items-center gap-1"
                  >
                    {showOtherProfiles ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    {isMedicalGas
                      ? 'Kaynak (TIG/MIG) hızlarını göster'
                      : 'Medikal (Nazal/Maske) hızlarını göster'}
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
                            className={`p-2.5 rounded-2xl text-center transition-all ${
                              active
                                ? 'bg-[#0D0E12] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <div className="font-mono text-xs font-extrabold">{p.label}</div>
                            <div
                              className={`text-[10px] ${
                                active ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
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
            /* SIVILAŞTIRILMIŞ GAZ MODU (TARTI / KG) */
            <>
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 font-semibold flex items-start gap-2">
                <Scale className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>{cylinder.gas_type}</strong> sıvı gaz olduğu için doluluk{' '}
                  <strong>tartı ağırlığı (kg)</strong> ile ölçülür.
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold grid place-items-center">
                      1
                    </span>
                    <label
                      htmlFor="grossWeightInput"
                      className="text-sm font-extrabold text-[#0D0E12]"
                    >
                      Terazide kaç kg?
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
                      className="w-24 text-right font-mono text-2xl font-black text-[#1A3BF5] bg-[#EEF0FA] rounded-2xl px-2.5 py-1 outline-none"
                    />
                    <span className="font-mono text-xs font-bold text-slate-500">kg</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[#EEF0FA] text-center">
                  <div>
                    <div className="text-[10.5px] font-bold text-slate-500">Tartı</div>
                    <div className="font-mono font-extrabold text-sm text-[#0D0E12]">
                      {formatTR(grossWeightInput, 1)} kg
                    </div>
                  </div>
                  <div className="border-x border-slate-300/60">
                    <div className="text-[10.5px] font-bold text-slate-500">− Dara</div>
                    <div className="font-mono font-extrabold text-sm text-slate-600">
                      {formatTR(cylinder.tare_weight_kg, 1)} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] font-extrabold text-[#15803D]">= Net Gaz</div>
                    <div className="font-mono font-extrabold text-sm text-[#15803D]">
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
                      className="py-2.5 rounded-xl font-mono text-xs font-extrabold bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] active:scale-95"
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
                <div className="rounded-2xl bg-[#FEE2E2] border border-red-300 p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                  <AlertOctagon className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">
                      Dikkat: Beklenenden %{formatTR(anomalyPreview.deviationPercent, 0)} daha hafif!
                    </p>
                    <p className="mt-0.5">
                      Tahmin <strong>{formatTR(anomalyPreview.expectedValue, 1)} kg</strong> iken net{' '}
                      <strong>{formatTR(anomalyPreview.actualValue, 1)} kg</strong> ölçüldü.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold grid place-items-center">
                      2
                    </span>
                    <span className="text-sm font-extrabold text-[#0D0E12]">Tüketim hızı?</span>
                  </div>
                  <div className="inline-flex rounded-full bg-[#0D0E12] p-1">
                    <button
                      type="button"
                      onClick={() => setLiquefiedUnit('kg_h')}
                      className={`px-3 py-1 rounded-full text-xs font-mono font-extrabold ${
                        liquefiedUnit === 'kg_h' ? 'bg-white text-[#0D0E12]' : 'text-slate-400'
                      }`}
                    >
                      kg/saat
                    </button>
                    <button
                      type="button"
                      onClick={() => setLiquefiedUnit('lpm')}
                      className={`px-3 py-1 rounded-full text-xs font-mono font-extrabold ${
                        liquefiedUnit === 'lpm' ? 'bg-white text-[#0D0E12]' : 'text-slate-400'
                      }`}
                    >
                      L/dk
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {spec.flowPresets.map((p) => {
                    const targetKg =
                      p.kgPerHour ?? Number(((p.lpm * 60) / (spec.litersPerKg ?? 546)).toFixed(2));
                    const active = Math.abs(kgPerHourInput - targetKg) < 0.05;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setKgPerHourInput(targetKg);
                          setFlowLpmInput(p.lpm);
                        }}
                        className={`p-3 rounded-2xl text-left transition-all active:scale-95 ${
                          active ? 'bg-[#1A3BF5] text-white' : 'bg-[#EEF0FA] text-[#0D0E12]'
                        }`}
                      >
                        <div className="font-mono text-xs font-extrabold">{p.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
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
                      className="w-28 font-mono text-lg font-extrabold text-[#0D0E12] bg-[#EEF0FA] rounded-2xl px-3 py-2 outline-none"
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
                        setKgPerHourInput(
                          Number(((v * 60) / (spec.litersPerKg ?? 546)).toFixed(2))
                        );
                      }}
                      className="w-28 font-mono text-lg font-extrabold text-[#0D0E12] bg-[#EEF0FA] rounded-2xl px-3 py-2 outline-none"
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

          {/* ADIM 3: ÖNİZLEME VE KAYDET */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="rounded-2xl bg-[#EEF0FA] px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700">Tahmini gidiş süresi:</span>
              <span className="font-mono text-sm font-black text-[#1A3BF5]">
                {formatDurationHuman(previewTelemetry.remainingMinutes)}{' '}
                {previewTelemetry.estimatedFinishDate && (
                  <span className="text-xs font-semibold text-slate-600">
                    ({formatClockTR(previewTelemetry.estimatedFinishDate)})
                  </span>
                )}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSaveSession}
              className="w-full inline-flex items-center justify-center gap-2 py-4 px-5 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-[#1A3BF5]/25 transition-all"
            >
              {cylinder.status === 'Kullanımda' ? (
                <>
                  <RefreshCw className="w-4.5 h-4.5" />
                  Ölçümü Kaydet ve Güncelle
                </>
              ) : (
                <>
                  <Play className="w-4.5 h-4.5" />
                  Tüketimi Başlat
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowLocationPicker((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-[#EEF0FA] hover:bg-[#E2E6F7] text-[#0D0E12] font-extrabold text-xs"
              >
                <MapPin className="w-4 h-4 text-[#1A3BF5]" />
                Yer Değiştir
              </button>

              {cylinder.status !== 'Boş' ? (
                <button
                  type="button"
                  onClick={() => markAsEmpty(cylinder.qr_code)}
                  className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 font-extrabold text-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  Boş İşaretle
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => markAsFullInStock(cylinder.qr_code, 'Ana Depo')}
                  className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-[#16A34A] hover:bg-emerald-700 text-white font-extrabold text-xs"
                >
                  <PackageCheck className="w-4 h-4" />
                  Dolu Teslim Al
                </button>
              )}
            </div>
          </div>

          {/* Yer Değiştirme Paneli */}
          {showLocationPicker && (
            <div className="rounded-2xl bg-[#EEF0FA] p-4 space-y-3">
              <div className="text-xs font-extrabold text-[#0D0E12]">Tüp nereye taşındı?</div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_LOCATIONS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      changeLocation(cylinder.qr_code, loc);
                      setShowLocationPicker(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold ${
                      cylinder.location === loc
                        ? 'bg-[#0D0E12] text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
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
                  className="flex-1 px-3.5 py-2 rounded-full border border-slate-200 bg-white text-xs outline-none focus:border-[#1A3BF5]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold"
                >
                  Kaydet
                </button>
              </form>
            </div>
          )}
        </section>

        {/* 3. İşlem Geçmişi Bento */}
        <section className="rounded-[28px] bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-extrabold text-[#0D0E12] flex items-center gap-2">
              <History className="w-4 h-4 text-[#1A3BF5]" />
              Son İşlemler ({cylinder.logs.length})
            </h2>
            {cylinder.logs.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllLogs((v) => !v)}
                className="text-xs font-extrabold text-[#1A3BF5] hover:underline"
              >
                {showAllLogs ? 'Daha az' : 'Tümünü gör'}
              </button>
            )}
          </div>

          <ol className="space-y-2">
            {visibleLogs.map((log) => (
              <li
                key={log.id}
                className={`p-3 rounded-2xl flex items-start justify-between gap-2.5 ${
                  log.isAnomaly
                    ? 'bg-[#FEE2E2] text-red-900'
                    : log.type === 'anomaly_resolved' || log.type === 'refill_completed'
                    ? 'bg-[#DCFCE7] text-emerald-950'
                    : 'bg-[#EEF0FA]/75 text-[#0D0E12]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="mt-0.5 shrink-0">
                    {log.isAnomaly ? (
                      <AlertOctagon className="w-4 h-4 text-red-600" />
                    ) : log.type === 'anomaly_resolved' || log.type === 'refill_completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                    ) : (
                      <Clock className="w-4 h-4 text-[#1A3BF5]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold">{log.title}</p>
                    <p className="text-[11px] opacity-80 mt-0.5">{log.details}</p>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono text-slate-500 shrink-0">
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
