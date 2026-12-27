import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cylinder,
  CylinderLog,
  CylinderStatus,
  GAS_SPECS,
  GasType,
  OpticalFormatLabel
} from '../types/cylinder';
import { createSeedCylinders } from '../lib/seedData';
import { AnomalyCheckResult, evaluateReadingAnomaly, formatTR } from '../lib/physics';

const STORAGE_KEY = 'tuptakip_cylinders_v2';

export type SyncState = 'syncing' | 'synced' | 'offline';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'warning' | 'danger' | 'info';
  title: string;
  description?: string;
}

export interface CreateCylinderInput {
  qr_code?: string;
  raw_qr_value?: string;
  last_scan_format?: OpticalFormatLabel;
  gas_type: GasType;
  water_volume_liters: number;
  max_pressure_bar: number;
  tare_weight_kg: number;
  z_factor: number;
  status: CylinderStatus;
  location: string;
  initial_pressure_bar?: number;
  initial_gross_weight_kg?: number;
  notes?: string;
}

export interface UpdateReadingInput {
  qr_code: string;
  measuredPressureBar?: number; // compressed
  measuredGrossWeightKg?: number; // liquefied
  flowRateLpm: number;
  flowRateKgPerHour?: number;
  startOrKeepActive: boolean;
}

export interface UpdateCylinderInput {
  gas_type?: GasType;
  water_volume_liters?: number;
  max_pressure_bar?: number;
  tare_weight_kg?: number;
  z_factor?: number;
  status?: CylinderStatus;
  location?: string;
  recorded_pressure_bar?: number | null;
  recorded_gross_weight_kg?: number | null;
  notes?: string;
}

interface CylinderContextValue {
  cylinders: Cylinder[];
  syncState: SyncState;
  lastSyncedAt: string | null;
  refreshFromCloud: (silent?: boolean) => Promise<void>;
  applyServerCylinders: (next: Cylinder[]) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  getByQr: (qrCode: string) => Cylinder | undefined;
  recordOpticalScan: (qrCode: string, rawQrValue: string, formatLabel: OpticalFormatLabel) => void;
  updateReadingAndSession: (input: UpdateReadingInput) => AnomalyCheckResult | null;
  updateCylinder: (qrCode: string, patch: UpdateCylinderInput) => Promise<Cylinder | null>;
  changeLocation: (qrCode: string, newLocation: string) => void;
  markAsEmpty: (qrCode: string) => void;
  markAsFullInStock: (qrCode: string, location?: string) => void;
  bulkRestockEmpty: () => number;
  resolveAnomaly: (qrCode: string) => void;
  addCylinder: (input: CreateCylinderInput) => Cylinder;
  deleteCylinder: (qrCode: string) => void;
  resetSeedData: () => void;
}

const CylinderContext = createContext<CylinderContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadCachedCylinders(): Cylinder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Cylinder[];
      }
    }
  } catch {
    // Fallback to seed cache while cloud loads
  }
  return createSeedCylinders();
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

