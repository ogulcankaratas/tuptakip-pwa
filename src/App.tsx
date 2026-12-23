import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CylinderProvider } from './store/CylinderContext';
import { FieldProvider } from './store/FieldContext';
import { Layout } from './components/Layout';
import { HomeGridPage } from './pages/HomeGridPage';

// Alt ekranlar lazy-loaded: Mobil açılış paketi minimum boyutta kalır
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const DocumentListPage = lazy(() =>
  import('./pages/DocumentListPage').then((m) => ({ default: m.DocumentListPage }))
);
const DocumentFormPage = lazy(() =>
  import('./pages/DocumentFormPage').then((m) => ({ default: m.DocumentFormPage }))
);
const DepotTransferPage = lazy(() =>
  import('./pages/DepotTransferPage').then((m) => ({ default: m.DepotTransferPage }))
);
const CylinderRefillPage = lazy(() =>
  import('./pages/CylinderRefillPage').then((m) => ({ default: m.CylinderRefillPage }))
);
const CylinderControlPage = lazy(() =>
  import('./pages/CylinderControlPage').then((m) => ({ default: m.CylinderControlPage }))
);
const ScanPage = lazy(() =>
  import('./pages/ScanPage').then((m) => ({ default: m.ScanPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const SupportPage = lazy(() =>
  import('./pages/SupportPage').then((m) => ({ default: m.SupportPage }))
);

const PageLoader: React.FC = () => (
  <div className="py-20 text-center text-sm font-bold text-slate-400">
    Yükleniyor...
  </div>
);

export const App: React.FC = () => {
  return (
    <CylinderProvider>
      <FieldProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<HomeGridPage />} />
                <Route path="/depo" element={<DashboardPage />} />
                <Route path="/evrak/:docType" element={<DocumentListPage />} />
                <Route path="/evrak/:docType/yeni" element={<DocumentFormPage />} />
                <Route path="/transfer" element={<DepotTransferPage />} />
                <Route path="/dolum" element={<CylinderRefillPage />} />
                <Route path="/scan" element={<ScanPage />} />
                <Route path="/t/:qr_code" element={<CylinderControlPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/support" element={<SupportPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </FieldProvider>
    </CylinderProvider>
  );
};

export default App;
