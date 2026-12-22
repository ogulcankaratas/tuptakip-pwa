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

/** Tek kırmızı gaz tüpü vektör ikonu (Tüp Kartı Oluşturma & Tüp Detayı) */
const CylinderSvgIcon: React.FC<{ withPlus?: boolean }> = ({ withPlus }) => (
  <svg viewBox="0 0 48 48" className="w-11 h-11" fill="none" aria-hidden="true">
    {/* Vana */}
    <rect x="20" y="6" width="8" height="4" rx="1.5" fill="#E2E8F0" />
    <rect x="22" y="10" width="4" height="3" fill="#CBD5E1" />
    {/* Gövde */}
    <rect x="16" y="13" width="16" height="29" rx="6" fill="#EF4444" />
    {/* Beyaz şeritler */}
    <rect x="16" y="21" width="16" height="3.5" fill="#F8FAFC" />
    <rect x="16" y="31" width="16" height="3.5" fill="#F8FAFC" />
    {/* Alt taban */}
    <rect x="17" y="40" width="14" height="3" rx="1" fill="#B91C1C" />
    {/* Yeşil + rozeti */}
    {withPlus && (
      <g>
        <path
          d="M35 12V24M29 18H41"
          stroke="#16A34A"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </g>
    )}
  </svg>
);

/** İkili turuncu gaz tüpü vektör ikonu (Tüp Dolum) */
const TwinCylindersSvgIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-11 h-11" fill="none" aria-hidden="true">
    <rect x="14" y="10" width="6" height="3" rx="1" fill="#E2E8F0" />
    <rect x="11" y="13" width="12" height="25" rx="4" fill="#F59E0B" />
    <rect x="11" y="13" width="12" height="6" rx="3" fill="#EA580C" />

    <rect x="28" y="10" width="6" height="3" rx="1" fill="#E2E8F0" />
    <rect x="25" y="13" width="12" height="25" rx="4" fill="#F59E0B" />
    <rect x="25" y="13" width="12" height="6" rx="3" fill="#EA580C" />
  </svg>
);

interface GridTile {
  id: string;
  label: string;
  bgClass: string;
  badge?: string | number;
  badgeTone?: 'red' | 'amber' | 'sky';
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
    for (const c of cylinders) {
      if (c.status === 'Kullanımda') active++;
      if (c.status === 'Boş') empty++;
      if (c.has_anomaly) anomaly++;
      if (computeLiveTelemetry(c, nowMs).isCritical) critical++;
    }
    const teslimCount = documents.filter((d) => d.doc_type === 'teslim').length;
    const satisCount = documents.filter((d) => d.doc_type === 'satis').length;
    return { critical, anomaly, empty, active, teslimCount, satisCount };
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

