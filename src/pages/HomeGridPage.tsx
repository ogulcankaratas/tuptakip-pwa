import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cloud,
  CloudUpload,
  FileText,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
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

/** Modernleştirilmiş tek tüp ikonu (Tüp Kartı Oluşturma & Tüp Detayı) */
const CylinderSvgIcon: React.FC<{ withPlus?: boolean }> = ({ withPlus }) => (
  <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none" aria-hidden="true">
    <rect x="20" y="6" width="8" height="4" rx="1.5" fill="#E2E8F0" />
    <rect x="22" y="10" width="4" height="3" fill="#CBD5E1" />
    <rect x="16" y="13" width="16" height="28" rx="6" fill="#EF4444" />
    <rect x="16" y="21" width="16" height="3.2" fill="#FFFFFF" />
    <rect x="16" y="30" width="16" height="3.2" fill="#FFFFFF" />
    <rect x="17" y="39" width="14" height="3" rx="1.2" fill="#B91C1C" />
    {withPlus && (
      <g>
        <circle cx="35.5" cy="17.5" r="7.5" fill="#16A34A" />
        <path
          d="M35.5 13.8V21.2M31.8 17.5H39.2"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </g>
    )}
  </svg>
);

/** Modernleştirilmiş ikili tüp ikonu (Tüp Dolum) */
const TwinCylindersSvgIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none" aria-hidden="true">
    <rect x="14" y="10" width="6" height="3" rx="1" fill="#E2E8F0" />
    <rect x="11" y="13" width="12" height="25" rx="4.5" fill="#F59E0B" />
    <rect x="11" y="13" width="12" height="6" rx="3" fill="#EA580C" />

    <rect x="28" y="10" width="6" height="3" rx="1" fill="#E2E8F0" />
    <rect x="25" y="13" width="12" height="25" rx="4.5" fill="#F59E0B" />
    <rect x="25" y="13" width="12" height="6" rx="3" fill="#EA580C" />
  </svg>
);

interface GridTile {
  id: string;
  label: string;
  iconBg: string;
  cardHighlight?: boolean;
  badge?: string | number;
  badgeTone?: 'red' | 'cobalt' | 'dark' | 'amber';
  icon: React.ReactNode;
  onClick: () => void;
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
    const teslimCount = documents.filter((d) => d.doc_type === 'teslim').length;
    const satisCount = documents.filter((d) => d.doc_type === 'satis').length;
    const readyPct = cylinders.length > 0 ? Math.round(((active + full) / cylinders.length) * 100) : 0;
    return { critical, anomaly, empty, active, full, readyPct, teslimCount, satisCount };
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

