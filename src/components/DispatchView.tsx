'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Radio,
  ShieldAlert,
  Timer,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { rankHospitalsForCrash } from '../lib/routingEngine';
import { SimulatedBadge } from './SimulatedBadge';
import { WhyThisHospitalCard } from './WhyThisHospitalCard';
import type { TrafficRegime, TriageLevel } from '../types';
import type {
  DispatchOverrideRow,
  HospitalRow,
  IncidentRow,
  OverrideReasonCode,
} from '../types/db';

const CorridorMap = dynamic(() => import('./CorridorMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500 lg:h-[400px]">
      Loading Bengaluru Corridor Map...
    </div>
  ),
});

const OVERRIDE_REASONS: Array<{ code: OverrideReasonCode; label: string }> = [
  { code: 'ROAD_BLOCKED', label: 'Road blocked / heavy corridor incident' },
  { code: 'HOSPITAL_DIVERSION_BY_PHONE', label: 'Hospital confirmed diversion by phone' },
  { code: 'CLINICIAN_DIRECTIVE', label: 'Clinician / medical officer directive' },
  { code: 'AMBULANCE_PROXIMITY', label: 'Ambulance already adjacent to facility' },
  { code: 'OTHER', label: 'Other operational reason' },
];

const TRIAGE_BADGE: Record<TriageLevel, string> = {
  L1: 'bg-red-700 text-white',
  L2: 'bg-amber-600 text-white',
  L3: 'bg-emerald-700 text-white',
};

const TRIAGE_STRIPE: Record<TriageLevel, string> = {
  L1: 'bg-red-700',
  L2: 'bg-amber-500',
  L3: 'bg-emerald-600',
};

function formatElapsed(createdAtIso: string, nowMs: number): {
  text: string;
  pctOfGoldenHour: number;
  urgencyClass: string;
} {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) {
    return { text: '00:00', pctOfGoldenHour: 0, urgencyClass: 'text-emerald-800 bg-emerald-50 border-emerald-200' };
  }
  const elapsedSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const pct = Math.min(100, (elapsedSec / 3600) * 100);
  const text =
    mins >= 60
      ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const urgencyClass =
    mins >= 45
      ? 'text-red-900 bg-red-50 border-red-300'
      : mins >= 25
        ? 'text-amber-900 bg-amber-50 border-amber-300'
        : 'text-slate-900 bg-slate-50 border-slate-200';

  return { text, pctOfGoldenHour: pct, urgencyClass };
}

