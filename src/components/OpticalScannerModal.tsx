import React, { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode as Html5QrcodeType, Html5QrcodeResult } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Focus,
  Keyboard,
  Loader2,
  QrCode,
  ScanLine,
  X
} from 'lucide-react';
import { OpticalFormatLabel } from '../types/cylinder';
import {
  hasNativeScanner,
  openNativeScanner,
  subscribeNativeScan,
  triggerNativeHaptic
} from '../lib/nativeBridge';

type ExtendedCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
};

type ExtendedConstraintSet = MediaTrackConstraintSet & {
  torch?: boolean;
  focusMode?: string;
};

type FramePreset = 'square' | 'barcode';

export interface OpticalScanResultPayload {
  raw_qr_value: string;
  normalizedCode: string;
  formatLabel: OpticalFormatLabel;
}

interface OpticalScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  /** true ise her okumada kamera açık kalır (seri tüp ekleme için ideal) */
  continuous?: boolean;
  onScan: (payload: OpticalScanResultPayload) => { ok: boolean; message: string } | void;
  onClose: () => void;
}

export function extractOpticalCode(rawText: string): string {
  const trimmed = rawText.trim();
  const urlMatch = trimmed.match(/\/t\/([A-Za-z0-9_-]+)/i);
  if (urlMatch && urlMatch[1]) {
    return decodeURIComponent(urlMatch[1]).toUpperCase();
  }
  return trimmed.toUpperCase();
}

function resolveOpticalFormatLabel(result?: Html5QrcodeResult): OpticalFormatLabel {
  const name = (result?.result?.format?.formatName ?? '').toUpperCase();
  if (name.includes('DATA_MATRIX')) return 'Data Matrix';
  if (name.includes('CODE_128')) return 'Code 128';
  if (name.includes('CODE_39')) return 'Code 39';
  if (name.includes('EAN_13')) return 'EAN-13';
  if (name.includes('QR')) return 'QR';
  const code = result?.result?.format?.format;
  if (code === 6) return 'Data Matrix';
  if (code === 5) return 'Code 128';
  if (code === 3) return 'Code 39';
  if (code === 9) return 'EAN-13';
  return 'QR';
}

