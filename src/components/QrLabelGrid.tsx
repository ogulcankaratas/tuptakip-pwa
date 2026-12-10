import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Cylinder, GAS_SPECS } from '../types/cylinder';
import { formatTR } from '../lib/physics';

interface QrLabelGridProps {
  cylinders: Cylinder[];
  baseOrigin: string;
}

/** İzole ve lazy-loaded QR Etiket Izgarası: qrcode.react yalnızca Etiket Yazdır sekmesi açılınca yüklenir */
export const QrLabelGrid: React.FC<QrLabelGridProps> = React.memo(({ cylinders, baseOrigin }) => {
  if (cylinders.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Yazdırmak için yukarıdan en az bir tüp seçin.
      </div>
    );
  }

  return (
    <section className="qr-print-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {cylinders.map((c) => {
        const spec = GAS_SPECS[c.gas_type];
        const targetUrl = `${baseOrigin}/t/${encodeURIComponent(c.qr_code)}`;
        return (
          <article
            key={c.id}
            className="qr-label-card bg-white rounded-2xl border-2 border-slate-300 overflow-hidden shadow-2xs flex flex-col"
          >
            <div
              className="px-4 py-2 border-b border-slate-200 flex items-center justify-between"
              style={{
                backgroundColor: spec.shoulderColor === '#FFFFFF' ? '#f8fafc' : spec.shoulderColor,
                color: spec.shoulderColor === '#FFFFFF' ? '#0f172a' : spec.shoulderText
              }}
            >
              <span className="font-extrabold text-xs tracking-wide uppercase">{c.gas_type}</span>
              <span className="font-mono font-extrabold text-xs">{spec.formula}</span>
            </div>

            <div className="p-4 flex items-center gap-4">
              <div className="p-2 bg-white border border-slate-200 rounded-xl shrink-0">
                <QRCodeSVG value={targetUrl} size={112} level="M" fgColor="#0f172a" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="font-mono font-extrabold text-base text-slate-900">{c.qr_code}</div>
                <div className="text-xs font-semibold text-slate-600">
                  Hacim: <span className="font-mono font-bold text-slate-900">{c.water_volume_liters} L</span>
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Boş Ağırlık: <span className="font-mono font-bold text-slate-900">{formatTR(c.tare_weight_kg, 1)} kg</span>
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {c.category === 'compressed' ? (
                    <>
                      Maks: <span className="font-mono font-bold text-slate-900">{c.max_pressure_bar} bar</span>
                    </>
                  ) : (
                    <span className="font-bold text-amber-800">Tartı ile Ölçün (kg)</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 pt-1">Kamerayla okut → TüpTakip</div>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
});
