'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, MessageSquarePlus, RotateCcw } from 'lucide-react';
import { CRASH_PRESETS } from '../../../config/presets';
import { getSupabaseBrowserClient } from '../../../lib/supabaseClient';
import {
  authFetch,
  fetchCurrentOfficial,
  getRoleHomePath,
} from '../../../lib/authClient';
import { OpsHeader } from '../../../components/OpsHeader';
import { DispatchView } from '../../../components/DispatchView';
import { SmsIngestModal } from '../../../components/SmsIngestModal';
import type { CrashPreset, TrafficRegime } from '../../../types';
import type {
  DispatchOverrideRow,
  HospitalRow,
  IncidentRow,
  OfficialProfileRow,
  OverrideReasonCode,
} from '../../../types/db';

export default function OpsDispatchPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<OfficialProfileRow | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [overrides, setOverrides] = useState<DispatchOverrideRow[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [presetLoadingId, setPresetLoadingId] = useState<string | null>(null);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [smsModalOpen, setSmsModalOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setGlobalError(null);
    try {
      const me = await fetchCurrentOfficial();
      if (!me) {
        router.replace('/ops/login?next=/ops/dispatch');
        return;
      }
      setProfile(me.profile);
      if (me.profile.role !== 'dispatch') {
        setRoleError(
          `Your account role is '${me.profile.role}'. Access to 108 Dispatch is restricted to 'dispatch' officials.`
        );
        setLoading(false);
        return;
      }

      const supabase = getSupabaseBrowserClient();
      const [hospRes, incRes, ovRes] = await Promise.all([
        supabase.from('hospitals').select('*').order('code', { ascending: true }),
        supabase.from('incidents').select('*').order('created_at', { ascending: false }).limit(30),
        supabase
          .from('dispatch_overrides')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (hospRes.error) throw new Error(hospRes.error.message);
      if (incRes.error) throw new Error(incRes.error.message);
      if (ovRes.error) throw new Error(ovRes.error.message);

      setHospitals((hospRes.data ?? []) as HospitalRow[]);
      const loadedIncidents = (incRes.data ?? []) as IncidentRow[];
      setIncidents(loadedIncidents);
      setOverrides((ovRes.data ?? []) as DispatchOverrideRow[]);
      if (loadedIncidents.length > 0) {
        setSelectedIncidentId((prev) => prev ?? loadedIncidents[0].id);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load 108 Dispatch console.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!profile || profile.role !== 'dispatch') return;
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel('ops-dispatch-live')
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
        { event: 'INSERT', schema: 'public', table: 'dispatch_overrides' },
        (payload) => {
          const row = payload.new as DispatchOverrideRow;
          setOverrides((prev) => [row, ...prev.filter((o) => o.id !== row.id)]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile]);

  async function handleUpdateHospitalLoad(hospitalId: string, loadPct: number, icuBeds: number) {
    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId
          ? {
              ...h,
              sim_er_load_pct: loadPct,
              sim_icu_beds_available: icuBeds,
              status_updated_at: new Date().toISOString(),
            }
          : h
      )
    );

    const res = await authFetch(`/api/hospitals/${hospitalId}/load`, {
      method: 'PATCH',
      body: JSON.stringify({
        simErLoadPct: loadPct,
        simIcuBedsAvailable: icuBeds,
        demoSimulation: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      await loadWorkspace();
      throw new Error(data.error || 'Failed to update simulated hospital load.');
    }
  }

  async function handleReviewReport(incident: IncidentRow, action: 'confirm' | 'dismiss') {
    const res = await authFetch('/api/dispatch', {
      method: 'PATCH',
      body: JSON.stringify({ incidentId: incident.id, action, updatedAt: incident.updated_at }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to record report review.');
    setIncidents((prev) => prev.map((item) => item.id === incident.id ? data.incident : item));
  }

  async function handleConfirmDispatch(params: {
    incidentId: string;
    hospitalId: string;
    etaMinutes: number;
    trafficRegime: TrafficRegime;
    overrideReasonCode?: OverrideReasonCode;
    overrideNotes?: string;
  }) {
    const res = await authFetch('/api/dispatch', {
      method: 'POST',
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
    if (data.override) {
      setOverrides((prev) => [
        data.override as DispatchOverrideRow,
        ...prev.filter((o) => o.id !== data.override.id),
      ]);
    }
  }

  async function resetDemoHospitals(showNotice = false): Promise<HospitalRow[]> {
    const res = await authFetch('/api/hospitals/reset-demo', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to reset demo corridor hospitals.');
    }
    const freshHospitals = (data.hospitals ?? []) as HospitalRow[];
    setHospitals(freshHospitals);
    if (showNotice) {
      setNotice('Demo corridor reset: all 12 hospitals restored to fresh SIMULATED baseline.');
    }
    return freshHospitals;
  }

  async function handleResetDemoClick() {
    setResettingDemo(true);
    setGlobalError(null);
    setNotice(null);
    try {
      await resetDemoHospitals(true);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to reset demo corridor.');
    } finally {
      setResettingDemo(false);
    }
  }

  async function handleRunPreset(preset: CrashPreset) {
    setPresetLoadingId(preset.id);
    setGlobalError(null);
    setNotice(null);
    try {
      // Reset corridor hospital states first so every preset runs cleanly in any order
      let currentHospitals = hospitals;
      if (profile?.is_demo) {
        currentHospitals = await resetDemoHospitals(false);
      }

      if (preset.hospitalOverrides?.length) {
        for (const ov of preset.hospitalOverrides) {
          const target = currentHospitals.find((h) => h.code === ov.code);
          if (target) {
            await handleUpdateHospitalLoad(
              target.id,
              ov.sim_er_load_pct ?? target.sim_er_load_pct,
              ov.sim_icu_beds_available ?? target.sim_icu_beds_available
            );
          }
        }
      }

      // Sync traffic regime so live Dispatch ETDC matches evaluation.md to the decimal
      setTrafficRegime(preset.trafficRegime);

      const res = await authFetch('/api/incidents', {
        method: 'POST',
        body: JSON.stringify({
          crashLat: preset.crashLat,
          crashLng: preset.crashLng,
          locationLabel: preset.locationLabel,
          trafficRegime: preset.trafficRegime,
          triageInput: preset.triageInput,
          sourceMode: 'simulated_crash',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to simulate crash.');
      }
      if (data.incident) {
        setIncidents((prev) => [
          data.incident,
          ...prev.filter((i) => i.id !== data.incident.id),
        ]);
        setSelectedIncidentId(data.incident.id);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to run preset.');
    } finally {
      setPresetLoadingId(null);
    }
  }

  if (loading) {
    return (
      <div className="gh-ops grid place-items-center text-sm text-[var(--gh-muted)]" role="status">
        Loading 108 Dispatch Console...
      </div>
    );
  }

  if (roleError && profile) {
    return (
      <div className="gh-ops">
        <OpsHeader profile={profile} hospital={null} />
        <main className="mx-auto max-w-xl px-4 py-12">
          <div className="rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-base font-bold text-red-900">Role Access Restricted</h2>
            <p className="mt-2 text-sm text-slate-600">{roleError}</p>
            <Link
              href={getRoleHomePath(profile.role)}
              className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white"
            >
              Go to Your Workspace
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!profile) return null;

  const dispatchActions = (
    <>
      {profile.is_demo && (
        <button
          type="button"
          disabled={resettingDemo || presetLoadingId !== null}
          onClick={handleResetDemoClick}
          className="gh-button gh-button-light"
        >
          <RotateCcw className={`h-3.5 w-3.5 ${resettingDemo ? 'animate-spin' : ''}`} />
          {resettingDemo ? 'Resetting...' : 'Reset Demo'}
        </button>
      )}

      <button
        type="button"
        onClick={() => setSmsModalOpen(true)}
        className="gh-button gh-button-light"
      >
        <MessageSquarePlus className="h-3.5 w-3.5" />
        Ingest 2G SMS
      </button>

      <div className="relative max-sm:static">
        <button
          type="button"
          disabled={presetLoadingId !== null}
          onClick={() => setPresetMenuOpen((prev) => !prev)}
          aria-expanded={presetMenuOpen}
          className="gh-button gh-button-gold"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {presetLoadingId ? 'Simulating...' : 'Simulate Crash'}
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {presetMenuOpen && (
          <div className="gh-panel absolute left-4 z-20 mt-2 w-[min(20rem,calc(100vw-2rem))] p-2 shadow-xl sm:left-auto sm:right-0 sm:w-96">
            <div className="mb-1.5 border-b border-slate-100 px-2.5 pb-1.5">
              <p className="text-sm font-bold text-slate-900">Corridor Crash Presets</p>
              <p className="text-xs text-slate-500">All hospital data is SIMULATED.</p>
            </div>
            <div className="max-h-96 space-y-1 overflow-y-auto">
              {CRASH_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={presetLoadingId !== null}
                  onClick={async () => {
                    setPresetMenuOpen(false);
                    await handleRunPreset(preset);
                  }}
                  className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="text-sm font-bold text-slate-950">{preset.name}</div>
                  <p className="mt-0.5 text-xs text-slate-600">{preset.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="gh-ops">
      <OpsHeader profile={profile} hospital={null} />
      <main className="relative mx-auto max-w-[1440px] px-4 pb-8 pt-6 lg:px-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="gh-page-title">108 Dispatch</h1>
            <p className="mt-2 text-sm text-[var(--gh-muted)]">Bengaluru North &amp; Northwest · NH-44 / NH-48</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{dispatchActions}</div>
        </div>
        <p className="gh-panel mb-4 p-3 text-sm text-slate-700">
          <strong>Decision support only.</strong> Dispatchers confirm reports, review hospital options, and authorize mock handovers.
          Hospital data is simulated. In a real emergency, call 108.
        </p>
        {notice && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-950">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-sm font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {globalError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">
            <span>{globalError}</span>
            <button
              type="button"
              onClick={loadWorkspace}
              className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-sm font-bold text-red-900"
            >
              Retry
            </button>
          </div>
        )}

        <DispatchView
          incidents={incidents}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={setSelectedIncidentId}
          onReviewReport={handleReviewReport}
          hospitals={hospitals}
          overrides={overrides}
          onConfirmDispatch={handleConfirmDispatch}
          onUpdateHospitalLoad={profile.is_demo ? handleUpdateHospitalLoad : undefined}
          allowDemoLoadSliders={profile.is_demo}
          activeTrafficRegime={trafficRegime}
          onTrafficRegimeChange={setTrafficRegime}
        />
      </main>

      <SmsIngestModal
        open={smsModalOpen}
        onClose={() => setSmsModalOpen(false)}
        onIngested={({ incident, merged, escalated, reportCode }) => {
          setIncidents((prev) => [incident, ...prev.filter((i) => i.id !== incident.id)]);
          setSelectedIncidentId(incident.id);
          setNotice(
            merged
              ? `2G SMS (${reportCode}) merged into ${incident.incident_code} (${incident.report_count} total reports)${escalated ? ' — severity escalated!' : ''}.`
              : `2G SMS (${reportCode}) queued as ${incident.incident_code} for dispatcher review.`
          );
        }}
      />
    </div>
  );
}
