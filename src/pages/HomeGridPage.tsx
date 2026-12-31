import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  CloudUpload,
  FileCheck2,
  FileInput,
  FileSpreadsheet,
  FileText,
  Flame,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Truck,
  UserCog,
  Warehouse,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { useField } from '../store/FieldContext';
import { computeLiveTelemetry, formatTimestampTR } from '../lib/physics';
import { useLiveNow } from '../hooks/useLiveNow';
import { DEPOT_AND_VEHICLE_LOCATIONS } from '../types/field';

function getInitials(name: string): string {
  const parts = (name || 'TT').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const HomeGridPage: React.FC = () => {
  const navigate = useNavigate();
  const { cylinders, syncState, lastSyncedAt, pushToast, resetSeedData } = useCylinders();
  const {
    customers,
    documents,
    transfers,
    operatorProfile,
    fieldSyncing,
    updateOperatorProfile,
    refreshFieldFromCloud
  } = useField();

  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 15000);

  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [draftName, setDraftName] = useState(operatorProfile.name);
  const [draftBranch, setDraftBranch] = useState(operatorProfile.branch);
  const [draftPlate, setDraftPlate] = useState(operatorProfile.vehicle_plate);
  const [draftDepot, setDraftDepot] = useState(operatorProfile.default_depot);

  const stats = useMemo(() => {
    let critical = 0;
    let anomaly = 0;
    let empty = 0;
    let active = 0;
    let full = 0;
    for (const c of cylinders) {
      if (c.status === 'Kullanımda') active++;
      if (c.status === 'Boş') empty++;
      if (c.status === 'Depoda Dolu') full++;
      if (c.has_anomaly) anomaly++;
      if (computeLiveTelemetry(c, nowMs).isCritical) critical++;
    }
    const total = cylinders.length;
    const readyCount = active + full;
    const capacityPct = total > 0 ? Math.round((readyCount / total) * 100) : 0;
    const teslimCount = documents.filter((d) => d.doc_type === 'teslim').length;
    const satisCount = documents.filter((d) => d.doc_type === 'satis').length;
    const cariSevkCount = documents.filter((d) => d.doc_type === 'cari-sevk').length;
    const alimCount = documents.filter((d) => d.doc_type === 'alim').length;
    const muhtelifCount = documents.filter((d) => d.doc_type === 'muhtelif').length;
    return {
      total,
      readyCount,
      capacityPct,
      critical,
      anomaly,
      empty,
      active,
      full,
      teslimCount,
      satisCount,
      cariSevkCount,
      alimCount,
      muhtelifCount
    };
  }, [cylinders, documents, nowMs]);

  const handleRefreshAll = async () => {
    try {
      const counts = await refreshFieldFromCloud(false);
      pushToast({
        tone: 'success',
        title: 'Bilgiler Buluttan Güncellendi',
        description: `${cylinders.length} tüp, ${counts.documents} evrak, ${counts.customers} cari eşitlendi.`
      });
    } catch {
      pushToast({
        tone: 'warning',
        title: 'Bağlantı Kurulamadı',
        description: 'Cihazdaki son önbellek verileri kullanılıyor.'
      });
    }
  };

  const openProfileEditor = () => {
    setDraftName(operatorProfile.name);
    setDraftBranch(operatorProfile.branch);
    setDraftPlate(operatorProfile.vehicle_plate);
    setDraftDepot(operatorProfile.default_depot);
    setShowProfileModal(true);
  };

  const firstName = operatorProfile.name.trim().split(/\s+/)[0] || 'Operatör';

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12] px-2.5 pt-2 pb-28 space-y-2.5">
      {/* 1. Editorial Karşılama Başlığı (Obsidyen Kabuk) */}
      <header className="px-2 pt-1 pb-1.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={openProfileEditor}
          className="text-left min-w-0 group active:opacity-80 transition"
        >
          <p className="text-[11px] font-semibold text-slate-400 tracking-wide flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            <span>{operatorProfile.branch}</span>
            <span className="opacity-40">•</span>
            <span className="font-mono text-slate-300">{operatorProfile.vehicle_plate}</span>
          </p>
          <h1 className="text-[22px] font-extrabold tracking-tight text-white leading-tight mt-0.5 truncate">
            Merhaba, {firstName}
          </h1>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            title="Bilgileri Güncelle"
            aria-label="Bilgileri Güncelle"
            className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.15] text-white grid place-items-center active:scale-95 transition"
          >
            <RefreshCw className={`w-4 h-4 ${fieldSyncing ? 'animate-spin text-[#60A5FA]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openProfileEditor}
            title="Operatör ve Araç Profili"
            aria-label="Operatör ve Araç Profili"
            className="w-10 h-10 rounded-full bg-[#1A3BF5] text-white font-extrabold text-xs tracking-wide grid place-items-center shadow-[0_6px_18px_rgba(26,59,245,0.45)] active:scale-95 transition"
          >
            {getInitials(operatorProfile.name)}
          </button>
        </div>
      </header>

      {/* Canlı Kritik / Sızıntı Uyarı Şeridi (Yalnızca uyarı varsa görünür) */}
      {(stats.critical > 0 || stats.anomaly > 0) && (
        <button
          type="button"
          onClick={() => navigate('/depo')}
          className="w-full rounded-[22px] bg-[#FEE2E2] text-[#991B1B] px-4 py-3 flex items-center justify-between gap-2.5 text-left active:scale-[0.99] transition shadow-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#EF4444] text-white grid place-items-center shrink-0">
              {stats.anomaly > 0 ? (
                <AlertOctagon className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#DC2626]">
                Acil Saha Uyarısı
              </div>
              <div className="text-xs font-extrabold truncate">
                {stats.critical > 0 && `${stats.critical} kritik tüp (<30 dk)`}
                {stats.critical > 0 && stats.anomaly > 0 && ' • '}
                {stats.anomaly > 0 && `${stats.anomaly} sızıntı alarmı`}
              </div>
            </div>
          </div>
          <span className="w-8 h-8 rounded-full bg-[#0D0E12] text-white grid place-items-center shrink-0">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      )}

      {/* 2. Elektrik Kobalt Hero Filo & Doluluk Kartı */}
      <section className="rounded-[28px] bg-[#1A3BF5] text-white p-5 relative overflow-hidden shadow-[0_14px_34px_rgba(26,59,245,0.28)]">
        <div className="pointer-events-none absolute -top-12 -right-10 w-40 h-40 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-14 -left-8 w-36 h-36 rounded-full bg-[#60A5FA]/20 blur-2xl" />

        <div className="relative space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
              Filo Hazırlık Oranı
            </span>
            <span className="text-[11px] font-semibold text-blue-100/90 tabular-nums">
              {stats.readyCount}/{stats.total} hazır tüp
            </span>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[44px] font-black tracking-tighter leading-none tabular-nums">
                %{stats.capacityPct}
              </div>
              <p className="text-xs font-medium text-blue-100 mt-1.5">
                {stats.active} aktif kullanımda · {stats.full} depoda dolu · {stats.empty} boş
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/scan')}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-[#0D0E12] text-xs font-extrabold shadow-lg active:scale-95 transition"
            >
              <QrCode className="w-4 h-4 text-[#1A3BF5]" />
              QR Tara
            </button>
          </div>

          {/* Doluluk Çubuğu */}
          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-[width] duration-500"
                style={{ width: `${Math.max(4, stats.capacityPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-100/90">
              <span>{operatorProfile.default_depot}</span>
              <button
                type="button"
                onClick={() => navigate('/depo')}
                className="inline-flex items-center gap-1 text-white font-extrabold hover:underline"
              >
                Depo Durumunu Aç
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Soft Lila (Periwinkle) Bento — Hızlı Saha Operasyonları (4 Ana Modül) */}
      <section className="rounded-[28px] bg-[#EEF0FA] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-tight text-[#0D0E12]">
              Saha Operasyonları
            </h2>
            <p className="text-[11px] font-medium text-slate-500">
              Günlük teslim, transfer, dolum ve barkod okuma
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10.5px] font-extrabold">
            {stats.active} Aktif
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {/* Modül 1: Teslim Fişi */}
          <button
            type="button"
            onClick={() => navigate('/evrak/teslim')}
            className="text-left rounded-[22px] bg-white p-3.5 shadow-[0_2px_10px_rgba(13,14,18,0.04)] hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[112px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-2xl bg-[#1A3BF5]/10 text-[#1A3BF5] grid place-items-center">
                <FileCheck2 className="w-5 h-5" />
              </div>
              {stats.teslimCount > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-[#0D0E12] text-white text-[10.5px] font-extrabold tabular-nums">
                  {stats.teslimCount}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div className="mt-3">
              <div className="text-[13.5px] font-extrabold text-[#0D0E12] leading-tight">
                Teslim Fişi
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                Verilen / Alınan fişler
              </div>
            </div>
          </button>

          {/* Modül 2: Depo Transferi */}
          <button
            type="button"
            onClick={() => navigate('/transfer')}
            className="text-left rounded-[22px] bg-white p-3.5 shadow-[0_2px_10px_rgba(13,14,18,0.04)] hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[112px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-2xl bg-[#EEF0FA] text-[#0D0E12] grid place-items-center">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
              {transfers.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-[#EEF0FA] text-[#1A3BF5] text-[10.5px] font-extrabold tabular-nums">
                  {transfers.length}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div className="mt-3">
              <div className="text-[13.5px] font-extrabold text-[#0D0E12] leading-tight">
                Depo Transferi
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                {operatorProfile.vehicle_plate} → Depo
              </div>
            </div>
          </button>

          {/* Modül 3: Tüp Dolum */}
          <button
            type="button"
            onClick={() => navigate('/dolum')}
            className="text-left rounded-[22px] bg-white p-3.5 shadow-[0_2px_10px_rgba(13,14,18,0.04)] hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[112px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 grid place-items-center">
                <Flame className="w-5 h-5" />
              </div>
              {stats.empty > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10.5px] font-extrabold tabular-nums">
                  {stats.empty} Boş
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div className="mt-3">
              <div className="text-[13.5px] font-extrabold text-[#0D0E12] leading-tight">
                Tüp Dolum
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                Seri okut &amp; dolum al
              </div>
            </div>
          </button>

          {/* Modül 4: Tüp Detayı */}
          <button
            type="button"
            onClick={() => navigate('/scan')}
            className="text-left rounded-[22px] bg-white p-3.5 shadow-[0_2px_10px_rgba(13,14,18,0.04)] hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[112px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="w-10 h-10 rounded-2xl bg-[#0D0E12] text-white grid place-items-center">
                <QrCode className="w-5 h-5" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#1A3BF5]" />
            </div>
            <div className="mt-3">
              <div className="text-[13.5px] font-extrabold text-[#0D0E12] leading-tight">
                Tüp Detayı
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                Basınç, kantar &amp; QR
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 4. Beyaz Bento — İrsaliye & Sevk İşlemleri (4 Evrak Modülü) */}
      <section className="rounded-[28px] bg-white p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 px-0.5">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-tight text-[#0D0E12]">
              İrsaliye &amp; Sevk Yönetimi
            </h2>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {['#sevk', '#satış', '#alım', '#muhtelif'].map((tag) => (
                <span
                  key={tag}
                  className="text-[10.5px] font-bold text-[#1A3BF5] bg-[#EEF0FA] px-2 py-0.5 rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-extrabold tabular-nums">
            {documents.length} Evrak
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Modül 5: Cari Sevk İrsaliyesi */}
          <button
            type="button"
            onClick={() => navigate('/evrak/cari-sevk')}
            className="text-left rounded-[20px] bg-[#EEF0FA]/75 hover:bg-[#EEF0FA] p-3.5 active:scale-[0.98] transition flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between">
              <Truck className="w-5 h-5 text-[#1A3BF5]" />
              {stats.cariSevkCount > 0 ? (
                <span className="text-[10.5px] font-extrabold text-[#1A3BF5] bg-white px-2 py-0.5 rounded-full tabular-nums">
                  {stats.cariSevkCount}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <div className="text-[13px] font-extrabold text-[#0D0E12] leading-snug">
                Cari Sevk İrsaliyesi
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">Müşteri sevkiyatı</div>
            </div>
          </button>

          {/* Modül 6: Satış İrsaliyesi */}
          <button
            type="button"
            onClick={() => navigate('/evrak/satis')}
            className="text-left rounded-[20px] bg-[#EEF0FA]/75 hover:bg-[#EEF0FA] p-3.5 active:scale-[0.98] transition flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between">
              <FileSpreadsheet className="w-5 h-5 text-[#0D0E12]" />
              {stats.satisCount > 0 ? (
                <span className="text-[10.5px] font-extrabold text-white bg-[#0D0E12] px-2 py-0.5 rounded-full tabular-nums">
                  {stats.satisCount}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <div className="text-[13px] font-extrabold text-[#0D0E12] leading-snug">
                Satış İrsaliyesi
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">Satış &amp; irsaliye</div>
            </div>
          </button>

          {/* Modül 7: Alım İrsaliyesi */}
          <button
            type="button"
            onClick={() => navigate('/evrak/alim')}
            className="text-left rounded-[20px] bg-[#EEF0FA]/75 hover:bg-[#EEF0FA] p-3.5 active:scale-[0.98] transition flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between">
              <FileInput className="w-5 h-5 text-emerald-600" />
              {stats.alimCount > 0 ? (
                <span className="text-[10.5px] font-extrabold text-emerald-700 bg-white px-2 py-0.5 rounded-full tabular-nums">
                  {stats.alimCount}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <div className="text-[13px] font-extrabold text-[#0D0E12] leading-snug">
                Alım İrsaliyesi
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">Tedarik &amp; mal kabul</div>
            </div>
          </button>

          {/* Modül 8: Muhtelif Sevk */}
          <button
            type="button"
            onClick={() => navigate('/evrak/muhtelif')}
            className="text-left rounded-[20px] bg-[#EEF0FA]/75 hover:bg-[#EEF0FA] p-3.5 active:scale-[0.98] transition flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between">
              <ShoppingCart className="w-5 h-5 text-amber-600" />
              {stats.muhtelifCount > 0 ? (
                <span className="text-[10.5px] font-extrabold text-amber-700 bg-white px-2 py-0.5 rounded-full tabular-nums">
                  {stats.muhtelifCount}
                </span>
              ) : (
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div>
              <div className="text-[13px] font-extrabold text-[#0D0E12] leading-snug">
                Muhtelif Sevk
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">Çeşitli saha çıkışı</div>
            </div>
          </button>
        </div>
      </section>

      {/* 5. Beyaz Bento — Envanter, Etiket & Bulut (Kalan 4 Modül) */}
      <section className="rounded-[28px] bg-white p-4 space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[15px] font-extrabold tracking-tight text-[#0D0E12]">
            Envanter &amp; Bulut
          </h2>
          <span className="text-[11px] font-semibold text-slate-500">
            {customers.length} Cari · {stats.total} Tüp
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Modül 9: Tüp Kartı Oluşturma */}
          <button
            type="button"
            onClick={() => navigate('/admin?tab=inventory')}
            className="text-left rounded-[20px] border border-slate-200/80 hover:border-[#1A3BF5]/40 p-3 active:scale-[0.98] transition flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1A3BF5] text-white grid place-items-center shrink-0">
              <PlusCircle className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#0D0E12] leading-tight">
                Tüp Kartı Oluşturma
              </div>
              <div className="text-[10.5px] text-slate-500 truncate mt-0.5">Yeni tüp &amp; QR</div>
            </div>
          </button>

          {/* Modül 10: Depo Durumu */}
          <button
            type="button"
            onClick={() => navigate('/depo')}
            className="text-left rounded-[20px] border border-slate-200/80 hover:border-[#1A3BF5]/40 p-3 active:scale-[0.98] transition flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[#EEF0FA] text-[#1A3BF5] grid place-items-center shrink-0 relative">
              <Warehouse className="w-4.5 h-4.5" />
              {stats.critical + stats.anomaly > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-black grid place-items-center">
                  {stats.critical + stats.anomaly}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#0D0E12] leading-tight">Depo Durumu</div>
              <div className="text-[10.5px] text-slate-500 truncate mt-0.5">Canlı sayaçlar</div>
            </div>
          </button>

          {/* Modül 11: Bilgileri Güncelle */}
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            className="text-left rounded-[20px] border border-slate-200/80 hover:border-[#1A3BF5]/40 p-3 active:scale-[0.98] transition flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0">
              <RefreshCw className={`w-4.5 h-4.5 ${fieldSyncing ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#0D0E12] leading-tight">
                Bilgileri Güncelle
              </div>
              <div className="text-[10.5px] text-slate-500 truncate mt-0.5">Buluttan çek</div>
            </div>
          </button>

          {/* Modül 12: Verileri Gönder */}
          <button
            type="button"
            onClick={() => setShowCloudModal(true)}
            className="text-left rounded-[20px] border border-slate-200/80 hover:border-[#1A3BF5]/40 p-3 active:scale-[0.98] transition flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[#0D0E12] text-white grid place-items-center shrink-0">
              <CloudUpload className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#0D0E12] leading-tight">
                Verileri Gönder
              </div>
              <div className="text-[10.5px] text-slate-500 truncate mt-0.5">Cloudflare D1</div>
            </div>
          </button>
        </div>
      </section>

      {/* 6. Aktif Saha Aracı & Operatör Kartı (Xmethod Vehicle Strip) */}
      <button
        type="button"
        onClick={openProfileEditor}
        className="w-full text-left rounded-[26px] bg-[#EEF0FA] p-4 flex items-center justify-between gap-3 active:scale-[0.99] transition"
      >
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#15803D]">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            <span>Aktif Saha Profili</span>
          </div>
          <div className="text-sm font-extrabold text-[#0D0E12] mt-0.5 truncate">
            {operatorProfile.name} — {operatorProfile.branch}
          </div>
          <div className="text-[11px] font-mono font-bold text-slate-500 mt-0.5">
            {operatorProfile.vehicle_plate} • {operatorProfile.default_depot}
          </div>
        </div>
        <div className="w-10 h-10 rounded-full bg-[#0D0E12] text-white grid place-items-center shrink-0">
          <UserCog className="w-4.5 h-4.5" />
        </div>
      </button>

      {/* Verileri Gönder / Bulut D1 Senkron Modalı */}
      {showCloudModal && (
        <div className="fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl">
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#1A3BF5] grid place-items-center">
                  <Cloud className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-sm">Bulut Senkronizasyonu (D1)</h2>
                  <p className="text-[11px] text-slate-400">Canlı çoklu cihaz eşitleme</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCloudModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div
                className={`rounded-2xl p-3.5 flex items-center gap-3 ${
                  syncState === 'offline'
                    ? 'bg-amber-50 border border-amber-200 text-amber-900'
                    : 'bg-[#DCFCE7] border border-emerald-200 text-[#14532D]'
                }`}
              >
                {syncState === 'offline' ? (
                  <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
                ) : (
                  <Wifi className="w-5 h-5 text-[#16A34A] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-extrabold text-xs">
                    {syncState === 'offline'
                      ? 'Çevrimdışı Önbellek Modu'
                      : 'Cloudflare D1 Canlı Bağlı'}
                  </p>
                  <p className="text-[11px] opacity-85 mt-0.5">
                    {lastSyncedAt
                      ? `Son eşitleme: ${formatTimestampTR(lastSyncedAt)}`
                      : 'Tüm cihazlarla otomatik senkronize edilir.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-2xl bg-[#EEF0FA] p-3">
                  <div className="text-xl font-black text-[#0D0E12] tabular-nums">
                    {cylinders.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Kayıtlı Tüp</div>
                </div>
                <div className="rounded-2xl bg-[#EEF0FA] p-3">
                  <div className="text-xl font-black text-[#0D0E12] tabular-nums">
                    {documents.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Fiş &amp; İrsaliye</div>
                </div>
                <div className="rounded-2xl bg-[#EEF0FA] p-3">
                  <div className="text-xl font-black text-[#0D0E12] tabular-nums">
                    {transfers.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Depo Transferi</div>
                </div>
                <div className="rounded-2xl bg-[#EEF0FA] p-3">
                  <div className="text-xl font-black text-[#0D0E12] tabular-nums">
                    {customers.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">Cari Hesap</div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={fieldSyncing}
                  onClick={() => void handleRefreshAll()}
                  className="w-full py-3.5 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] text-white font-extrabold text-xs flex items-center justify-center gap-2 active:scale-[0.99] shadow-lg shadow-[#1A3BF5]/25"
                >
                  {fieldSyncing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Şimdi Bulutla Eşitle ve Doğrula
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetSeedData();
                    window.setTimeout(() => void refreshFieldFromCloud(true), 600);
                    setShowCloudModal(false);
                  }}
                  className="w-full py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Başlangıç Örnek Verilerini Yenile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Operatör & Araç Plakası Düzenleme Modalı */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateOperatorProfile({
                name: draftName,
                branch: draftBranch,
                vehicle_plate: draftPlate,
                default_depot: draftDepot
              });
              setShowProfileModal(false);
            }}
            className="w-full max-w-md bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl"
          >
            <div className="bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#1A3BF5] grid place-items-center">
                  <FileText className="w-4 h-4" />
                </div>
                <h2 className="font-extrabold text-sm">Saha Operatör ve Araç Bilgisi</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Operatör / Şoför Adı
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-sm font-bold uppercase focus:bg-white focus:border-[#1A3BF5] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    Şube / Bölge
                  </label>
                  <input
                    type="text"
                    value={draftBranch}
                    onChange={(e) => setDraftBranch(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-sm font-bold uppercase focus:bg-white focus:border-[#1A3BF5] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    Araç Plakası
                  </label>
                  <input
                    type="text"
                    value={draftPlate}
                    onChange={(e) => setDraftPlate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 font-mono text-sm font-bold uppercase focus:bg-white focus:border-[#1A3BF5] outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Varsayılan Ana Depo
                </label>
                <select
                  value={draftDepot}
                  onChange={(e) => setDraftDepot(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#EEF0FA]/50 text-sm font-semibold focus:bg-white focus:border-[#1A3BF5] outline-none"
                >
                  {DEPOT_AND_VEHICLE_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] text-white font-extrabold text-sm active:scale-[0.99] shadow-lg shadow-[#1A3BF5]/25"
              >
                Kaydet
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
