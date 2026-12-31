import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Barcode,
  CheckCircle2,
  Download,
  ExternalLink,
  Flame,
  PackageCheck,
  Printer,
  RefreshCw
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { OpticalScannerModal, OpticalScanResultPayload } from '../components/OpticalScannerModal';
import { useCylinders } from '../store/CylinderContext';
import { computeLiveTelemetry, formatTR } from '../lib/physics';
import { buildAutoCreateInput } from '../lib/barcodeParser';
import { shareCsvNative } from '../lib/nativeBridge';

type RefillFilter = 'empty' | 'empty_critical' | 'all';

export const CylinderRefillPage: React.FC = () => {
  const {
    cylinders,
    getByQr,
    addCylinder,
    recordOpticalScan,
    markAsFullInStock,
    bulkRestockEmpty,
    pushToast
  } = useCylinders();

  const [filter, setFilter] = useState<RefillFilter>('empty');
  const [showScanner, setShowScanner] = useState(false);

  const items = useMemo(() => {
    const now = Date.now();
    return cylinders
      .map((cylinder) => ({ cylinder, telemetry: computeLiveTelemetry(cylinder, now) }))
      .filter(({ cylinder, telemetry }) => {
        if (filter === 'empty') return cylinder.status === 'Boş';
        if (filter === 'empty_critical') return cylinder.status === 'Boş' || telemetry.isCritical;
        return true;
      });
  }, [cylinders, filter]);

  const emptyCount = useMemo(
    () => cylinders.filter((c) => c.status === 'Boş').length,
    [cylinders]
  );

  const handleOpticalRefillScan = (payload: OpticalScanResultPayload) => {
    const found = getByQr(payload.normalizedCode) ?? getByQr(payload.raw_qr_value);
    if (found) {
      recordOpticalScan(found.qr_code, payload.raw_qr_value, payload.formatLabel);
      markAsFullInStock(found.qr_code, 'Ana Depo');
      return { ok: true, message: `${found.qr_code} tam dolu olarak Ana Depo stoğuna alındı` };
    }

    const created = addCylinder(
      buildAutoCreateInput(payload.parsed, payload.formatLabel, {
        status: 'Depoda Dolu',
        location: 'Ana Depo'
      })
    );
    return {
      ok: true,
      message: `${created.qr_code} (${created.gas_type}, ${created.water_volume_liters} L) yeni kart açılıp Ana Depo dolu stoğuna alındı`
    };
  };

  const handleExportCsv = () => {
    if (items.length === 0) {
      pushToast({ tone: 'info', title: 'Listede Dışa Aktarılacak Tüp Yok' });
      return;
    }
    const headers = [
      'QR Kod',
      'Gaz Türü',
      'Su Hacmi (L)',
      'Dara (kg)',
      'Maks. Basınç (bar)',
      'Durum',
      'Konum'
    ];
    const rows = items.map(({ cylinder: c }) => [
      c.qr_code,
      c.gas_type,
      String(c.water_volume_liters),
      String(c.tare_weight_kg),
      String(c.max_pressure_bar),
      c.status,
      c.location
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(';')).join('\r\n');
    const filename = `tup-dolum-listesi-${new Date().toISOString().slice(0, 10)}.csv`;
    if (shareCsvNative(filename, csv)) {
      pushToast({ tone: 'success', title: 'Dolum Listesi Paylaşıma Hazır' });
      return;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: 'success',
      title: 'Dolum Listesi İndirildi',
      description: `${items.length} tüp CSV aktarıldı.`
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title="Tüp Dolum"
        subtitle={`${emptyCount} boş tüp bekliyor`}
        backTo="/"
      />

      <div className="flex-1 px-2.5 pt-1 pb-6 space-y-2.5">
        {/* 1. Kobalt Özet Hero + 4'lü Aksiyon Deck */}
        <section className="no-print rounded-[28px] bg-[#1A3BF5] text-white p-4 space-y-4 shadow-[0_12px_30px_rgba(26,59,245,0.28)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-blue-100 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-300" />
                Dolum İkmal Merkezi
              </div>
              <div className="text-3xl font-black tracking-tight tabular-nums mt-1">
                {emptyCount} <span className="text-sm font-bold text-blue-100">boş tüp</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-[#0D0E12] text-xs font-extrabold shadow-lg active:scale-95 transition"
            >
              <Barcode className="w-4 h-4 text-[#1A3BF5]" />
              Dolum Okut
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={emptyCount === 0}
              onClick={() => bulkRestockEmpty()}
              className="py-2.5 px-2 rounded-2xl bg-white/15 hover:bg-white/22 disabled:opacity-45 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Toplu Dolu
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="py-2.5 px-2 rounded-2xl bg-white/15 hover:bg-white/22 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5" />
              CSV İndir
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-2 rounded-2xl bg-white/15 hover:bg-white/22 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Yazdır
            </button>
          </div>
        </section>

        {/* 2. Filtre & Liste Bento */}
        <section className="rounded-[28px] bg-[#EEF0FA] p-3.5 space-y-3">
          <div className="no-print flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'empty', label: `Boşlar (${emptyCount})` },
                { key: 'empty_critical', label: 'Boş + Kritik (<30 dk)' },
                { key: 'all', label: 'Tümü' }
              ] as { key: RefillFilter; label: string }[]
            ).map((opt) => {
              const checked = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                    checked
                      ? 'bg-[#0D0E12] text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {items.length === 0 ? (
              <div className="rounded-[22px] bg-white p-8 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-[#DCFCE7] text-[#15803D] grid place-items-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-sm font-extrabold text-[#0D0E12]">
                  Dolum bekleyen boş tüp yok!
                </p>
                <p className="text-xs text-slate-500">
                  Üstteki <strong>Dolum Okut</strong> butonuyla dolumdan gelen herhangi bir tüpü
                  okutup doğrudan <strong>Ana Depo — Dolu</strong> stoğuna alabilirsiniz.
                </p>
              </div>
            ) : (
              items.map(({ cylinder: c, telemetry }) => (
                <div
                  key={c.id}
                  className="rounded-[22px] bg-white p-3.5 shadow-2xs flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GasBadge gasType={c.gas_type} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                          {c.qr_code}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            c.status === 'Boş'
                              ? 'bg-amber-100 text-amber-900'
                              : telemetry.isCritical
                              ? 'bg-red-100 text-red-800'
                              : 'bg-[#DCFCE7] text-[#15803D]'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate mt-0.5">
                        {c.gas_type} • {c.water_volume_liters} L • TW {formatTR(c.tare_weight_kg, 1)}{' '}
                        kg
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        Konum: <strong>{c.location}</strong> • Doluluk %
                        {Math.round(telemetry.fillPercent)}
                      </div>
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-1.5 shrink-0">
                    {c.status !== 'Depoda Dolu' && (
                      <button
                        type="button"
                        onClick={() => markAsFullInStock(c.qr_code, 'Ana Depo')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white text-[11px] font-extrabold active:scale-95 transition"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Dolu Al
                      </button>
                    )}
                    <Link
                      to={`/t/${encodeURIComponent(c.qr_code)}`}
                      className="w-8 h-8 rounded-full bg-[#EEF0FA] text-[#0D0E12] grid place-items-center"
                      title="Tüp Detayı"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Seri Dolum Okutucu */}
      <OpticalScannerModal
        open={showScanner}
        title="Dolumu Tamamlanan Tüpü Okut"
        subtitle="Okutulan tüp tam dolu olarak Ana Depo stoğuna alınır"
        continuous
        onScan={handleOpticalRefillScan}
        onClose={() => setShowScanner(false)}
      />
    </div>
  );
};
