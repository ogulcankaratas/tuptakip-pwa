import { OpticalFormatLabel } from '../types/cylinder';

export interface NativeScanDetail {
  rawValue: string;
  formatLabel: OpticalFormatLabel;
}

interface TupTakipIosBridge {
  platform: 'ios-xtool';
  version: string;
  nativeScanner: boolean;
  nativeShare: boolean;
  nativePrint: boolean;
  post: (payload: Record<string, unknown>) => boolean;
}

declare global {
  interface Window {
    __TUPTAKIP_IOS__?: TupTakipIosBridge;
    __onTupTakipNativeScan?: (detail: NativeScanDetail) => void;
  }
}

export function isIosNativeApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TUPTAKIP_IOS__);
}

export function hasNativeScanner(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TUPTAKIP_IOS__?.nativeScanner);
}

export function openNativeScanner(preset: 'square' | 'barcode' = 'square'): boolean {
  if (!hasNativeScanner()) return false;
  return Boolean(window.__TUPTAKIP_IOS__?.post({ action: 'openScanner', preset }));
}

export function triggerNativeHaptic(
  style: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light'
): void {
  window.__TUPTAKIP_IOS__?.post({ action: 'haptic', style });
}

export function shareCsvNative(filename: string, content: string): boolean {
  if (!isIosNativeApp()) return false;
  return Boolean(window.__TUPTAKIP_IOS__?.post({ action: 'shareCsv', filename, content }));
}

export function openNativeSettings(): boolean {
  if (!isIosNativeApp()) return false;
  return Boolean(window.__TUPTAKIP_IOS__?.post({ action: 'openSettings' }));
}

export function notifyNativeAppReady(): void {
  window.__TUPTAKIP_IOS__?.post({ action: 'ready' });
}

const VALID_FORMATS: OpticalFormatLabel[] = [
  'QR',
  'Data Matrix',
  'Code 128',
  'Code 39',
  'EAN-13',
  'OCR',
  'Manuel'
];

function normalizeFormatLabel(raw?: string): OpticalFormatLabel {
  if (raw && VALID_FORMATS.includes(raw as OpticalFormatLabel)) {
    return raw as OpticalFormatLabel;
  }
  return 'QR';
}

export function subscribeNativeScan(
  callback: (detail: NativeScanDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ rawValue?: string; formatLabel?: string }>;
    const rawValue = customEvent.detail?.rawValue?.trim();
    if (!rawValue) return;
    callback({
      rawValue,
      formatLabel: normalizeFormatLabel(customEvent.detail?.formatLabel)
    });
  };

  window.addEventListener('tuptakip:native-scan', handler);
  return () => {
    window.removeEventListener('tuptakip:native-scan', handler);
  };
}
