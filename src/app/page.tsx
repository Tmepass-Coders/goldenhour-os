'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { OfflineIncidentQueue } from '../lib/offlineQueue';
import { encodeSmsPayload } from '../lib/smsPayload';
import { evaluateTriage } from '../lib/triageEngine';
import { TopBar, type ActiveRole } from '../components/TopBar';
import { EmtView } from '../components/EmtView';
import { DispatchView } from '../components/DispatchView';
import { ErDeskView } from '../components/ErDeskView';
import type {
  CrashPreset,
  OfflineIncidentPayload,
  QueuedIncidentItem,
  TrafficRegime,
  TriageInput,
} from '../types';
import type { HandoverRow, HospitalRow, IncidentRow } from '../types/db';

export default function GoldenHourWorkspace() {
  const [activeRole, setActiveRole] = useState<ActiveRole>('DISPATCH');
  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [handovers, setHandovers] = useState<HandoverRow[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [presetLoadingId, setPresetLoadingId] = useState<string | null>(null);

  const [browserOffline, setBrowserOffline] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<QueuedIncidentItem[]>([]);
  const [flushingQueue, setFlushingQueue] = useState(false);

  const offlineQueue = useMemo(() => new OfflineIncidentQueue(), []);
  const isOfflineEffective = browserOffline || simulatedOffline;

  const refreshQueueState = useCallback(() => {
    setPendingQueue(offlineQueue.getPending());
  }, [offlineQueue]);

  // Register PWA Service Worker
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Non-blocking in development or unsupported browsers
      });
    }
  }, []);

  // Load initial state + subscribe to Supabase Realtime
  const loadInitialData = useCallback(async () => {
    setInitialLoading(true);
    setGlobalError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const [hospRes, incRes, handRes] = await Promise.all([
        supabase.from('hospitals').select('*').order('code', { ascending: true }),
        supabase.from('incidents').select('*').order('created_at', { ascending: false }).limit(25),
        supabase.from('handovers').select('*').order('updated_at', { ascending: false }).limit(25),
      ]);

      if (hospRes.error) throw new Error(hospRes.error.message);
      if (incRes.error) throw new Error(incRes.error.message);
      if (handRes.error) throw new Error(handRes.error.message);

      setHospitals((hospRes.data ?? []) as HospitalRow[]);
      const loadedIncidents = (incRes.data ?? []) as IncidentRow[];
      setIncidents(loadedIncidents);
      setHandovers((handRes.data ?? []) as HandoverRow[]);
      if (loadedIncidents.length > 0) {
        setSelectedIncidentId((prev) => prev ?? loadedIncidents[0].id);
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : 'Failed to connect to Supabase. Verify env vars and seeded tables.'
      );
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
    refreshQueueState();
  }, [loadInitialData, refreshQueueState]);

  useEffect(() => {
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel('goldenhour-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'hospitals' },
        (payload) => {
          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            const row = payload.new as HospitalRow;
            setHospitals((prev) => {
              const idx = prev.findIndex((h) => h.id === row.id);
              if (idx === -1) return [...prev, row];
              const copy = [...prev];
              copy[idx] = row;
              return copy;
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as IncidentRow;
            setIncidents((prev) => [row, ...prev.filter((i) => i.id !== row.id)]);
            setSelectedIncidentId(row.id);
          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as IncidentRow;
            setIncidents((prev) => prev.map((i) => (i.id === row.id ? row : i)));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'handovers' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as HandoverRow;
            setHandovers((prev) => [row, ...prev.filter((h) => h.id !== row.id)]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Offline flush handler
  const flushOfflineQueue = useCallback(async () => {
    if (isOfflineEffective) return;
    setFlushingQueue(true);
    try {
      await offlineQueue.flush(async (item) => {
        const res = await fetch('/api/incidents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            crashLat: item.crashLat,
            crashLng: item.crashLng,
            locationLabel: item.locationLabel,
            trafficRegime: item.trafficRegime,
            triageInput: item.triageInput,
            clientOfflineId: item.clientOfflineId,
            sourceMode: 'offline_sync',
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `HTTP ${res.status}`);
        }
      });
    } finally {
      refreshQueueState();
      setFlushingQueue(false);
    }
  }, [isOfflineEffective, offlineQueue, refreshQueueState]);

  // Listen for browser online/offline transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setBrowserOffline(!navigator.onLine);

    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => {
      setBrowserOffline(false);
      flushOfflineQueue();
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushOfflineQueue]);

  async function handleSubmitLiveIncident(payload: {
    crashLat: number;
    crashLng: number;
    locationLabel: string;
    trafficRegime: TrafficRegime;
    triageInput: TriageInput;
    sourceMode?: 'live' | 'simulated_crash';
  }) {
    const res = await fetch('/api/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        sourceMode: payload.sourceMode ?? 'live',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create incident.');
    }
    if (data.incident) {
      setIncidents((prev) => [
        data.incident,
        ...prev.filter((i) => i.id !== data.incident.id),
      ]);
      setSelectedIncidentId(data.incident.id);
      setActiveRole('DISPATCH');
    }
  }

  function handleEnqueueOffline(payload: OfflineIncidentPayload) {
    offlineQueue.enqueue(payload);
    refreshQueueState();
  }

  async function handleUpdateHospitalLoad(hospitalId: string, loadPct: number, icuBeds: number) {
    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId
          ? { ...h, sim_er_load_pct: loadPct, sim_icu_beds_available: icuBeds }
          : h
      )
    );

    const res = await fetch(`/api/hospitals/${hospitalId}/load`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simErLoadPct: loadPct, simIcuBedsAvailable: icuBeds }),
    });
    const data = await res.json();
    if (!res.ok) {
      await loadInitialData();
      throw new Error(data.error || 'Failed to update hospital load.');
    }
  }

  async function handleConfirmDispatch(params: {
    incidentId: string;
    hospitalId: string;
    etaMinutes: number;
    trafficRegime: TrafficRegime;
  }) {
    const res = await fetch('/api/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Dispatch failed.');
    }
    if (data.incident) {
      setIncidents((prev) =>
        prev.map((i) => (i.id === data.incident.id ? data.incident : i))
      );
    }
    if (data.handover) {
      setHandovers((prev) => [
        data.handover,
        ...prev.filter((h) => h.id !== data.handover.id),
      ]);
      setActiveRole('ER');
    }
  }

  async function handlePatchHandover(
    handoverId: string,
    payload: {
      acknowledgedByEr?: boolean;
      toggleChecklistItemId?: string;
      markHandedOver?: boolean;
    }
  ) {
    const res = await fetch(`/api/handovers/${handoverId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update handover.');
    }
    if (data.handover) {
      setHandovers((prev) =>
        prev.map((h) => (h.id === data.handover.id ? data.handover : h))
      );
    }
  }

  async function handleRunPreset(preset: CrashPreset) {
    setPresetLoadingId(preset.id);
    setGlobalError(null);
    try {
      if (preset.simulateOffline) {
        setSimulatedOffline(true);
        const triage = evaluateTriage(preset.triageInput);
        const clientOfflineId = `preset-${preset.id}-${Date.now()}`;
        const smsPayload = encodeSmsPayload({
          incidentCode: `RURAL-${String(Date.now()).slice(-4)}`,
          lat: preset.crashLat,
          lng: preset.crashLng,
          triageLevel: triage.level,
          triageInput: preset.triageInput,
        });
        handleEnqueueOffline({
          clientOfflineId,
          createdAt: new Date().toISOString(),
          crashLat: preset.crashLat,
          crashLng: preset.crashLng,
          locationLabel: preset.locationLabel,
          trafficRegime: preset.trafficRegime,
          triageInput: preset.triageInput,
          smsPayload,
        });
        setActiveRole('EMT');
        return;
      }

      setSimulatedOffline(false);

      if (preset.hospitalOverrides?.length) {
        for (const ov of preset.hospitalOverrides) {
          const target = hospitals.find((h) => h.code === ov.code);
          if (target) {
            await handleUpdateHospitalLoad(
              target.id,
              ov.sim_er_load_pct ?? target.sim_er_load_pct,
              ov.sim_icu_beds_available ?? target.sim_icu_beds_available
            );
          }
        }
      }

      await handleSubmitLiveIncident({
        crashLat: preset.crashLat,
        crashLng: preset.crashLng,
        locationLabel: preset.locationLabel,
        trafficRegime: preset.trafficRegime,
        triageInput: preset.triageInput,
        sourceMode: 'simulated_crash',
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to run preset.');
    } finally {
      setPresetLoadingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopBar
        activeRole={activeRole}
        onRoleChange={setActiveRole}
        onRunPreset={handleRunPreset}
        presetLoadingId={presetLoadingId}
        isOfflineEffective={isOfflineEffective}
        simulatedOffline={simulatedOffline}
        onToggleSimulatedOffline={() => {
          const next = !simulatedOffline;
          setSimulatedOffline(next);
          if (!next && !browserOffline) {
            setTimeout(() => flushOfflineQueue(), 100);
          }
        }}
        pendingQueueCount={pendingQueue.length}
      />

      <main className="mx-auto max-w-7xl px-4 py-5">
        {globalError && (
          <div className="mb-4 flex items-center justify-between rounded-md border border-red-700 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
            <span>{globalError}</span>
            <button
              type="button"
              onClick={loadInitialData}
              className="rounded border border-red-800 bg-white px-2.5 py-1 text-xs font-bold text-red-900"
            >
              Retry
            </button>
          </div>
        )}

        {initialLoading ? (
          <div className="rounded-lg border border-slate-300 bg-white p-10 text-center text-sm font-medium text-slate-600">
            Loading Bengaluru Corridor dataset and establishing Supabase Realtime sync...
          </div>
        ) : (
          <>
            {activeRole === 'EMT' && (
              <EmtView
                hospitals={hospitals}
                isOfflineEffective={isOfflineEffective}
                pendingQueue={pendingQueue}
                onSubmitLive={handleSubmitLiveIncident}
                onEnqueueOffline={handleEnqueueOffline}
                onFlushQueue={flushOfflineQueue}
                flushingQueue={flushingQueue}
              />
            )}

            {activeRole === 'DISPATCH' && (
              <DispatchView
                incidents={incidents}
                selectedIncidentId={selectedIncidentId}
                onSelectIncident={setSelectedIncidentId}
                hospitals={hospitals}
                onConfirmDispatch={handleConfirmDispatch}
                onUpdateHospitalLoad={handleUpdateHospitalLoad}
              />
            )}

            {activeRole === 'ER' && (
              <ErDeskView
                handovers={handovers}
                incidents={incidents}
                hospitals={hospitals}
                onPatchHandover={handlePatchHandover}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
