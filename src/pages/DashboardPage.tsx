import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Clock,
  Cylinder as CylinderIcon,
  Flame,
  Gauge,
  HelpCircle,
  MapPin,
  PackageCheck,
  QrCode,
  Scale,
  Search,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { Cylinder, LOCATION_GROUPS } from '../types/cylinder';
import {
  computeLiveTelemetry,
  formatClockTR,
  formatCountdownHMS,
  formatDurationHuman,
  formatTR,
  LiveTelemetry,
  matchesLocationGroup
} from '../lib/physics';
import { GasBadge } from '../components/GasBadge';
import { useLiveNow } from '../hooks/useLiveNow';

type KpiFilter = 'all' | 'active' | 'critical' | 'anomaly' | 'empty';

const GUIDE_DISMISSED_KEY = 'tuptakip_guide_hidden_v1';

interface ActiveCardProps {
  cylinder: Cylinder;
  telemetry: LiveTelemetry;
}

const ActiveCylinderCard: React.FC<ActiveCardProps> = React.memo(({ cylinder, telemetry }) => {
  const isAlert = Boolean(cylinder.has_anomaly);
  const isCrit = telemetry.isCritical;

  const cardStyle = isAlert
    ? 'border-red-400 bg-gradient-to-b from-red-50/70 to-white ring-1 ring-red-400/40'
    : isCrit
    ? 'border-orange-400 bg-gradient-to-b from-orange-50/70 to-white ring-1 ring-orange-400/40'
    : 'border-slate-200 bg-white hover:border-sky-300';

  const barColor = isAlert ? 'bg-red-600' : isCrit ? 'bg-orange-500' : 'bg-sky-600';

  return (
    <Link
      to={`/t/${encodeURIComponent(cylinder.qr_code)}`}
      className={`group rounded-2xl border p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3.5 ${cardStyle}`}
    >
      <div className="space-y-3">
        {/* Üst Satır: Gaz Adı ve Durum */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <GasBadge gasType={cylinder.gas_type} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-sm text-slate-900">
                  {cylinder.qr_code}
                </span>
                <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  {cylinder.water_volume_liters} L
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-600 truncate mt-0.5">
                {cylinder.gas_type}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {isCrit && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-red-600 text-white">
                <AlertTriangle className="w-3 h-3" />
                AZ KALDI
              </span>
            )}
            {isAlert && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-red-100 text-red-800 border border-red-300">
                <AlertOctagon className="w-3 h-3" />
                SIZINTI ŞÜPHESİ
              </span>
            )}
            {!isCrit && !isAlert && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">
                Kullanımda
              </span>
            )}
          </div>
        </div>

        {/* Sızıntı Uyarısı Özeti */}
        {isAlert && (
          <div className="px-3 py-2 rounded-xl bg-red-100/80 border border-red-200 text-red-900 text-xs font-semibold leading-snug">
            Beklenenden hızlı düşüş var — vana ve hortumu kontrol edin.
          </div>
        )}

        {/* Ana Kalan Süre ve Seviye Kutusu */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              Kalan Süre
            </div>
            <div
              className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight mt-0.5 ${
                isCrit || telemetry.isDepleted ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {formatCountdownHMS(telemetry.remainingMinutes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Bitiş: <strong className="text-slate-700 font-mono">{formatClockTR(telemetry.estimatedFinishDate)}</strong>
            </div>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
              {cylinder.category === 'compressed' ? (
                <>
                  <Gauge className="w-3.5 h-3.5 text-sky-600" />
                  Basınç
                </>
              ) : (
                <>
                  <Scale className="w-3.5 h-3.5 text-amber-600" />
                  Kalan Gaz
                </>
              )}
            </div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
              {cylinder.category === 'compressed'
                ? `${formatTR(telemetry.estimatedPressureBar ?? 0, 0)} bar`
                : `${formatTR(telemetry.liveNetWeightKg ?? 0, 1)} kg`}
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {cylinder.category === 'compressed'
                ? `${formatTR(telemetry.effectiveFlowLpm, 1)} L/dk`
                : `${formatTR(telemetry.effectiveKgPerHour ?? 0, 1)} kg/sa`}
            </div>
          </div>
        </div>

        {/* Doluluk Çubuğu */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold mb-1">
            <span className="text-slate-500">
              {formatDurationHuman(telemetry.remainingMinutes)}
            </span>
            <span
              className={`font-mono font-bold ${
                telemetry.fillPercent < 15 ? 'text-red-600' : 'text-slate-700'
              }`}
            >
              %{Math.round(telemetry.fillPercent)} dolu
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${barColor}`}
              style={{ width: `${Math.max(3, telemetry.fillPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Alt Satır: Konum + İşlem Linki */}
      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{cylinder.location}</span>
        </span>
        <span className="inline-flex items-center gap-1 font-bold text-sky-600 shrink-0">
          Güncelle
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </Link>
  );
});

export const DashboardPage: React.FC = () => {
  const { cylinders } = useCylinders();
  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 1000);

  const [selectedLocation, setSelectedLocation] = useState<string>('Tümü');
  const [kpiFilter, setKpiFilter] = useState<KpiFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showGuide, setShowGuide] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUIDE_DISMISSED_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const dismissGuide = () => {
    setShowGuide(false);
    try {
      localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const enriched = useMemo(
    () => cylinders.map((cylinder) => ({ cylinder, telemetry: computeLiveTelemetry(cylinder, nowMs) })),
    [cylinders, nowMs]
  );

  const stats = useMemo(() => {
    let active = 0;
    let critical = 0;
    let anomaly = 0;
    let empty = 0;
    for (const item of enriched) {
      if (item.cylinder.status === 'Kullanımda') active++;
      if (item.telemetry.isCritical) critical++;
      if (item.cylinder.has_anomaly) anomaly++;
      if (item.cylinder.status === 'Boş') empty++;
    }
    return { total: enriched.length, active, critical, anomaly, empty };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLocaleLowerCase('tr-TR');
    return enriched
      .filter(({ cylinder, telemetry }) => {
        if (!matchesLocationGroup(cylinder.location, selectedLocation)) return false;
        if (kpiFilter === 'active' && cylinder.status !== 'Kullanımda') return false;
        if (kpiFilter === 'critical' && !telemetry.isCritical) return false;
        if (kpiFilter === 'anomaly' && !cylinder.has_anomaly) return false;
        if (kpiFilter === 'empty' && cylinder.status !== 'Boş') return false;
        if (q) {
          const hay = `${cylinder.qr_code} ${cylinder.gas_type} ${cylinder.location} ${cylinder.notes ?? ''}`.toLocaleLowerCase('tr-TR');
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rank = (x: typeof a) => {
          if (x.cylinder.has_anomaly && x.telemetry.isCritical) return 0;
          if (x.telemetry.isCritical) return 1;
          if (x.cylinder.has_anomaly) return 2;
          if (x.cylinder.status === 'Kullanımda') return 3;
          if (x.cylinder.status === 'Depoda Dolu') return 4;
          return 5;
        };
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        return (a.telemetry.remainingMinutes ?? Number.MAX_SAFE_INTEGER) -
          (b.telemetry.remainingMinutes ?? Number.MAX_SAFE_INTEGER);
      });
  }, [enriched, selectedLocation, kpiFilter, searchTerm]);

  const activeItems = useMemo(
    () => filtered.filter((i) => i.cylinder.status === 'Kullanımda'),
    [filtered]
  );
  const stockItems = useMemo(
    () => filtered.filter((i) => i.cylinder.status !== 'Kullanımda'),
    [filtered]
  );

  const toggleKpi = (key: KpiFilter) => setKpiFilter((prev) => (prev === key ? 'all' : key));

  return (
    <div className="space-y-5">
      {/* Üst Başlık ve Tek Ana Aksiyon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Tüp Durum Ekranı
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kullanımdaki tüplerin kalan sürelerini canlı olarak buradan takip edin.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!showGuide && (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
              title="Nasıl kullanılır?"
              aria-label="Nasıl kullanılır?"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
          )}
          <Link
            to="/scan"
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-md shadow-sky-600/20 transition-colors"
          >
            <QrCode className="w-5 h-5" />
            <span>QR / Barkod Okut</span>
          </Link>
        </div>
      </div>

      {/* İlk Kullanım İçin 3 Adımlık Hızlı Rehber (Kapatılabilir) */}
      {showGuide && (
        <section className="rounded-2xl bg-sky-50 border border-sky-200 p-4 relative">
          <button
            type="button"
            onClick={dismissGuide}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-sky-700 hover:bg-sky-100"
            aria-label="Rehberi kapat"
          >
            <X className="w-4 h-4" />
          </button>
          <p className="text-xs font-extrabold uppercase tracking-wider text-sky-800 mb-2.5">
            3 Adımda Hızlı Başlangıç
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pr-6">
            <div className="bg-white/90 rounded-xl p-3 border border-sky-100">
              <span className="text-xs font-extrabold text-sky-700">1. Tüpü Seç veya Okut</span>
              <p className="text-xs text-slate-600 mt-0.5">
                Aşağıdan bir tüpe dokunun ya da <strong>QR / Barkod Okut</strong> butonunu açın.
              </p>
            </div>
            <div className="bg-white/90 rounded-xl p-3 border border-sky-100">
              <span className="text-xs font-extrabold text-sky-700">2. Değeri Gir</span>
              <p className="text-xs text-slate-600 mt-0.5">
                Oksijen/Argon için <strong>bar</strong>, CO₂ için <strong>tartı ağırlığı (kg)</strong> seçin.
              </p>
            </div>
            <div className="bg-white/90 rounded-xl p-3 border border-sky-100">
              <span className="text-xs font-extrabold text-sky-700">3. Canlı Takip Et</span>
              <p className="text-xs text-slate-600 mt-0.5">
                Kalan süre otomatik geri sayar; <strong>30 dk altı</strong> ve <strong>sızıntı</strong> en üstte uyarır.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Sadeleştirilmiş 5 Özet Kart */}
      <section aria-label="Özet Sayılar" className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setKpiFilter('all')}
          className={`text-left px-3.5 py-3 rounded-2xl border bg-white transition-all ${
            kpiFilter === 'all' ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Toplam</span>
            <CylinderIcon className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
            {stats.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleKpi('active')}
          className={`text-left px-3.5 py-3 rounded-2xl border bg-white transition-all ${
            kpiFilter === 'active' ? 'border-sky-600 ring-2 ring-sky-500/20 bg-sky-50/40' : 'border-slate-200 hover:border-sky-300'
          }`}
        >
          <div className="flex items-center justify-between text-sky-700 text-xs font-semibold">
            <span>Kullanımda</span>
            <Activity className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-sky-700">
            {stats.active}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleKpi('critical')}
          className={`text-left px-3.5 py-3 rounded-2xl border transition-all ${
            kpiFilter === 'critical'
              ? 'border-orange-500 ring-2 ring-orange-500/20 bg-orange-50'
              : stats.critical > 0
              ? 'border-orange-300 bg-orange-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-orange-700 text-xs font-semibold">
            <span>Az Kaldı</span>
            <Flame className="w-4 h-4 text-orange-600" />
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-orange-700">
            {stats.critical}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleKpi('anomaly')}
          className={`text-left px-3.5 py-3 rounded-2xl border transition-all ${
            kpiFilter === 'anomaly'
              ? 'border-red-600 ring-2 ring-red-500/20 bg-red-50'
              : stats.anomaly > 0
              ? 'border-red-300 bg-red-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-red-700 text-xs font-semibold">
            <span>Sızıntı</span>
            <AlertOctagon className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-red-700">
            {stats.anomaly}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleKpi('empty')}
          className={`col-span-2 sm:col-span-1 text-left px-3.5 py-3 rounded-2xl border bg-white transition-all ${
            kpiFilter === 'empty' ? 'border-emerald-600 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Boş</span>
            <PackageCheck className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-800">
            {stats.empty}
          </div>
        </button>
      </section>

      {/* Lokasyon Filtresi ve Arama */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 bg-white p-3 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:pb-0" role="tablist" aria-label="Birim filtresi">
          {LOCATION_GROUPS.map((loc) => {
            const active = selectedLocation === loc;
            return (
              <button
                key={loc}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedLocation(loc)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {loc}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-60">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Kod, gaz veya birim ara..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-sky-500 outline-none"
          />
        </div>
      </section>

      {/* Aktif Kullanımdaki Tüpler */}
      {activeItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Şu An Kullanılan Tüpler ({activeItems.length})
            </h2>
            <span className="text-xs text-slate-500 hidden sm:inline">
              Ölçüm girmek için herhangi bir tüpe dokunun
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeItems.map(({ cylinder, telemetry }) => (
              <ActiveCylinderCard key={cylinder.id} cylinder={cylinder} telemetry={telemetry} />
            ))}
          </div>
        </section>
      )}

      {/* Depodaki Dolu ve Boş Tüpler */}
      {stockItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-600">
              Depo &amp; Boş Tüpler ({stockItems.length})
            </h2>
            {stats.empty > 0 && (
              <Link to="/admin?tab=refill" className="text-xs font-bold text-sky-600 hover:underline">
                Boş tüp siparişi ({stats.empty}) →
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stockItems.map(({ cylinder, telemetry }) => {
              const isFull = cylinder.status === 'Depoda Dolu';
              return (
                <Link
                  key={cylinder.id}
                  to={`/t/${encodeURIComponent(cylinder.qr_code)}`}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-sky-300 p-3.5 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GasBadge gasType={cylinder.gas_type} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {cylinder.qr_code}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            isFull ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {cylinder.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {cylinder.gas_type} · {cylinder.water_volume_liters} L · {cylinder.location}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-sm text-slate-700 shrink-0">
                    {cylinder.status === 'Boş'
                      ? 'Boş'
                      : cylinder.category === 'compressed'
                      ? `${formatTR(telemetry.estimatedPressureBar ?? 0, 0)} bar`
                      : `${formatTR(telemetry.liveNetWeightKg ?? 0, 1)} kg`}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {filtered.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="font-bold text-slate-800">Bu filtrede tüp bulunamadı.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedLocation('Tümü');
              setKpiFilter('all');
              setSearchTerm('');
            }}
            className="mt-3 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            Tüm Tüpleri Göster
          </button>
        </div>
      )}
    </div>
  );
};
