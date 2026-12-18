'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '../../../lib/supabaseClient';
import {
  authFetch,
  fetchCurrentOfficial,
  getRoleHomePath,
} from '../../../lib/authClient';
import {
  computeEffectiveTraumaLevel,
  computeStalenessPenalty,
} from '../../../lib/routingEngine';
import { OpsHeader } from '../../../components/OpsHeader';
import { SimulatedBadge } from '../../../components/SimulatedBadge';
import type { HospitalCapabilities } from '../../../types';
import type { HospitalRow, OfficialProfileRow } from '../../../types/db';

const LOAD_BANDS = [
  { label: 'Normal', pct: 45, hint: '+0m' },
  { label: 'Busy', pct: 70, hint: '+6m' },
  { label: 'Crowded', pct: 85, hint: '+16m' },
  { label: 'Full', pct: 100, hint: '+35m' },
];

const ASSET_ITEMS: Array<{ key: keyof HospitalCapabilities; label: string; desc: string }> = [
  { key: 'ct_scan', label: 'CT Scan', desc: 'Required for L1 & L2 tiers' },
  { key: 'neurosurgery', label: 'Neurosurgery On-Call', desc: 'Required for L1 major trauma' },
  { key: 'blood_bank', label: 'Blood Bank Ready', desc: 'Required for L1 major trauma' },
  { key: 'ot_24x7', label: '24×7 Emergency OT', desc: 'Required for L1 & L2 tiers' },
];