export const OpticalScannerModal: React.FC<OpticalScannerModalProps> = ({
  open,
  title = 'Barkod / QR / Data Matrix Okut',
  subtitle = 'QR, Data Matrix, Code 128, Code 39 ve EAN-13 otomatik tanınır.',
  continuous = true,
  onScan,
  onClose
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const readerId = `inline-qr-reader-${rawId}`;

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [autoFocusActive, setAutoFocusActive] = useState(false);
  const [framePreset, setFramePreset] = useState<FramePreset>('square');
  const [manualCode, setManualCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; code: string; format: OpticalFormatLabel; message: string } | null>(null);

  const scannerRef = useRef<Html5QrcodeType | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const lastCodeTimeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const nativeScannerAvailable = hasNativeScanner();

  const stopCamera = async () => {
    const track = videoTrackRef.current;
    if (track && isTorchOn) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: false } as ExtendedConstraintSet]
        });
      } catch {
        // ignore
      }
    }
    videoTrackRef.current = null;
    setIsTorchOn(false);
    setTorchSupported(false);
    setAutoFocusActive(false);

    const inst = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);

    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
        inst.clear();
      } catch {
        // ignore
      }
    }
  };

  const handleDecoded = (rawText: string, formatLabel: OpticalFormatLabel) => {
    const raw_qr_value = rawText.trim();
    if (!raw_qr_value) return;
    const normalizedCode = extractOpticalCode(raw_qr_value);
    const now = Date.now();

    // Seri taramada aynı kodu 1.6 saniye içinde çift eklemeyi önle
    if (
      lastCodeTimeRef.current.code === normalizedCode &&
      now - lastCodeTimeRef.current.at < 1600
    ) {
      return;
    }
    lastCodeTimeRef.current = { code: normalizedCode, at: now };

    const result = onScanRef.current({ raw_qr_value, normalizedCode, formatLabel });
    const ok = result ? result.ok : true;
    const message = result?.message ?? `${normalizedCode} okundu`;
    triggerNativeHaptic(ok ? 'success' : 'warning');
    setFeedback({ ok, code: normalizedCode, format: formatLabel, message });

    if (!continuous && ok) {
      void stopCamera();
      window.setTimeout(() => onClose(), 220);
    }
  };

  const startCamera = async (preset: FramePreset = framePreset) => {
    setCameraError(null);
    setCameraLoading(true);
    try {
      await stopCamera();
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      const formatsToSupport = [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.DATA_MATRIX,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.EAN_13
      ];

      const qr = new Html5Qrcode(readerId, {
        verbose: false,
        formatsToSupport,
        useBarCodeDetectorIfSupported: true
      });
      scannerRef.current = qr;
      setCameraActive(true);

      await qr.start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: (w: number, h: number) => {
            const minEdge = Math.min(w, h);
            if (preset === 'barcode') {
              return {
                width: Math.max(190, Math.min(320, Math.floor(w * 0.84))),
                height: Math.max(100, Math.min(150, Math.floor(h * 0.44)))
              };
            }
            const side = Math.max(170, Math.min(230, Math.floor(minEdge * 0.72)));
            return { width: side, height: side };
          },
          videoConstraints: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        },
        (decodedText, decodedResult) => {
          handleDecoded(decodedText, resolveOpticalFormatLabel(decodedResult));
        },
        () => {}
      );

      // Torch & continuous autofocus capabilities
      const videoEl = document.querySelector(`#${readerId} video`) as HTMLVideoElement | null;
      const stream = videoEl?.srcObject as MediaStream | null;
      const track = stream?.getVideoTracks()?.[0] ?? null;
      videoTrackRef.current = track;
      let caps: ExtendedCapabilities | undefined;
      if (track && typeof track.getCapabilities === 'function') {
        caps = track.getCapabilities() as ExtendedCapabilities;
      }
      setTorchSupported(Boolean(caps?.torch));
      if (track && caps?.focusMode && caps.focusMode.includes('continuous')) {
        try {
          await track.applyConstraints({
            advanced: [{ focusMode: 'continuous' } as ExtendedConstraintSet]
          });
          setAutoFocusActive(true);
        } catch {
          setAutoFocusActive(false);
        }
      }
    } catch (err) {
      setCameraActive(false);
      const msg = err instanceof Error ? err.message : String(err);
      setCameraError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')
          ? 'Kamera izni verilmedi. Aşağıdan tüp kodunu elle girebilirsiniz.'
          : 'Kamera açılamadı. Aşağıdan tüp kodunu elle girebilirsiniz.'
      );
    } finally {
      setCameraLoading(false);
    }
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setFeedback(null);
      setManualCode('');
      return;
    }

    const unsub = subscribeNativeScan(({ rawValue, formatLabel }) => {
      handleDecoded(rawValue, formatLabel);
    });

    if (!nativeScannerAvailable) {
      const timer = window.setTimeout(() => {
        void startCamera(framePreset);
      }, 120);
      return () => {
        window.clearTimeout(timer);
        unsub();
        void stopCamera();
      };
    }

    return () => {
      unsub();
      void stopCamera();
    };
  }, [open]);

  const toggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !isTorchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as ExtendedConstraintSet]
      });
      setIsTorchOn(next);
    } catch {
      setTorchSupported(false);
      setIsTorchOn(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl border border-slate-200 max-h-[92dvh] flex flex-col">
        {/* Turuncu El Terminali Başlık */}
        <div className="bg-[#F05A14] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-bold text-base leading-tight truncate">{title}</h3>
            <p className="text-[11px] text-orange-100 truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-white text-[#F05A14] grid place-items-center shrink-0 active:scale-95"
            aria-label="Tarayıcıyı kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 space-y-3 overflow-y-auto">
          {/* Format seçici + Oto-odak */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setFramePreset('square');
                  if (cameraActive) void startCamera('square');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                  framePreset === 'square' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 text-[#F05A14]" />
                QR / Data Matrix
              </button>
              <button
                type="button"
                onClick={() => {
                  setFramePreset('barcode');
                  if (cameraActive) void startCamera('barcode');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                  framePreset === 'barcode' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <ScanLine className="w-3.5 h-3.5 text-[#F05A14]" />
                Barkod
              </button>
            </div>

            {cameraActive && autoFocusActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                <Focus className="w-3 h-3" />
                Oto-Odak
              </span>
            )}
          </div>

          {/* Kamera önizleme */}
          <div className="relative rounded-xl overflow-hidden bg-slate-950 min-h-[250px] flex items-center justify-center">
            <div id={readerId} className="w-full [&_video]:w-full [&_video]:object-cover" />

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`relative transition-all ${
                    framePreset === 'barcode' ? 'w-[84%] h-[116px]' : 'w-[200px] h-[200px]'
                  }`}
                >
                  <span className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-orange-400 rounded-tl-lg" />
                  <span className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-orange-400 rounded-tr-lg" />
                  <span className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-orange-400 rounded-bl-lg" />
                  <span className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-orange-400 rounded-br-lg" />
                  <div className="scan-laser-line" />
                </div>
              </div>
            )}

            {cameraActive && torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border shadow-md ${
                  isTorchOn
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900/80 text-white border-white/20'
                }`}
              >
                {isTorchOn ? <Flashlight className="w-4 h-4" /> : <FlashlightOff className="w-4 h-4" />}
                {isTorchOn ? 'Flaş Açık' : 'El Feneri'}
              </button>
            )}

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-900 text-white gap-2.5">
                {cameraLoading ? (
                  <>
                    <Loader2 className="w-7 h-7 text-orange-400 animate-spin" />
                    <p className="text-xs font-semibold text-slate-200">Arka kamera açılıyor...</p>
                  </>
                ) : nativeScannerAvailable ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openNativeScanner(framePreset)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F05A14] text-white font-extrabold text-sm"
                    >
                      <Camera className="w-4 h-4" />
                      iOS Kamera ile Okut
                    </button>
                    <button
                      type="button"
                      onClick={() => void startCamera(framePreset)}
                      className="text-xs text-slate-300 underline"
                    >
                      Web kamerasını aç
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCamera(framePreset)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F05A14] text-white font-extrabold text-sm"
                  >
                    <Camera className="w-4 h-4" />
                    Kamerayı Başlat
                  </button>
                )}
              </div>
            )}
          </div>

          {cameraError && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {feedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span className="truncate">{feedback.message}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-white border text-[10px] font-mono font-bold shrink-0">
                {feedback.format}
              </span>
            </div>
          )}

          {/* Elle barkod / QR girişi */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              lastCodeTimeRef.current = { code: '', at: 0 };
              handleDecoded(manualCode.trim(), 'Manuel');
              setManualCode('');
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Barkod / Tüp kodu yazın (Örn: TR-O2-1042)"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs font-bold uppercase focus:bg-white focus:border-[#F05A14] outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#F05A14] text-white text-xs font-extrabold shrink-0 active:brightness-90"
            >
              Ekle
            </button>
          </form>

          {continuous && (
            <button
              type="button"
              onClick={() => {
                void stopCamera();
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold"
            >
              Taramayı Bitir ve Listeye Dön
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
