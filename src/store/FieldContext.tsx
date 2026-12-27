import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Cylinder } from '../types/cylinder';
import {
  Customer,
  DEFAULT_OPERATOR_PROFILE,
  DepotTransfer,
  DepotTransferItem,
  DOCUMENT_TYPE_META,
  FieldDocument,
  FieldDocumentItem,
  FieldDocumentType,
  OperatorProfile
} from '../types/field';
import {
  createSeedCustomers,
  createSeedDocuments,
  createSeedTransfers
} from '../lib/fieldSeedData';
import { useCylinders } from './CylinderContext';

const FIELD_CACHE_KEY = 'tuptakip_field_cache_v2';
const LEGACY_FIELD_CACHE_KEY = 'tuptakip_field_cache_v1';
const OPERATOR_KEY = 'tuptakip_operator_profile_v1';

interface CachedFieldData {
  customers: Customer[];
  documents: FieldDocument[];
  transfers: DepotTransfer[];
}

export interface CreateCustomerInput {
  code?: string;
  name: string;
  category: Customer['category'];
  city?: string;
  phone?: string;
  balance_tl?: number;
}

export interface SaveDocumentInput {
  doc_type: FieldDocumentType;
  doc_no?: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  items: FieldDocumentItem[];
  notes?: string;
}

export interface SaveTransferInput {
  source_location: string;
  target_location: string;
  items: DepotTransferItem[];
}

export interface UpdateCustomerInput {
  code?: string;
  name?: string;
  category?: Customer['category'];
  city?: string;
  phone?: string;
  balance_tl?: number;
}

export interface UpdateDocumentInput {
  doc_type?: FieldDocumentType;
  doc_no?: string;
  customer_id?: string;
  customer_code?: string;
  customer_name?: string;
  vehicle_plate?: string;
  operator_name?: string;
  items?: FieldDocumentItem[];
  notes?: string;
}

export interface UpdateTransferInput {
  doc_no?: string;
  source_location?: string;
  target_location?: string;
  operator_name?: string;
  items?: DepotTransferItem[];
}

interface FieldContextValue {
  customers: Customer[];
  documents: FieldDocument[];
  transfers: DepotTransfer[];
  operatorProfile: OperatorProfile;
  fieldSyncing: boolean;
  updateOperatorProfile: (next: OperatorProfile) => void;
  refreshFieldFromCloud: (silent?: boolean) => Promise<{
    cylinders: number;
    customers: number;
    documents: number;
    transfers: number;
  }>;
  addCustomer: (input: CreateCustomerInput) => Promise<Customer>;
  updateCustomer: (id: string, patch: UpdateCustomerInput) => Promise<Customer | null>;
  deleteCustomer: (id: string) => Promise<void>;
  saveFieldDocument: (input: SaveDocumentInput) => Promise<FieldDocument>;
  updateFieldDocument: (docId: string, patch: UpdateDocumentInput) => Promise<FieldDocument | null>;
  deleteFieldDocument: (docId: string) => Promise<void>;
  saveDepotTransfer: (input: SaveTransferInput) => Promise<DepotTransfer>;
  updateDepotTransfer: (transferId: string, patch: UpdateTransferInput) => Promise<DepotTransfer | null>;
  deleteDepotTransfer: (transferId: string) => Promise<void>;
}

const FieldContext = createContext<FieldContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadCachedField(): CachedFieldData {
  try {
    localStorage.removeItem(LEGACY_FIELD_CACHE_KEY);
    const raw = localStorage.getItem(FIELD_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedFieldData>;
      if (Array.isArray(parsed.customers) && Array.isArray(parsed.documents) && Array.isArray(parsed.transfers)) {
        return {
          customers: parsed.customers,
          documents: parsed.documents,
          transfers: parsed.transfers
        };
      }
    }
  } catch {
    // fallback
  }
  return {
    customers: createSeedCustomers(),
    documents: createSeedDocuments(),
    transfers: createSeedTransfers()
  };
}