  /**
   * Fotoğraftaki (SignMobile) birebir 3x4 sıra ve tek dokunuşla doğrudan işlem akışı:
   * - Teslim Fişi / İrsaliyeler doğrudan fiş oluşturma & barkod okutma ekranına açılır
   *   (geçmiş kayıtlar sağ üstteki Kayıtlar butonundadır).
   */
  const tiles: GridTile[] = [
    // Satır 1
    {
      id: 'muhtelif',
      label: 'Muhtelif Sevk',
      iconBg: 'bg-[#FACC15] shadow-[0_6px_14px_rgba(250,204,21,0.32)]',
      icon: <ShoppingCart className="w-7 h-7 text-[#0F766E] stroke-[2.3]" />,
      onClick: () => navigate('/evrak/muhtelif/yeni')
    },
    {
      id: 'transfer',
      label: 'Depo Transferi',
      iconBg: 'bg-[#7AD0DA] shadow-[0_6px_14px_rgba(122,208,218,0.35)]',
      icon: (
        <div className="flex items-center -space-x-1">
          <ArrowUp className="w-6 h-6 text-[#DC2626] stroke-[3]" />
          <ArrowDown className="w-6 h-6 text-white stroke-[3] translate-y-1" />
        </div>
      ),
      onClick: () => navigate('/transfer')
    },
    {
      id: 'guncelle',
      label: 'Bilgileri Güncelle',
      iconBg: 'bg-[#0D9488] shadow-[0_6px_14px_rgba(13,148,136,0.32)]',
      icon: (
        <RefreshCw
          className={`w-7 h-7 text-white stroke-[2.6] ${fieldSyncing ? 'animate-spin' : ''}`}
        />
      ),
      onClick: () => void handleRefreshAll()
    },

    // Satır 2
    {
      id: 'cari-sevk',
      label: 'Cari Sevk İrsaliyesi',
      iconBg: 'bg-[#EAB308] shadow-[0_6px_14px_rgba(234,179,8,0.32)]',
      icon: <Warehouse className="w-7 h-7 text-[#DC2626] stroke-[2.2]" />,
      onClick: () => navigate('/evrak/cari-sevk/yeni')
    },
    {
      id: 'tup-olustur',
      label: 'Tüp Kartı Oluşturma',
      iconBg: 'bg-[#1A3BF5] shadow-[0_6px_14px_rgba(26,59,245,0.32)]',
      icon: <CylinderSvgIcon withPlus />,
      onClick: () => navigate('/admin?tab=inventory')
    },
    {
      id: 'depo-durumu',
      label: 'Depo Durumu',
      iconBg: 'bg-[#EAB308] shadow-[0_6px_14px_rgba(234,179,8,0.32)]',
      badge: stats.critical + stats.anomaly > 0 ? stats.critical + stats.anomaly : cylinders.length,
      badgeTone: stats.critical + stats.anomaly > 0 ? 'red' : 'cobalt',
      icon: <Warehouse className="w-7 h-7 text-[#B91C1C] stroke-[2.2]" />,
      onClick: () => navigate('/depo')
    },

    // Satır 3
    {
      id: 'teslim-fisi',
      label: 'Teslim Fişi',
      iconBg: 'bg-[#E83812] shadow-[0_6px_14px_rgba(232,56,18,0.34)]',
      cardHighlight: true,
      badge: stats.teslimCount > 0 ? stats.teslimCount : undefined,
      badgeTone: 'dark',
      icon: <FileText className="w-7 h-7 text-white stroke-[2.2]" />,
      onClick: () => navigate('/evrak/teslim/yeni')
    },
    {
      id: 'tup-detayi',
      label: 'Tüp Detayı',
      iconBg: 'bg-[#1A3BF5] shadow-[0_6px_14px_rgba(26,59,245,0.32)]',
      icon: <CylinderSvgIcon />,
      onClick: () => navigate('/scan')
    },
    {
      id: 'alim-irsaliyesi',
      label: 'Alım İrsaliyesi',
      iconBg: 'bg-[#22C55E] shadow-[0_6px_14px_rgba(34,197,94,0.32)]',
      icon: <FileText className="w-7 h-7 text-white stroke-[2.2]" />,
      onClick: () => navigate('/evrak/alim/yeni')
    },

    // Satır 4
    {
      id: 'tup-dolum',
      label: 'Tüp Dolum',
      iconBg: 'bg-[#38BDF8] shadow-[0_6px_14px_rgba(56,189,248,0.32)]',
      badge: stats.empty > 0 ? stats.empty : undefined,
      badgeTone: 'amber',
      icon: <TwinCylindersSvgIcon />,
      onClick: () => navigate('/dolum')
    },
    {
      id: 'verileri-gonder',
      label: 'Verileri Gönder',
      iconBg: 'bg-[#1A3BF5] shadow-[0_6px_14px_rgba(26,59,245,0.32)]',
      icon: <CloudUpload className="w-7 h-7 text-white stroke-[2.2]" />,
      onClick: () => setShowCloudModal(true)
    },
    {
      id: 'satis-irsaliyesi',
      label: 'Satış İrsaliyesi',
      iconBg: 'bg-[#E83812] shadow-[0_6px_14px_rgba(232,56,18,0.34)]',
      badge: stats.satisCount > 0 ? stats.satisCount : undefined,
      badgeTone: 'dark',
      icon: <FileText className="w-7 h-7 text-white stroke-[2.2]" />,
      onClick: () => navigate('/evrak/satis/yeni')
    }
  ];

  const openProfileEditor = () => {
    setDraftName(operatorProfile.name);
    setDraftBranch(operatorProfile.branch);
    setDraftPlate(operatorProfile.vehicle_plate);
    setDraftDepot(operatorProfile.default_depot);
    setShowProfileModal(true);
  };

