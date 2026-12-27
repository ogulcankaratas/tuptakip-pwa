import { isIosNativeApp } from './nativeBridge';

export type AppSurface = 'mobile' | 'web';

const DEV_SURFACE_KEY = 'tuptakip_dev_surface_v1';

export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host)
  );
}

/**
 * Hangi arayüzün yükleneceğini belirler:
 * - Production: `app.tuptakip.app` veya iOS Native WebView -> 'mobile'
 * - Production: `tuptakip.app` / `www.tuptakip.app` -> 'web'
 * - Yerel geliştirme (localhost):
 *     1) URL parametresi `?surface=mobile` veya `?surface=web` (sessionStorage'da hatırlanır)
 *     2) Vite env `VITE_APP_SURFACE=mobile|web` (`npm run dev:mobile` / `npm run dev:web`)
 *     3) Varsayılan: 'web'
 */
export function resolveAppSurface(): AppSurface {
  if (typeof window === 'undefined') return 'web';

  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('app.') || isIosNativeApp()) {
    return 'mobile';
  }

  const params = new URLSearchParams(window.location.search);
  const querySurface = params.get('surface')?.toLowerCase();
  if (querySurface === 'mobile' || querySurface === 'web') {
    if (isLocalDevHost()) {
      try {
        sessionStorage.setItem(DEV_SURFACE_KEY, querySurface);
      } catch {
        // ignore
      }
    }
    return querySurface;
  }

  if (isLocalDevHost()) {
    try {
      const saved = sessionStorage.getItem(DEV_SURFACE_KEY);
      if (saved === 'mobile' || saved === 'web') {
        return saved;
      }
    } catch {
      // ignore
    }
  }

  const envSurface = (import.meta.env.VITE_APP_SURFACE as string | undefined)?.toLowerCase();
  if (envSurface === 'mobile' || envSurface === 'web') {
    return envSurface;
  }

  return 'web';
}

export function switchDevSurface(next: AppSurface): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(DEV_SURFACE_KEY, next);
  } catch {
    // ignore
  }
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.searchParams.set('surface', next);
  window.location.assign(url.toString());
}
