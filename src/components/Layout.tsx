import React, { useEffect, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Cloud, CloudOff, Monitor, RefreshCw, Settings, X } from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { computeLiveTelemetry } from '../lib/physics';
import { useLiveNow } from '../hooks/useLiveNow';
import { isLocalDevHost, switchDevSurface } from '../lib/appSurface';
import { buildAdminPrefillUrl, parseOpticalCylinderPayload } from '../lib/barcodeParser';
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
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-[10.5px] font-extrabold leading-none"
    >
      <AlertTriangle className="w-3 h-3" />
      <span>{alertCount}</span>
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
      const parsed = parseOpticalCylinderPayload(rawValue);
      if (!parsed.normalizedCode) return;
      const found = getByQr(parsed.normalizedCode) ?? getByQr(parsed.rawValue);
      if (found) {
        recordOpticalScan(found.qr_code, parsed.rawValue, formatLabel);
        navigate(`/t/${encodeURIComponent(found.qr_code)}`, {
          state: { raw_qr_value: parsed.rawValue, formatLabel }
        });
      } else {
        pushToast({
          tone: 'warning',
          title: `${formatLabel} Okundu: ${parsed.normalizedCode}`,
          description: parsed.gasType
            ? `${parsed.gasType} bilgileri dolduruldu, kaydedebilirsiniz.`
            : `${parsed.normalizedCode} yeni tüp olarak eklenebilir.`
        });
        navigate(buildAdminPrefillUrl(parsed, formatLabel));
      }
    });
  }, [iosNative, location.pathname, getByQr, recordOpticalScan, navigate, pushToast]);

  return (
    <div className="min-h-dvh bg-[#07080B] flex justify-center">
      {/* Editorial Obsidian Telefon Çerçevesi */}
      <div className="w-full max-w-lg min-h-dvh bg-[#0D0E12] text-[#0D0E12] flex flex-col relative shadow-2xl">
        {/* İnce Üst Obsidyen Bulut & Sürüm Şeridi */}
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
            <Link
              to="/"
              className="font-extrabold text-[11.5px] tracking-tight text-white/95 flex items-center gap-1"
            >
              <Cloud className="w-3 h-3 text-[#4F6BFF]" />
              <span>TüpTakip Mobil</span>
            </Link>
          ) : (
            <span className="text-[11px] font-extrabold text-white/90 tracking-tight">
              TüpTakip v26.12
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
                        <p className="text-[11px] opacity-85 mt-0.5 leading-snug">
                          {t.description}
                        </p>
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
