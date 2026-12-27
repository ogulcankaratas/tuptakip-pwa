import React, { useEffect, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Cloud, CloudOff, Monitor, RefreshCw, Settings, X } from 'lucide-react';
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
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-black leading-none"
    >
      <AlertTriangle className="w-3 h-3" />
      {alertCount}
    </Link>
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
    <div className="min-h-dvh bg-slate-900 sm:py-0 flex justify-center">
      {/* Mobil El Terminali / Telefon Çerçevesi */}
      <div className="w-full max-w-lg min-h-dvh bg-[#F4F4F5] text-slate-900 flex flex-col relative shadow-2xl">
        {/* Üst Kırmızı-Turuncu Sürüm ve Bulut Durum Şeridi (Screenshot'lardaki SignMobile v 26.02.01 çubuğu) */}
        <div className="no-print sticky top-0 z-40 h-[26px] bg-[#D82C0D] text-white px-2.5 flex items-center justify-between text-[11px] font-semibold tracking-tight select-none">
          <button
            type="button"
            onClick={() => void refreshFromCloud(false)}
            title="Bulut veritabanı (Cloudflare D1) ile yenile"
            className="inline-flex items-center gap-1 text-white/95 hover:text-white"
          >
            {syncState === 'syncing' ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : syncState === 'offline' ? (
              <CloudOff className="w-3 h-3 text-amber-200" />
            ) : (
              <Cloud className="w-3 h-3 text-emerald-200" />
            )}
            <span className="text-[10px]">
              {syncState === 'syncing'
                ? 'Eşitleniyor'
                : syncState === 'offline'
                ? 'Çevrimdışı'
                : 'D1 Bulut'}
            </span>
          </button>

          {!isHome ? (
            <Link to="/" className="font-bold text-[11px] tracking-tight text-white">
              TüpTakip Mobil v 26.12
            </Link>
          ) : (
            <span className="text-[10px] text-orange-100/90 font-medium">
              Canlı Gaz &amp; Saha Takip
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <TopAlertPill />
            {!iosNative && isLocalDevHost() && (
              <button
                type="button"
                onClick={() => switchDevSurface('web')}
                title="Yerel önizlemede Web Yönetim Paneline geç"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold"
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
                className="p-0.5 text-white/90 hover:text-white"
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

        {/* Bildirimler */}
        {toasts.length > 0 && (
          <div className="no-print fixed top-10 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100vw-1.5rem)] max-w-md pointer-events-none">
            {toasts.map((t) => {
              const styles =
                t.tone === 'danger'
                  ? 'bg-red-600 text-white border-red-700'
                  : t.tone === 'warning'
                  ? 'bg-amber-400 text-slate-950 border-amber-500'
                  : t.tone === 'success'
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-900 text-white border-slate-800';
              return (
                <div
                  key={t.id}
                  role="status"
                  className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 shadow-xl flex items-start justify-between gap-2.5 ${styles}`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold leading-snug">{t.title}</p>
                    {t.description && (
                      <p className="text-[11px] opacity-90 mt-0.5 leading-snug">{t.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="p-0.5 rounded opacity-80 hover:opacity-100"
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
