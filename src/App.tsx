import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CylinderProvider } from './store/CylinderContext';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';

// Tüm alt ekranlar lazy-loaded: Ana sayfa açılış paketi minimum boyutta kalır
const CylinderControlPage = lazy(() =>
  import('./pages/CylinderControlPage').then((m) => ({ default: m.CylinderControlPage }))
);
const ScanPage = lazy(() =>
  import('./pages/ScanPage').then((m) => ({ default: m.ScanPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);

const PageLoader: React.FC = () => (
  <div className="py-16 text-center text-sm font-semibold text-slate-400">
    Yükleniyor...
  </div>
);

export const App: React.FC = () => {
  return (
    <CylinderProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/scan" element={<ScanPage />} />
              <Route path="/t/:qr_code" element={<CylinderControlPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </CylinderProvider>
  );
};

export default App;
