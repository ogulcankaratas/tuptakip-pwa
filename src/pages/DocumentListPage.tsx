import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  FileText,
  Printer,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { MobileHeader } from '../components/MobileHeader';
import { GasBadge } from '../components/GasBadge';
import { useField } from '../store/FieldContext';
import { DOCUMENT_TYPE_META, FieldDocument, FieldDocumentType } from '../types/field';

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

  return (
    <div className="flex-1 flex flex-col bg-[#F4F4F5]">
      <MobileHeader
        title={meta.listTitle}
        backTo="/"
        onAdd={() => navigate(`/evrak/${resolvedType}/yeni`)}
        addLabel={`Yeni ${meta.formTitle}`}
      />

      {/* Hızlı arama şeridi */}
      <div className="no-print bg-white px-3 py-2 border-b border-slate-200 flex items-center gap-2">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Evrak no veya cari adı ara..."
          className="flex-1 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Temizle"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Turuncu Evrak Kartları (Screenshot 1 & 4 stili) */}
      <div className="no-print flex-1 bg-white">
        {filteredDocs.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-orange-100 text-[#F05A14] grid place-items-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">Henüz {meta.shortLabel} kaydı yok</p>
            <p className="text-xs text-slate-500">
              Sağ üstteki <strong>+</strong> butonuna dokunarak yeni evrak oluşturabilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/evrak/${resolvedType}/yeni`)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F05A14] text-white text-xs font-extrabold shadow-xs"
            >
              Yeni {meta.formTitle} Oluştur
            </button>
          </div>
        ) : (
          <div className="flex flex-col divide-y-[4px] divide-white pt-[4px]">
            {filteredDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDoc(doc)}
                className="w-full text-left bg-[#F05A14] hover:bg-[#E4500D] active:brightness-90 text-white px-3.5 py-3 transition"
              >
                <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-orange-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-bold shrink-0">
                      {formatHourMinute(doc.created_at)}
                    </span>
                    <span className="truncate">
                      Evrak No: <strong className="font-semibold text-white">{doc.doc_no}</strong>
                    </span>
                  </div>
                  <span className="text-[10.5px] font-extrabold bg-black/15 px-2 py-0.5 rounded shrink-0">
                    V:{doc.verilen_count} / A:{doc.alinan_count}
                  </span>
                </div>
                <div className="mt-1 text-[14px] font-bold tracking-tight text-white truncate">
                  {doc.customer_code}-{doc.customer_name}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Seçili Evrak Detay & Yazdırma Sheet'i */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="receipt-print-sheet w-full max-w-lg bg-white sm:rounded-2xl rounded-t-2xl overflow-hidden shadow-2xl max-h-[90dvh] flex flex-col">
            <div className="no-print bg-[#F05A14] text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-orange-100">{meta.formTitle}</p>
                <h2 className="font-bold text-sm truncate">Evrak No: {selectedDoc.doc_no}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="w-8 h-8 rounded-full bg-white text-[#F05A14] grid place-items-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Yazdırma üst bilgisi */}
              <div className="rounded-xl bg-orange-50 border border-orange-200 p-3 space-y-1">
                <div className="text-xs font-extrabold text-slate-900">
                  {selectedDoc.customer_code} — {selectedDoc.customer_name}
                </div>
                <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Tarih: {formatDateTR(selectedDoc.created_at)}</span>
                  <span>Plaka: {selectedDoc.vehicle_plate}</span>
                  <span>Operatör: {selectedDoc.operator_name}</span>
                </div>
                {selectedDoc.notes && (
                  <p className="text-[11px] text-slate-700 pt-1 border-t border-orange-200/70">
                    Not: {selectedDoc.notes}
                  </p>
                )}
              </div>

              {/* Verilen / Alınan özet */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-red-800 flex items-center gap-1">
                    <ArrowUpRight className="w-4 h-4" />
                    VERİLEN
                  </span>
                  <span className="text-lg font-extrabold text-red-700">
                    {selectedDoc.verilen_count}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                    <ArrowDownLeft className="w-4 h-4" />
                    ALINAN
                  </span>
                  <span className="text-lg font-extrabold text-emerald-700">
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
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GasBadge gasType={item.gas_type} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-extrabold text-xs text-slate-900">
                              {item.qr_code}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                item.direction === 'verilen'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.direction === 'verilen' ? 'VERİLEN' : 'ALINAN'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                              {item.condition}
                            </span>
                            {item.scan_format && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/70 text-[9.5px] font-mono font-bold text-slate-700">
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
                        className="no-print shrink-0 p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#F05A14]"
                        title="Tüp Detay & Fizik Kartı"
                      >
                        <ExternalLink className="w-4 h-4" />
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

            <div className="no-print p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-[#F05A14] text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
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
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold text-xs flex items-center gap-1"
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
