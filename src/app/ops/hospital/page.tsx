'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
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
  { label: 'Normal (45%)', value: 45, hint: '+0m penalty' },
  { label: 'Busy (70%)', value: 70, hint: '+6m penalty' },
  { label: 'Crowded (85%)', value: 85, hint: '+16m penalty' },
  { label: 'Full / Divert (100%)', value: 100, hint: '+35m diversion' },
];

const ASSET_ITEMS: Array<{ key: keyof HospitalCapabilities; label: string; desc: string }> = [
  { key: 'ct_scan', label: 'CT Scan Operational', desc: 'Required for L1 & L2 trauma tiers' },
  { key: 'neurosurgery', label: 'Neurosurgery On-Call', desc: 'Required for L1 major trauma' },
  { key: 'blood_bank', label: 'Blood Bank Stock Ready', desc: 'Required for L1 major trauma' },
  { key: 'ot_24x7', label: '24x7 Emergency OT', desc: 'Required for L1 & L2 trauma tiers' },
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-medium text-slate-600">
        Verifying Hospital Admin JWT and loading facility status...
      </div>
    );
  }

  if (roleError && profile) {
    return (
      <div className="min-h-screen bg-slate-50">
        <OpsHeader profile={profile} hospital={hospital} />
        <main className="mx-auto max-w-xl px-4 py-12">
          <div className="rounded-lg border border-red-300 bg-white p-6 text-center">
            <h2 className="text-base font-bold text-red-900">Role Access Restricted</h2>
            <p className="mt-2 text-xs text-slate-700">{roleError}</p>
            <Link
              href={getRoleHomePath(profile.role)}
              className="mt-4 inline-block rounded-md bg-slate-950 px-4 py-2 text-xs font-bold text-white"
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
      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
      : freshnessInfo.freshnessStatus === 'STALE'
        ? 'border-amber-700 bg-amber-50 text-amber-950'
        : 'border-red-700 bg-red-50 text-red-950';

  return (
    <div className="min-h-screen bg-slate-50">
      <OpsHeader profile={profile} hospital={hospital} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <div className="rounded-lg border border-slate-300 bg-white p-5">
          {/* Facility Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-lg font-bold text-slate-950">{hospital.name}</h2>
              <p className="text-xs text-slate-600">{hospital.address}</p>
            </div>
            <SimulatedBadge label="ALL STATUSES SIMULATED" />
          </div>

          {/* Freshness & Tier Bar */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <SimulatedBadge label={`SIM BASE L${hospital.sim_trauma_level}`} />
            <SimulatedBadge label={`SIM ${hospital.sim_pm_rahat_status}`} />
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${freshnessBadgeStyle}`}
            >
              <Clock className="h-3 w-3" />
              {freshnessInfo.freshnessStatus} ({freshnessInfo.statusAgeMinutes}m old • +
              {freshnessInfo.stalenessPenaltyMin}m routing penalty)
            </span>
          </div>

          {/* Effective Capability Downgrade Warning */}
          {effectivePreview.capabilityDowngraded && (
            <div className="mt-3 flex items-start gap-2 rounded-md border-2 border-red-700 bg-red-50 p-3 text-xs font-semibold text-red-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-800" />
              <div>
                <p>
                  SIMULATED Effective Trauma Tier Downgraded: L{hospital.sim_trauma_level} → L
                  {effectivePreview.effectiveTraumaLevel}
                </p>
                <p className="mt-0.5 font-normal">
                  Missing critical assets: {effectivePreview.missingCriticalAssets.join(', ')}. Save
                  below to push this downgrade to 108 Dispatch (L1 cases will auto-route elsewhere).
                </p>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`mt-4 rounded-md border px-3 py-2 text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-red-700 bg-red-50 text-red-950'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 1. ER Load Quick Bands + Slider */}
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="er-load-range" className="font-bold uppercase text-slate-800">
                1. SIMULATED ER Load Percentage
              </label>
              <span className="font-mono text-sm font-bold text-slate-950">{erLoad}%</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LOAD_BANDS.map((band) => (
                <button
                  key={band.label}
                  type="button"
                  onClick={() => setErLoad(band.value)}
                  className={`rounded-md border px-2.5 py-2 text-left text-xs font-bold ${
                    erLoad === band.value
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <div>{band.label}</div>
                  <div className="font-mono text-[10px] font-normal opacity-80">{band.hint}</div>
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
              className="w-full accent-slate-950"
            />
          </div>

          {/* 2. Trauma ICU Beds */}
          <div className="mt-5 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
            <div>
              <span className="font-bold uppercase text-slate-800">
                2. SIMULATED Trauma ICU Beds Available
              </span>
              <p className="text-[11px] text-slate-600">
                Setting 0 ICU beds adds a +18m L1 surcharge in ETDC routing.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIcuBeds((n) => Math.max(0, n - 1))}
                className="h-8 w-8 rounded border border-slate-300 bg-white font-mono text-sm font-bold text-slate-900"
              >
                -
              </button>
              <span className="w-8 text-center font-mono text-sm font-bold text-slate-950">
                {icuBeds}
              </span>
              <button
                type="button"
                onClick={() => setIcuBeds((n) => Math.min(50, n + 1))}
                className="h-8 w-8 rounded border border-slate-300 bg-white font-mono text-sm font-bold text-slate-900"
              >
                +
              </button>
            </div>
          </div>

          {/* 3. Critical Capability Asset Toggles */}
          <div className="mt-5">
            <p className="mb-2 text-xs font-bold uppercase text-slate-800">
              3. SIMULATED Critical Trauma Assets (Self-Updated by Shift Lead)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ASSET_ITEMS.map((item) => {
                const enabled = capabilities[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setCapabilities((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className={`flex items-center justify-between rounded-md border p-3 text-left text-xs transition-colors ${
                      enabled
                        ? 'border-emerald-700 bg-emerald-50/50 text-slate-950'
                        : 'border-red-400 bg-red-50 text-red-950'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{item.label}</div>
                      <div className="text-[11px] opacity-80">{item.desc}</div>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        enabled ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white'
                      }`}
                    >
                      {enabled ? 'ON' : 'DOWN'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Save + Confirm Fresh Buttons */}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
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
                  'SIMULATED capacity & capability toggles saved and pushed to 108 Dispatch via Realtime.'
                )
              }
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Status & Push to 108 Dispatch'}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                patchHospital(
                  { confirmFresh: true },
                  'Heartbeat timestamp refreshed — staleness penalty reset to 0m.'
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-900 bg-white px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Confirm Status Fresh
            </button>
          </div>

          {/* Judge Demo Staleness Simulation Controls */}
          {profile.is_demo && (
            <div className="mt-5 rounded-md border border-amber-300 bg-amber-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4" />
                Judge Demo Controls — Test Data-Freshness Staleness Penalty
              </div>
              <p className="mt-1 text-[11px] text-amber-900">
                Simulate an outdated hospital heartbeat (&gt;4 hours old) to watch 108 Dispatch apply
                a +15m staleness penalty, show &quot;CALL ER&quot;, and automatically re-rank.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchHospital(
                      { simulateStaleHours: 5 },
                      'Simulated 5h stale timestamp (+15m routing penalty + CALL ER warning active in 108 Dispatch).'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-amber-800 bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Simulate 5h Stale Data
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
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to Fresh Baseline
                </button>
              </div>
            </div>
          )}

          <p className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-600">
            <strong>Privacy Isolation (RLS):</strong> Hospital Admins manage only their own
            facility&apos;s simulated readiness status and have zero database access to crash
            incidents or patient handovers.
          </p>
        </div>
      </main>
    </div>
  );
}