  return (
    <div className="flex-1 min-h-[calc(100dvh-34px)] flex flex-col bg-[#0D0E12] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] gap-2">
      {/* Kompakt Kobalt Özet / Başlık Kapsülü */}
      <header className="rounded-[24px] bg-[#1A3BF5] text-white px-4 py-3 flex items-center justify-between gap-2 shadow-[0_10px_24px_rgba(26,59,245,0.28)]">
        <div className="min-w-0">
          <h1 className="text-[17px] font-black tracking-tight leading-none truncate">
            TüpTakip Mobil
          </h1>
          <p className="text-[11px] font-semibold text-blue-100 mt-1 truncate">
            {stats.active} aktif • {stats.full} dolu • {stats.empty} boş
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/depo')}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold tabular-nums transition"
        >
          <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
          <span>%{stats.readyPct} Hazır</span>
        </button>
      </header>

      {/* Canlı Kritik / Sızıntı Uyarısı (Yalnızca alarm varsa tek ince şerit) */}
      {(stats.critical > 0 || stats.anomaly > 0) && (
        <button
          type="button"
          onClick={() => navigate('/depo')}
          className="w-full rounded-[18px] bg-[#FEE2E2] text-[#991B1B] px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-extrabold active:scale-[0.99] transition"
        >
          <span className="flex items-center gap-1.5 truncate">
            {stats.anomaly > 0 ? (
              <AlertOctagon className="w-4 h-4 shrink-0 text-red-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span className="truncate">
              {stats.critical > 0 && `${stats.critical} kritik (<30 dk)`}
              {stats.critical > 0 && stats.anomaly > 0 && ' • '}
              {stats.anomaly > 0 && `${stats.anomaly} sızıntı`}
            </span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] shrink-0">
            Gör ›
          </span>
        </button>
      )}

      {/* ANA 3×4 TEK EKRAN BENTO MENÜ (Fotoğraftaki birebir düzen + Seçenek 4 Bento şıklığı) */}
      <section className="flex-1 rounded-[28px] bg-[#EEF0FA] p-2.5 flex flex-col justify-center">
        <div className="grid grid-cols-3 gap-2 flex-1 content-evenly">
          {tiles.map((tile) => {
            const badgeColor =
              tile.badgeTone === 'red'
                ? 'bg-red-600 text-white'
                : tile.badgeTone === 'cobalt'
                ? 'bg-[#1A3BF5] text-white'
                : tile.badgeTone === 'amber'
                ? 'bg-amber-500 text-white'
                : 'bg-[#0D0E12] text-white';

            return (
              <button
                key={tile.id}
                type="button"
                onClick={tile.onClick}
                className={`group rounded-[22px] bg-white px-1.5 py-2.5 sm:py-3 flex flex-col items-center justify-center text-center shadow-[0_2px_8px_rgba(13,14,18,0.05)] hover:shadow-md active:scale-[0.95] transition-all focus:outline-none ${
                  tile.cardHighlight ? 'ring-2 ring-[#1A3BF5]/20' : ''
                }`}
              >
                <div className="relative">
                  <div
                    className={`w-[58px] h-[58px] sm:w-[64px] sm:h-[64px] rounded-full grid place-items-center transition-transform group-hover:scale-105 ${tile.iconBg}`}
                  >
                    {tile.icon}
                  </div>
                  {tile.badge !== undefined && (
                    <span
                      className={`absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1.5 rounded-full text-[10px] font-extrabold grid place-items-center shadow ring-2 ring-white tabular-nums ${badgeColor}`}
                    >
                      {tile.badge}
                    </span>
                  )}
                </div>
                <span className="mt-2 text-[11.5px] sm:text-[12px] font-extrabold text-[#0D0E12] leading-[1.18] line-clamp-2">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Alt Operatör ve Marka Kapsülü (Fotoğraftaki Signera | COŞKUN ÇİL - KARTAL şeridi) */}
      <footer className="rounded-[22px] bg-white px-4 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 select-none shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#1A3BF5]" />
          <span className="text-[17px] font-black tracking-tight text-slate-400">
            Tüp<span className="text-[#0D0E12]">Takip</span>
          </span>
        </div>

        <button
          type="button"
          onClick={openProfileEditor}
          title="Operatör ve Araç Plakasını Düzenle"
          className="text-right min-w-0 group active:opacity-75 transition"
        >
          <div className="text-[12px] font-extrabold tracking-tight text-[#0D0E12] flex items-center justify-end gap-1 truncate">
            <span className="truncate">
              {operatorProfile.name} - {operatorProfile.branch}
            </span>
            <UserCog className="w-3.5 h-3.5 text-[#1A3BF5] shrink-0" />
          </div>
          <div className="text-[10.5px] font-mono font-bold text-slate-500">
            {operatorProfile.vehicle_plate} • {operatorProfile.default_depot}
          </div>
        </button>
      </footer>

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
                  <UserCog className="w-4 h-4" />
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