function loadOperatorProfile(): OperatorProfile {
  try {
    const raw = localStorage.getItem(OPERATOR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OperatorProfile>;
      if (parsed.name && parsed.vehicle_plate) {
        const isLegacySample =
          parsed.name.trim().toLocaleUpperCase('tr-TR') === 'COŞKUN ÇİL' ||
          parsed.vehicle_plate.trim().toUpperCase() === '34FIU772';
        if (isLegacySample) {
          localStorage.removeItem(OPERATOR_KEY);
          return DEFAULT_OPERATOR_PROFILE;
        }
        return {
          name: parsed.name,
          branch: parsed.branch || DEFAULT_OPERATOR_PROFILE.branch,
          vehicle_plate: parsed.vehicle_plate,
          default_depot: parsed.default_depot || DEFAULT_OPERATOR_PROFILE.default_depot
        };
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_OPERATOR_PROFILE;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    },
    cache: 'no-store'
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Sunucu hatası (${res.status})`);
  }
  return data;
}

export function FieldProvider({ children }: { children: React.ReactNode }) {
  const { cylinders, refreshFromCloud, applyServerCylinders, pushToast } = useCylinders();
  const initialCache = useMemo(() => loadCachedField(), []);

  const [customers, setCustomers] = useState<Customer[]>(initialCache.customers);
  const [documents, setDocuments] = useState<FieldDocument[]>(initialCache.documents);
  const [transfers, setTransfers] = useState<DepotTransfer[]>(initialCache.transfers);
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile>(loadOperatorProfile);
  const [fieldSyncing, setFieldSyncing] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FIELD_CACHE_KEY, JSON.stringify({ customers, documents, transfers }));
    } catch {
      // ignore quota
    }
  }, [customers, documents, transfers]);

  const updateOperatorProfile = useCallback(
    (next: OperatorProfile) => {
      const cleaned: OperatorProfile = {
        name: next.name.trim().toLocaleUpperCase('tr-TR') || DEFAULT_OPERATOR_PROFILE.name,
        branch: next.branch.trim().toLocaleUpperCase('tr-TR') || DEFAULT_OPERATOR_PROFILE.branch,
        vehicle_plate: next.vehicle_plate.trim().toUpperCase() || DEFAULT_OPERATOR_PROFILE.vehicle_plate,
        default_depot: next.default_depot.trim() || DEFAULT_OPERATOR_PROFILE.default_depot
      };
      setOperatorProfile(cleaned);
      try {
        localStorage.setItem(OPERATOR_KEY, JSON.stringify(cleaned));
      } catch {
        // ignore
      }
      pushToast({
        tone: 'success',
        title: 'Saha Profili Güncellendi',
        description: `${cleaned.name} - ${cleaned.branch} (${cleaned.vehicle_plate})`
      });
    },
    [pushToast]
  );

  const refreshFieldFromCloud = useCallback(
    async (silent = false) => {
      if (!silent) setFieldSyncing(true);
      try {
        const [, boot] = await Promise.all([
          refreshFromCloud(silent),
          apiJson<CachedFieldData>('/api/field/bootstrap', { method: 'GET' })
        ]);
        if (mountedRef.current) {
          if (Array.isArray(boot.customers)) setCustomers(boot.customers);
          if (Array.isArray(boot.documents)) setDocuments(boot.documents);
          if (Array.isArray(boot.transfers)) setTransfers(boot.transfers);
        }
        return {
          cylinders: cylinders.length,
          customers: boot.customers?.length ?? customers.length,
          documents: boot.documents?.length ?? documents.length,
          transfers: boot.transfers?.length ?? transfers.length
        };
      } finally {
        if (mountedRef.current && !silent) setFieldSyncing(false);
      }
    },
    [refreshFromCloud, cylinders.length, customers.length, documents.length, transfers.length]
  );

  // Initial load from Cloudflare D1 + focus refresh
  useEffect(() => {
    void refreshFieldFromCloud(true).catch(() => {});

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshFieldFromCloud(true).catch(() => {});
      }
    };
    window.addEventListener('focus', onVisible);
    return () => window.removeEventListener('focus', onVisible);
  }, [refreshFieldFromCloud]);

  const addCustomer = useCallback(
    async (input: CreateCustomerInput): Promise<Customer> => {
      const cleanName = input.name.trim().toLocaleUpperCase('tr-TR');
      const fallbackCode = input.code?.trim().toUpperCase() || `M${Math.floor(1000000 + Math.random() * 899999)}`;
      const optimistic: Customer = {
        id: makeId('cust'),
        code: fallbackCode,
        name: cleanName,
        category: input.category,
        city: input.city?.trim() || 'İstanbul',
        phone: input.phone?.trim() || '',
        balance_tl: Number(input.balance_tl ?? 0)
      };

      setCustomers((prev) => [optimistic, ...prev]);

      try {
        const res = await apiJson<{ customer: Customer }>('/api/customers', {
          method: 'POST',
          body: JSON.stringify({ ...input, code: fallbackCode, name: cleanName })
        });
        if (res.customer && mountedRef.current) {
          setCustomers((prev) => prev.map((c) => (c.id === optimistic.id ? res.customer : c)));
          pushToast({
            tone: 'success',
            title: 'Cari Hesap Eklendi',
            description: `${res.customer.code}-${res.customer.name}`
          });
          return res.customer;
        }
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Cari Cihaza Kaydedildi',
          description: 'Bulut bağlantısı sağlanınca senkronize edilecektir.'
        });
      }
      return optimistic;
    },
    [pushToast]
  );

  const updateCustomer = useCallback(
    async (id: string, patch: UpdateCustomerInput): Promise<Customer | null> => {
      const existing = customers.find((c) => c.id === id);
      if (!existing) return null;
      const optimistic: Customer = {
        ...existing,
        code: patch.code?.trim().toUpperCase() || existing.code,
        name: patch.name?.trim().toLocaleUpperCase('tr-TR') || existing.name,
        category: patch.category ?? existing.category,
        city: patch.city !== undefined ? patch.city.trim() : existing.city,
        phone: patch.phone !== undefined ? patch.phone.trim() : existing.phone,
        balance_tl: patch.balance_tl !== undefined ? Number(patch.balance_tl) : existing.balance_tl
      };
      setCustomers((prev) => prev.map((c) => (c.id === id ? optimistic : c)));
      try {
        const res = await apiJson<{ customer: Customer }>(`/api/customers/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(patch)
        });
        if (res.customer && mountedRef.current) {
          setCustomers((prev) => prev.map((c) => (c.id === id ? res.customer : c)));
          pushToast({
            tone: 'success',
            title: 'Cari Hesap Güncellendi',
            description: `${res.customer.code}-${res.customer.name}`
          });
          return res.customer;
        }
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Cari Yerelde Güncellendi',
          description: 'Bulut bağlantısı sağlanamadı.'
        });
      }
      return optimistic;
    },
    [customers, pushToast]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      try {
        await apiJson<{ deleted: string }>(`/api/customers/${encodeURIComponent(id)}`, {
          method: 'DELETE'
        });
        pushToast({
          tone: 'info',
          title: 'Cari Hesap Silindi',
          description: 'Kayıt bulut veritabanından kaldırıldı.'
        });
      } catch {
        // ignore
      }
    },
    [pushToast]
  );

  const saveFieldDocument = useCallback(
    async (input: SaveDocumentInput): Promise<FieldDocument> => {
      const operatorLabel = `${operatorProfile.name} - ${operatorProfile.branch}`;
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = String(now.getFullYear());
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const generatedNo =
        input.doc_no?.trim() ||
        (input.doc_type === 'teslim'
          ? `${dd}/${mm}/${yyyy}/${hh}${min}`
          : input.doc_type === 'satis'
          ? `OEI${yyyy}${String(Math.floor(18400 + Math.random() * 70000)).padStart(9, '0')}`
          : `${DOCUMENT_TYPE_META[input.doc_type].docPrefix}${yyyy}${mm}${dd}-${hh}${min}`);

      const optimistic: FieldDocument = {
        id: makeId('doc'),
        doc_type: input.doc_type,
        doc_no: generatedNo,
        customer_id: input.customer_id,
        customer_code: input.customer_code,
        customer_name: input.customer_name,
        vehicle_plate: operatorProfile.vehicle_plate,
        operator_name: operatorLabel,
        items: input.items,
        verilen_count: input.items.filter((i) => i.direction === 'verilen').length,
        alinan_count: input.items.filter((i) => i.direction === 'alinan').length,
        notes: input.notes?.trim() || undefined,
        created_at: now.toISOString()
      };

      setDocuments((prev) => [optimistic, ...prev]);

      try {
        const res = await apiJson<{ document: FieldDocument; cylinders: Cylinder[] }>('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            ...input,
            doc_no: generatedNo,
            vehicle_plate: operatorProfile.vehicle_plate,
            operator_name: operatorLabel
          })
        });
        if (mountedRef.current) {
          if (res.document) {
            setDocuments((prev) => prev.map((d) => (d.id === optimistic.id ? res.document : d)));
          }
          if (Array.isArray(res.cylinders)) {
            applyServerCylinders(res.cylinders);
          }
        }
        pushToast({
          tone: 'success',
          title: `${DOCUMENT_TYPE_META[input.doc_type].formTitle} Kaydedildi`,
          description: `Evrak No: ${res.document?.doc_no ?? generatedNo} • Bulut D1 güncellendi`
        });
        return res.document ?? optimistic;
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Evrak Cihaza Kaydedildi',
          description: `Evrak No: ${generatedNo} (Çevrimdışı önbellek)`
        });
        return optimistic;
      }
    },
    [operatorProfile, applyServerCylinders, pushToast]
  );

  const updateFieldDocument = useCallback(
    async (docId: string, patch: UpdateDocumentInput): Promise<FieldDocument | null> => {
      const existing = documents.find((d) => d.id === docId);
      if (!existing) return null;
      const nextItems = patch.items ?? existing.items;
      const optimistic: FieldDocument = {
        ...existing,
        doc_type: patch.doc_type ?? existing.doc_type,
        doc_no: patch.doc_no?.trim() || existing.doc_no,
        customer_id: patch.customer_id ?? existing.customer_id,
        customer_code: patch.customer_code?.trim() || existing.customer_code,
        customer_name: patch.customer_name?.trim() || existing.customer_name,
        vehicle_plate: patch.vehicle_plate?.trim() || existing.vehicle_plate,
        operator_name: patch.operator_name?.trim() || existing.operator_name,
        items: nextItems,
        verilen_count: nextItems.filter((i) => i.direction === 'verilen').length,
        alinan_count: nextItems.filter((i) => i.direction === 'alinan').length,
        notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes
      };
      setDocuments((prev) => prev.map((d) => (d.id === docId ? optimistic : d)));
      try {
        const res = await apiJson<{ document: FieldDocument }>(`/api/documents/${encodeURIComponent(docId)}`, {
          method: 'PATCH',
          body: JSON.stringify(patch)
        });
        if (res.document && mountedRef.current) {
          setDocuments((prev) => prev.map((d) => (d.id === docId ? res.document : d)));
          pushToast({
            tone: 'success',
            title: 'Evrak Kaydı Güncellendi',
            description: `Evrak No: ${res.document.doc_no}`
          });
          return res.document;
        }
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Evrak Yerelde Güncellendi',
          description: 'Bulut bağlantısı sağlanamadı.'
        });
      }
      return optimistic;
    },
    [documents, pushToast]
  );

  const deleteFieldDocument = useCallback(
    async (docId: string) => {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      try {
        await apiJson<{ deleted: string }>(`/api/documents/${encodeURIComponent(docId)}`, {
          method: 'DELETE'
        });
        pushToast({
          tone: 'info',
          title: 'Evrak Silindi',
          description: 'Kayıt bulut veritabanından kaldırıldı.'
        });
      } catch {
        // ignore
      }
    },
    [pushToast]
  );

  const saveDepotTransfer = useCallback(
    async (input: SaveTransferInput): Promise<DepotTransfer> => {
      const operatorLabel = `${operatorProfile.name} - ${operatorProfile.branch}`;
      const now = new Date();
      const docNo = `TRF-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;

      const optimistic: DepotTransfer = {
        id: makeId('trf'),
        doc_no: docNo,
        source_location: input.source_location,
        target_location: input.target_location,
        operator_name: operatorLabel,
        items: input.items,
        total_count: input.items.length,
        created_at: now.toISOString()
      };

      setTransfers((prev) => [optimistic, ...prev]);

      try {
        const res = await apiJson<{ transfer: DepotTransfer; cylinders: Cylinder[] }>('/api/transfers', {
          method: 'POST',
          body: JSON.stringify({
            ...input,
            operator_name: operatorLabel
          })
        });
        if (mountedRef.current) {
          if (res.transfer) {
            setTransfers((prev) => prev.map((t) => (t.id === optimistic.id ? res.transfer : t)));
          }
          if (Array.isArray(res.cylinders)) {
            applyServerCylinders(res.cylinders);
          }
        }
        pushToast({
          tone: 'success',
          title: 'Depo Transferi Tamamlandı',
          description: `${input.items.length} tüp: ${input.source_location} → ${input.target_location}`
        });
        return res.transfer ?? optimistic;
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Transfer Cihazda Kaydedildi',
          description: `${input.source_location} → ${input.target_location}`
        });
        return optimistic;
      }
    },
    [operatorProfile, applyServerCylinders, pushToast]
  );

  const updateDepotTransfer = useCallback(
    async (transferId: string, patch: UpdateTransferInput): Promise<DepotTransfer | null> => {
      const existing = transfers.find((t) => t.id === transferId);
      if (!existing) return null;
      const nextItems = patch.items ?? existing.items;
      const optimistic: DepotTransfer = {
        ...existing,
        doc_no: patch.doc_no?.trim() || existing.doc_no,
        source_location: patch.source_location?.trim() || existing.source_location,
        target_location: patch.target_location?.trim() || existing.target_location,
        operator_name: patch.operator_name?.trim() || existing.operator_name,
        items: nextItems,
        total_count: nextItems.length
      };
      setTransfers((prev) => prev.map((t) => (t.id === transferId ? optimistic : t)));
      try {
        const res = await apiJson<{ transfer: DepotTransfer }>(
          `/api/transfers/${encodeURIComponent(transferId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(patch)
          }
        );
        if (res.transfer && mountedRef.current) {
          setTransfers((prev) => prev.map((t) => (t.id === transferId ? res.transfer : t)));
          pushToast({
            tone: 'success',
            title: 'Transfer Kaydı Güncellendi',
            description: `${res.transfer.doc_no}`
          });
          return res.transfer;
        }
      } catch {
        pushToast({
          tone: 'warning',
          title: 'Transfer Yerelde Güncellendi',
          description: 'Bulut bağlantısı sağlanamadı.'
        });
      }
      return optimistic;
    },
    [transfers, pushToast]
  );

  const deleteDepotTransfer = useCallback(
    async (transferId: string) => {
      setTransfers((prev) => prev.filter((t) => t.id !== transferId));
      try {
        await apiJson<{ deleted: string }>(`/api/transfers/${encodeURIComponent(transferId)}`, {
          method: 'DELETE'
        });
        pushToast({
          tone: 'info',
          title: 'Transfer Kaydı Silindi',
          description: 'Kayıt bulut veritabanından kaldırıldı.'
        });
      } catch {
        // ignore
      }
    },
    [pushToast]
  );

  const value = useMemo<FieldContextValue>(
    () => ({
      customers,
      documents,
      transfers,
      operatorProfile,
      fieldSyncing,
      updateOperatorProfile,
      refreshFieldFromCloud,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      saveFieldDocument,
      updateFieldDocument,
      deleteFieldDocument,
      saveDepotTransfer,
      updateDepotTransfer,
      deleteDepotTransfer
    }),
    [
      customers,
      documents,
      transfers,
      operatorProfile,
      fieldSyncing,
      updateOperatorProfile,
      refreshFieldFromCloud,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      saveFieldDocument,
      updateFieldDocument,
      deleteFieldDocument,
      saveDepotTransfer,
      updateDepotTransfer,
      deleteDepotTransfer
    ]
  );

  return <FieldContext.Provider value={value}>{children}</FieldContext.Provider>;
}

export function useField(): FieldContextValue {
  const ctx = useContext(FieldContext);
  if (!ctx) throw new Error('useField must be used inside FieldProvider');
  return ctx;
}
