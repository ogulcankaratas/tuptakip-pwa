import { OpticalFormatLabel } from '../types/cylinder';
import { cleanRawOpticalText } from './barcodeParser';

export interface ZxingWasmHit {
  rawValue: string;
  formatLabel: OpticalFormatLabel;
}

let zxingPreparedPromise: Promise<typeof import('zxing-wasm/reader')> | null = null;

async function loadZxingReader(): Promise<typeof import('zxing-wasm/reader')> {
  if (!zxingPreparedPromise) {
    zxingPreparedPromise = Promise.all([
      import('zxing-wasm/reader'),
      import('zxing-wasm/reader/zxing_reader.wasm?url')
    ]).then(async ([mod, wasmAsset]) => {
      const wasmUrl = wasmAsset.default;
      await mod.prepareZXingModule({
        overrides: {
          locateFile: (path: string, prefix: string) => {
            if (path.endsWith('.wasm')) return wasmUrl;
            return prefix + path;
          }
        },
        fireImmediately: true
      });
      return mod;
    });
  }
  return zxingPreparedPromise;
}

function mapZxingFormat(format: string): OpticalFormatLabel {
  const upper = (format || '').toUpperCase();
  if (upper.includes('DATAMATRIX') || upper.includes('DATA_MATRIX')) return 'Data Matrix';
  if (upper.includes('CODE128') || upper.includes('CODE_128')) return 'Code 128';
  if (upper.includes('CODE39') || upper.includes('CODE_39')) return 'Code 39';
  if (upper.includes('EAN13') || upper.includes('EAN_13')) return 'EAN-13';
  return 'QR';
}

function decodeZxingResult(res: { text?: string; bytes?: Uint8Array }): string {
  if (res.bytes && res.bytes.length > 0) {
    const filtered = res.bytes.filter((b) => b !== 0);
    if (filtered.length > 0) {
      try {
        const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(filtered);
        const cleaned = cleanRawOpticalText(utf8);
        if (cleaned) return cleaned;
      } catch {
        // fallback below
      }
    }
  }
  return cleanRawOpticalText(res.text ?? '');
}

/**
 * Starts a lightweight parallel ZXing-C++ WebAssembly decoder loop on a live HTMLVideoElement.
 * Specifically targets dense curved ECC200 Data Matrix codes that html5-qrcode / zxing-js miss.
 */
export function startZxingVideoLoop(
  getVideoEl: () => HTMLVideoElement | null,
  onDecoded: (hit: ZxingWasmHit) => void
): () => void {
  let stopped = false;
  let pass = 0;
  let timerId: number | null = null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const tick = async () => {
    if (stopped) return;
    try {
      const video = getVideoEl();
      if (video && ctx && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const mod = await loadZxingReader();
        if (stopped) return;

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const mode = pass % 3;
        pass += 1;

        let imageData: ImageData;
        if (mode === 0) {
          // Center 65% crop at native resolution
          const cw = Math.floor(vw * 0.65);
          const ch = Math.floor(vh * 0.65);
          const sx = Math.floor((vw - cw) / 2);
          const sy = Math.floor((vh - ch) / 2);
          canvas.width = cw;
          canvas.height = ch;
          ctx.filter = 'none';
          ctx.drawImage(video, sx, sy, cw, ch, 0, 0, cw, ch);
          imageData = ctx.getImageData(0, 0, cw, ch);
        } else if (mode === 1) {
          // Tight center 42% crop upscaled 1.8x with high contrast grayscale (ideal for curved Data Matrix)
          const side = Math.floor(Math.min(vw, vh) * 0.44);
          const sx = Math.floor((vw - side) / 2);
          const sy = Math.floor((vh - side) / 2);
          const outSide = Math.min(960, Math.max(480, Math.floor(side * 1.8)));
          canvas.width = outSide;
          canvas.height = outSide;
          ctx.filter = 'grayscale(1) contrast(1.45)';
          ctx.drawImage(video, sx, sy, side, side, 0, 0, outSide, outSide);
          ctx.filter = 'none';
          imageData = ctx.getImageData(0, 0, outSide, outSide);
        } else {
          // Full frame scaled to <=1280px max edge
          const scale = Math.min(1, 1280 / Math.max(vw, vh));
          const tw = Math.floor(vw * scale);
          const th = Math.floor(vh * scale);
          canvas.width = tw;
          canvas.height = th;
          ctx.filter = 'none';
          ctx.drawImage(video, 0, 0, tw, th);
          imageData = ctx.getImageData(0, 0, tw, th);
        }

        const results = await mod.readBarcodes(imageData, {
          formats: ['DataMatrix', 'QRCode', 'Code128', 'Code39', 'EAN13', 'Aztec', 'PDF417'],
          tryHarder: true,
          tryRotate: true,
          tryInvert: true,
          tryDownscale: true,
          tryDenoise: true,
          binarizer: mode === 1 ? 'FixedThreshold' : 'LocalAverage',
          maxNumberOfSymbols: 3
        });

        if (!stopped && results.length > 0) {
          const preferred =
            results.find((r) => r.format === 'DataMatrix') ?? results[0];
          const rawValue = decodeZxingResult(preferred);
          if (rawValue) {
            onDecoded({
              rawValue,
              formatLabel: mapZxingFormat(preferred.format)
            });
          }
        }
      }
    } catch {
      // Ignore single-frame decode error
    }

    if (!stopped) {
      timerId = window.setTimeout(() => void tick(), 220);
    }
  };

  timerId = window.setTimeout(() => void tick(), 260);

  return () => {
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };
}
