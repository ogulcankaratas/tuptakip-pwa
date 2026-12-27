import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useField } from '../../store/FieldContext';
import { useCylinders } from '../../store/CylinderContext';
import { Customer } from '../../types/field';
import { formatTR } from '../../lib/physics';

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

export const WebCustomersPage: React.FC = () => {
  const { customers, documents, addCustomer, updateCustomer, deleteCustomer } = useField();
  const { cylinders } = useCylinders();

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | Customer['category']>('ALL');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<Customer['category']>('Endüstriyel');
  const [formCity, setFormCity] = useState('İstanbul');
  const [formPhone, setFormPhone] = useState('');
  const [formBalance, setFormBalance] = useState('0');

  const customerMetrics = useMemo(() => {
    const map = new Map<string, { heldCylinders: number; docCount: number }>();
    for (const c of customers) {
      const heldCylinders = cylinders.filter(
        (cyl) =>
          cyl.location.toUpperCase().includes(c.code.toUpperCase()) ||
          cyl.location.toLocaleUpperCase('tr-TR').includes(c.name.slice(0, 14).toLocaleUpperCase('tr-TR'))
      ).length;
      const docCount = documents.filter(
        (d) => d.customer_id === c.id || d.customer_code === c.code
      ).length;
      map.set(c.id, { heldCylinders, docCount });
    }
    return map;
  }, [customers, cylinders, documents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return customers.filter((c) => {
      if (catFilter !== 'ALL' && c.category !== catFilter) return false;
      if (!q) return true;
      return (
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.code.toLocaleLowerCase('tr-TR').includes(q) ||
        c.city.toLocaleLowerCase('tr-TR').includes(q) ||
        c.phone.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [customers, query, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setFormCode('');
    setFormName('');
    setFormCategory('Endüstriyel');
    setFormCity('İstanbul');
    setFormPhone('');
    setFormBalance('0');
    setCreating(true);
  };

  const openEdit = (c: Customer) => {
    setCreating(false);
    setEditing(c);
    setFormCode(c.code);
    setFormName(c.name);
    setFormCategory(c.category);
    setFormCity(c.city);
    setFormPhone(c.phone);
    setFormBalance(String(c.balance_tl));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateCustomer(editing.id, {
          code: formCode,
          name: formName,
          category: formCategory,
          city: formCity,
          phone: formPhone,
          balance_tl: Number(formBalance) || 0
        });
        setEditing(null);
      } else {
        await addCustomer({
          code: formCode.trim() || undefined,
          name: formName,
          category: formCategory,
          city: formCity,
          phone: formPhone,
          balance_tl: Number(formBalance) || 0
        });
        setCreating(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const header = ['Cari Kod', 'Cari Adı', 'Kategori', 'Şehir', 'Telefon', 'Zimmet Tüp', 'Evrak', 'Bakiye (TL)'];
    const rows = filtered.map((c) => {
      const m = customerMetrics.get(c.id);
      return [
        c.code,
        c.name,
        c.category,
        c.city,
        c.phone,
        String(m?.heldCylinders ?? 0),
        String(m?.docCount ?? 0),
        String(c.balance_tl)
      ];
    });
    downloadCsv(`tuptakip-cariler-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Medikal', 'Endüstriyel', 'Bireysel'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                catFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat === 'ALL' ? `Tümü (${customers.length})` : cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari adı, kod, şehir, telefon..."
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
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Yeni Cari
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Kayıtlı cari hesap bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold">Kod</th>
                  <th className="px-4 py-3 font-bold">Cari Adı</th>
                  <th className="px-4 py-3 font-bold">Kategori</th>
                  <th className="px-4 py-3 font-bold">Şehir / İletişim</th>
                  <th className="px-4 py-3 font-bold">Zimmet / Evrak</th>
                  <th className="px-4 py-3 font-bold text-right">Bakiye</th>
                  <th className="px-4 py-3 font-bold text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const m = customerMetrics.get(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono font-bold text-slate-700">{c.code}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                          {c.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-700">{c.city || '—'}</div>
                        <div className="text-[11px] text-slate-400">{c.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-800">{m?.heldCylinders ?? 0} tüp</span>
                        <span className="text-slate-300 mx-1.5">•</span>
                        <span className="text-slate-500">{m?.docCount ?? 0} evrak</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatTR(c.balance_tl, 2)} ₺
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`${c.name} cari kaydı silinsin mi?`)) {
                                void deleteCustomer(c.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Cariyi Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(creating || editing) && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {editing ? `Cari Düzenle — ${editing.code}` : 'Yeni Cari Hesap Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cari Kodu {creating && '(opsiyonel)'}
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="Örn: M1001234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as Customer['category'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="Medikal">Medikal</option>
                    <option value="Endüstriyel">Endüstriyel</option>
                    <option value="Bireysel">Bireysel</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cari Adı</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Hastane, şirket veya kişi adı"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Şehir</label>
                  <input
                    type="text"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Telefon</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Bakiye (TL)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formBalance}
                    onChange={(e) => setFormBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setEditing(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-60"
                >
                  {saving ? 'Kaydediliyor...' : editing ? 'Güncelle' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
