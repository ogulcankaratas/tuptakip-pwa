import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { useField } from '../store/FieldContext';
import { DOCUMENT_TYPE_META, FieldDocument, FieldDocumentType } from '../types/field';

const DOC_TYPE_TABS: { key: FieldDocumentType; label: string }[] = [
  { key: 'teslim', label: 'Teslim' },
  { key: 'cari-sevk', label: 'Cari Sevk' },
  { key: 'satis', label: 'Satış' },
  { key: 'alim', label: 'Alım' },
  { key: 'muhtelif', label: 'Muhtelif' }
];

function formatHourMinute(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDateTR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

export const DocumentListPage: React.FC = () => {
  const { docType } = useParams<{ docType: string }>();
  const navigate = useNavigate();
  const { documents, deleteFieldDocument } = useField();

  const resolvedType: FieldDocumentType =
    docType && docType in DOCUMENT_TYPE_META ? (docType as FieldDocumentType) : 'teslim';
  const meta = DOCUMENT_TYPE_META[resolvedType];

  const [query, setQuery] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<FieldDocument | null>(null);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return documents.filter((d) => {
      if (d.doc_type !== resolvedType) return false;
      if (!q) return true;
      return (
        d.doc_no.toLocaleLowerCase('tr-TR').includes(q) ||
        d.customer_code.toLocaleLowerCase('tr-TR').includes(q) ||
        d.customer_name.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [documents, resolvedType, query]);

  const totals = useMemo(() => {
    let verilen = 0;
    let alinan = 0;
    for (const d of filteredDocs) {
      verilen += d.verilen_count;
      alinan += d.alinan_count;
    }
    return { verilen, alinan };
  }, [filteredDocs]);

  return (
    <div className="flex-1 flex flex-col bg-[#0D0E12]">
      <MobileHeader
        title={`${meta.listTitle} (Kayıtlar)`}
        subtitle={`${filteredDocs.length} kayıt • V:${totals.verilen} / A:${totals.alinan}`}
        backTo={`/evrak/${resolvedType}/yeni`}
        onAdd={() => navigate(`/evrak/${resolvedType}/yeni`)}
        addLabel={`Yeni ${meta.formTitle}`}
      />

      <div className="no-print flex-1 px-2.5 pt-1 pb-6 space-y-2.5">
        {/* Yatay Evrak Türü Geçiş Şeridi */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5 py-0.5">
          {DOC_TYPE_TABS.map((tab) => {
            const active = tab.key === resolvedType;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => navigate(`/evrak/${tab.key}`, { replace: true })}
                className={`px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition active:scale-95 ${
                  active
                    ? 'bg-[#1A3BF5] text-white shadow-[0_6px_16px_rgba(26,59,245,0.4)]'
                    : 'bg-white/[0.08] text-slate-300 hover:bg-white/[0.14]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Arama ve Özet Bento Kartı */}
        <section className="rounded-[26px] bg-[#EEF0FA] p-3.5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Evrak no, cari kodu veya firma ara..."
              className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white border border-slate-200/80 text-xs font-semibold text-[#0D0E12] placeholder:text-slate-400 outline-none focus:border-[#1A3BF5]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Temizle"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-white px-2 py-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Evrak</div>
              <div className="text-lg font-black text-[#0D0E12] tabular-nums">
                {filteredDocs.length}
              </div>
            </div>
            <div className="rounded-2xl bg-white px-2 py-2.5">
              <div className="text-[10px] font-bold text-[#1A3BF5] uppercase">Verilen</div>
              <div className="text-lg font-black text-[#1A3BF5] tabular-nums">{totals.verilen}</div>
            </div>
            <div className="rounded-2xl bg-white px-2 py-2.5">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">Alınan</div>
              <div className="text-lg font-black text-emerald-700 tabular-nums">
                {totals.alinan}
              </div>
            </div>
          </div>
        </section>

        {/* Evrak Kartları */}
        {filteredDocs.length === 0 ? (
          <div className="rounded-[28px] bg-white p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-[#EEF0FA] text-[#1A3BF5] grid place-items-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm font-extrabold text-[#0D0E12]">
              Henüz {meta.shortLabel} kaydı yok
            </p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Yeni evrak oluşturarak QR/barkod ile seri tüp teslimi veya iadesi kaydedebilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/evrak/${resolvedType}/yeni`)}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-[#1A3BF5] text-white text-xs font-extrabold shadow-lg shadow-[#1A3BF5]/25 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              Yeni {meta.formTitle} Oluştur
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDoc(doc)}
                className="w-full text-left rounded-[24px] bg-white hover:bg-[#FAFBFD] p-4 shadow-xs active:scale-[0.99] transition flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#1A3BF5] text-white font-mono text-[10.5px] font-extrabold tabular-nums">
                      {formatHourMinute(doc.created_at)}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-[#0D0E12] truncate">
                      {doc.doc_no}
                    </span>
                  </div>

                  <div className="text-[14px] font-extrabold tracking-tight text-[#0D0E12] truncate">
                    {doc.customer_name}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] font-bold">
                    <span className="font-mono text-slate-500">{doc.customer_code}</span>
                    <span className="text-slate-300">•</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EEF0FA] text-[#1A3BF5]">
                      Verilen {doc.verilen_count}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
                      Alınan {doc.alinan_count}
                    </span>
                  </div>
                </div>

                <div className="w-9 h-9 rounded-full bg-[#0D0E12] text-white grid place-items-center shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Seçili Evrak Detay & Yazdırma Sheet'i */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-[#0D0E12]/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="receipt-print-sheet w-full max-w-lg bg-white sm:rounded-[28px] rounded-t-[28px] overflow-hidden shadow-2xl max-h-[90dvh] flex flex-col">
            <div className="no-print bg-[#0D0E12] text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#60A5FA] uppercase tracking-wider">
                  {meta.formTitle}
                </p>
                <h2 className="font-extrabold text-sm truncate mt-0.5">
                  Evrak No: {selectedDoc.doc_no}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Yazdırma üst bilgisi */}
              <div className="rounded-2xl bg-[#EEF0FA] p-3.5 space-y-1">
                <div className="text-xs font-extrabold text-[#0D0E12]">
                  {selectedDoc.customer_code} — {selectedDoc.customer_name}
                </div>
                <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 font-medium">
                  <span>Tarih: {formatDateTR(selectedDoc.created_at)}</span>
                  <span>Plaka: {selectedDoc.vehicle_plate}</span>
                  <span>Operatör: {selectedDoc.operator_name}</span>
                </div>
                {selectedDoc.notes && (
                  <p className="text-[11px] text-slate-700 pt-1.5 mt-1 border-t border-slate-200/80">
                    Not: {selectedDoc.notes}
                  </p>
                )}
              </div>

              {/* Verilen / Alınan özet */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#1A3BF5] text-white p-3 flex items-center justify-between">
                  <span className="text-xs font-extrabold flex items-center gap-1">
                    <ArrowUpRight className="w-4 h-4" />
                    VERİLEN
                  </span>
                  <span className="text-xl font-black tabular-nums">
                    {selectedDoc.verilen_count}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#DCFCE7] text-[#14532D] p-3 flex items-center justify-between">
                  <span className="text-xs font-extrabold flex items-center gap-1">
                    <ArrowDownLeft className="w-4 h-4" />
                    ALINAN
                  </span>
                  <span className="text-xl font-black tabular-nums">
                    {selectedDoc.alinan_count}
                  </span>
                </div>
              </div>

              {/* Satır kalemleri */}
              <div className="space-y-2">
                {selectedDoc.items.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-3">
                    Bu evrakta tüp kalemi bulunmuyor.
                  </p>
                ) : (
                  selectedDoc.items.map((item, idx) => (
                    <div
                      key={`${item.qr_code}-${idx}`}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GasBadge gasType={item.gas_type} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-extrabold text-xs text-[#0D0E12]">
                              {item.qr_code}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                item.direction === 'verilen'
                                  ? 'bg-[#EEF0FA] text-[#1A3BF5]'
                                  : 'bg-[#DCFCE7] text-[#15803D]'
                              }`}
                            >
                              {item.direction === 'verilen' ? 'VERİLEN' : 'ALINAN'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                              {item.condition}
                            </span>
                            {item.scan_format && (
                              <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 text-[9.5px] font-mono font-bold text-slate-700">
                                {item.scan_format}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                            {item.gas_type} • {item.reading_summary}
                          </div>
                          {item.has_anomaly && (
                            <div className="text-[10.5px] font-bold text-red-600 flex items-center gap-1 mt-0.5">
                              <AlertOctagon className="w-3 h-3" />
                              Sızıntı / Anomali uyarısı mevcut
                            </div>
                          )}
                        </div>
                      </div>

                      <Link
                        to={`/t/${encodeURIComponent(item.qr_code)}`}
                        onClick={() => setSelectedDoc(null)}
                        className="no-print shrink-0 w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-700 hover:text-[#1A3BF5] grid place-items-center"
                        title="Tüp Detay & Fizik Kartı"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ))
                )}
              </div>

              {/* İmza satırı (Yazdırmada görünür) */}
              <div className="hidden print-only pt-6 mt-4 border-t border-slate-300 grid-cols-2 text-xs">
                <div className="flex justify-between">
                  <div>Teslim Eden: {selectedDoc.operator_name}</div>
                  <div>Teslim Alan İmza: ______________________</div>
                </div>
              </div>
            </div>

            <div className="no-print p-4 bg-[#EEF0FA] flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-3 rounded-2xl bg-[#1A3BF5] hover:bg-[#142FD1] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#1A3BF5]/25"
              >
                <Printer className="w-4 h-4" />
                Fişi Yazdır
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedDoc.id;
                  setSelectedDoc(null);
                  void deleteFieldDocument(id);
                }}
                className="px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 font-extrabold text-xs flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
