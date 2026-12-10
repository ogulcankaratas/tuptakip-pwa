import { useEffect, useState } from 'react';

/**
 * İzole canlı saat hook'u: Sadece gerçekten canlı geri sayım gösteren bileşenleri
 * günceller ve sekme arka plandayken (tab hidden) pil ve CPU tasarrufu için duraklar.
 */
export function useLiveNow(enabled = true, intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;

    let timer: number | null = null;

    const start = () => {
      setNowMs(Date.now());
      if (timer === null) {
        timer = window.setInterval(() => setNowMs(Date.now()), intervalMs);
      }
    };

    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') {
      start();
    }

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, intervalMs]);

  return nowMs;
}
