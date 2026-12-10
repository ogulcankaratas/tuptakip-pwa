import React, { useMemo } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  Cloud,
  CloudOff,
  Gauge,
  QrCode,
  RefreshCw,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { computeLiveTelemetry } from '../lib/physics';
import { useLiveNow } from '../hooks/useLiveNow';

/** İzole uyarı rozeti: yalnızca her 15 saniyede bir güncellenir, üst menüyü yormaz */
const HeaderAlertBadge: React.FC = React.memo(() => {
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

  if (alertCount > 0) {
    return (
      <NavLink
        to="/"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold"
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>{alertCount} Uyarı</span>
      </NavLink>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
      <span className="w-2 h-2 rounded-full bg-emerald-500" />
      Normal
    </span>
  );
});

export const Layout: React.FC = () => {
  const { toasts, dismissToast, syncState, refreshFromCloud } = useCylinders();

  const desktopLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-[11px] font-semibold transition-colors ${
      isActive ? 'text-sky-600' : 'text-slate-500'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Üst Çubuk */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white grid place-items-center shadow-sm shadow-sky-600/25">
              <Gauge className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-slate-900 block leading-none">
                TüpTakip
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Gaz Tüpü Süre &amp; Stok Takibi
              </span>
            </div>
          </NavLink>

          {/* Masaüstü Menü */}
          <nav className="hidden md:flex items-center gap-1.5" aria-label="Ana Menü">
            <NavLink to="/" end className={desktopLinkClass}>
              <Activity className="w-4 h-4" />
              Ana Sayfa
            </NavLink>
            <NavLink to="/scan" className={desktopLinkClass}>
              <QrCode className="w-4 h-4" />
              Kod Okut
            </NavLink>
            <NavLink to="/admin" className={desktopLinkClass}>
              <ClipboardList className="w-4 h-4" />
              Tüpler &amp; Etiket
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshFromCloud(false)}
              title="Bulut veritabanı (Cloudflare D1) ile yenile"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${
                syncState === 'offline'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {syncState === 'syncing' ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin text-sky-600" />
                  <span>Eşitleniyor</span>
                </>
              ) : syncState === 'offline' ? (
                <>
                  <CloudOff className="w-3 h-3 text-amber-600" />
                  <span>Çevrimdışı</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3 h-3 text-emerald-600" />
                  <span>Bulut Senkron</span>
                </>
              )}
            </button>
            <HeaderAlertBadge />
          </div>
        </div>
      </header>

      {/* İçerik */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        <Outlet />
      </main>

      {/* Mobil Alt Menü */}
      <nav
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-3 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.07)]"
        aria-label="Mobil Alt Menü"
      >
        <div className="flex items-center justify-around max-w-md mx-auto">
          <NavLink to="/" end className={mobileLinkClass}>
            <Activity className="w-5 h-5" />
            <span>Ana Sayfa</span>
          </NavLink>

          <NavLink
            to="/scan"
            className="-mt-5 flex flex-col items-center justify-center w-16 h-16 rounded-2xl bg-sky-600 active:bg-sky-700 text-white shadow-lg shadow-sky-600/30 transition-transform active:scale-95"
          >
            <QrCode className="w-6 h-6" />
            <span className="text-[10px] font-bold mt-0.5">Kod Okut</span>
          </NavLink>

          <NavLink to="/admin" className={mobileLinkClass}>
            <ClipboardList className="w-5 h-5" />
            <span>Tüpler</span>
          </NavLink>
        </div>
      </nav>

      {/* Bildirimler */}
      {toasts.length > 0 && (
        <div className="no-print fixed top-18 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
          {toasts.map((t) => {
            const styles =
              t.tone === 'danger'
                ? 'bg-red-600 text-white border-red-700'
                : t.tone === 'warning'
                ? 'bg-amber-500 text-slate-950 border-amber-600'
                : t.tone === 'success'
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-slate-900 text-white border-slate-800';
            return (
              <div
                key={t.id}
                role="status"
                className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-xl flex items-start justify-between gap-3 ${styles}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-snug">{t.title}</p>
                  {t.description && (
                    <p className="text-xs opacity-90 mt-0.5 leading-snug">{t.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="p-1 rounded-lg opacity-80 hover:opacity-100"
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
  );
};
