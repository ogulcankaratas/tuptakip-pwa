import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WebLayout } from './WebLayout';
import { WebOverviewPage } from './pages/WebOverviewPage';

const WebDocumentsPage = lazy(() =>
  import('./pages/WebDocumentsPage').then((m) => ({ default: m.WebDocumentsPage }))
);
const WebCylindersPage = lazy(() =>
  import('./pages/WebCylindersPage').then((m) => ({ default: m.WebCylindersPage }))
);
const WebCustomersPage = lazy(() =>
  import('./pages/WebCustomersPage').then((m) => ({ default: m.WebCustomersPage }))
);
const WebTransfersPage = lazy(() =>
  import('./pages/WebTransfersPage').then((m) => ({ default: m.WebTransfersPage }))
);
const PrivacyPage = lazy(() =>
  import('../pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const SupportPage = lazy(() =>
  import('../pages/SupportPage').then((m) => ({ default: m.SupportPage }))
);

const WebPageLoader: React.FC = () => (
  <div className="py-24 text-center text-sm font-semibold text-slate-400">
    Panel yükleniyor...
  </div>
);

export const WebPortalApp: React.FC = () => {
  return (
    <BrowserRouter>
      <Suspense fallback={<WebPageLoader />}>
        <Routes>
          <Route element={<WebLayout />}>
            <Route path="/" element={<WebOverviewPage />} />
            <Route path="/evraklar" element={<WebDocumentsPage />} />
            <Route path="/tupler" element={<WebCylindersPage />} />
            <Route path="/cariler" element={<WebCustomersPage />} />
            <Route path="/transferler" element={<WebTransfersPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default WebPortalApp;
