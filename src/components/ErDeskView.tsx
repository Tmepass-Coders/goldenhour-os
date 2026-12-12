'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { SimulatedBadge } from './SimulatedBadge';
import {
  formatCountdown,
  getHandoverSecondsRemaining,
} from '../lib/handoverCountdown';
import type { HandoverRow, HospitalRow, IncidentRow } from '../types/db';

interface ErDeskViewProps {
  handovers: HandoverRow[];
  incidents: IncidentRow[];
  hospitals: HospitalRow[];
  onPatchHandover: (
    handoverId: string,
    payload: {
      acknowledgedByEr?: boolean;
      toggleChecklistItemId?: string;
      markHandedOver?: boolean;
    }
  ) => Promise<void>;
}

export function ErDeskView({
  handovers,
  incidents,
  hospitals,
  onPatchHandover,
}: ErDeskViewProps) {
  const [selectedHandoverId, setSelectedHandoverId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const activeHandover = useMemo(
    () => handovers.find((h) => h.id === selectedHandoverId) ?? handovers[0] ?? null,
    [handovers, selectedHandoverId]
  );

  const linkedIncident = useMemo(
    () =>
      activeHandover
        ? incidents.find((i) => i.id === activeHandover.incident_id) ?? null
        : null,
    [activeHandover, incidents]
  );

  const linkedHospital = useMemo(
    () =>
      activeHandover
        ? hospitals.find((h) => h.id === activeHandover.hospital_id) ?? null
        : null,
    [activeHandover, hospitals]
  );

  async function runAction(
    key: string,
    payload: {
      acknowledgedByEr?: boolean;
      toggleChecklistItemId?: string;
      markHandedOver?: boolean;
    }
  ) {
    if (!activeHandover) return;
    setBusyAction(key);
    setErrorMsg(null);
    try {
      await onPatchHandover(activeHandover.id, payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update handover.');
    } finally {
      setBusyAction(null);
    }
  }

  if (!activeHandover) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <p className="text-sm font-bold text-slate-900">No Incoming ER Handovers</p>
        <p className="mt-1 text-sm text-slate-600">
          When 108 Dispatch assigns an ambulance to this hospital, the live ETA, triage card, and
          PM-RAHAT-style mock packet appear here automatically.
        </p>
      </div>
    );
  }

  const secondsLeft = getHandoverSecondsRemaining(activeHandover, nowMs);
  const packet = activeHandover.mock_packet_payload;
  const completedChecks = activeHandover.pre_arrival_checklist.filter((c) => c.done).length;

  const levelBanner =
    packet.triage_summary.level === 'L1'
      ? 'bg-red-700 text-white'
      : packet.triage_summary.level === 'L2'
        ? 'bg-amber-600 text-white'
        : 'bg-emerald-700 text-white';

  return (
    <div className="space-y-5">
      {/* Top Incoming Ambulance Strip */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="handover-select" className="text-sm font-bold uppercase text-slate-500">
              Incoming Ambulance
            </label>
            <select
              id="handover-select"
              value={activeHandover.id}
              onChange={(e) => setSelectedHandoverId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-950"
            >
              {handovers.map((h) => {
                const inc = incidents.find((i) => i.id === h.incident_id);
                return (
                  <option key={h.id} value={h.id}>
                    {inc?.incident_code ?? h.mock_packet_payload.incident_code} •{' '}
                    {h.mock_packet_payload.triage_summary.level} • ETA {h.eta_minutes}m
                  </option>
                );
              })}
            </select>
            {linkedIncident && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold uppercase text-slate-700">
                {linkedIncident.status}
              </span>
            )}
          </div>
          {linkedHospital && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
              <span>
                Receiving ER: <strong className="text-slate-900">{linkedHospital.name}</strong>
              </span>
              <SimulatedBadge label={`SIM L${linkedHospital.sim_trauma_level}`} />
              <SimulatedBadge label={`SIM ${linkedHospital.sim_pm_rahat_status}`} />
            </div>
          )}
        </div>

        {/* High-Visibility ETA Countdown */}
        <div className="flex items-center gap-3 rounded-xl bg-slate-900 px-5 py-3 text-white">
          <Clock className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="font-mono text-xs uppercase tracking-wider text-slate-400">
              Pre-Arrival ETA
            </div>
            <div className="font-mono text-2xl font-extrabold leading-tight">
              {formatCountdown(secondsLeft)}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Clean 2-Column 1080p Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Clinical Triage Card + Readiness Checklist */}
        <div className="space-y-5 lg:col-span-5">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className={`flex items-center justify-between px-4 py-3 ${levelBanner}`}>
              <h2 className="text-sm font-bold">Incoming Patient Triage</h2>
              <span className="font-mono text-sm font-extrabold">
                {packet.triage_summary.level} • Score {packet.triage_summary.score}
              </span>
            </div>

            <div className="p-4">
              <dl className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <dt className="text-xs text-slate-500">AVPU</dt>
                  <dd className="mt-0.5 font-mono text-sm font-bold text-slate-950">
                    {packet.triage_summary.avpu}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <dt className="text-xs text-slate-500">Bleeding</dt>
                  <dd className="mt-0.5 font-mono text-sm font-bold text-slate-950">
                    {packet.triage_summary.bleeding}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <dt className="text-xs text-slate-500">Airway</dt>
                  <dd className="mt-0.5 font-mono text-sm font-bold text-slate-950">
                    {packet.triage_summary.airway}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <dt className="text-xs text-slate-500">Mechanism</dt>
                  <dd className="mt-0.5 font-mono text-xs font-bold text-slate-950">
                    {packet.triage_summary.mechanism}
                  </dd>
                </div>
              </dl>

              <ul className="mt-3 space-y-1 text-sm text-slate-600">
                {packet.triage_summary.reasons.map((r) => (
                  <li key={r} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                    • {r}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-950">ER Readiness Checklist</h2>
              <span className="font-mono text-sm font-semibold text-slate-500">
                {completedChecks}/{activeHandover.pre_arrival_checklist.length} ready
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {activeHandover.pre_arrival_checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => runAction(item.id, { toggleChecklistItemId: item.id })}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                    item.done
                      ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {item.done ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-emerald-700" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <span className={item.done ? 'line-through opacity-75' : ''}>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction('ack', { acknowledgedByEr: !activeHandover.acknowledged_by_er })
                }
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  activeHandover.acknowledged_by_er
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                {activeHandover.acknowledged_by_er ? 'ER Acknowledged' : 'Acknowledge Arrival'}
              </button>

              {linkedIncident && linkedIncident.status !== 'handed_over' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => runAction('handed_over', { markHandedOver: true })}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-50"
                >
                  Mark Handed Over
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right: Clean Structured PM-RAHAT-Style Mock Packet (with Collapsible Raw JSON) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-950">
                PM-RAHAT-Style Mock Handover Packet
              </h2>
            </div>
            <SimulatedBadge variant="mock" label="PM-RAHAT-style mock packet • Not e-DAR" />
          </div>

          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm text-amber-950">
            {packet.disclaimer}
          </p>

          {/* Clean Structured Table (Readable at 1080p) */}
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="font-semibold uppercase tracking-wide text-slate-500">
                Incident Reference
              </dt>
              <dd className="mt-1 font-mono text-sm font-bold text-slate-950">
                {packet.incident_code}
              </dd>
              <p className="mt-1 text-slate-700">{packet.location_label}</p>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                GPS: {packet.crash_coordinates.lat.toFixed(4)},{' '}
                {packet.crash_coordinates.lng.toFixed(4)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="font-semibold uppercase tracking-wide text-slate-500">
                Mock Cashless Intake Context
              </dt>
              <dd className="mt-1 font-semibold text-slate-950">
                {packet.mock_cashless_intake.scheme_reference}
              </dd>
              <p className="mt-1 font-mono text-xs text-amber-900">
                {packet.mock_cashless_intake.edar_verification_status}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Crash Time: {new Date(packet.crash_timestamp_utc).toLocaleString()}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="font-semibold uppercase tracking-wide text-slate-500">
                Receiving Facility (SIMULATED)
              </dt>
              <dd className="mt-1 font-bold text-slate-950">{packet.receiving_hospital.name}</dd>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <SimulatedBadge label={`SIM L${packet.receiving_hospital.sim_trauma_level}`} />
                <SimulatedBadge label={`SIM ${packet.receiving_hospital.sim_pm_rahat_status}`} />
                {packet.receiving_hospital.capability_downgraded && (
                  <span className="inline-flex items-center rounded-full border border-red-300 bg-red-50 px-2 py-0.5 font-mono text-xs font-bold text-red-900">
                    Downgraded → EFF L{packet.receiving_hospital.effective_trauma_level}
                    {packet.receiving_hospital.missing_critical_assets?.length
                      ? ` (missing ${packet.receiving_hospital.missing_critical_assets.join(', ')})`
                      : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <dt className="font-semibold uppercase tracking-wide text-slate-500">
                2G SMS Cross-Reference
              </dt>
              <dd className="mt-1.5 break-all rounded border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-800">
                {packet.mock_cashless_intake.sms_fallback_string}
              </dd>
            </div>
          </dl>

          {/* Collapsible Raw JSON Drawer */}
          <div className="mt-4 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowRawJson((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-950"
            >
              {showRawJson ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              {showRawJson ? 'Hide Raw JSON Payload' : 'Inspect Raw JSON Payload'}
            </button>

            {showRawJson && (
              <pre className="mt-2.5 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
                {JSON.stringify(packet, null, 2)}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
