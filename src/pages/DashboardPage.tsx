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
import { MobileHeader } from '../components/MobileHeader';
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
    ? 'border-red-400 bg-white ring-2 ring-red-200'
    : isCrit
    ? 'border-amber-400 bg-white ring-2 ring-amber-200/70'
    : 'border-transparent bg-white hover:border-[#1A3BF5]/30';

  const barColor = isAlert ? 'bg-red-600' : isCrit ? 'bg-amber-500' : 'bg-[#1A3BF5]';

  return (
    <Link
      to={`/t/${encodeURIComponent(cylinder.qr_code)}`}
      className={`group rounded-[24px] border p-4 shadow-xs transition-all flex flex-col justify-between gap-3 active:scale-[0.99] ${cardStyle}`}
    >
      <div className="space-y-3">
        {/* Üst Satır: Gaz Adı ve Durum */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <GasBadge gasType={cylinder.gas_type} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-sm text-[#0D0E12]">
                  {cylinder.qr_code}
                </span>
                <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#EEF0FA] text-slate-700">
                  {cylinder.water_volume_liters} L
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 truncate mt-0.5">
                {cylinder.gas_type}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {isCrit && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-red-600 text-white">
                <AlertTriangle className="w-3 h-3" />
                AZ KALDI
              </span>
            )}
            {isAlert && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-red-100 text-red-800">
                <AlertOctagon className="w-3 h-3" />
                SIZINTI
              </span>
            )}
            {!isCrit && !isAlert && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-[#DCFCE7] text-[#15803D]">
                ● Kullanımda
              </span>
            )}
          </div>
        </div>

        {/* Sızıntı Uyarısı Özeti */}
        {isAlert && (
          <div className="px-3 py-2 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs font-bold leading-snug">
            Beklenenden hızlı düşüş var — vana ve hortumu kontrol edin.
          </div>
        )}

        {/* Ana Kalan Süre ve Seviye Kutusu */}
        <div className="p-3.5 rounded-2xl bg-[#EEF0FA] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10.5px] font-bold text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#1A3BF5]" />
              Kalan Süre
            </div>
            <div
              className={`text-2xl font-black font-mono tabular-nums tracking-tight mt-0.5 ${
                isCrit || telemetry.isDepleted ? 'text-red-600' : 'text-[#0D0E12]'
              }`}
            >
              {formatCountdownHMS(telemetry.remainingMinutes)}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">
              Bitiş:{' '}
              <strong className="text-[#0D0E12] font-mono">
                {formatClockTR(telemetry.estimatedFinishDate)}
              </strong>
            </div>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500">
              {cylinder.category === 'compressed' ? (
                <>
                  <Gauge className="w-3.5 h-3.5 text-[#1A3BF5]" />
                  Basınç
                </>
              ) : (
                <>
                  <Scale className="w-3.5 h-3.5 text-amber-600" />
                  Kalan Gaz
                </>
              )}
            </div>
            <div className="text-lg font-black font-mono tabular-nums text-[#0D0E12] mt-0.5">
              {cylinder.category === 'compressed'
                ? `${formatTR(telemetry.estimatedPressureBar ?? 0, 0)} bar`
                : `${formatTR(telemetry.liveNetWeightKg ?? 0, 1)} kg`}
            </div>
            <div className="text-[10.5px] font-mono font-semibold text-slate-500">
              {cylinder.category === 'compressed'
                ? `${formatTR(telemetry.effectiveFlowLpm, 1)} L/dk`
                : `${formatTR(telemetry.effectiveKgPerHour ?? 0, 1)} kg/sa`}
            </div>
          </div>
        </div>

        {/* Doluluk Çubuğu */}
        <div>
          <div className="flex items-center justify-between text-xs font-bold mb-1.5">
            <span className="text-slate-500">{formatDurationHuman(telemetry.remainingMinutes)}</span>
            <span
              className={`font-mono font-extrabold ${
                telemetry.fillPercent < 15 ? 'text-red-600' : 'text-[#1A3BF5]'
              }`}
            >
              %{Math.round(telemetry.fillPercent)}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#EEF0FA] overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${barColor}`}
              style={{ width: `${Math.max(4, telemetry.fillPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Alt Satır: Konum + İşlem Linki */}
      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-slate-600 truncate">
          <MapPin className="w-3.5 h-3.5 text-[#1A3BF5] shrink-0" />
          <span className="truncate">{cylinder.location}</span>
        </span>
        <span className="inline-flex items-center gap-1 font-extrabold text-[#1A3BF5] shrink-0">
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
        return (
          (a.telemetry.remainingMinutes ?? Number.MAX_SAFE_INTEGER) -
          (b.telemetry.remainingMinutes ?? Number.MAX_SAFE_INTEGER)
        );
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
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title="Depo Durumu"
        subtitle={`${stats.total} tüp • ${stats.active} aktif kullanımda`}
        backTo="/"
        rightSlot={
          <div className="flex items-center gap-1.5">
            {!showGuide && (
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="w-9 h-9 rounded-full bg-white/10 text-white grid place-items-center"
                title="Nasıl kullanılır?"
                aria-label="Nasıl kullanılır?"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
            <Link
              to="/scan"
              aria-label="QR / Barkod Okut"
              className="w-10 h-10 rounded-full bg-[#1A3BF5] text-white grid place-items-center shadow-md shadow-[#1A3BF5]/35 active:scale-95"
            >
              <QrCode className="w-4.5 h-4.5" />
            </Link>
          </div>
        }
      />

      <div className="flex-1 px-2.5 pt-1 pb-28 space-y-2.5">
        {/* İlk Kullanım İçin 3 Adımlık Hızlı Rehber (Kapatılabilir) */}
        {showGuide && (
          <section className="rounded-[26px] bg-[#1A3BF5] text-white p-4 relative">
            <button
              type="button"
              onClick={dismissGuide}
              className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white grid place-items-center"
              aria-label="Rehberi kapat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-100 mb-2.5">
              3 Adımda Hızlı Başlangıç
            </p>
            <div className="grid grid-cols-1 gap-2 pr-6">
              <div className="bg-white/12 rounded-2xl p-3">
                <span className="text-xs font-extrabold">1. Tüpü Seç veya Okut</span>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  Aşağıdan bir tüpe dokunun ya da <strong>QR Tara</strong> butonunu açın.
                </p>
              </div>
              <div className="bg-white/12 rounded-2xl p-3">
                <span className="text-xs font-extrabold">2. Değeri Gir</span>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  Oksijen/Argon için <strong>bar</strong>, CO₂ için <strong>tartı ağırlığı (kg)</strong>{' '}
                  seçin.
                </p>
              </div>
              <div className="bg-white/12 rounded-2xl p-3">
                <span className="text-xs font-extrabold">3. Canlı Takip Et</span>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  Kalan süre otomatik geri sayar; <strong>30 dk altı</strong> ve{' '}
                  <strong>sızıntı</strong> en üstte uyarır.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 5 KPI Özet Bento Kartları */}
        <section aria-label="Özet Sayılar" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKpiFilter('all')}
            className={`text-left px-4 py-3.5 rounded-[24px] transition-all active:scale-[0.98] ${
              kpiFilter === 'all'
                ? 'bg-[#1A3BF5] text-white shadow-lg shadow-[#1A3BF5]/25'
                : 'bg-white text-[#0D0E12]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold opacity-80">
              <span>Toplam</span>
              <CylinderIcon className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums">{stats.total}</div>
          </button>

          <button
            type="button"
            onClick={() => toggleKpi('active')}
            className={`text-left px-4 py-3.5 rounded-[24px] transition-all active:scale-[0.98] ${
              kpiFilter === 'active'
                ? 'bg-[#1A3BF5] text-white shadow-lg shadow-[#1A3BF5]/25'
                : 'bg-[#EEF0FA] text-[#0D0E12]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={kpiFilter === 'active' ? 'text-blue-100' : 'text-[#1A3BF5]'}>
                Kullanımda
              </span>
              <Activity
                className={`w-4 h-4 ${kpiFilter === 'active' ? 'text-white' : 'text-[#1A3BF5]'}`}
              />
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums">{stats.active}</div>
          </button>

          <button
            type="button"
            onClick={() => toggleKpi('critical')}
            className={`text-left px-4 py-3.5 rounded-[24px] transition-all active:scale-[0.98] ${
              kpiFilter === 'critical'
                ? 'bg-amber-500 text-white'
                : stats.critical > 0
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-white text-[#0D0E12]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Az Kaldı</span>
              <Flame className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums">{stats.critical}</div>
          </button>

          <button
            type="button"
            onClick={() => toggleKpi('anomaly')}
            className={`text-left px-4 py-3.5 rounded-[24px] transition-all active:scale-[0.98] ${
              kpiFilter === 'anomaly'
                ? 'bg-red-600 text-white'
                : stats.anomaly > 0
                ? 'bg-[#FEE2E2] text-[#991B1B]'
                : 'bg-white text-[#0D0E12]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Sızıntı</span>
              <AlertOctagon className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums">{stats.anomaly}</div>
          </button>

          <button
            type="button"
            onClick={() => toggleKpi('empty')}
            className={`col-span-2 text-left px-4 py-3 rounded-[22px] transition-all flex items-center justify-between active:scale-[0.99] ${
              kpiFilter === 'empty'
                ? 'bg-[#16A34A] text-white'
                : 'bg-white text-[#0D0E12]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <PackageCheck className="w-4 h-4" />
              <span>Boş / Dolum Bekleyen Tüpler</span>
            </div>
            <span className="text-xl font-black font-mono tabular-nums">{stats.empty}</span>
          </button>
        </section>

        {/* Lokasyon Filtresi ve Arama Bento */}
        <section className="rounded-[26px] bg-white p-3.5 space-y-2.5">
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Birim filtresi"
          >
            {LOCATION_GROUPS.map((loc) => {
              const active = selectedLocation === loc;
              return (
                <button
                  key={loc}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedLocation(loc)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0D0E12] text-white'
                      : 'bg-[#EEF0FA] text-slate-700 hover:bg-[#E2E6F7]'
                  }`}
                >
                  {loc}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Kod, gaz veya birim ara..."
              className="w-full pl-10 pr-3 py-2.5 rounded-full border border-slate-200 bg-[#EEF0FA]/60 text-xs font-semibold text-[#0D0E12] focus:bg-white focus:border-[#1A3BF5] outline-none"
            />
          </div>
        </section>

        {/* Aktif Kullanımdaki Tüpler */}
        {activeItems.length > 0 && (
          <section className="rounded-[28px] bg-[#EEF0FA] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0D0E12] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Şu An Kullanılan ({activeItems.length})
              </h2>
              <span className="text-[10.5px] font-bold text-slate-500">Ölçüm için dokunun</span>
            </div>

            <div className="space-y-2.5">
              {activeItems.map(({ cylinder, telemetry }) => (
                <ActiveCylinderCard key={cylinder.id} cylinder={cylinder} telemetry={telemetry} />
              ))}
            </div>
          </section>
        )}

        {/* Depodaki Dolu ve Boş Tüpler */}
        {stockItems.length > 0 && (
          <section className="rounded-[28px] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Depo &amp; Boş Tüpler ({stockItems.length})
              </h2>
              {stats.empty > 0 && (
                <Link
                  to="/admin?tab=refill"
                  className="text-xs font-extrabold text-[#1A3BF5] hover:underline"
                >
                  Sipariş ({stats.empty}) →
                </Link>
              )}
            </div>

            <div className="space-y-2">
              {stockItems.map(({ cylinder, telemetry }) => {
                const isFull = cylinder.status === 'Depoda Dolu';
                return (
                  <Link
                    key={cylinder.id}
                    to={`/t/${encodeURIComponent(cylinder.qr_code)}`}
                    className="rounded-[20px] bg-[#EEF0FA]/70 hover:bg-[#EEF0FA] p-3 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GasBadge gasType={cylinder.gas_type} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                            {cylinder.qr_code}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              isFull
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-white text-slate-600'
                            }`}
                          >
                            {cylinder.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {cylinder.gas_type} · {cylinder.water_volume_liters} L ·{' '}
                          {cylinder.location}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-extrabold text-xs text-[#0D0E12] shrink-0">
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
          <div className="rounded-[28px] bg-white p-8 text-center">
            <p className="font-extrabold text-[#0D0E12] text-sm">Bu filtrede tüp bulunamadı.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedLocation('Tümü');
                setKpiFilter('all');
                setSearchTerm('');
              }}
              className="mt-3 px-5 py-2.5 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold"
            >
              Tüm Tüpleri Göster
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
