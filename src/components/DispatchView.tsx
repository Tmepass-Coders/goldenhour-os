'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { rankHospitalsForCrash } from '../lib/routingEngine';
import { SimulatedBadge } from './SimulatedBadge';
import { WhyThisHospitalCard } from './WhyThisHospitalCard';
import type { TrafficRegime } from '../types';
import type {
  DispatchOverrideRow,
  HospitalRow,
  IncidentRow,
  OverrideReasonCode,
} from '../types/db';

const CorridorMap = dynamic(() => import('./CorridorMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-600 sm:h-80">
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

interface DispatchViewProps {
  incidents: IncidentRow[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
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
}

export function DispatchView({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  hospitals,
  overrides,
  onConfirmDispatch,
  onUpdateHospitalLoad,
  allowDemoLoadSliders = false,
}: DispatchViewProps) {
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [updatingHospId, setUpdatingHospId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Override reason modal state (when dispatcher picks a non-#1 hospital)
  const [pendingOverride, setPendingOverride] = useState<{
    hospital: HospitalRow;
    etaMinutes: number;
    etdcMin: number;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState<OverrideReasonCode>('ROAD_BLOCKED');
  const [overrideNotes, setOverrideNotes] = useState('');

  const activeIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0] ?? null,
    [incidents, selectedIncidentId]
  );

  const liveDecision = useMemo(() => {
    if (!activeIncident || hospitals.length === 0) return null;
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
    });
  }, [activeIncident, hospitals, trafficRegime]);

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
    if (!activeIncident) return;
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
          ? `Override logged (${params.overrideReasonCode}) and PM-RAHAT-style mock pre-arrival handover transmitted to ER Desk.`
          : 'Dispatch confirmed. PM-RAHAT-style mock pre-arrival handover transmitted to the assigned ER Desk.',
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

  if (!activeIncident || !liveDecision) {
    return (
      <div className="rounded-lg border border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-bold text-slate-900">No Active Incidents Yet</p>
        <p className="mt-1 text-xs text-slate-600">
          Use <strong>Simulate Highway Crash</strong>, click <strong>Ingest 2G SMS</strong>, or
          submit a bystander report at <strong>/report</strong>.
        </p>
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

  return (
    <div className="space-y-5">
      {/* Incident Bar + Report Count Badge + Traffic Toggle */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="incident-select" className="text-xs font-bold uppercase text-slate-700">
            Active Incident:
          </label>
          <select
            id="incident-select"
            value={activeIncident.id}
            onChange={(e) => onSelectIncident(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-950"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incident_code} — {inc.triage_level}
                {(inc.report_count ?? 1) > 1 ? ` [${inc.report_count} reports]` : ''} —{' '}
                {inc.location_label} ({inc.status})
              </option>
            ))}
          </select>

          <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
            {liveDecision.routeSource}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
              reportCount > 1
                ? 'border-blue-700 bg-blue-50 text-blue-950'
                : 'border-slate-300 bg-slate-50 text-slate-700'
            }`}
          >
            <Users className="h-3 w-3" />
            {reportCount} {reportCount === 1 ? 'Report' : 'Reports Merged'}
          </span>

          {activeIncident.source_mode === 'sms_fallback' && (
            <span className="rounded border border-amber-700 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-950">
              2G SMS INGEST
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">Traffic:</span>
          <select
            aria-label="Dispatch Traffic Multiplier"
            value={trafficRegime}
            onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
          >
            <option value="FREE_FLOW">Free Flow (1.0x)</option>
            <option value="MODERATE">Moderate (1.25x)</option>
            <option value="PEAK_CONGESTION">Peak Congestion (1.55x)</option>
          </select>
        </div>
      </div>

      {/* Worst-Case Severity Escalation Banner */}
      {escalations.length > 0 && (
        <div className="rounded-md border-2 border-red-700 bg-red-50 p-3 text-xs text-red-950">
          <div className="flex items-center gap-2 font-bold">
            <TrendingUp className="h-4 w-4 shrink-0 text-red-800" />
            <span>
              Worst-Case Severity Escalation Triggered ({escalations.length}{' '}
              {escalations.length === 1 ? 'event' : 'events'})
            </span>
          </div>
          <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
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
          className={`rounded-md border px-4 py-2.5 text-xs font-semibold ${
            banner.type === 'ok'
              ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
              : 'border-red-700 bg-red-50 text-red-950'
          }`}
        >
          {banner.text}
        </div>
      )}

      {liveDecision.warnings.length > 0 && (
        <div className="space-y-1 rounded-md border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
          {liveDecision.warnings.map((w) => (
            <div key={w} className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Nearest vs Recommended Comparison Cards */}
      <div className="grid gap-4 md:grid-cols-12">
        <div className="rounded-lg border border-red-300 bg-white p-4 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-red-800">
              Nearest Distance Baseline
            </span>
            {!near.capabilityMatch ? (
              <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900">
                <ShieldAlert className="h-3.5 w-3.5" /> Capability Mismatch
              </span>
            ) : (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                Capable
              </span>
            )}
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-950">{near.hospital.name}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <SimulatedBadge
              label={
                near.capabilityDowngraded
                  ? `SIM L${near.hospital.sim_trauma_level} -> EFF L${near.effectiveTraumaLevel}`
                  : `SIMULATED L${near.effectiveTraumaLevel}`
              }
            />
            <SimulatedBadge label={`SIMULATED ${near.hospital.sim_pm_rahat_status}`} />
            <SimulatedBadge label={`SIMULATED ER ${near.hospital.sim_er_load_pct}%`} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs">
            <div>
              <dt className="text-slate-500">Road Dist</dt>
              <dd className="font-mono font-bold text-slate-900">{near.distanceKm} km</dd>
            </div>
            <div>
              <dt className="text-slate-500">Travel ETA</dt>
              <dd className="font-mono font-bold text-slate-900">{near.travelEtaMin} min</dd>
            </div>
            <div>
              <dt className="text-slate-500">ETDC Score</dt>
              <dd className="font-mono font-bold text-red-800">{near.etdcMin} min</dd>
            </div>
          </dl>
        </div>

        {/* Delta Callout */}
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-slate-950 p-4 text-center text-white md:col-span-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
            Simulated ETDC Gain
          </span>
          {liveDecision.etdcSavedMin > 0 ? (
            <>
              <div className="mt-1 font-mono text-xl font-extrabold leading-tight">
                {liveDecision.etdcSavedMin.toFixed(1)} min saved
              </div>
              <span className="mt-1.5 text-[11px] text-slate-300">
                {liveDecision.avoidedTransfer
                  ? 'Avoids Secondary Transfer'
                  : 'Faster Definitive Care'}
              </span>
            </>
          ) : (
            <div className="mt-1.5 font-mono text-xs font-bold leading-snug text-white">
              0.0 min — nearest hospital is already optimal
            </div>
          )}
          <ArrowRight className="mt-2 hidden h-4 w-4 text-slate-400 md:block" />
        </div>

        {/* Recommended Hospital */}
        <div className="rounded-lg border-2 border-emerald-700 bg-white p-4 md:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
              Recommended Definitive Care
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-950">
              <CheckCircle2 className="h-3.5 w-3.5" /> Best ETDC
            </span>
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-950">{rec.hospital.name}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <SimulatedBadge label={`SIMULATED L${rec.effectiveTraumaLevel}`} />
            <SimulatedBadge label={`SIMULATED ${rec.hospital.sim_pm_rahat_status}`} />
            <SimulatedBadge
              label={`SIMULATED ER ${rec.hospital.sim_er_load_pct}% / ICU ${rec.hospital.sim_icu_beds_available}`}
            />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs">
            <div>
              <dt className="text-slate-500">Road Dist</dt>
              <dd className="font-mono font-bold text-slate-900">{rec.distanceKm} km</dd>
            </div>
            <div>
              <dt className="text-slate-500">Travel ETA</dt>
              <dd className="font-mono font-bold text-slate-900">{rec.travelEtaMin} min</dd>
            </div>
            <div>
              <dt className="text-slate-500">ETDC Score</dt>
              <dd className="font-mono font-bold text-emerald-800">{rec.etdcMin} min</dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={dispatchingId !== null}
            onClick={() =>
              executeDispatch({ hospitalId: recRow.id, etaMinutes: rec.travelEtaMin })
            }
            className="mt-4 w-full rounded-md bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {dispatchingId === recRow.id
              ? 'Dispatching & Creating Mock Handover...'
              : `Confirm Dispatch to ${rec.hospital.name}`}
          </button>
        </div>
      </div>

      {/* Stage 3: "Why This Hospital?" Explainability Waterfall */}
      <WhyThisHospitalCard decision={liveDecision} />

      {/* Map + Live Ranked Hospitals */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CorridorMap
            crashLat={activeIncident.crash_lat}
            crashLng={activeIncident.crash_lng}
            locationLabel={activeIncident.location_label}
            nearest={near}
            recommended={rec}
            allRanked={liveDecision.rankedHospitals}
          />
        </div>

        <div className="rounded-lg border border-slate-300 bg-white p-4 lg:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950">Live Ranked Corridor Hospitals</h3>
              <p className="text-[11px] text-slate-600">
                Choosing any non-#1 hospital opens the mandatory Dispatcher Override Audit prompt.
              </p>
            </div>
            <SimulatedBadge label="ALL STATUSES SIMULATED" />
          </div>

          <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {liveDecision.rankedHospitals.map((item, idx) => {
              const row = item.hospital as HospitalRow;
              const isSelected = activeIncident.selected_hospital_id === row.id;
              const isTopRec = idx === 0;

              return (
                <div
                  key={row.id}
                  className={`rounded-md border p-3 text-xs ${
                    isTopRec
                      ? 'border-emerald-700 bg-emerald-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-500">#{idx + 1}</span>
                        <span className="font-bold text-slate-950">{row.name}</span>
                        {isSelected && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                            ASSIGNED
                          </span>
                        )}
                        {item.capabilityDowngraded && (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-900">
                            EFF L{item.effectiveTraumaLevel} (NO {item.missingCriticalAssets.join('/')})
                          </span>
                        )}
                        {item.freshnessStatus !== 'FRESH' && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-950">
                            <Clock className="h-2.5 w-2.5" />
                            {item.freshnessStatus === 'CRITICAL_STALE'
                              ? `CALL ER (+${item.stalenessPenaltyMin}m)`
                              : `STALE (+${item.stalenessPenaltyMin}m)`}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <SimulatedBadge label={`SIM L${row.sim_trauma_level}`} />
                        <SimulatedBadge label={`SIM ${row.sim_pm_rahat_status}`} />
                        <SimulatedBadge
                          label={`SIM ER ${row.sim_er_load_pct}% / ICU ${row.sim_icu_beds_available}`}
                        />
                        <span className="font-mono text-[11px] text-slate-700">
                          ETA {item.travelEtaMin}m • ETDC <strong>{item.etdcMin}m</strong>
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-slate-500">
                        {item.explanation}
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
                      className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                        isTopRec
                          ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {isTopRec ? 'Dispatch #1' : 'Override & Dispatch'}
                    </button>
                  </div>

                  {allowDemoLoadSliders && onUpdateHospitalLoad && (
                    <div className="mt-2.5 grid gap-2 border-t border-slate-200 pt-2 sm:grid-cols-12 sm:items-center">
                      <div className="sm:col-span-8">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">
                            DEMO SIMULATED ER Load: <strong>{row.sim_er_load_pct}%</strong>
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            Congestion +{item.congestionPenaltyMin}m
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
                        <span className="text-[11px] text-slate-600">SIM ICU:</span>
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
                          className="h-6 w-6 rounded border border-slate-300 bg-white font-mono font-bold text-slate-900 disabled:opacity-40"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-mono font-bold text-slate-950">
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
                          className="h-6 w-6 rounded border border-slate-300 bg-white font-mono font-bold text-slate-900"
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
        </div>
      </div>

      {/* Stage 3: Dispatcher Override Audit Trail */}
      <section className="rounded-lg border border-slate-300 bg-white p-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-slate-800" />
            <h3 className="text-sm font-bold text-slate-950">
              Dispatcher Override Audit Log ({activeOverrides.length})
            </h3>
          </div>
          <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
            HUMAN-IN-THE-LOOP GOVERNANCE
          </span>
        </div>

        {activeOverrides.length === 0 ? (
          <p className="mt-2.5 text-xs text-slate-500">
            No manual overrides recorded for {activeIncident.incident_code}. Click{' '}
            <strong>Override &amp; Dispatch</strong> on any non-#1 hospital to log a human override.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2 text-xs">
            {activeOverrides.map((ov) => (
              <li
                key={ov.id}
                className="rounded-md border border-amber-300 bg-amber-50/70 p-2.5 text-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    Recommended: {hospitalNameById.get(ov.recommended_hospital_id) ?? 'Unknown'} (
                    {ov.recommended_etdc_min}m) → Dispatched:{' '}
                    {hospitalNameById.get(ov.chosen_hospital_id) ?? 'Unknown'} ({ov.chosen_etdc_min}
                    m)
                  </span>
                  <span className="rounded bg-amber-200 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-950">
                    {ov.reason_code}
                  </span>
                </div>
                {ov.notes && <p className="mt-1 text-slate-700">Note: {ov.notes}</p>}
                <p className="mt-1 font-mono text-[10px] text-slate-500">
                  Logged {new Date(ov.created_at).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Dispatcher Override Reason Modal */}
      {pendingOverride && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Dispatcher Override Reason"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-300 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Log Dispatcher Override Reason
                </h2>
                <p className="text-xs text-slate-600">
                  Overriding #1 <strong>{rec.hospital.name}</strong> ({rec.etdcMin}m) →{' '}
                  <strong>{pendingOverride.hospital.name}</strong> ({pendingOverride.etdcMin}m)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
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
                  className={`w-full rounded-md border px-3 py-2 text-left text-xs font-semibold ${
                    overrideReason === r.code
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <label
                htmlFor="override-notes"
                className="mb-1 block text-xs font-bold uppercase text-slate-700"
              >
                Optional Dispatcher Note
              </label>
              <input
                id="override-notes"
                type="text"
                maxLength={300}
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                placeholder="e.g. Hebbal flyover jam confirmed via PCR van"
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-950"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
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
                className="rounded-md bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {dispatchingId ? 'Logging & Dispatching...' : 'Confirm Override & Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
