import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Barcode,
  CheckCircle2,
  Download,
  ExternalLink,
  PackageCheck,
  Printer,
  RefreshCw
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { OpticalScannerModal, OpticalScanResultPayload } from '../components/OpticalScannerModal';
import { useCylinders } from '../store/CylinderContext';
import { computeLiveTelemetry, formatTR } from '../lib/physics';
import { shareCsvNative } from '../lib/nativeBridge';

type RefillFilter = 'empty' | 'empty_critical' | 'all';

export const CylinderRefillPage: React.FC = () => {
  const {
    cylinders,
    getByQr,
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
    if (!found) {
      return { ok: false, message: `${payload.normalizedCode} envanterde kayıtlı değil.` };
    }
    recordOpticalScan(found.qr_code, payload.raw_qr_value, payload.formatLabel);
    markAsFullInStock(found.qr_code, 'Ana Depo');
    return { ok: true, message: `${found.qr_code} tam dolu olarak Ana Depo stoğuna alındı` };
  };

  const handleExportCsv = () => {
    if (items.length === 0) {
      pushToast({ tone: 'info', title: 'Listede Dışa Aktarılacak Tüp Yok' });
      return;
    }
    const headers = ['QR Kod', 'Gaz Türü', 'Su Hacmi (L)', 'Dara (kg)', 'Maks. Basınç (bar)', 'Durum', 'Konum'];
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
    pushToast({ tone: 'success', title: 'Dolum Listesi İndirildi', description: `${items.length} tüp CSV aktarıldı.` });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F5]">
      <MobileHeader title="Tüp Dolum" backTo="/" />

      {/* 4'lü Turuncu İşlem Araç Çubuğu */}
      <div className="no-print grid grid-cols-4 bg-[#F56A18] text-white select-none">
        <button
          type="button"
          onClick={() => setShowScanner(true)}
          className="py-3 px-1 flex flex-col items-center justify-center gap-1 bg-[#F56A18] hover:brightness-105 active:brightness-90 border-r border-white/10"
        >
          <Barcode className="w-7 h-7" />
          <span className="text-[10.5px] font-bold">DOLUM OKUT</span>
        </button>

        <button
          type="button"
          disabled={emptyCount === 0}
          onClick={() => bulkRestockEmpty()}
          className="py-3 px-1 flex flex-col items-center justify-center gap-1 bg-[#F56A18] hover:brightness-105 active:brightness-90 disabled:opacity-50 border-r border-white/10"
        >
          <RefreshCw className="w-7 h-7" />
          <span className="text-[10.5px] font-bold">TOPLU DOLU</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="py-3 px-1 flex flex-col items-center justify-center gap-1 bg-[#EC4D10] hover:brightness-105 active:brightness-90 border-r border-white/10"
        >
          <Download className="w-7 h-7" />
          <span className="text-[10.5px] font-bold">CSV İNDİR</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="py-3 px-1 flex flex-col items-center justify-center gap-1 bg-[#E53E08] hover:brightness-105 active:brightness-90"
        >
          <Printer className="w-7 h-7" />
          <span className="text-[10.5px] font-bold">YAZDIR</span>
        </button>
      </div>

      {/* Sayaç Şeridi */}
      <div className="no-print bg-[#EA510E] text-white px-4 py-1.5 flex items-center justify-between text-xs font-bold">
        <span>Dolum Bekleyen (Boş): {emptyCount}</span>
        <span>Gösterilen: {items.length}</span>
      </div>

      {/* Radyo Filtre */}
      <div className="no-print bg-[#FA8C16] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-slate-950">
        {(
          [
            { key: 'empty', label: 'Boşlar' },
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
              className="inline-flex items-center gap-1.5"
            >
              <span
                className={`w-4 h-4 rounded-full border-2 grid place-items-center ${
                  checked ? 'border-sky-600 bg-sky-100' : 'border-slate-900/75'
                }`}
              >
                {checked && <span className="w-2 h-2 rounded-full bg-sky-600" />}
              </span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tüp Listesi */}
      <div className="p-3 space-y-2.5 flex-1">
        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <p className="text-sm font-extrabold text-slate-800">Dolum bekleyen boş tüp yok!</p>
            <p className="text-xs text-slate-500">
              Üstteki <strong>DOLUM OKUT</strong> butonuyla dolumdan gelen herhangi bir tüpü okutup
              doğrudan <strong>Ana Depo — Dolu</strong> stoğuna alabilirsiniz.
            </p>
          </div>
        ) : (
          items.map(({ cylinder: c, telemetry }) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GasBadge gasType={c.gas_type} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-xs text-slate-900">
                      {c.qr_code}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                        c.status === 'Boş'
                          ? 'bg-amber-100 text-amber-900'
                          : telemetry.isCritical
                          ? 'bg-red-100 text-red-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5">
                    {c.gas_type} • {c.water_volume_liters} L • TW {formatTR(c.tare_weight_kg, 1)} kg
                  </div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    Konum: <strong>{c.location}</strong> • Doluluk %{Math.round(telemetry.fillPercent)}
                  </div>
                </div>
              </div>

              <div className="no-print flex items-center gap-1.5 shrink-0">
                {c.status !== 'Depoda Dolu' && (
                  <button
                    type="button"
                    onClick={() => markAsFullInStock(c.qr_code, 'Ana Depo')}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold active:scale-95"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    Dolu Al
                  </button>
                )}
                <Link
                  to={`/t/${encodeURIComponent(c.qr_code)}`}
                  className="p-2 rounded-lg bg-slate-100 text-slate-700"
                  title="Tüp Detayı"
                >
                  <ExternalLink className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))
        )}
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
