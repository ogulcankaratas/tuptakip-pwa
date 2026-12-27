import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Cylinder as CylinderIcon,
  FileSpreadsheet,
  PackageCheck,
  PackageX
} from 'lucide-react';
import { useCylinders } from '../../store/CylinderContext';
import { useField } from '../../store/FieldContext';
import { DOCUMENT_TYPE_META } from '../../types/field';
import { computeLiveTelemetry, formatDurationHuman, formatTimestampTR, formatTR } from '../../lib/physics';
import { useLiveNow } from '../../hooks/useLiveNow';

export const WebOverviewPage: React.FC = () => {
  const { cylinders } = useCylinders();
  const { documents, customers, transfers } = useField();

  const hasActive = useMemo(() => cylinders.some((c) => c.status === 'Kullanımda'), [cylinders]);
  const nowMs = useLiveNow(hasActive, 10000);

  const stats = useMemo(() => {
    let active = 0;
    let full = 0;
    let empty = 0;
    let alerts = 0;

    const alertCylinders = [];
    for (const c of cylinders) {
      if (c.status === 'Kullanımda') active++;
      else if (c.status === 'Depoda Dolu') full++;
      else if (c.status === 'Boş') empty++;

      const tel = computeLiveTelemetry(c, nowMs);
      if (c.has_anomaly || tel.isCritical) {
        alerts++;
        alertCylinders.push({ cylinder: c, telemetry: tel });
      }
    }

    return {
      total: cylinders.length,
      active,
      full,
      empty,
      alerts,
      alertCylinders
    };
  }, [cylinders, nowMs]);

  const recentDocs = useMemo(() => documents.slice(0, 6), [documents]);
  const recentTransfers = useMemo(() => transfers.slice(0, 5), [transfers]);

  return (
    <div className="space-y-6">
      {/* Üst Bilgilendirme Kartı */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 text-white p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-300 bg-orange-500/15 px-2.5 py-1 rounded-full">
            Merkez Kayıt &amp; Düzenleme Portalı
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold mt-2.5 tracking-tight">
            Mobil Uygulamadan Gelen Tüm Kayıtlar Tek Ekranda
          </h2>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            iPhone el terminalinden kesilen irsaliyeleri, okutulan tüpleri, cari zimmetlerini ve depo transferlerini buradan inceleyip düzenleyebilir, CSV olarak dışa aktarabilirsin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            to="/evraklar"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
          >
            Evrakları Yönet <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/tupler"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors"
          >
            Tüp Envanteri
          </Link>
        </div>
      </div>

      {/* KPI Kartları */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <Link
          to="/tupler"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">Toplam Tüp</span>
            <CylinderIcon className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{stats.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Kayıtlı envanter</div>
        </Link>

        <Link
          to="/tupler?status=Kullanımda"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center justify-between text-blue-600">
            <span className="text-xs font-bold">Kullanımda</span>
            <Activity className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{stats.active}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Canlı geri sayım</div>
        </Link>

        <Link
          to="/tupler?status=Depoda%20Dolu"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-emerald-600">
            <span className="text-xs font-bold">Depoda Dolu</span>
            <PackageCheck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{stats.full}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Sevke hazır</div>
        </Link>

        <Link
          to="/tupler?status=Boş"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-bold">Boş Tüp</span>
            <PackageX className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{stats.empty}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Dolum bekleyen</div>
        </Link>

        <Link
          to="/evraklar"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-orange-300 transition-colors"
        >
          <div className="flex items-center justify-between text-orange-600">
            <span className="text-xs font-bold">Evraklar</span>
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{documents.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">İrsaliye &amp; fiş</div>
        </Link>

        <Link
          to="/cariler"
          className="rounded-2xl bg-white border border-slate-200 p-4 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-indigo-600">
            <span className="text-xs font-bold">Cariler</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{customers.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Müşteri / hastane</div>
        </Link>
      </div>

      {/* Kritik / Sızıntı Uyarıları */}
      {stats.alertCylinders.length > 0 && (
        <section className="rounded-2xl bg-amber-50 border border-amber-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-extrabold text-amber-950">
                Dikkat Gerektiren Tüpler ({stats.alertCylinders.length})
              </h3>
            </div>
            <Link
              to="/tupler?filter=alert"
              className="text-xs font-bold text-amber-800 hover:underline"
            >
              Tümünü Gör →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.alertCylinders.slice(0, 6).map(({ cylinder, telemetry }) => (
              <div
                key={cylinder.id}
                className="rounded-xl bg-white border border-amber-200/80 p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      {cylinder.qr_code}
                    </span>
                    {cylinder.has_anomaly && (
                      <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                        SIZINTI
                      </span>
                    )}
                    {telemetry.isCritical && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                        KRİTİK
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 truncate">
                    {cylinder.gas_type} • {cylinder.location}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Doluluk %{formatTR(telemetry.fillPercent, 0)} •{' '}
                    {formatDurationHuman(telemetry.remainingMinutes)}
                  </div>
                </div>
                <Link
                  to={`/tupler?q=${encodeURIComponent(cylinder.qr_code)}`}
                  className="text-xs font-bold text-orange-600 hover:text-orange-700 shrink-0"
                >
                  Düzenle
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* İki Sütun: Son Evraklar ve Son Depo Transferleri */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Son Mobil Evrak Kayıtları</h3>
              <p className="text-xs text-slate-500">
                Uygulamadan kaydedilen en güncel irsaliye ve teslim fişleri
              </p>
            </div>
            <Link
              to="/evraklar"
              className="text-xs font-bold text-orange-600 hover:text-orange-700"
            >
              Tümünü Yönet →
            </Link>
          </div>
          {recentDocs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Henüz mobil uygulamadan kaydedilmiş evrak bulunmuyor.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 font-bold">Evrak No</th>
                    <th className="px-4 py-3 font-bold">Tür</th>
                    <th className="px-4 py-3 font-bold">Cari</th>
                    <th className="px-4 py-3 font-bold">Verilen / Alınan</th>
                    <th className="px-4 py-3 font-bold">Tarih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{doc.doc_no}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                          {DOCUMENT_TYPE_META[doc.doc_type]?.shortLabel ?? doc.doc_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 max-w-[200px] truncate">
                        {doc.customer_name}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-emerald-700 font-bold">{doc.verilen_count} V</span>
                        <span className="text-slate-300 mx-1">/</span>
                        <span className="text-blue-700 font-bold">{doc.alinan_count} A</span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatTimestampTR(doc.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Son Depo Transferleri</h3>
              <p className="text-xs text-slate-500">Araç ve depo arası hareketler</p>
            </div>
            <Link
              to="/transferler"
              className="text-xs font-bold text-orange-600 hover:text-orange-700"
            >
              Tümü →
            </Link>
          </div>
          {recentTransfers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Henüz transfer kaydı yok.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransfers.map((trf) => (
                <div key={trf.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-slate-900">{trf.doc_no}</div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {trf.source_location} → {trf.target_location}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {trf.operator_name} • {formatTimestampTR(trf.created_at)}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                    {trf.total_count} tüp
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
