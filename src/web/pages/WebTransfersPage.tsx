import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Pencil, Search, Trash2, X } from 'lucide-react';
import { useField } from '../../store/FieldContext';
import { DEPOT_AND_VEHICLE_LOCATIONS, DepotTransfer, DepotTransferItem } from '../../types/field';
import { formatTimestampTR } from '../../lib/physics';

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

export const WebTransfersPage: React.FC = () => {
  const { transfers, updateDepotTransfer, deleteDepotTransfer } = useField();

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<DepotTransfer | null>(null);
  const [saving, setSaving] = useState(false);

  const [editDocNo, setEditDocNo] = useState('');
  const [editSource, setEditSource] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editOperator, setEditOperator] = useState('');
  const [editItems, setEditItems] = useState<DepotTransferItem[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return transfers;
    return transfers.filter(
      (t) =>
        t.doc_no.toLocaleLowerCase('tr-TR').includes(q) ||
        t.source_location.toLocaleLowerCase('tr-TR').includes(q) ||
        t.target_location.toLocaleLowerCase('tr-TR').includes(q) ||
        t.operator_name.toLocaleLowerCase('tr-TR').includes(q) ||
        t.items.some((i) => i.qr_code.toLocaleLowerCase('tr-TR').includes(q))
    );
  }, [transfers, query]);

  const openEdit = (t: DepotTransfer) => {
    setEditing(t);
    setEditDocNo(t.doc_no);
    setEditSource(t.source_location);
    setEditTarget(t.target_location);
    setEditOperator(t.operator_name);
    setEditItems(t.items.map((i) => ({ ...i })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateDepotTransfer(editing.id, {
        doc_no: editDocNo,
        source_location: editSource,
        target_location: editTarget,
        operator_name: editOperator,
        items: editItems
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const header = ['Transfer No', 'Kaynak', 'Hedef', 'Operatör', 'Tüp Sayısı', 'Tüp Kodları', 'Tarih'];
    const rows = filtered.map((t) => [
      t.doc_no,
      t.source_location,
      t.target_location,
      t.operator_name,
      String(t.total_count),
      t.items.map((i) => i.qr_code).join(', '),
      t.created_at
    ]);
    downloadCsv(`tuptakip-transferler-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs font-bold text-slate-600">
          Toplam {filtered.length} depo / araç transfer kaydı
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Transfer no, depo, araç, QR ara..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <Download className="w-4 h-4" />
            CSV
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Henüz depo transfer kaydı bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold">Transfer No</th>
                  <th className="px-4 py-3 font-bold">Güzergâh</th>
                  <th className="px-4 py-3 font-bold">Operatör</th>
                  <th className="px-4 py-3 font-bold">Tüpler</th>
                  <th className="px-4 py-3 font-bold">Tarih</th>
                  <th className="px-4 py-3 font-bold text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {t.doc_no}
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <span className="px-2 py-0.5 rounded bg-slate-100">{t.source_location}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-orange-500" />
                        <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800">
                          {t.target_location}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.operator_name}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">{t.total_count} tüp</div>
                      <div className="text-[11px] font-mono text-slate-400 max-w-[240px] truncate">
                        {t.items.map((i) => i.qr_code).join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {formatTimestampTR(t.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Düzenle
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`${t.doc_no} transfer kaydı silinsin mi?`)) {
                              void deleteDepotTransfer(t.id);
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          title="Transferi Sil"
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

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Transfer Kaydını Düzenle — {editing.doc_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Transfer No</label>
                  <input
                    type="text"
                    required
                    value={editDocNo}
                    onChange={(e) => setEditDocNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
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
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kaynak Konum</label>
                  <input
                    list="web-transfer-locs"
                    value={editSource}
                    onChange={(e) => setEditSource(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hedef Konum</label>
                  <input
                    list="web-transfer-locs"
                    value={editTarget}
                    onChange={(e) => setEditTarget(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <datalist id="web-transfer-locs">
                  {DEPOT_AND_VEHICLE_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 mb-2">
                  Transfer Edilen Tüpler ({editItems.length})
                </div>
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-52 overflow-y-auto">
                  {editItems.map((item, idx) => (
                    <div
                      key={`${item.qr_code}-${idx}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900">{item.qr_code}</span>
                        <span className="text-slate-400 mx-1.5">•</span>
                        <span className="text-slate-600">
                          {item.gas_type} ({item.condition})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 rounded text-slate-400 hover:text-red-600"
                        title="Satırı Kaldır"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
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
