import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  Html5Qrcode as Html5QrcodeType,
  Html5QrcodeResult
} from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Focus,
  Keyboard,
  Loader2,
  PlusCircle,
  QrCode,
  ScanLine
} from 'lucide-react';
import { useCylinders } from '../store/CylinderContext';
import { OpticalFormatLabel } from '../types/cylinder';
import { MobileHeader } from '../components/MobileHeader';
import {
  buildAdminPrefillUrl,
  buildAutoCreateInput,
  ParsedOpticalCylinder,
  parseOpticalCylinderPayload
} from '../lib/barcodeParser';
import { startZxingVideoLoop } from '../lib/zxingWasmScanner';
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

interface LastOpticalScan {
  raw_qr_value: string;
  normalizedCode: string;
  formatLabel: OpticalFormatLabel;
  matched: boolean;
  parsed: ParsedOpticalCylinder;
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

function getFormatBadgeStyle(format: OpticalFormatLabel): string {
  switch (format) {
    case 'Data Matrix':
      return 'bg-violet-100 text-violet-800 border-violet-300';
    case 'Code 128':
    case 'Code 39':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'EAN-13':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'OCR':
      return 'bg-sky-100 text-sky-900 border-sky-300';
    case 'QR':
      return 'bg-[#EEF0FA] text-[#1A3BF5] border-[#1A3BF5]/25';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export const ScanPage: React.FC = () => {
  const navigate = useNavigate();
  const { getByQr, addCylinder, recordOpticalScan, pushToast } = useCylinders();

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [autoFocusActive, setAutoFocusActive] = useState(false);
  const [framePreset, setFramePreset] = useState<FramePreset>('square');
  const [lastScan, setLastScan] = useState<LastOpticalScan | null>(null);
  const [manualCode, setManualCode] = useState('');

  const scannerRef = useRef<Html5QrcodeType | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const stopZxingLoopRef = useRef<(() => void) | null>(null);
  const handledRef = useRef(false);
  const nativeScannerAvailable = hasNativeScanner();

  const stopCamera = async () => {
    if (stopZxingLoopRef.current) {
      stopZxingLoopRef.current();
      stopZxingLoopRef.current = null;
    }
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

  const processOpticalPayloadRef = useRef<
    (decodedText: string, formatLabel: OpticalFormatLabel) => void
  >(() => {});

  useEffect(() => {
    const unsubscribe = subscribeNativeScan(({ rawValue, formatLabel }) => {
      handledRef.current = false;
      processOpticalPayloadRef.current(rawValue, formatLabel);
    });
    return () => {
      unsubscribe();
      void stopCamera();
    };
  }, []);

  const processOpticalPayload = (decodedText: string, formatLabel: OpticalFormatLabel) => {
    if (handledRef.current) return;

    const parsed = parseOpticalCylinderPayload(decodedText);
    const raw_qr_value = parsed.rawValue;
    const lookupCode = parsed.normalizedCode;
    if (!lookupCode) return;

    const found = getByQr(lookupCode) ?? getByQr(raw_qr_value);

    setLastScan({
      raw_qr_value,
      normalizedCode: lookupCode,
      formatLabel,
      matched: Boolean(found),
      parsed
    });

    if (found) {
      handledRef.current = true;
      triggerNativeHaptic('success');
      recordOpticalScan(found.qr_code, raw_qr_value, formatLabel);
      pushToast({
        tone: 'success',
        title: `${formatLabel} Okundu: ${found.qr_code}`,
        description: found.gas_type
      });
      void stopCamera();
      window.setTimeout(() => {
        navigate(`/t/${encodeURIComponent(found.qr_code)}`, {
          state: { raw_qr_value, formatLabel }
        });
      }, 240);
    } else {
      triggerNativeHaptic('warning');
      pushToast({
        tone: 'warning',
        title: `${formatLabel} Okundu: ${lookupCode}`,
        description: parsed.gasType
          ? `${parsed.gasType}${parsed.volumeLiters ? ` • ${parsed.volumeLiters} L` : ''} — tek dokunuşla kaydedebilirsiniz.`
          : 'Aşağıdaki butonla bu kodu yeni tüp olarak ekleyebilirsiniz.'
      });
    }
  };
  processOpticalPayloadRef.current = processOpticalPayload;

  const configureTrackCapabilities = async (qrInstance: Html5QrcodeType) => {
    try {
      const videoEl = document.querySelector('#qr-reader video') as HTMLVideoElement | null;
      const stream = videoEl?.srcObject as MediaStream | null;
      const track = stream?.getVideoTracks()?.[0] ?? null;
      videoTrackRef.current = track;

      let caps: ExtendedCapabilities | undefined;
      if (track && typeof track.getCapabilities === 'function') {
        caps = track.getCapabilities() as ExtendedCapabilities;
      } else {
        try {
          caps = qrInstance.getRunningTrackCapabilities() as ExtendedCapabilities;
        } catch {
          caps = undefined;
        }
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
    } catch {
      setTorchSupported(false);
    }
  };

  const startCamera = async (preset: FramePreset = framePreset) => {
    setCameraError(null);
    setCameraLoading(true);
    handledRef.current = false;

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

      const qr = new Html5Qrcode('qr-reader', {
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
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            if (preset === 'barcode') {
              return {
                width: Math.max(200, Math.min(340, Math.floor(viewfinderWidth * 0.84))),
                height: Math.max(110, Math.min(165, Math.floor(viewfinderHeight * 0.44)))
              };
            }
            const side = Math.max(180, Math.min(250, Math.floor(minEdge * 0.72)));
            return { width: side, height: side };
          },
          videoConstraints: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        },
        (decodedText, decodedResult) => {
          const formatLabel = resolveOpticalFormatLabel(decodedResult);
          processOpticalPayload(decodedText, formatLabel);
        },
        () => {}
      );

      await configureTrackCapabilities(qr);
      stopZxingLoopRef.current = startZxingVideoLoop(
        () => document.querySelector('#qr-reader video') as HTMLVideoElement | null,
        ({ rawValue, formatLabel }) => processOpticalPayloadRef.current(rawValue, formatLabel)
      );
    } catch (err) {
      setCameraActive(false);
      const msg = err instanceof Error ? err.message : String(err);
      setCameraError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')
          ? 'Kamera izni verilmedi. Tarayıcı ayarlarından kamera iznini açın ya da aşağıdan tüp kodunu elle yazın.'
          : 'Kamera başlatılamadı. Cihazınızda kamera yoksa aşağıdan tüp kodunu elle girebilirsiniz.'
      );
    } finally {
      setCameraLoading(false);
    }
  };

  const toggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    const nextState = !isTorchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextState } as ExtendedConstraintSet]
      });
      setIsTorchOn(nextState);
    } catch {
      setTorchSupported(false);
      setIsTorchOn(false);
    }
  };

  const handleFramePresetChange = (nextPreset: FramePreset) => {
    setFramePreset(nextPreset);
    if (cameraActive) {
      void startCamera(nextPreset);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = manualCode.trim();
    if (!raw) return;
    handledRef.current = false;
    processOpticalPayload(raw, 'Manuel');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title="Tüp Detayı & Tarayıcı"
        subtitle="QR, Data Matrix ve Barkod"
        backTo="/"
      />

      <div className="flex-1 px-2.5 pt-1 pb-6 space-y-2.5">
        {/* Kamera Bento Kartı */}
        <section className="rounded-[28px] bg-white p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-[#0D0E12] p-1">
              <button
                type="button"
                onClick={() => handleFramePresetChange('square')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                  framePreset === 'square' ? 'bg-white text-[#0D0E12]' : 'text-slate-400'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 text-[#1A3BF5]" />
                QR / Data Matrix
              </button>
              <button
                type="button"
                onClick={() => handleFramePresetChange('barcode')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                  framePreset === 'barcode' ? 'bg-white text-[#0D0E12]' : 'text-slate-400'
                }`}
              >
                <ScanLine className="w-3.5 h-3.5 text-[#1A3BF5]" />
                Barkod
              </button>
            </div>

            {cameraActive && autoFocusActive && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10.5px] font-extrabold">
                <Focus className="w-3.5 h-3.5" />
                Oto-Odak
              </span>
            )}
          </div>

          <div className="relative rounded-[22px] overflow-hidden bg-[#0D0E12] min-h-[290px] sm:min-h-[330px] flex flex-col items-center justify-center">
            <div id="qr-reader" className="w-full" />

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`relative transition-all duration-200 ${
                    framePreset === 'barcode'
                      ? 'w-[82%] max-w-[330px] h-[132px]'
                      : 'w-[224px] h-[224px]'
                  }`}
                >
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#60A5FA] rounded-tl-xl" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#60A5FA] rounded-tr-xl" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#60A5FA] rounded-bl-xl" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#60A5FA] rounded-br-xl" />
                  <div className="scan-laser-line" />
                </div>

                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-[#0D0E12]/80 text-white text-[11px] font-bold whitespace-nowrap">
                  Etiketi çerçevenin içine getirin
                </div>
              </div>
            )}

            {cameraActive && torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-pressed={isTorchOn}
                className={`absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border shadow-lg transition-all active:scale-95 ${
                  isTorchOn
                    ? 'bg-amber-400 text-[#0D0E12] border-amber-300'
                    : 'bg-[#0D0E12]/80 text-white border-white/20'
                }`}
              >
                {isTorchOn ? (
                  <>
                    <Flashlight className="w-4 h-4" />
                    <span>Flaş Açık</span>
                  </>
                ) : (
                  <>
                    <FlashlightOff className="w-4 h-4" />
                    <span>El Feneri</span>
                  </>
                )}
              </button>
            )}

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gradient-to-b from-[#131726] to-[#0D0E12] text-white">
                <div className="w-16 h-16 rounded-full bg-[#1A3BF5]/20 border border-[#1A3BF5]/50 grid place-items-center mb-3.5">
                  <QrCode className="w-8 h-8 text-[#60A5FA]" />
                </div>
                <p className="font-extrabold text-base">Kamerayı Açıp Etiketi Okutun</p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  QR, Data Matrix, Code 128, Code 39 ve EAN-13 kodlarını anında algılar.
                </p>
                {nativeScannerAvailable ? (
                  <div className="mt-5 flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        handledRef.current = false;
                        triggerNativeHaptic('light');
                        openNativeScanner(framePreset);
                      }}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#1A3BF5] hover:bg-[#2345FA] text-white font-extrabold text-sm shadow-lg shadow-[#1A3BF5]/35 active:scale-95 transition"
                    >
                      <Camera className="w-5 h-5" />
                      iOS Kamera ile Tara
                    </button>
                    <button
                      type="button"
                      disabled={cameraLoading}
                      onClick={() => void startCamera(framePreset)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/15 disabled:opacity-60 text-slate-200 font-bold text-xs"
                    >
                      {cameraLoading ? 'Web Kamerası Açılıyor...' : 'Web Kamerası ile Devam Et'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={() => void startCamera(framePreset)}
                    className="mt-5 inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#1A3BF5] hover:bg-[#2345FA] disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-[#1A3BF5]/35 active:scale-95 transition"
                  >
                    {cameraLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Kamera Açılıyor...
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5" />
                        Kamerayı Başlat
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {cameraActive && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#15803D] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Kamera hazır — kod aranıyor
              </span>
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EEF0FA] text-[#0D0E12] text-xs font-extrabold"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Kapat
              </button>
            </div>
          )}

          {lastScan && (
            <div
              className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                lastScan.matched
                  ? 'bg-[#DCFCE7] border-emerald-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {lastScan.matched ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span className="text-xs font-extrabold text-[#0D0E12]">
                    {lastScan.matched ? 'Tüp bulundu, açılıyor...' : 'Bu kod henüz kayıtlı değil'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-extrabold border ${getFormatBadgeStyle(
                      lastScan.formatLabel
                    )}`}
                  >
                    {lastScan.formatLabel}
                  </span>
                </div>
                <div className="text-xs text-slate-600 font-mono break-all">
                  Tüp Kodu: <strong className="text-[#0D0E12]">{lastScan.normalizedCode}</strong>
                </div>
                {lastScan.parsed.hasRichMetadata && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {lastScan.parsed.gasType && (
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-bold text-[#0D0E12] border border-slate-200">
                        {lastScan.parsed.gasType}
                      </span>
                    )}
                    {lastScan.parsed.volumeLiters && (
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-mono font-bold text-[#1A3BF5] border border-slate-200">
                        {lastScan.parsed.volumeLiters} L
                        {lastScan.parsed.maxPressureBar ? ` / ${lastScan.parsed.maxPressureBar} bar` : ''}
                      </span>
                    )}
                    {lastScan.parsed.serialNumber && (
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-mono font-semibold text-slate-700 border border-slate-200">
                        CN {lastScan.parsed.serialNumber}
                      </span>
                    )}
                    {lastScan.parsed.gtt && (
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-mono font-semibold text-slate-700 border border-slate-200">
                        GTT {lastScan.parsed.gtt}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {!lastScan.matched && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const created = addCylinder(
                        buildAutoCreateInput(lastScan.parsed, lastScan.formatLabel)
                      );
                      void stopCamera();
                      navigate(`/t/${encodeURIComponent(created.qr_code)}`, {
                        state: {
                          raw_qr_value: lastScan.raw_qr_value,
                          formatLabel: lastScan.formatLabel
                        }
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold shadow-md shadow-[#1A3BF5]/25"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Hemen Kaydet ve Aç
                  </button>
                  <Link
                    to={buildAdminPrefillUrl(lastScan.parsed, lastScan.formatLabel)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0D0E12] text-white text-xs font-extrabold"
                  >
                    Formda Düzenle
                  </Link>
                </div>
              )}
            </div>
          )}

          {cameraError && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}
        </section>

        {/* Elle Kod Girme Bento Kartı */}
        <section className="rounded-[26px] bg-[#EEF0FA] p-4">
          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <label
              htmlFor="manualQrInput"
              className="text-xs font-extrabold text-[#0D0E12] flex items-center gap-1.5"
            >
              <Keyboard className="w-4 h-4 text-[#1A3BF5]" />
              Veya tüp kodunu elle yazın
            </label>
            <div className="flex gap-2">
              <input
                id="manualQrInput"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Örn: TR-O2-1042"
                className="flex-1 px-4 py-3 rounded-full border border-slate-200 bg-white font-mono text-sm font-bold uppercase focus:border-[#1A3BF5] outline-none"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-full bg-[#1A3BF5] hover:bg-[#142FD1] text-white text-sm font-extrabold shrink-0 shadow-md shadow-[#1A3BF5]/25"
              >
                Aç
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
