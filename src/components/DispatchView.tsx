'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { rankHospitalsForCrash } from '../lib/routingEngine';
import { SimulatedBadge } from './SimulatedBadge';
import type { TrafficRegime } from '../types';
import type { HospitalRow, IncidentRow } from '../types/db';

const CorridorMap = dynamic(() => import('./CorridorMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-600 sm:h-80">
      Loading Bengaluru Corridor Map...
    </div>
  ),
});

interface DispatchViewProps {
  incidents: IncidentRow[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  hospitals: HospitalRow[];
  onConfirmDispatch: (params: {
    incidentId: string;
    hospitalId: string;
    etaMinutes: number;
    trafficRegime: TrafficRegime;
  }) => Promise<void>;
  onUpdateHospitalLoad: (hospitalId: string, loadPct: number, icuBeds: number) => Promise<void>;
}

export function DispatchView({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  hospitals,
  onConfirmDispatch,
  onUpdateHospitalLoad,
}: DispatchViewProps) {
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [updatingHospId, setUpdatingHospId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  async function handleDispatch(hospitalId: string, etaMinutes: number) {
    if (!activeIncident) return;
    setBanner(null);
    setDispatchingId(hospitalId);
    try {
      await onConfirmDispatch({
        incidentId: activeIncident.id,
        hospitalId,
        etaMinutes,
        trafficRegime,
      });
      setBanner({
        type: 'ok',
        text: 'Dispatch confirmed. PM-RAHAT-style mock pre-arrival handover transmitted to ER Desk.',
      });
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
          Use <strong>Simulate Highway Crash</strong> in the top bar or submit a case from{' '}
          <strong>1. EMT Triage</strong>.
        </p>
      </div>
    );
  }

  const near = liveDecision.nearestHospital;
  const rec = liveDecision.recommendedHospital;
  const recRow = rec.hospital as HospitalRow;

  return (
    <div className="space-y-5">
      {/* Incident Bar + Traffic Toggle */}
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
                {inc.incident_code} — {inc.triage_level} — {inc.location_label} ({inc.status})
              </option>
            ))}
          </select>
          <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
            {liveDecision.routeSource}
          </span>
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
        {/* Nearest (Baseline / Potentially Wrong) */}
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
            <SimulatedBadge label={`SIMULATED L${near.hospital.sim_trauma_level}`} />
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
            <SimulatedBadge label={`SIMULATED L${rec.hospital.sim_trauma_level}`} />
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
            onClick={() => handleDispatch(recRow.id, rec.travelEtaMin)}
            className="mt-4 w-full rounded-md bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {dispatchingId === recRow.id
              ? 'Dispatching & Creating Mock Handover...'
              : `Confirm Dispatch to ${rec.hospital.name}`}
          </button>
        </div>
      </div>

      {/* Map + Live ER Load Sliders */}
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
              <h3 className="text-sm font-bold text-slate-950">
                Live Ranked Corridor Hospitals &amp; ER Load Controls
              </h3>
              <p className="text-[11px] text-slate-600">
                Drag any simulated ER load slider to 95-100% to trigger real-time diversion across
                all open views.
              </p>
            </div>
            <SimulatedBadge label="ALL LOADS SIMULATED" />
          </div>

          <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {liveDecision.rankedHospitals.map((item, idx) => {
              const row = item.hospital as HospitalRow;
              const isSelected = activeIncident.selected_hospital_id === row.id;

              return (
                <div
                  key={row.id}
                  className={`rounded-md border p-3 text-xs ${
                    idx === 0
                      ? 'border-emerald-700 bg-emerald-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-500">#{idx + 1}</span>
                        <span className="font-bold text-slate-950">{row.name}</span>
                        {isSelected && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                            ASSIGNED
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <SimulatedBadge label={`SIM L${row.sim_trauma_level}`} />
                        <SimulatedBadge label={`SIM ${row.sim_pm_rahat_status}`} />
                        <span className="font-mono text-[11px] text-slate-700">
                          ETA {item.travelEtaMin}m • ETDC <strong>{item.etdcMin}m</strong>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={dispatchingId !== null}
                      onClick={() => handleDispatch(row.id, item.travelEtaMin)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-100"
                    >
                      Dispatch Here
                    </button>
                  </div>

                  {/* Live ER Load Slider + ICU Toggle */}
                  <div className="mt-2.5 grid gap-2 border-t border-slate-200 pt-2 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-8">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700">
                          SIMULATED ER Load: <strong>{row.sim_er_load_pct}%</strong>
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
                          handleSliderCommit(row, Number(e.target.value), row.sim_icu_beds_available)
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
                          handleSliderCommit(row, row.sim_er_load_pct, row.sim_icu_beds_available + 1)
                        }
                        className="h-6 w-6 rounded border border-slate-300 bg-white font-mono font-bold text-slate-900"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}