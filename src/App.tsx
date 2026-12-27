import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { CylinderProvider } from './store/CylinderContext';
import { FieldProvider } from './store/FieldContext';
import { resolveAppSurface } from './lib/appSurface';

// İki tamamen bağımsız arayüz: ayrı chunk olarak yüklenir
const MobileApp = lazy(() => import('./mobile/MobileApp'));
const WebPortalApp = lazy(() => import('./web/WebPortalApp'));

const AppShellLoader: React.FC = () => (
  <div className="min-h-dvh flex items-center justify-center bg-slate-50 text-sm font-bold text-slate-400">
    TüpTakip yükleniyor...
  </div>
);

export const App: React.FC = () => {
  const surface = useMemo(() => resolveAppSurface(), []);

  useEffect(() => {
    document.title =
      surface === 'mobile'
        ? 'TüpTakip Mobil — Saha Gaz Tüpü & İrsaliye Takibi'
        : 'TüpTakip Web — Kayıt & Yönetim Paneli';
  }, [surface]);

  return (
    <CylinderProvider>
      <FieldProvider>
        <Suspense fallback={<AppShellLoader />}>
          {surface === 'mobile' ? <MobileApp /> : <WebPortalApp />}
        </Suspense>
      </FieldProvider>
    </CylinderProvider>
  );
};

export default App;