interface DispatchViewProps {
  incidents: IncidentRow[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  onReviewReport: (incident: IncidentRow, action: 'confirm' | 'dismiss') => Promise<void>;
  hospitals: HospitalRow[];
  overrides: DispatchOverrideRow[];
  onConfirmDispatch: (params: {
    incidentId: string;
    hospitalId: string;
    etaMinutes: number;
    trafficRegime: TrafficRegime;
    overrideReasonCode?: OverrideReasonCode;
    overrideNotes?: string;
  }) => Promise<void>;
  onUpdateHospitalLoad?: (hospitalId: string, loadPct: number, icuBeds: number) => Promise<void>;
  allowDemoLoadSliders?: boolean;
  activeTrafficRegime?: TrafficRegime;
  onTrafficRegimeChange?: (regime: TrafficRegime) => void;
}

export function DispatchView({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  onReviewReport,
  hospitals,
  overrides,
  onConfirmDispatch,
  onUpdateHospitalLoad,
  allowDemoLoadSliders = false,
  activeTrafficRegime,
  onTrafficRegimeChange,
}: DispatchViewProps) {
  const [internalTrafficRegime, setInternalTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const trafficRegime = activeTrafficRegime ?? internalTrafficRegime;
  const setTrafficRegime = onTrafficRegimeChange ?? setInternalTrafficRegime;
  const [reviewing, setReviewing] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [updatingHospId, setUpdatingHospId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [pendingOverride, setPendingOverride] = useState<{
    hospital: HospitalRow;
    etaMinutes: number;
    etdcMin: number;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState<OverrideReasonCode>('ROAD_BLOCKED');
  const [overrideNotes, setOverrideNotes] = useState('');

  // Live 1-second tick for Golden Hour Elapsed Clock
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const activeIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0] ?? null,
    [incidents, selectedIncidentId]
  );

  const liveDecision = useMemo(() => {
    if (!activeIncident || activeIncident.dispatcher_confirmation_required !== false ||
        activeIncident.status === 'dismissed' || hospitals.length === 0) return null;
    return rankHospitalsForCrash({
      crashLat: activeIncident.crash_lat,
      crashLng: activeIncident.crash_lng,
      triageInput: {
        avpu: activeIncident.avpu,
        bleeding: activeIncident.bleeding,
        airway: activeIncident.airway,
        mechanism: activeIncident.mechanism,
      },
      hospitals,
      trafficRegime,
      nowMs,
    });
  }, [activeIncident, hospitals, trafficRegime, nowMs]);

  const hospitalNameById = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h.name])),
    [hospitals]
  );

  const activeOverrides = useMemo(
    () => (activeIncident ? overrides.filter((o) => o.incident_id === activeIncident.id) : []),
    [overrides, activeIncident]
  );

  async function executeDispatch(params: {
    hospitalId: string;
    etaMinutes: number;
    overrideReasonCode?: OverrideReasonCode;
    overrideNotes?: string;
  }) {
    if (!activeIncident || activeIncident.dispatcher_confirmation_required !== false) return;
    setBanner(null);
    setDispatchingId(params.hospitalId);
    try {
      await onConfirmDispatch({
        incidentId: activeIncident.id,
        hospitalId: params.hospitalId,
        etaMinutes: params.etaMinutes,
        trafficRegime,
        overrideReasonCode: params.overrideReasonCode,
        overrideNotes: params.overrideNotes,
      });
      setBanner({
        type: 'ok',
        text: params.overrideReasonCode
          ? `Override logged (${params.overrideReasonCode}) and PM-RAHAT-style mock packet pushed to ER Desk.`
          : 'Dispatch confirmed — PM-RAHAT-style mock pre-arrival packet pushed to ER Desk.',
      });
      setPendingOverride(null);
      setOverrideNotes('');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to dispatch hospital.',
      });
    } finally {
      setDispatchingId(null);
    }
  }

  async function handleSliderCommit(hosp: HospitalRow, newLoad: number, newIcu: number) {
    if (!onUpdateHospitalLoad) return;
    setUpdatingHospId(hosp.id);
    setBanner(null);
    try {
      await onUpdateHospitalLoad(hosp.id, newLoad, newIcu);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update simulated ER load.',
      });
    } finally {
      setUpdatingHospId(null);
    }
  }

  if (!activeIncident) {
    return (
      <div className="gh-panel px-5 py-12 text-center">
        <span className="gh-demo-icon mx-auto mb-4"><Radio size={20} aria-hidden="true" /></span>
        <h2 className="text-xl font-bold tracking-tight">No incidents to display</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--gh-muted)]">
          Run a crash simulation, ingest a 2G SMS code, or <Link href="/report" className="font-semibold underline">open the bystander reporter</Link>.
        </p>
      </div>
    );
  }

  const incidentQueue = (
      <aside className="xl:col-span-3">
        <div className="gh-panel overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--gh-border)] px-4 py-3.5">
            <h2 className="font-bold">Corridor incidents</h2>
            <span className="rounded-full bg-[#eceee4] px-2 py-0.5 text-xs font-bold tabular-nums">{incidents.length}</span>
          </div>

          <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto xl:max-h-[760px]">
            {incidents.map((inc) => {
              const selected = inc.id === activeIncident.id;
              const incCount = inc.report_count ?? 1;
              const incElapsed = formatElapsed(inc.created_at, nowMs);
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setBanner(null);
                    setPendingOverride(null);
                    onSelectIncident(inc.id);
                  }}
                  aria-pressed={selected}
                  className={`relative flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors ${
                    selected ? 'bg-[#fff1d8]' : 'hover:bg-[#f5f4ed]'
                  }`}
                >
                  <span
                    className={`mt-0.5 h-10 w-1 shrink-0 rounded-full ${TRIAGE_STRIPE[inc.triage_level]}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-sm font-bold text-slate-950">
                        {inc.incident_code}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-xs font-bold ${TRIAGE_BADGE[inc.triage_level]}`}
                      >
                        {inc.triage_level}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-medium text-slate-700">
                      {inc.location_label}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-slate-500">
                      <span className="uppercase">
                        {inc.dispatcher_confirmation_required ? 'Pending review' : inc.status.replaceAll('_', ' ')}
                      </span>
                      <span>•</span>
                      <span>{incElapsed.text}</span>
                      {incCount > 1 && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-bold text-blue-800">
                          {incCount} reports
                        </span>
                      )}
                      {inc.source_mode === 'sms_fallback' && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 font-bold text-amber-800">
                          2G SMS
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
  );

  if (!liveDecision) {
    const dismissed = activeIncident.status === 'dismissed';
    const needsReview = activeIncident.dispatcher_confirmation_required !== false && !dismissed;
    const reviewReport = async (action: 'confirm' | 'dismiss') => {
      setReviewing(true);
      setBanner(null);
      try {
        await onReviewReport(activeIncident, action);
      } catch (err) {
        setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Unable to record review.' });
      } finally {
        setReviewing(false);
      }
    };

    return (
      <div className="grid gap-5 xl:grid-cols-12">
        {incidentQueue}
        <section className="gh-panel space-y-4 p-5 xl:col-span-9">
          <div>
            <p className="font-mono text-xs text-slate-600">{activeIncident.incident_code}</p>
            <h2 className="text-xl font-bold">
              {dismissed ? 'Report dismissed' : needsReview ? 'Dispatcher confirmation required' : 'Hospital registry unavailable'}
            </h2>
          </div>
          <p className="font-semibold">{activeIncident.location_label}</p>
          <p className="text-sm text-slate-700">
            {activeIncident.crash_lat.toFixed(4)}, {activeIncident.crash_lng.toFixed(4)} · {activeIncident.report_count ?? 1} report(s) ·
            {' '}SIM {activeIncident.triage_level} · AVPU {activeIncident.avpu} · {activeIncident.bleeding.replaceAll('_', ' ')} bleeding
            {' '}· airway {activeIncident.airway.replaceAll('_', ' ')} · {activeIncident.mechanism.replaceAll('_', ' ')}
          </p>
          {needsReview && (
            <>
              <p className="text-sm text-slate-700">Verify the crash location and observations before opening hospital routing. A separate dispatch action sends the mock ER handover.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={reviewing} onClick={() => void reviewReport('confirm')} className="gh-button gh-button-gold">
                  Confirm report and show routing
                </button>
                {activeIncident.status === 'triaged' && (
                  <button type="button" disabled={reviewing} onClick={() => void reviewReport('dismiss')} className="gh-button gh-button-light">
                    Dismiss report
                  </button>
                )}
              </div>
            </>
          )}
          {banner && <p role="alert" className="text-sm font-semibold text-red-800">{banner.text}</p>}
        </section>
      </div>
    );
  }

  const near = liveDecision.nearestHospital;
  const rec = liveDecision.recommendedHospital;
  const recRow = rec.hospital as HospitalRow;
  const reportCount = activeIncident.report_count ?? 1;
  const escalations = Array.isArray(activeIncident.escalation_log)
    ? activeIncident.escalation_log
    : [];
  const goldenHour = formatElapsed(activeIncident.created_at, nowMs);

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {incidentQueue}

      {/* RIGHT WORKSPACE: Map-First Command View (9 cols on xl) */}
      <div className="space-y-4 xl:col-span-9">
        {/* Top Context Strip: Active Case + Golden Hour Elapsed Clock + Traffic */}
        <div className="gh-panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-sm font-bold ${TRIAGE_BADGE[activeIncident.triage_level]}`}
              >
                {activeIncident.triage_level} • Score {activeIncident.triage_score}
              </span>
              <h2 className="truncate text-sm font-bold text-slate-950 sm:text-base">
                {activeIncident.location_label}
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-semibold ${
                  reportCount > 1
                    ? 'border-blue-200 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <Users className="h-3 w-3" />
                {reportCount} {reportCount === 1 ? 'report' : 'reports merged'}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                {liveDecision.routeSource === 'PRECOMPUTED_CORRIDOR'
                  ? 'Corridor route'
                  : 'Haversine fallback'}
              </span>
            </div>
            <p className="mt-1 font-mono text-xs text-slate-500">
              {activeIncident.incident_code} • AVPU:{activeIncident.avpu} • Bleed:
              {activeIncident.bleeding} • Airway:{activeIncident.airway}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Golden Hour Elapsed Clock */}
            <div
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-1.5 ${goldenHour.urgencyClass}`}
            >
              <Timer className="h-4 w-4 shrink-0" />
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-wider opacity-75">
                  Golden Hour Elapsed
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold leading-none tabular-nums">
                    {goldenHour.text}
                  </span>
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                    <div
                      style={{ width: `${goldenHour.pctOfGoldenHour}%` }}
                      className="h-full bg-current"
                    />
                  </div>
                </div>
              </div>
            </div>

            <select
              aria-label="Dispatch Traffic Multiplier"
              value={trafficRegime}
              onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-semibold text-slate-800"
            >
              <option value="FREE_FLOW">Traffic: Free Flow (1.0x)</option>
              <option value="MODERATE">Traffic: Moderate (1.25x)</option>
              <option value="PEAK_CONGESTION">Traffic: Peak (1.55x)</option>
            </select>
          </div>
        </div>

        {/* Escalation, Warnings & Status Banners */}
        {escalations.length > 0 && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-950">
            <div className="flex items-center gap-2 font-bold">
              <TrendingUp className="h-4 w-4 shrink-0 text-red-700" />
              <span>
                Worst-Case Severity Escalation ({escalations.length}{' '}
                {escalations.length === 1 ? 'event' : 'events'})
              </span>
            </div>
            <ul className="mt-1 space-y-0.5 font-mono text-xs">
              {escalations.map((ev, idx) => (
                <li key={`${ev.report_code}-${idx}`}>
                  • {ev.from_level} → {ev.to_level} via {ev.report_code}: {ev.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {banner && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${
              banner.type === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-red-300 bg-red-50 text-red-950'
            }`}
          >
            {banner.text}
          </div>
        )}

        {liveDecision.warnings.length > 0 && (
          <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
            {liveDecision.warnings.map((w) => (
              <div key={w} className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {liveDecision.stabilizeFirstAdvisory && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                <span>Two-Stage Stabilize-First Clinical Advisory (PM-RAHAT Lite + Referral)</span>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-amber-900">
                Stage 1: {liveDecision.stabilizeFirstAdvisory.stage1Hospital.travelEtaMin.toFixed(1)}m → Stage 2: {liveDecision.stabilizeFirstAdvisory.stage2Hospital.travelEtaMin.toFixed(1)}m
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-amber-900 sm:text-sm">
              {liveDecision.stabilizeFirstAdvisory.reason}
            </p>
          </div>
        )}

        {/* MAP-FIRST HERO ROW: Map (7 cols) + Decision Action Column (5 cols) */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CorridorMap
              crashLat={activeIncident.crash_lat}
              crashLng={activeIncident.crash_lng}
              locationLabel={activeIncident.location_label}
              nearest={near}
              recommended={rec}
              allRanked={liveDecision.rankedHospitals}
            />
          </div>

          <div className="flex flex-col gap-3 lg:col-span-5">
            {/* Recommended Definitive Care Card */}
            <div className="flex flex-1 flex-col rounded-2xl border border-emerald-300 bg-[#f1f8f1] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Recommended #1
                </span>
                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
                  {liveDecision.etdcSavedMin > 0
                    ? `${liveDecision.etdcSavedMin.toFixed(1)} min saved`
                    : liveDecision.etdcSavedMin < 0
                      ? `+${Math.abs(liveDecision.etdcSavedMin).toFixed(1)} min model score`
                      : 'Equal model score'}
                </span>
              </div>

              <h3 className="mt-2 text-lg font-bold leading-tight tracking-tight">{rec.hospital.name}</h3>
              <p className="mt-1 font-mono text-xs tabular-nums text-slate-600">
                SIM L{rec.effectiveTraumaLevel} · PM-RAHAT {rec.hospital.sim_pm_rahat_status} · ER{' '}
                {rec.hospital.sim_er_load_pct}% · {rec.hospital.sim_icu_beds_available} ICU
              </p>

              <dl className="my-4 grid grid-cols-3 divide-x divide-emerald-100 rounded-xl border border-emerald-100 bg-white/75 py-3 text-sm [&>div]:px-2.5">
                <div>
                  <dt className="text-xs text-slate-600">Distance</dt>
                  <dd className="mt-1 whitespace-nowrap font-mono font-bold tabular-nums text-slate-900">{rec.distanceKm} km</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600">Travel ETA</dt>
                  <dd className="mt-1 whitespace-nowrap font-mono font-bold tabular-nums text-slate-900">{rec.travelEtaMin} min</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600">Care estimate</dt>
                  <dd className="mt-1 whitespace-nowrap font-mono font-bold tabular-nums text-emerald-800">{rec.etdcMin} min</dd>
                </div>
              </dl>

              <button
                type="button"
                disabled={dispatchingId !== null}
                onClick={() =>
                  executeDispatch({ hospitalId: recRow.id, etaMinutes: rec.travelEtaMin })
                }
                className="mt-auto w-full rounded-lg bg-emerald-700 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
              >
                {dispatchingId === recRow.id
                  ? 'Dispatching & Sending Mock Handover...'
                  : `Confirm Dispatch to ${rec.hospital.name}`}
              </button>
            </div>

            {/* Nearest Baseline Comparison Card (Compact) */}
            <div className="gh-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Nearest Distance Baseline
                </span>
                {!near.capabilityMatch ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">
                    <ShieldAlert className="h-3 w-3" /> Capability Mismatch
                  </span>
                ) : (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    Capable
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{near.hospital.name}</h3>
                <span className="font-mono text-sm font-bold tabular-nums text-red-700">
                  {near.etdcMin}m ETDC
                </span>
              </div>

              <p className="mt-1 font-mono text-xs tabular-nums text-slate-600">
                {near.capabilityDowngraded
                  ? `SIM L${near.hospital.sim_trauma_level}→L${near.effectiveTraumaLevel}`
                  : `SIM L${near.effectiveTraumaLevel}`}{' '}
                · ER {near.hospital.sim_er_load_pct}% · {near.distanceKm} km · {near.travelEtaMin}m travel
              </p>

              {liveDecision.avoidedTransfer && (
                <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900">
                  Simulated routing avoids an inter-hospital secondary transfer.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Why This Hospital? Explainability Waterfall */}
        <WhyThisHospitalCard decision={liveDecision} />

        {/* Ranked Corridor Hospitals + Override Audit Log */}
        <div className="grid gap-4 lg:grid-cols-12">
          <section className="gh-panel min-w-0 p-4 lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Corridor hospitals and model scores
                </h3>
                <p className="text-xs text-slate-500">
                  Selecting a non-#1 hospital logs a mandatory Dispatcher Override reason.
                </p>
              </div>
              <SimulatedBadge label="SIMULATED statuses" />
            </div>

            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {liveDecision.rankedHospitals.map((item, idx) => {
                const row = item.hospital as HospitalRow;
                const isSelected = activeIncident.selected_hospital_id === row.id;
                const isTopRec = idx === 0;

                return (
                  <div
                    key={row.id}
                    className={`rounded-lg border p-3 text-sm ${
                      isTopRec
                        ? 'border-emerald-300 bg-emerald-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-400">#{idx + 1}</span>
                          <span className="font-bold text-slate-950">{row.name}</span>
                          {isSelected && (
                            <span className="rounded-full bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                              Assigned
                            </span>
                          )}
                          {item.capabilityDowngraded && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 font-mono text-xs font-semibold text-red-900">
                              EFF L{item.effectiveTraumaLevel}
                            </span>
                          )}
                          {item.freshnessStatus !== 'FRESH' && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-900">
                              <Clock className="h-2.5 w-2.5" />
                              {item.freshnessStatus === 'UNVERIFIED'
                                ? 'Unverified: call to confirm'
                                : 'Stale: confirm by phone'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-xs tabular-nums text-slate-600">
                          SIM L{row.sim_trauma_level} · {row.sim_pm_rahat_status} · ER{' '}
                          {row.sim_er_load_pct}% · {row.sim_icu_beds_available} ICU · ETA{' '}
                          {item.travelEtaMin}m ·{' '}
                          <strong className="text-slate-950">{item.etdcMin}m ETDC</strong>
                        </p>
                        <p className="text-xs text-slate-600">
                          Status age {item.statusAgeMinutes === null ? 'unknown' : `${item.statusAgeMinutes} min`}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={dispatchingId !== null}
                        onClick={() => {
                          if (isTopRec) {
                            executeDispatch({ hospitalId: row.id, etaMinutes: item.travelEtaMin });
                          } else {
                            setPendingOverride({
                              hospital: row,
                              etaMinutes: item.travelEtaMin,
                              etdcMin: item.etdcMin,
                            });
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          isTopRec
                            ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isTopRec ? 'Dispatch #1' : 'Override'}
                      </button>
                    </div>

                    {allowDemoLoadSliders && onUpdateHospitalLoad && (
                      <div className="mt-2.5 grid gap-2 border-t border-slate-100 pt-2 sm:grid-cols-12 sm:items-center">
                        <div className="sm:col-span-8">
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>
                              Demo SIM ER load: <strong className="text-slate-900">{row.sim_er_load_pct}%</strong>
                            </span>
                            <span className="font-mono text-xs">
                              +{item.congestionPenaltyMin}m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            step={5}
                            disabled={updatingHospId === row.id}
                            value={row.sim_er_load_pct}
                            onChange={(e) =>
                              handleSliderCommit(
                                row,
                                Number(e.target.value),
                                row.sim_icu_beds_available
                              )
                            }
                            className="mt-1 w-full accent-slate-900"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5 sm:col-span-4">
                          <span className="text-xs text-slate-500">SIM ICU:</span>
                          <button
                            type="button"
                            disabled={updatingHospId === row.id || row.sim_icu_beds_available <= 0}
                            onClick={() =>
                              handleSliderCommit(
                                row,
                                row.sim_er_load_pct,
                                Math.max(0, row.sim_icu_beds_available - 1)
                              )
                            }
                            className="h-6 w-6 rounded border border-slate-200 bg-white font-mono font-bold text-slate-800 disabled:opacity-40"
                          >
                            -
                          </button>
                          <span className="w-5 text-center font-mono font-bold text-slate-900">
                            {row.sim_icu_beds_available}
                          </span>
                          <button
                            type="button"
                            disabled={updatingHospId === row.id}
                            onClick={() =>
                              handleSliderCommit(
                                row,
                                row.sim_er_load_pct,
                                row.sim_icu_beds_available + 1
                              )
                            }
                            className="h-6 w-6 rounded border border-slate-200 bg-white font-mono font-bold text-slate-800"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Override Audit Log */}
          <section className="gh-panel min-w-0 p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-1.5">
                <ClipboardList className="h-4 w-4 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-950">
                  Override Audit ({activeOverrides.length})
                </h3>
              </div>
            </div>

            {activeOverrides.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-500">
                No manual overrides for {activeIncident.incident_code}. Use{' '}
                <strong>Override</strong> on any non-#1 hospital to record a human decision.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {activeOverrides.map((ov) => (
                  <li
                    key={ov.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-slate-900"
                  >
                    <span className="inline-block rounded bg-amber-200/80 px-1.5 py-0.5 font-mono text-xs font-bold text-amber-950">
                      {ov.reason_code}
                    </span>
                    <p className="mt-1 font-semibold">
                      {hospitalNameById.get(ov.recommended_hospital_id) ?? 'Recommended'} →{' '}
                      {hospitalNameById.get(ov.chosen_hospital_id) ?? 'Chosen'}
                    </p>
                    {ov.notes && <p className="mt-0.5 text-slate-600">{ov.notes}</p>}
                    <p className="mt-1 font-mono text-xs text-slate-500">
                      {new Date(ov.created_at).toLocaleTimeString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Override Reason Modal */}
      {pendingOverride && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Dispatcher Override Reason"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950">Log Dispatcher Override</h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {rec.hospital.name} ({rec.etdcMin}m) →{' '}
                  <strong>{pendingOverride.hospital.name}</strong> ({pendingOverride.etdcMin}m)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close override modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {OVERRIDE_REASONS.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={() => setOverrideReason(r.code)}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                    overrideReason === r.code
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <label
                htmlFor="override-notes"
                className="mb-1 block text-sm font-semibold text-slate-700"
              >
                Optional Note
              </label>
              <input
                id="override-notes"
                type="text"
                maxLength={300}
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                placeholder="e.g. Hebbal flyover jam confirmed via PCR van"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-950"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dispatchingId !== null}
                onClick={() =>
                  executeDispatch({
                    hospitalId: pendingOverride.hospital.id,
                    etaMinutes: pendingOverride.etaMinutes,
                    overrideReasonCode: overrideReason,
                    overrideNotes: overrideNotes.trim() || undefined,
                  })
                }
                className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {dispatchingId ? 'Logging...' : 'Confirm Override'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