  const tiles: GridTile[] = [
    // Satır 1
    {
      id: 'muhtelif',
      label: 'Muhtelif Sevk',
      bgClass: 'bg-[#FACC15]',
      icon: <ShoppingCart className="w-9 h-9 text-[#0F766E] stroke-[2.2]" />,
      onClick: () => navigate('/evrak/muhtelif')
    },
    {
      id: 'transfer',
      label: 'Depo Transferi',
      bgClass: 'bg-[#7AD0DA] ring-4 ring-[#64BCC6]/40',
      icon: (
        <div className="flex items-center -space-x-1">
          <ArrowUp className="w-7 h-7 text-[#DC2626] stroke-[3.2]" />
          <ArrowDown className="w-7 h-7 text-white stroke-[3.2] translate-y-1" />
        </div>
      ),
      onClick: () => navigate('/transfer')
    },
    {
      id: 'guncelle',
      label: 'Bilgileri Güncelle',
      bgClass: 'bg-[#0D9488]',
      icon: (
        <RefreshCw
          className={`w-10 h-10 text-white stroke-[2.8] ${fieldSyncing ? 'animate-spin' : ''}`}
        />
      ),
      onClick: () => void handleRefreshAll()
    },

    // Satır 2
    {
      id: 'cari-sevk',
      label: 'Cari Sevk İrsaliyesi',
      bgClass: 'bg-[#EAB308]',
      icon: <Warehouse className="w-9 h-9 text-[#DC2626] stroke-[2.1]" />,
      onClick: () => navigate('/evrak/cari-sevk')
    },
    {
      id: 'tup-olustur',
      label: 'Tüp Kartı Oluşturma',
      bgClass: 'bg-[#0EA5E9]',
      icon: <CylinderSvgIcon withPlus />,
      onClick: () => navigate('/admin?tab=inventory')
    },
    {
      id: 'depo-durumu',
      label: 'Depo Durumu',
      bgClass: 'bg-[#EAB308]',
      badge: stats.critical + stats.anomaly > 0 ? stats.critical + stats.anomaly : cylinders.length,
      badgeTone: stats.critical + stats.anomaly > 0 ? 'red' : 'sky',
      icon: <Warehouse className="w-9 h-9 text-[#B91C1C] stroke-[2.1]" />,
      onClick: () => navigate('/depo')
    },

    // Satır 3
    {
      id: 'teslim-fisi',
      label: 'Teslim Fişi',
      bgClass: 'bg-[#E83812]',
      badge: stats.teslimCount > 0 ? stats.teslimCount : undefined,
      badgeTone: 'amber',
      icon: <FileText className="w-9 h-9 text-white stroke-[2.1]" />,
      onClick: () => navigate('/evrak/teslim')
    },
    {
      id: 'tup-detayi',
      label: 'Tüp Detayı',
      bgClass: 'bg-[#0EA5E9]',
      icon: <CylinderSvgIcon />,
      onClick: () => navigate('/scan')
    },
    {
      id: 'alim-irsaliyesi',
      label: 'Alım İrsaliyesi',
      bgClass: 'bg-[#65D000]',
      icon: <FileText className="w-9 h-9 text-white stroke-[2.1]" />,
      onClick: () => navigate('/evrak/alim')
    },

    // Satır 4
    {
      id: 'tup-dolum',
      label: 'Tüp Dolum',
      bgClass: 'bg-[#7AD0DA]',
      badge: stats.empty > 0 ? stats.empty : undefined,
      badgeTone: 'amber',
      icon: <TwinCylindersSvgIcon />,
      onClick: () => navigate('/dolum')
    },
    {
      id: 'verileri-gonder',
      label: 'Verileri Gönder',
      bgClass: 'bg-[#0EA5E9]',
      icon: <CloudUpload className="w-10 h-10 text-white stroke-[2.1]" />,
      onClick: () => setShowCloudModal(true)
    },
    {
      id: 'satis-irsaliyesi',
      label: 'Satış İrsaliyesi',
      bgClass: 'bg-[#E83812]',
      badge: stats.satisCount > 0 ? stats.satisCount : undefined,
      badgeTone: 'amber',
      icon: <FileText className="w-9 h-9 text-white stroke-[2.1]" />,
      onClick: () => navigate('/evrak/satis')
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
    <div className="min-h-[calc(100dvh-26px)] flex flex-col bg-[#F4F4F5]">
      {/* Üst Turuncu Ana Başlık */}
      <header className="bg-[#F05A14] text-white px-4 py-3.5 text-center shadow-xs">
        <h1 className="text-[20px] font-bold tracking-tight leading-none">
          TüpTakip Mobil v 26.12
        </h1>
      </header>

      {/* Akıllı Fizik / Sızıntı & Kritik Süre Şeridi (Yalnızca uyarı varsa görünür) */}
      {(stats.critical > 0 || stats.anomaly > 0) && (
        <button
          type="button"
          onClick={() => navigate('/depo')}
          className="w-full bg-red-600 text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold active:brightness-90 transition"
        >
          <span className="flex items-center gap-2 truncate">
            {stats.anomaly > 0 ? (
              <AlertOctagon className="w-4 h-4 shrink-0 text-amber-200" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-200" />
            )}
            <span className="truncate">
              {stats.critical > 0 && `${stats.critical} kritik tüp (<30 dk)`}
              {stats.critical > 0 && stats.anomaly > 0 && ' • '}
              {stats.anomaly > 0 && `${stats.anomaly} sızıntı alarmı (>%15)`}
            </span>
          </span>
          <span className="px-2 py-0.5 rounded bg-white/20 text-[11px] shrink-0">
            Depo Durumu ›
          </span>
        </button>
      )}

      {/* 3x4 Ana İkon Menüsü */}
      <div className="flex-1 px-3 py-5 sm:px-5 flex flex-col justify-center">
        <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:gap-y-6">
          {tiles.map((tile) => {
            const badgeColor =
              tile.badgeTone === 'red'
                ? 'bg-red-600 text-white'
                : tile.badgeTone === 'amber'
                ? 'bg-slate-900 text-white'
                : 'bg-sky-700 text-white';
            return (
              <button
                key={tile.id}
                type="button"
                onClick={tile.onClick}
                className="group flex flex-col items-center text-center focus:outline-none active:scale-95 transition-transform"
              >
                <div className="relative">
                  <div
                    className={`w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-full grid place-items-center shadow-md group-hover:brightness-105 transition ${tile.bgClass}`}
                  >
                    {tile.icon}
                  </div>
                  {tile.badge !== undefined && (
                    <span
                      className={`absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-extrabold grid place-items-center shadow ring-2 ring-[#F4F4F5] ${badgeColor}`}
                    >
                      {tile.badge}
                    </span>
                  )}
                </div>
                <span className="mt-2 text-[12.5px] sm:text-[13px] font-semibold text-slate-800 leading-tight px-0.5">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Alt Operatör ve Marka Çubuğu (Screenshot 5 alt çubuk esinli) */}
      <footer className="mt-auto bg-[#ECECEF] border-t border-slate-300 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 select-none">
          <div className="relative flex items-center">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E83812] mr-1" />
            <span className="text-[20px] font-black tracking-tight text-slate-500">
              Tüp<span className="text-[#E83812]">Takip</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openProfileEditor}
          title="Operatör ve Araç Plakasını Düzenle"
          className="text-right group active:opacity-75"
        >
          <div className="text-[13px] font-extrabold tracking-tight text-slate-800 flex items-center justify-end gap-1">
            <span>
              {operatorProfile.name} - {operatorProfile.branch}
            </span>
            <UserCog className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#F05A14]" />
          </div>
          <div className="text-[11px] font-mono font-bold text-slate-500">
            Araç: {operatorProfile.vehicle_plate} • {stats.active} Aktif Tüp
          </div>
        </button>
      </footer>

      {/* Verileri Gönder / Bulut D1 Senkron Modalı */}
      {showCloudModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl">
            <div className="bg-[#F05A14] text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5" />
                <h2 className="font-bold text-base">Bulut Senkronizasyonu (D1)</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCloudModal(false)}
                className="w-8 h-8 rounded-full bg-white text-[#F05A14] grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div
                className={`rounded-xl border p-3.5 flex items-center gap-3 ${
                  syncState === 'offline'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {syncState === 'offline' ? (
                  <WifiOff className="w-6 h-6 text-amber-600 shrink-0" />
                ) : (
                  <Wifi className="w-6 h-6 text-emerald-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-bold text-sm">
                    {syncState === 'offline'
                      ? 'Çevrimdışı Önbellek Modu'
                      : 'Cloudflare D1 Canlı Bağlı'}
                  </p>
                  <p className="text-xs opacity-85">
                    {lastSyncedAt
                      ? `Son eşitleme: ${formatTimestampTR(lastSyncedAt)}`
                      : 'Tüm cihazlarla otomatik senkronize edilir.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xl font-extrabold text-slate-900">{cylinders.length}</div>
                  <div className="text-[11px] font-semibold text-slate-500">Kayıtlı Tüp</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xl font-extrabold text-slate-900">{documents.length}</div>
                  <div className="text-[11px] font-semibold text-slate-500">Fiş &amp; İrsaliye</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xl font-extrabold text-slate-900">{transfers.length}</div>
                  <div className="text-[11px] font-semibold text-slate-500">Depo Transferi</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xl font-extrabold text-slate-900">{customers.length}</div>
                  <div className="text-[11px] font-semibold text-slate-500">Cari Hesap</div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={fieldSyncing}
                  onClick={() => void handleRefreshAll()}
                  className="w-full py-3 rounded-xl bg-[#F05A14] hover:bg-[#D84B0A] text-white font-extrabold text-sm flex items-center justify-center gap-2 active:scale-[0.99]"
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
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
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
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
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
            className="w-full max-w-md bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl"
          >
            <div className="bg-[#F05A14] text-white px-4 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base">Saha Operatör ve Araç Bilgisi</h2>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="w-8 h-8 rounded-full bg-white text-[#F05A14] grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Operatör / Şoför Adı</label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold uppercase focus:border-[#F05A14] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Şube / Bölge</label>
                  <input
                    type="text"
                    value={draftBranch}
                    onChange={(e) => setDraftBranch(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold uppercase focus:border-[#F05A14] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Araç Plakası</label>
                  <input
                    type="text"
                    value={draftPlate}
                    onChange={(e) => setDraftPlate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono text-sm font-bold uppercase focus:border-[#F05A14] outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Varsayılan Ana Depo</label>
                <select
                  value={draftDepot}
                  onChange={(e) => setDraftDepot(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:border-[#F05A14] outline-none"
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
                className="w-full py-3 rounded-xl bg-[#F05A14] text-white font-extrabold text-sm active:brightness-95"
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