export default function OpsHospitalAdminPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<OfficialProfileRow | null>(null);
  const [hospital, setHospital] = useState<HospitalRow | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [erLoad, setErLoad] = useState(52);
  const [icuBeds, setIcuBeds] = useState(6);
  const [capabilities, setCapabilities] = useState<HospitalCapabilities>({
    ct_scan: true,
    neurosurgery: true,
    blood_bank: true,
    ot_24x7: true,
  });

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const me = await fetchCurrentOfficial();
      if (!me) {
        router.replace('/ops/login?next=/ops/hospital');
        return;
      }
      setProfile(me.profile);
      setHospital(me.hospital);

      if (me.profile.role !== 'hospital_admin') {
        setRoleError(
          `Your account role is '${me.profile.role}'. Access to Hospital Admin is restricted to 'hospital_admin' officials.`
        );
        setLoading(false);
        return;
      }

      if (me.hospital) {
        setErLoad(me.hospital.sim_er_load_pct);
        setIcuBeds(me.hospital.sim_icu_beds_available);
        setCapabilities(me.hospital.sim_capabilities);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load Hospital Admin workspace.',
      });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const effectivePreview = useMemo(() => {
    if (!hospital) return null;
    return computeEffectiveTraumaLevel({
      ...hospital,
      sim_capabilities: capabilities,
    });
  }, [hospital, capabilities]);

  const freshnessInfo = useMemo(() => {
    if (!hospital) return null;
    return computeStalenessPenalty(hospital.status_updated_at, Date.now());
  }, [hospital]);

  const isDirty = useMemo(() => {
    if (!hospital) return false;
    return (
      erLoad !== hospital.sim_er_load_pct ||
      icuBeds !== hospital.sim_icu_beds_available ||
      capabilities.ct_scan !== hospital.sim_capabilities.ct_scan ||
      capabilities.neurosurgery !== hospital.sim_capabilities.neurosurgery ||
      capabilities.blood_bank !== hospital.sim_capabilities.blood_bank ||
      capabilities.ot_24x7 !== hospital.sim_capabilities.ot_24x7
    );
  }, [hospital, erLoad, icuBeds, capabilities]);

  const isDirtyRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  // Realtime sync for this hospital row (only overwrites local controls when form is clean)
  useEffect(() => {
    if (!profile || profile.role !== 'hospital_admin' || !hospital?.id) return;
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return;
    }
    const hospitalId = hospital.id;
    const channel = supabase
      .channel(`ops-hospital-${hospitalId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'hospitals',
          filter: `id=eq.${hospitalId}`,
        },
        (payload) => {
          const row = payload.new as HospitalRow;
          if (!row || row.id !== hospitalId) return;
          setHospital(row);
          if (!isDirtyRef.current) {
            setErLoad(row.sim_er_load_pct);
            setIcuBeds(row.sim_icu_beds_available);
            setCapabilities(row.sim_capabilities);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, hospital?.id]);

  async function patchHospital(body: Record<string, unknown>, successMsg: string) {
    if (!hospital) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/hospitals/${hospital.id}/load`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update hospital status.');
      }
      const updated = data.hospital as HospitalRow;
      setHospital(updated);
      setErLoad(updated.sim_er_load_pct);
      setIcuBeds(updated.sim_icu_beds_available);
      setCapabilities(updated.sim_capabilities);
      setFeedback({ type: 'ok', text: successMsg });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="gh-ops grid place-items-center text-sm text-[var(--gh-muted)]" role="status">
        Loading Hospital Admin Console...
      </div>
    );
  }

  if (roleError && profile) {
    return (
      <div className="gh-ops">
        <OpsHeader profile={profile} hospital={hospital} />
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

  if (!profile || !hospital || !effectivePreview || !freshnessInfo) return null;

  const freshnessBadgeStyle =
    freshnessInfo.freshnessStatus === 'FRESH'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : freshnessInfo.freshnessStatus === 'STALE'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-red-300 bg-red-50 text-red-900';

  return (
    <div className="gh-ops">
      <OpsHeader profile={profile} hospital={hospital} />
      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-8 pt-6 lg:px-6">
        <div>
          <h1 className="gh-page-title">Hospital readiness</h1>
          <p className="mt-2 text-sm text-[var(--gh-muted)]">Manage the simulated capacity and resources that dispatch uses for routing.</p>
        </div>
        {/* Facility Summary Bar */}
        <div className="gh-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-950">{hospital.name}</h2>
              <SimulatedBadge label="SIMULATED readiness data" />
              {isDirty && (
                <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-950">
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{hospital.address}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-600">
              <span>
                SIM Base L{hospital.sim_trauma_level} · PM-RAHAT {hospital.sim_pm_rahat_status}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${freshnessBadgeStyle}`}
              >
                <Clock className="h-3 w-3" />
                {freshnessInfo.freshnessStatus} ({freshnessInfo.statusAgeMinutes === null ? 'age unknown' : `${freshnessInfo.statusAgeMinutes}m old`} · +
                {freshnessInfo.stalenessPenaltyMin}m penalty)
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              patchHospital(
                { confirmFresh: true },
                'Heartbeat refreshed — staleness penalty reset to 0m.'
              )
            }
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Confirm Status Fresh
          </button>
        </div>

        {effectivePreview.capabilityDowngraded && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div>
              <p className="font-bold">
                SIMULATED Effective Tier Downgraded: L{hospital.sim_trauma_level} → L
                {effectivePreview.effectiveTraumaLevel}
              </p>
              <p className="mt-0.5 text-red-900/90">
                Missing critical assets: {effectivePreview.missingCriticalAssets.join(', ')}. Save
                below so 108 Dispatch automatically routes L1 trauma elsewhere.
              </p>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-red-200 bg-red-50 text-red-950'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Clean 2-Column Controls */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Capacity (ER Load + ICU) */}
          <section className="gh-panel space-y-5 p-5 lg:col-span-6">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="er-load-range" className="font-bold uppercase text-slate-700">
                  SIMULATED ER Load
                </label>
                <span className="font-mono text-base font-extrabold tabular-nums text-slate-950">{erLoad}%</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {LOAD_BANDS.map((band) => (
                  <button
                    key={band.label}
                    type="button"
                    aria-pressed={erLoad === band.pct}
                    onClick={() => setErLoad(band.pct)}
                    className={`rounded-lg border px-2 py-2 text-center text-sm font-bold transition-colors ${
                      erLoad === band.pct
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div>{band.label}</div>
                    <div className="font-mono text-xs font-normal opacity-80">{band.hint}</div>
                  </button>
                ))}
              </div>

              <input
                id="er-load-range"
                type="range"
                min={0}
                max={100}
                step={5}
                value={erLoad}
                onChange={(e) => setErLoad(Number(e.target.value))}
                className="mt-3 w-full accent-slate-900"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
              <div>
                <div className="font-bold text-slate-900">SIMULATED Trauma ICU Beds</div>
                <p className="text-xs text-slate-500">0 ICU beds adds +18m L1 surcharge</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease ICU beds"
                  onClick={() => setIcuBeds((n) => Math.max(0, n - 1))}
                  className="h-9 w-9 rounded-lg border border-slate-300 bg-white font-mono text-sm font-bold text-slate-900 hover:bg-slate-50"
                >
                  -
                </button>
                <span className="w-8 text-center font-mono text-base font-extrabold tabular-nums text-slate-950">
                  {icuBeds}
                </span>
                <button
                  type="button"
                  aria-label="Increase ICU beds"
                  onClick={() => setIcuBeds((n) => Math.min(50, n + 1))}
                  className="h-9 w-9 rounded-lg border border-slate-300 bg-white font-mono text-sm font-bold text-slate-900 hover:bg-slate-50"
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                patchHospital(
                  {
                    simErLoadPct: erLoad,
                    simIcuBedsAvailable: icuBeds,
                    simCapabilities: capabilities,
                    confirmFresh: true,
                  },
                  'SIMULATED capacity & capability toggles pushed to 108 Dispatch via Realtime.'
                )
              }
              className={`gh-button w-full ${isDirty ? 'gh-button-gold' : 'gh-button-primary'}`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving
                ? 'Saving...'
                : isDirty
                  ? 'Save Unsaved Changes & Push to 108 Dispatch'
                  : 'Save Status & Push to 108 Dispatch'}
            </button>
          </section>

          {/* Right: 4 Critical Asset Toggles */}
          <section className="gh-panel space-y-3 p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase text-slate-700">
                SIMULATED Critical Trauma Assets
              </h3>
              <span className="font-mono text-xs font-bold text-slate-700">
                Effective: L{effectivePreview.effectiveTraumaLevel}
              </span>
            </div>

            <div className="grid gap-2.5">
              {ASSET_ITEMS.map((item) => {
                const enabled = capabilities[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.label}
                    onClick={() =>
                      setCapabilities((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-3 text-left text-sm transition-colors ${
                      enabled
                        ? 'border-emerald-200 bg-emerald-50/40 text-slate-900 hover:bg-emerald-50'
                        : 'border-red-300 bg-red-50 text-red-950'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{item.label}</div>
                      <div className="text-xs opacity-75">{item.desc}</div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                        enabled ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white'
                      }`}
                    >
                      {enabled ? 'ON' : 'DOWN'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Quiet Judge Demo Staleness Controls + Privacy Note */}
        <div className="grid gap-4 lg:grid-cols-12">
          {profile.is_demo && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center lg:col-span-8">
              <div className="flex items-start gap-2 text-sm text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-bold">Judge Demo: Test Data-Freshness Staleness Penalty</p>
                  <p className="mt-0.5 text-xs text-amber-900">
                    Set timestamp to 5h ago (+15m penalty + Call ER warning in 108 Dispatch), or reset
                    to baseline.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchHospital(
                      { simulateStaleHours: 5 },
                      'Simulated 5h stale timestamp (+15m penalty + Call ER warning active in 108 Dispatch).'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  <Clock className="h-3.5 w-3.5" /> Simulate 5h Stale
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchHospital(
                      {
                        simErLoadPct: 52,
                        simIcuBedsAvailable: 6,
                        simCapabilities: {
                          ct_scan: true,
                          neurosurgery: true,
                          blood_bank: true,
                          ot_24x7: true,
                        },
                        confirmFresh: true,
                      },
                      'Reset Sparsh Yelahanka to fresh simulated baseline (52% ER, 6 ICU, all assets ON).'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline
                </button>
              </div>
            </div>
          )}

          <div
            className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 ${
              profile.is_demo ? 'lg:col-span-4' : 'lg:col-span-12'
            }`}
          >
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>RLS scoped to this hospital only.</span>
          </div>
        </div>
      </main>
    </div>
  );
}