export function CylinderProvider({ children }: { children: React.ReactNode }) {
  const [cylinders, setCylinders] = useState<Cylinder[]>(loadCachedCylinders);
  const [syncState, setSyncState] = useState<SyncState>('syncing');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Local cache backup for instant 0ms first render & offline safety
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cylinders));
    } catch {
      // Ignore storage quota issues
    }
  }, [cylinders]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshFromCloud = useCallback(async (silent = false) => {
    if (!silent) setSyncState('syncing');
    try {
      const data = await apiJson<{ cylinders: Cylinder[] }>('/api/cylinders', { method: 'GET' });
      if (!mountedRef.current) return;
      if (Array.isArray(data.cylinders)) {
        setCylinders(data.cylinders);
      }
      setSyncState('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch {
      if (!mountedRef.current) return;
      setSyncState('offline');
    }
  }, []);

  // Initial D1 load + automatic multi-device sync every 20s (when tab is visible) & on tab focus
  useEffect(() => {
    void refreshFromCloud(false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshFromCloud(true);
      }
    }, 20000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshFromCloud(true);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [refreshFromCloud]);

  const applyServerCylinders = useCallback((next: Cylinder[]) => {
    if (!Array.isArray(next)) return;
    setCylinders(next);
    setSyncState('synced');
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const replaceCylinder = useCallback((updated: Cylinder) => {
    setCylinders((prev) => {
      const exists = prev.some((c) => c.id === updated.id || c.qr_code === updated.qr_code);
      if (!exists) return [updated, ...prev];
      return prev.map((c) => (c.id === updated.id || c.qr_code === updated.qr_code ? updated : c));
    });
    setSyncState('synced');
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const getByQr = useCallback(
    (qrCode: string) => {
      const normalized = qrCode.trim().toUpperCase();
      return cylinders.find(
        (c) =>
          c.qr_code.toUpperCase() === normalized ||
          (c.raw_qr_value && c.raw_qr_value.trim().toUpperCase() === normalized)
      );
    },
    [cylinders]
  );

  const recordOpticalScan = useCallback(
    (qrCode: string, rawQrValue: string, formatLabel: OpticalFormatLabel) => {
      const normalized = qrCode.trim().toUpperCase();
      setCylinders((prev) =>
        prev.map((c) =>
          c.qr_code.toUpperCase() === normalized
            ? { ...c, raw_qr_value: rawQrValue, last_scan_format: formatLabel }
            : c
        )
      );

      void apiJson<{ cylinder: Cylinder }>(
        `/api/cylinders/${encodeURIComponent(normalized)}/scan`,
        {
          method: 'PATCH',
          body: JSON.stringify({ raw_qr_value: rawQrValue, last_scan_format: formatLabel })
        }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => setSyncState('offline'));
    },
    [replaceCylinder]
  );

  const updateReadingAndSession = useCallback(
    (input: UpdateReadingInput): AnomalyCheckResult | null => {
      const normalized = input.qr_code.trim().toUpperCase();
      const target = cylinders.find((c) => c.qr_code.toUpperCase() === normalized);
      if (!target) return null;

      const timestamp = new Date().toISOString();
      const now = Date.parse(timestamp);
      const spec = GAS_SPECS[target.gas_type];

      const actualVal =
        target.category === 'compressed'
          ? Math.max(0, input.measuredPressureBar ?? target.recorded_pressure_bar ?? 0)
          : Math.max(
              target.tare_weight_kg,
              input.measuredGrossWeightKg ?? target.recorded_gross_weight_kg ?? target.tare_weight_kg
            );

      const anomalyCheck = evaluateReadingAnomaly(target, actualVal, now);

      const nextStatus: CylinderStatus =
        target.category === 'compressed' && actualVal <= 0
          ? 'Boş'
          : target.category === 'liquefied' && actualVal <= target.tare_weight_kg + 0.01
          ? 'Boş'
          : input.startOrKeepActive
          ? 'Kullanımda'
          : target.status;

      const litersPerKg = spec.litersPerKg ?? 546;
      const computedKgPerHour =
        target.category === 'liquefied'
          ? input.flowRateKgPerHour !== undefined
            ? Math.max(0, input.flowRateKgPerHour)
            : (Math.max(0, input.flowRateLpm) * 60) / litersPerKg
          : undefined;

      const computedLpm =
        target.category === 'liquefied' && computedKgPerHour !== undefined
          ? (computedKgPerHour * litersPerKg) / 60
          : Math.max(0, input.flowRateLpm);

      const newLogs: CylinderLog[] = [];
      if (anomalyCheck.isAnomaly && anomalyCheck.message) {
        newLogs.push({
          id: makeId('log'),
          timestamp,
          type: 'anomaly_alert',
          title: 'Anormal Tüketim / Sızıntı Şüphesi',
          details: anomalyCheck.message,
          recordedPressureBar: target.category === 'compressed' ? actualVal : undefined,
          recordedGrossWeightKg: target.category === 'liquefied' ? actualVal : undefined,
          expectedValue: Number(anomalyCheck.expectedValue.toFixed(2)),
          deviationPercent: Number(anomalyCheck.deviationPercent.toFixed(1)),
          isAnomaly: true,
          location: target.location
        });
      }

      const measurementDetails =
        target.category === 'compressed'
          ? `Manometre ${formatTR(actualVal, 1)} bar, akış ${formatTR(computedLpm, 1)} L/dk olarak kaydedildi.`
          : `Kantar brüt ${formatTR(actualVal, 2)} kg (Net ${formatTR(Math.max(0, actualVal - target.tare_weight_kg), 2)} kg), tüketim ${formatTR(computedKgPerHour ?? 0, 2)} kg/saat (≈${formatTR(computedLpm, 1)} L/dk).`;

      newLogs.push({
        id: makeId('log'),
        timestamp,
        type: target.status !== 'Kullanımda' && nextStatus === 'Kullanımda' ? 'session_start' : 'measurement',
        title:
          nextStatus === 'Boş'
            ? 'Tüp Tükendi — Boş İşaretlendi'
            : target.status !== 'Kullanımda' && nextStatus === 'Kullanımda'
            ? 'Tüketim Oturumu Başlatıldı'
            : 'Ölçüm ve Sanal Sayaç Güncellendi',
        details: measurementDetails,
        recordedPressureBar: target.category === 'compressed' ? actualVal : undefined,
        recordedGrossWeightKg: target.category === 'liquefied' ? actualVal : undefined,
        location: target.location
      });

      // Optimistic local state update
      setCylinders((prev) =>
        prev.map((c) => {
          if (c.qr_code.toUpperCase() !== normalized) return c;
          return {
            ...c,
            status: nextStatus,
            recorded_pressure_bar: c.category === 'compressed' ? actualVal : null,
            recorded_gross_weight_kg: c.category === 'liquefied' ? actualVal : null,
            flow_rate_lpm: nextStatus === 'Boş' ? 0 : computedLpm,
            flow_rate_kg_per_hour:
              c.category === 'liquefied' ? (nextStatus === 'Boş' ? 0 : computedKgPerHour) : undefined,
            session_started_at: nextStatus === 'Kullanımda' ? timestamp : null,
            has_anomaly: anomalyCheck.isAnomaly ? true : c.has_anomaly,
            anomaly_detail: anomalyCheck.isAnomaly ? anomalyCheck.message : c.anomaly_detail,
            logs: [...newLogs, ...c.logs].slice(0, 40)
          };
        })
      );

      // Persist to Cloudflare D1
      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder; anomaly: AnomalyCheckResult }>(
        `/api/cylinders/${encodeURIComponent(target.qr_code)}/reading`,
        {
          method: 'PUT',
          body: JSON.stringify({
            measuredPressureBar: input.measuredPressureBar,
            measuredGrossWeightKg: input.measuredGrossWeightKg,
            flowRateLpm: computedLpm,
            flowRateKgPerHour: computedKgPerHour,
            startOrKeepActive: input.startOrKeepActive
          })
        }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => {
          setSyncState('offline');
          pushToast({
            tone: 'warning',
            title: 'Bulut Bağlantısı Yok',
            description: 'Değişiklik geçici olarak cihazda tutuldu.'
          });
        });

      if (anomalyCheck.isAnomaly) {
        pushToast({
          tone: 'danger',
          title: 'Sızıntı / Anormal Tüketim Alarmı!',
          description: `Beklenenden %${formatTR(anomalyCheck.deviationPercent, 1)} daha düşük değer ölçüldü.`
        });
      } else {
        pushToast({
          tone: 'success',
          title: nextStatus === 'Kullanımda' ? 'Buluta Kaydedildi (Canlı Sayaç)' : 'Ölçüm Buluta Kaydedildi',
          description: `${target.qr_code} tüm cihazlarda güncellendi.`
        });
      }

      return anomalyCheck;
    },
    [cylinders, pushToast, replaceCylinder]
  );

  const updateCylinder = useCallback(
    async (qrCode: string, patch: UpdateCylinderInput): Promise<Cylinder | null> => {
      const normalized = qrCode.trim().toUpperCase();
      const target = cylinders.find((c) => c.qr_code.toUpperCase() === normalized);
      if (!target) return null;

      const nextGas = patch.gas_type && GAS_SPECS[patch.gas_type] ? patch.gas_type : target.gas_type;
      const spec = GAS_SPECS[nextGas];
      const nextStatus = patch.status ?? target.status;
      const timestamp = new Date().toISOString();

      const optimistic: Cylinder = {
        ...target,
        gas_type: nextGas,
        category: spec.category,
        water_volume_liters: patch.water_volume_liters ?? target.water_volume_liters,
        max_pressure_bar: patch.max_pressure_bar ?? target.max_pressure_bar,
        tare_weight_kg: patch.tare_weight_kg ?? target.tare_weight_kg,
        z_factor: patch.z_factor ?? target.z_factor,
        status: nextStatus,
        location: patch.location?.trim() || target.location,
        recorded_pressure_bar:
          spec.category === 'compressed'
            ? patch.recorded_pressure_bar !== undefined
              ? patch.recorded_pressure_bar
              : target.recorded_pressure_bar
            : null,
        recorded_gross_weight_kg:
          spec.category === 'liquefied'
            ? patch.recorded_gross_weight_kg !== undefined
              ? patch.recorded_gross_weight_kg
              : target.recorded_gross_weight_kg
            : null,
        session_started_at: nextStatus === 'Kullanımda' ? target.session_started_at ?? timestamp : null,
        notes: patch.notes !== undefined ? patch.notes.trim() || undefined : target.notes
      };

      replaceCylinder(optimistic);
      setSyncState('syncing');

      try {
        const res = await apiJson<{ cylinder: Cylinder }>(
          `/api/cylinders/${encodeURIComponent(target.qr_code)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(patch)
          }
        );
        if (res.cylinder) {
          replaceCylinder(res.cylinder);
          pushToast({
            tone: 'success',
            title: 'Tüp Kaydı Güncellendi',
            description: `${res.cylinder.qr_code} bulutta kaydedildi.`
          });
          return res.cylinder;
        }
      } catch (err) {
        setSyncState('offline');
        pushToast({
          tone: 'warning',
          title: 'Yerel Güncellendi',
          description: err instanceof Error ? err.message : 'Bulut bağlantısı sağlanamadı.'
        });
      }
      return optimistic;
    },
    [cylinders, pushToast, replaceCylinder]
  );

  const changeLocation = useCallback(
    (qrCode: string, newLocation: string) => {
      const normalized = qrCode.trim().toUpperCase();
      const trimmedLoc = newLocation.trim();
      if (!trimmedLoc) return;
      const timestamp = new Date().toISOString();

      setCylinders((prev) =>
        prev.map((c) => {
          if (c.qr_code.toUpperCase() !== normalized || c.location === trimmedLoc) return c;
          const log: CylinderLog = {
            id: makeId('log'),
            timestamp,
            type: 'location_change',
            title: `Lokasyon Değiştirildi: ${trimmedLoc}`,
            details: `${c.location} → ${trimmedLoc} transfer edildi.`,
            location: trimmedLoc
          };
          return { ...c, location: trimmedLoc, logs: [log, ...c.logs].slice(0, 40) };
        })
      );

      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder }>(
        `/api/cylinders/${encodeURIComponent(normalized)}/location`,
        {
          method: 'PATCH',
          body: JSON.stringify({ location: trimmedLoc })
        }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => setSyncState('offline'));

      pushToast({
        tone: 'info',
        title: 'Konum Güncellendi',
        description: `${normalized} → ${trimmedLoc}`
      });
    },
    [pushToast, replaceCylinder]
  );

  const markAsEmpty = useCallback(
    (qrCode: string) => {
      const normalized = qrCode.trim().toUpperCase();
      const timestamp = new Date().toISOString();

      setCylinders((prev) =>
        prev.map((c) => {
          if (c.qr_code.toUpperCase() !== normalized) return c;
          const log: CylinderLog = {
            id: makeId('log'),
            timestamp,
            type: 'status_change',
            title: 'Boş Olarak İşaretlendi',
            details: 'Tüp ikmal / dolum sipariş listesine eklendi.',
            recordedPressureBar: c.category === 'compressed' ? 0 : undefined,
            recordedGrossWeightKg: c.category === 'liquefied' ? c.tare_weight_kg : undefined,
            location: c.location
          };
          return {
            ...c,
            status: 'Boş',
            recorded_pressure_bar: c.category === 'compressed' ? 0 : null,
            recorded_gross_weight_kg: c.category === 'liquefied' ? c.tare_weight_kg : null,
            flow_rate_lpm: 0,
            flow_rate_kg_per_hour: c.category === 'liquefied' ? 0 : undefined,
            session_started_at: null,
            has_anomaly: false,
            anomaly_detail: null,
            logs: [log, ...c.logs].slice(0, 40)
          };
        })
      );

      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder }>(
        `/api/cylinders/${encodeURIComponent(normalized)}/empty`,
        { method: 'POST' }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => setSyncState('offline'));

      pushToast({
        tone: 'warning',
        title: 'Boş Olarak İşaretlendi',
        description: `${normalized} ortak sipariş listesine eklendi.`
      });
    },
    [pushToast, replaceCylinder]
  );

  const markAsFullInStock = useCallback(
    (qrCode: string, location = 'Ana Depo') => {
      const normalized = qrCode.trim().toUpperCase();
      const timestamp = new Date().toISOString();

      setCylinders((prev) =>
        prev.map((c) => {
          if (c.qr_code.toUpperCase() !== normalized) return c;
          const spec = GAS_SPECS[c.gas_type];
          const fullGross =
            c.category === 'liquefied'
              ? Number((c.tare_weight_kg + c.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2))
              : null;
          const log: CylinderLog = {
            id: makeId('log'),
            timestamp,
            type: 'refill_completed',
            title: 'Dolu Olarak Depoya Alındı',
            details: `${location} stoğuna tam dolu olarak işlendi.`,
            recordedPressureBar: c.category === 'compressed' ? c.max_pressure_bar : undefined,
            recordedGrossWeightKg: fullGross ?? undefined,
            location
          };
          return {
            ...c,
            status: 'Depoda Dolu',
            location,
            recorded_pressure_bar: c.category === 'compressed' ? c.max_pressure_bar : null,
            recorded_gross_weight_kg: fullGross,
            flow_rate_lpm: spec.defaultFlowLpm,
            flow_rate_kg_per_hour: spec.defaultFlowKgPerHour,
            session_started_at: null,
            has_anomaly: false,
            anomaly_detail: null,
            logs: [log, ...c.logs].slice(0, 40)
          };
        })
      );

      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder }>(
        `/api/cylinders/${encodeURIComponent(normalized)}/restock`,
        { method: 'POST', body: JSON.stringify({ location }) }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => setSyncState('offline'));

      pushToast({
        tone: 'success',
        title: 'Dolu Teslim Alındı',
        description: `${normalized} ${location} stoğuna işlendi.`
      });
    },
    [pushToast, replaceCylinder]
  );

  const bulkRestockEmpty = useCallback((): number => {
    const count = cylinders.filter((c) => c.status === 'Boş').length;
    if (count === 0) return 0;

    setSyncState('syncing');
    void apiJson<{ count: number; cylinders: Cylinder[] }>('/api/cylinders/bulk-restock', {
      method: 'POST'
    })
      .then((res) => {
        if (Array.isArray(res.cylinders)) setCylinders(res.cylinders);
        setSyncState('synced');
        setLastSyncedAt(new Date().toISOString());
      })
      .catch(() => setSyncState('offline'));

    pushToast({
      tone: 'success',
      title: `${count} Tüp Dolu Teslim Alındı`,
      description: 'Tüm boş tüpler bulut veritabanında güncellendi.'
    });
    return count;
  }, [cylinders, pushToast]);

  const resolveAnomaly = useCallback(
    (qrCode: string) => {
      const normalized = qrCode.trim().toUpperCase();
      const timestamp = new Date().toISOString();

      setCylinders((prev) =>
        prev.map((c) => {
          if (c.qr_code.toUpperCase() !== normalized) return c;
          const log: CylinderLog = {
            id: makeId('log'),
            timestamp,
            type: 'anomaly_resolved',
            title: 'Anomali İncelendi ve Kapatıldı',
            details: 'Vana ve hat kontrolü tamamlandı; sızıntı alarmı temizlendi.',
            location: c.location
          };
          return { ...c, has_anomaly: false, anomaly_detail: null, logs: [log, ...c.logs].slice(0, 40) };
        })
      );

      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder }>(
        `/api/cylinders/${encodeURIComponent(normalized)}/resolve-anomaly`,
        { method: 'POST' }
      )
        .then((res) => {
          if (res.cylinder) replaceCylinder(res.cylinder);
        })
        .catch(() => setSyncState('offline'));

      pushToast({
        tone: 'success',
        title: 'Sızıntı Uyarısı Kapatıldı',
        description: `${normalized} kaydı güncellendi.`
      });
    },
    [pushToast, replaceCylinder]
  );

  const addCylinder = useCallback(
    (input: CreateCylinderInput): Cylinder => {
      const spec = GAS_SPECS[input.gas_type];
      const randomNum = Math.floor(1000 + Math.random() * 8999);
      const qr = (input.qr_code?.trim().toUpperCase() || `TR-${spec.qrPrefix}-${randomNum}`).replace(/\s+/g, '-');
      const timestamp = new Date().toISOString();
      const isCompressed = spec.category === 'compressed';
      const fullGrossDefault = Number(
        (input.tare_weight_kg + input.water_volume_liters * (spec.fillRatioKgPerLiter ?? 0.75)).toFixed(2)
      );
      const initPressure = isCompressed
        ? input.status === 'Boş'
          ? 0
          : input.initial_pressure_bar ?? input.max_pressure_bar
        : null;
      const initGross = !isCompressed
        ? input.status === 'Boş'
          ? input.tare_weight_kg
          : input.initial_gross_weight_kg ?? fullGrossDefault
        : null;

      const optimistic: Cylinder = {
        id: makeId('cyl'),
        qr_code: qr,
        raw_qr_value: input.raw_qr_value ?? qr,
        last_scan_format: input.last_scan_format,
        gas_type: input.gas_type,
        category: spec.category,
        water_volume_liters: input.water_volume_liters,
        max_pressure_bar: input.max_pressure_bar,
        tare_weight_kg: input.tare_weight_kg,
        z_factor: input.z_factor,
        status: input.status,
        location: input.location,
        recorded_pressure_bar: initPressure,
        recorded_gross_weight_kg: initGross,
        flow_rate_lpm: input.status === 'Kullanımda' ? spec.defaultFlowLpm : 0,
        flow_rate_kg_per_hour: !isCompressed && input.status === 'Kullanımda' ? spec.defaultFlowKgPerHour : undefined,
        session_started_at: input.status === 'Kullanımda' ? timestamp : null,
        has_anomaly: false,
        anomaly_detail: null,
        notes: input.notes,
        logs: [
          {
            id: makeId('log'),
            timestamp,
            type: 'created',
            title: 'Yeni Tüp Envantere Tanımlandı',
            details: `${input.gas_type}, ${input.water_volume_liters} L, dara ${input.tare_weight_kg} kg (${input.location}).`,
            recordedPressureBar: initPressure ?? undefined,
            recordedGrossWeightKg: initGross ?? undefined,
            location: input.location
          }
        ]
      };

      setCylinders((prev) => [optimistic, ...prev]);

      setSyncState('syncing');
      void apiJson<{ cylinder: Cylinder }>('/api/cylinders', {
        method: 'POST',
        body: JSON.stringify({ ...input, qr_code: qr })
      })
        .then((res) => {
          if (res.cylinder) {
            setCylinders((prev) =>
              prev.map((c) => (c.qr_code === qr ? res.cylinder : c))
            );
            setSyncState('synced');
            setLastSyncedAt(new Date().toISOString());
          }
        })
        .catch((err) => {
          setSyncState('offline');
          pushToast({
            tone: 'warning',
            title: 'Buluta Kaydedilemedi',
            description: err instanceof Error ? err.message : 'Bağlantı hatası'
          });
        });

      pushToast({
        tone: 'success',
        title: 'Yeni Tüp Buluta Eklendi',
        description: `${qr} tüm cihazlarda görünür.`
      });
      return optimistic;
    },
    [pushToast]
  );

  const deleteCylinder = useCallback(
    (qrCode: string) => {
      const normalized = qrCode.trim().toUpperCase();
      setCylinders((prev) => prev.filter((c) => c.qr_code.toUpperCase() !== normalized));

      setSyncState('syncing');
      void apiJson<{ deleted: string }>(`/api/cylinders/${encodeURIComponent(normalized)}`, {
        method: 'DELETE'
      })
        .then(() => {
          setSyncState('synced');
          setLastSyncedAt(new Date().toISOString());
        })
        .catch(() => setSyncState('offline'));

      pushToast({
        tone: 'info',
        title: 'Tüp Silindi',
        description: `${normalized} ortak envanterden kaldırıldı.`
      });
    },
    [pushToast]
  );

  const resetSeedData = useCallback(() => {
    setSyncState('syncing');
    void apiJson<{ cylinders: Cylinder[] }>('/api/cylinders/reset-demo', { method: 'POST' })
      .then((res) => {
        if (Array.isArray(res.cylinders)) setCylinders(res.cylinders);
        setSyncState('synced');
        setLastSyncedAt(new Date().toISOString());
        pushToast({
          tone: 'info',
          title: 'Örnek Veriler Bulutta Yenilendi',
          description: 'Başlangıç hastane ve atölye kayıtları sıfırlandı.'
        });
      })
      .catch(() => {
        setCylinders(createSeedCylinders());
        setSyncState('offline');
      });
  }, [pushToast]);

  const contextValue = useMemo<CylinderContextValue>(
    () => ({
      cylinders,
      syncState,
      lastSyncedAt,
      refreshFromCloud,
      applyServerCylinders,
      toasts,
      dismissToast,
      pushToast,
      getByQr,
      recordOpticalScan,
      updateReadingAndSession,
      updateCylinder,
      changeLocation,
      markAsEmpty,
      markAsFullInStock,
      bulkRestockEmpty,
      resolveAnomaly,
      addCylinder,
      deleteCylinder,
      resetSeedData
    }),
    [
      cylinders,
      syncState,
      lastSyncedAt,
      refreshFromCloud,
      applyServerCylinders,
      toasts,
      dismissToast,
      pushToast,
      getByQr,
      recordOpticalScan,
      updateReadingAndSession,
      updateCylinder,
      changeLocation,
      markAsEmpty,
      markAsFullInStock,
      bulkRestockEmpty,
      resolveAnomaly,
      addCylinder,
      deleteCylinder,
      resetSeedData
    ]
  );

  return <CylinderContext.Provider value={contextValue}>{children}</CylinderContext.Provider>;
}

export function useCylinders(): CylinderContextValue {
  const ctx = useContext(CylinderContext);
  if (!ctx) throw new Error('useCylinders must be used inside CylinderProvider');
  return ctx;
}
