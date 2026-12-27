import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Cloud,
  CloudOff,
  Cylinder as CylinderIcon,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { useField } from '../store/FieldContext';
import { computeLiveTelemetry } from '../lib/physics';
import { useLiveNow } from '../hooks/useLiveNow';
import { isLocalDevHost, switchDevSurface } from '../lib/appSurface';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
  end?: boolean;
}

export const WebLayout: React.FC = () => {
  const { cylinders, syncState, toasts, dismissToast } = useCylinders();
  const { documents, customers, transfers, fieldSyncing, refreshFieldFromCloud } = useField();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 15000);

  const alertCount = useMemo(
    () =>
      cylinders.filter((c) => c.has_anomaly || computeLiveTelemetry(c, nowMs).isCritical).length,
    [cylinders, nowMs]
  );

  const navItems: NavItem[] = [
    { to: '/', label: 'Genel Bakış', icon: LayoutDashboard, end: true },
    { to: '/evraklar', label: 'Evrak & İrsaliyeler', icon: FileSpreadsheet, badge: documents.length },
    { to: '/tupler', label: 'Tüp Envanteri', icon: CylinderIcon, badge: cylinders.length },
    { to: '/cariler', label: 'Cari Hesaplar', icon: Building2, badge: customers.length },
    { to: '/transferler', label: 'Depo Transferleri', icon: ArrowLeftRight, badge: transfers.length }
  ];

  const pageTitle = useMemo(() => {
    const found = navItems.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    );
    return found?.label ?? 'TüpTakip Web Panel';
  }, [location.pathname, navItems]);

  const handleRefresh = () => {
    void refreshFieldFromCloud(false).catch(() => {});
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Logo / Marka */}
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <Link to="/" onClick={() => setSidebarOpen(false)} className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center shadow-lg shadow-orange-950/50">
            <CylinderIcon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-white leading-tight">
              TüpTakip
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              Web Yönetim &amp; Kayıt Paneli
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Menüyü Kapat"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Menü */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Kayıt Yönetimi
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-current">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Alt Bilgi & Mobil Uygulama Bilgisi */}
      <div className="p-4 border-t border-slate-800/80 space-y-2.5">
        {isLocalDevHost() ? (
          <button
            type="button"
            onClick={() => switchDevSurface('mobile')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold transition-colors border border-slate-700"
          >
            <Smartphone className="w-4 h-4 text-orange-400" />
            Mobil Uygulamayı Test Et
          </button>
        ) : (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <Smartphone className="w-4 h-4 text-orange-400 shrink-0" />
              iOS Saha Uygulaması
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Mobilden girilen kayıtlar <span className="font-mono text-slate-300">app.tuptakip.app</span> üzerinden bu panele anlık düşer.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
          <Link to="/privacy" className="hover:text-slate-300 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Gizlilik
          </Link>
          <Link to="/support" className="hover:text-slate-300">
            Destek
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 flex">
      {/* Masaüstü Sabit Sol Menü */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-dvh">
        {renderSidebarContent()}
      </aside>

      {/* Mobil / Tablet Çekmece Menü */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Sağ Ana İçerik Alanı */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Üst Araç Çubuğu */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Menüyü Aç"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {alertCount > 0 && (
              <Link
                to="/tupler?filter=alert"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">{alertCount} Kritik / Sızıntı</span>
                <span className="sm:hidden">{alertCount}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={syncState === 'syncing' || fieldSyncing}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-60"
            >
              {syncState === 'syncing' || fieldSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-600" />
              ) : syncState === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span className="hidden sm:inline">
                {syncState === 'syncing' || fieldSyncing
                  ? 'Eşitleniyor...'
                  : syncState === 'offline'
                  ? 'Çevrimdışı'
                  : 'D1 Bulut Güncel'}
              </span>
            </button>
          </div>
        </header>

        {/* Sayfa Gövdesi */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Bildirim Toast'ları */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none">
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
                className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-xl flex items-start justify-between gap-3 ${styles}`}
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
  );
};
