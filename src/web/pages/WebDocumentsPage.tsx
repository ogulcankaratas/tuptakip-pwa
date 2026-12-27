import React, { useMemo, useState } from 'react';
import {
  Download,
  Pencil,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useField } from '../../store/FieldContext';
import {
  DOCUMENT_TYPE_META,
  FieldDocument,
  FieldDocumentItem,
  FieldDocumentType
} from '../../types/field';
import { formatTimestampTR } from '../../lib/physics';

const ALL_DOC_TYPES: FieldDocumentType[] = ['teslim', 'satis', 'cari-sevk', 'alim', 'muhtelif'];

function downloadCsv(filename: string, rows: string[][]) {
  const bom = '\uFEFF';
  const csv =
    bom +
    rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const WebDocumentsPage: React.FC = () => {
  const { documents, customers, updateFieldDocument, deleteFieldDocument } = useField();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | FieldDocumentType>('ALL');
  const [editingDoc, setEditingDoc] = useState<FieldDocument | null>(null);
  const [saving, setSaving] = useState(false);

  // Düzenleme formu durumları
  const [editDocNo, setEditDocNo] = useState('');
  const [editDocType, setEditDocType] = useState<FieldDocumentType>('teslim');
  const [editCustomerId, setEditCustomerId] = useState('');
  const [editCustomerCode, setEditCustomerCode] = useState('');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editVehicle, setEditVehicle] = useState('');
  const [editOperator, setEditOperator] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editItems, setEditItems] = useState<FieldDocumentItem[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return documents.filter((doc) => {
      if (typeFilter !== 'ALL' && doc.doc_type !== typeFilter) return false;
      if (!q) return true;
      return (
        doc.doc_no.toLocaleLowerCase('tr-TR').includes(q) ||
        doc.customer_name.toLocaleLowerCase('tr-TR').includes(q) ||
        doc.customer_code.toLocaleLowerCase('tr-TR').includes(q) ||
        doc.vehicle_plate.toLocaleLowerCase('tr-TR').includes(q) ||
        doc.operator_name.toLocaleLowerCase('tr-TR').includes(q) ||
        doc.items.some((i) => i.qr_code.toLocaleLowerCase('tr-TR').includes(q))
      );
    });
  }, [documents, query, typeFilter]);

  const openEditModal = (doc: FieldDocument) => {
    setEditingDoc(doc);
    setEditDocNo(doc.doc_no);
    setEditDocType(doc.doc_type);
    setEditCustomerId(doc.customer_id);
    setEditCustomerCode(doc.customer_code);
    setEditCustomerName(doc.customer_name);
    setEditVehicle(doc.vehicle_plate);
    setEditOperator(doc.operator_name);
    setEditNotes(doc.notes ?? '');
    setEditItems(doc.items.map((item) => ({ ...item })));
  };

  const handleSelectCustomer = (customerId: string) => {
    setEditCustomerId(customerId);
    const found = customers.find((c) => c.id === customerId);
    if (found) {
      setEditCustomerCode(found.code);
      setEditCustomerName(found.name);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSaving(true);
    try {
      await updateFieldDocument(editingDoc.id, {
        doc_no: editDocNo,
        doc_type: editDocType,
        customer_id: editCustomerId,
        customer_code: editCustomerCode,
        customer_name: editCustomerName,
        vehicle_plate: editVehicle,
        operator_name: editOperator,
        notes: editNotes,
        items: editItems
      });
      setEditingDoc(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc: FieldDocument) => {
    if (!window.confirm(`${doc.doc_no} numaralı evrak kalıcı olarak silinsin mi?`)) return;
    await deleteFieldDocument(doc.id);
  };

  const handleExport = () => {
    const header = [
      'Evrak No',
      'Tür',
      'Cari Kod',
      'Cari Adı',
      'Plaka',
      'Operatör',
      'Verilen',
      'Alınan',
      'Tüp Kodları',
      'Notlar',
      'Tarih'
    ];
    const rows = filtered.map((d) => [
      d.doc_no,
      DOCUMENT_TYPE_META[d.doc_type]?.formTitle ?? d.doc_type,
      d.customer_code,
      d.customer_name,
      d.vehicle_plate,
      d.operator_name,
      String(d.verilen_count),
      String(d.alinan_count),
      d.items.map((i) => `${i.qr_code}(${i.direction}/${i.condition})`).join(', '),
      d.notes ?? '',
      d.created_at
    ]);
    downloadCsv(`tuptakip-evraklar-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  return (
    <div className="space-y-5">
      {/* Filtre & Arama Barı */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tümü ({documents.length})
          </button>
          {ALL_DOC_TYPES.map((dt) => {
            const count = documents.filter((d) => d.doc_type === dt).length;
            return (
              <button
                key={dt}
                type="button"
                onClick={() => setTypeFilter(dt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  typeFilter === dt
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {DOCUMENT_TYPE_META[dt].shortLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Evrak no, cari, plaka, QR ara..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0"
          >
            <Download className="w-4 h-4" />
            CSV İndir
          </button>
        </div>
      </div>

      {/* Evrak Tablosu */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Arama kriterlerine uyan evrak kaydı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold">Evrak No</th>
                  <th className="px-4 py-3 font-bold">Evrak Türü</th>
                  <th className="px-4 py-3 font-bold">Cari Hesap</th>
                  <th className="px-4 py-3 font-bold">Araç / Operatör</th>
                  <th className="px-4 py-3 font-bold">Kalemler</th>
                  <th className="px-4 py-3 font-bold">Tarih</th>
                  <th className="px-4 py-3 font-bold text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {doc.doc_no}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 font-bold">
                        {DOCUMENT_TYPE_META[doc.doc_type]?.shortLabel ?? doc.doc_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{doc.customer_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{doc.customer_code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{doc.vehicle_plate}</div>
                      <div className="text-[11px] text-slate-500">{doc.operator_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                          {doc.verilen_count} Verilen
                        </span>
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">
                          {doc.alinan_count} Alınan
                        </span>
                      </div>
                      {doc.notes && (
                        <div className="text-[11px] text-slate-500 mt-1 max-w-[220px] truncate">
                          Not: {doc.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {formatTimestampTR(doc.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Düzenle
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(doc)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          title="Evrakı Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Evrak Düzenleme Modalı */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Evrak Kaydını Düzenle
                </h3>
                <p className="text-xs text-slate-500 font-mono">{editingDoc.doc_no}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Evrak No</label>
                  <input
                    type="text"
                    required
                    value={editDocNo}
                    onChange={(e) => setEditDocNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Evrak Türü</label>
                  <select
                    value={editDocType}
                    onChange={(e) => setEditDocType(e.target.value as FieldDocumentType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {ALL_DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {DOCUMENT_TYPE_META[dt].formTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kayıtlı Cariden Seç
                  </label>
                  <select
                    value={editCustomerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value={editCustomerId}>
                      {editCustomerCode} — {editCustomerName}
                    </option>
                    {customers
                      .filter((c) => c.id !== editCustomerId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cari Adı</label>
                  <input
                    type="text"
                    required
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Araç Plakası</label>
                  <input
                    type="text"
                    value={editVehicle}
                    onChange={(e) => setEditVehicle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Operatör</label>
                  <input
                    type="text"
                    value={editOperator}
                    onChange={(e) => setEditOperator(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notlar</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Evrak açıklaması veya düzeltme notu..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              {/* Evrak Kalemleri */}
              <div>
                <div className="text-xs font-bold text-slate-700 mb-2">
                  Evrak Kalemleri ({editItems.length})
                </div>
                {editItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    Kalem bulunmuyor.
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-52 overflow-y-auto">
                    {editItems.map((item, idx) => (
                      <div
                        key={`${item.qr_code}-${idx}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-slate-900">{item.qr_code}</span>
                          <span className="text-slate-400 mx-1.5">•</span>
                          <span className="text-slate-600">
                            {item.gas_type} ({item.water_volume_liters}L)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={item.direction}
                            onChange={(e) => {
                              const val = e.target.value as 'verilen' | 'alinan';
                              setEditItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, direction: val } : it))
                              );
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                          >
                            <option value="verilen">Verilen</option>
                            <option value="alinan">Alınan</option>
                          </select>
                          <select
                            value={item.condition}
                            onChange={(e) => {
                              const val = e.target.value as 'Dolu' | 'Boş';
                              setEditItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, condition: val } : it))
                              );
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                          >
                            <option value="Dolu">Dolu</option>
                            <option value="Boş">Boş</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setEditItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded text-slate-400 hover:text-red-600"
                            title="Satırı Kaldır"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-60"
                >
                  {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
