import React, { useEffect, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  FileText,
  Flame,
  LayoutGrid,
  Monitor,
  QrCode,
  RefreshCw,
  Settings,
  Warehouse,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { computeLiveTelemetry } from '../lib/physics';
import { useLiveNow } from '../hooks/useLiveNow';
import { isLocalDevHost, switchDevSurface } from '../lib/appSurface';
import {
  isIosNativeApp,
  notifyNativeAppReady,
  openNativeSettings,
  subscribeNativeScan
} from '../lib/nativeBridge';

const TopAlertPill: React.FC = React.memo(() => {
  const { cylinders } = useCylinders();
  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 15000);

  const alertCount = useMemo(() => {
    let count = 0;
    for (const c of cylinders) {
      if (c.has_anomaly || computeLiveTelemetry(c, nowMs).isCritical) {
        count++;
      }
    }
    return count;
  }, [cylinders, nowMs]);

  if (alertCount <= 0) return null;

  return (
    <Link
      to="/depo"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-[10.5px] font-extrabold leading-none shadow-2xs"
    >
      <AlertTriangle className="w-3 h-3" />
      <span>{alertCount} Uyarı</span>
    </Link>
  );
});

const BottomDock: React.FC = React.memo(() => {
  const location = useLocation();
  const { cylinders } = useCylinders();
  const emptyCount = useMemo(
    () => cylinders.filter((c) => c.status === 'Boş').length,
    [cylinders]
  );

  // Odaklanmış yeni evrak oluşturma ekranında alt dock'u gizle ki form alanı ferah kalsın
  if (location.pathname.endsWith('/yeni')) {
    return null;
  }

  const p = location.pathname;
  const isHome = p === '/';
  const isDepot = p === '/depo' || p.startsWith('/t/');
  const isScan = p === '/scan';
  const isDocs = p.startsWith('/evrak');
  const isRefill = p === '/dolum' || p === '/transfer';

  const items = [
    { to: '/', label: 'Ana', active: isHome, icon: LayoutGrid },
    { to: '/depo', label: 'Depo', active: isDepot, icon: Warehouse },
    { to: '/scan', label: 'QR', active: isScan, icon: QrCode, isPrimary: true },
    { to: '/evrak/teslim', label: 'Evrak', active: isDocs, icon: FileText },
    {
      to: '/dolum',
      label: 'Dolum',
      active: isRefill,
      icon: Flame,
      badge: emptyCount > 0 ? emptyCount : undefined
    }
  ];

  return (
    <nav
      aria-label="Ana Alt Menü"
      className="no-print fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-lg px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2 pointer-events-none"
    >
      <div className="pointer-events-auto bg-[#0D0E12]/95 backdrop-blur-md border border-white/12 rounded-[28px] px-2 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.45)] flex items-center justify-between gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          if (item.isPrimary) {
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label="QR / Barkod Tara"
                className={`relative flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full font-extrabold text-xs transition-all active:scale-95 ${
                  item.active
                    ? 'bg-white text-[#1A3BF5] shadow-md'
                    : 'bg-[#1A3BF5] text-white shadow-[0_6px_18px_rgba(26,59,245,0.45)] hover:bg-[#2345FA]'
                }`}
              >
                <Icon className="w-4 h-4 stroke-[2.4]" />
                <span>{item.label}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.to}
              to={item.to}
              className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full text-[11.5px] font-bold transition-all active:scale-95 ${
                item.active
                  ? 'bg-white text-[#0D0E12] shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${item.active ? 'stroke-[2.4]' : 'stroke-[2]'}`} />
              <span className={item.active ? 'inline' : 'hidden xs:inline sm:inline'}>
                {item.label}
              </span>
              {item.badge !== undefined && !item.active && (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#1A3BF5] text-white text-[9.5px] font-extrabold grid place-items-center">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
});

export const Layout: React.FC = () => {
  const { toasts, dismissToast, syncState, refreshFromCloud, getByQr, recordOpticalScan, pushToast } =
    useCylinders();
  const location = useLocation();
  const navigate = useNavigate();
  const iosNative = isIosNativeApp();
  const isHome = location.pathname === '/';

  useEffect(() => {
    notifyNativeAppReady();
  }, []);

  // Native iOS tarayıcı başka bir ekrandan tetiklenirse doğrudan tüp kartına yönlendir
  useEffect(() => {
    if (!iosNative) return;
    return subscribeNativeScan(({ rawValue, formatLabel }) => {
      if (
        location.pathname === '/scan' ||
        location.pathname.startsWith('/evrak/') ||
        location.pathname.startsWith('/transfer') ||
        location.pathname.startsWith('/dolum')
      ) {
        return;
      }
      const trimmed = rawValue.trim();
      const urlMatch = trimmed.match(/\/t\/([A-Za-z0-9_-]+)/i);
      const lookupCode = urlMatch?.[1]
        ? decodeURIComponent(urlMatch[1]).toUpperCase()
        : trimmed.toUpperCase();
      const found = getByQr(lookupCode) ?? getByQr(trimmed);
      if (found) {
        recordOpticalScan(found.qr_code, trimmed, formatLabel);
        navigate(`/t/${encodeURIComponent(found.qr_code)}`, {
          state: { raw_qr_value: trimmed, formatLabel }
        });
      } else {
        pushToast({
          tone: 'warning',
          title: `${formatLabel} Okundu (Kayıtlı Değil)`,
          description: `${trimmed} yeni tüp olarak eklenebilir.`
        });
        navigate(
          `/admin?tab=inventory&prefill_qr=${encodeURIComponent(trimmed)}&prefill_format=${encodeURIComponent(formatLabel)}`
        );
      }
    });
  }, [iosNative, location.pathname, getByQr, recordOpticalScan, navigate, pushToast]);

  return (
    <div className="min-h-dvh bg-[#07080B] flex justify-center">
      {/* Editorial Obsidian Telefon Kabuğu */}
      <div className="w-full max-w-lg min-h-dvh bg-[#0D0E12] text-[#0D0E12] flex flex-col relative shadow-2xl">
        {/* Üst Obsidyen Durum & Bulut Şeridi */}
        <div className="no-print sticky top-0 z-40 h-[34px] bg-[#0D0E12]/95 backdrop-blur-md text-white px-3.5 flex items-center justify-between text-[11px] font-semibold tracking-tight select-none border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => void refreshFromCloud(false)}
            title="Bulut veritabanı (Cloudflare D1) ile yenile"
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-white/95 transition"
          >
            {syncState === 'syncing' ? (
              <RefreshCw className="w-3 h-3 animate-spin text-[#60A5FA]" />
            ) : syncState === 'offline' ? (
              <CloudOff className="w-3 h-3 text-amber-300" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
            )}
            <span className="text-[10.5px] font-bold">
              {syncState === 'syncing'
                ? 'Eşitleniyor'
                : syncState === 'offline'
                ? 'Çevrimdışı'
                : 'D1 Canlı'}
            </span>
          </button>

          {!isHome ? (
            <Link to="/" className="font-extrabold text-[11.5px] tracking-tight text-white/90 flex items-center gap-1">
              <Cloud className="w-3 h-3 text-[#4F6BFF]" />
              <span>TüpTakip</span>
            </Link>
          ) : (
            <span className="text-[10.5px] text-slate-400 font-semibold tracking-wide">
              v2.0 • Saha &amp; Filo
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <TopAlertPill />
            {!iosNative && isLocalDevHost() && (
              <button
                type="button"
                onClick={() => switchDevSurface('web')}
                title="Yerel önizlemede Web Yönetim Paneline geç"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold"
              >
                <Monitor className="w-3 h-3" />
                Web
              </button>
            )}
            {iosNative && (
              <button
                type="button"
                onClick={() => openNativeSettings()}
                aria-label="iOS Uygulama Ayarları"
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center text-white/90"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sayfa İçeriği */}
        <main className="flex-1 flex flex-col">
          <Outlet />
        </main>

        {/* Yüzen Obsidyen Alt Menü */}
        <BottomDock />

        {/* Bildirimler */}
        {toasts.length > 0 && (
          <div className="no-print fixed top-11 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100vw-1.5rem)] max-w-md pointer-events-none">
            {toasts.map((t) => {
              const styles =
                t.tone === 'danger'
                  ? 'bg-[#EF4444] text-white border-red-400/40'
                  : t.tone === 'warning'
                  ? 'bg-[#FEF3C7] text-[#92400E] border-amber-300'
                  : t.tone === 'success'
                  ? 'bg-[#0D0E12] text-white border-[#22C55E]/60'
                  : 'bg-[#1A3BF5] text-white border-blue-400/40';
              return (
                <div
                  key={t.id}
                  role="status"
                  className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-2xl flex items-start justify-between gap-2.5 ${styles}`}
                >
                  <div className="min-w-0 flex items-start gap-2">
                    {t.tone === 'success' && (
                      <span className="w-2 h-2 rounded-full bg-[#22C55E] mt-1.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-snug">{t.title}</p>
                      {t.description && (
                        <p className="text-[11px] opacity-85 mt-0.5 leading-snug">{t.description}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="p-0.5 rounded-full opacity-75 hover:opacity-100"
                    aria-label="Kapat"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
