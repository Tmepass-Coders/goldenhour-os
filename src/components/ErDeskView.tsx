'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Clock, FileText, ShieldCheck, Square } from 'lucide-react';
import { SimulatedBadge } from './SimulatedBadge';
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

function formatCountdown(secondsRemaining: number): string {
  if (secondsRemaining <= 0) return 'ARRIVED / 00:00';
  const mins = Math.floor(secondsRemaining / 60);
  const secs = Math.floor(secondsRemaining % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
      <div className="rounded-lg border border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-bold text-slate-900">No Incoming ER Handovers</p>
        <p className="mt-1 text-xs text-slate-600">
          Confirm a hospital in <strong>2. 108 Dispatch</strong> to push a live pre-arrival alert
          and PM-RAHAT-style mock packet here.
        </p>
      </div>
    );
  }

  const arrivalEpochMs =
    new Date(activeHandover.updated_at || activeHandover.created_at).getTime() +
    Number(activeHandover.eta_minutes) * 60 * 1000;
  const secondsLeft = Math.max(0, Math.floor((arrivalEpochMs - nowMs) / 1000));
  const packet = activeHandover.mock_packet_payload;

  return (
    <div className="space-y-5">
      {/* Selector + Countdown Header */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="handover-select" className="text-xs font-bold uppercase text-slate-700">
              Incoming Ambulance:
            </label>
            <select
              id="handover-select"
              value={activeHandover.id}
              onChange={(e) => setSelectedHandoverId(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-950"
            >
              {handovers.map((h) => {
                const inc = incidents.find((i) => i.id === h.incident_id);
                const hosp = hospitals.find((x) => x.id === h.hospital_id);
                return (
                  <option key={h.id} value={h.id}>
                    {inc?.incident_code ?? 'CASE'} → {hosp?.name ?? 'Hospital'} (ETA {h.eta_minutes}m)
                  </option>
                );
              })}
            </select>
          </div>
          {linkedHospital && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <span>Receiving ER: <strong>{linkedHospital.name}</strong></span>
              <SimulatedBadge label={`SIM L${linkedHospital.sim_trauma_level}`} />
              <SimulatedBadge label={`SIM ${linkedHospital.sim_pm_rahat_status}`} />
            </div>
          )}
        </div>

        {/* Live ETA Countdown */}
        <div className="flex items-center gap-3 rounded-md border border-slate-900 bg-slate-950 px-4 py-2.5 text-white">
          <Clock className="h-5 w-5 text-slate-300" />
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Live Pre-Arrival ETA
            </div>
            <div className="font-mono text-2xl font-extrabold leading-tight">
              {formatCountdown(secondsLeft)}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-red-700 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Patient Triage Card + Pre-Arrival Checklist */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-lg border border-slate-300 bg-white p-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <h2 className="text-sm font-bold text-slate-950">Incoming Patient Triage Card</h2>
              <span
                className={`rounded px-2.5 py-0.5 font-mono text-xs font-bold ${
                  packet.triage_summary.level === 'L1'
                    ? 'bg-red-700 text-white'
                    : packet.triage_summary.level === 'L2'
                      ? 'bg-amber-100 text-amber-950'
                      : 'bg-emerald-100 text-emerald-950'
                }`}
              >
                {packet.triage_summary.level} • SCORE {packet.triage_summary.score}
              </span>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <dt className="text-slate-500">AVPU</dt>
                <dd className="font-mono font-bold text-slate-950">{packet.triage_summary.avpu}</dd>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <dt className="text-slate-500">Bleeding</dt>
                <dd className="font-mono font-bold text-slate-950">
                  {packet.triage_summary.bleeding}
                </dd>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <dt className="text-slate-500">Airway</dt>
                <dd className="font-mono font-bold text-slate-950">{packet.triage_summary.airway}</dd>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2">
                <dt className="text-slate-500">Mechanism</dt>
                <dd className="font-mono font-bold text-slate-950">
                  {packet.triage_summary.mechanism}
                </dd>
              </div>
            </dl>

            <ul className="mt-3 space-y-1 text-xs text-slate-700">
              {packet.triage_summary.reasons.map((r) => (
                <li key={r} className="rounded bg-slate-50 px-2 py-1">
                  • {r}
                </li>
              ))}
            </ul>
          </section>

          {/* Interactive Pre-Arrival Checklist */}
          <section className="rounded-lg border border-slate-300 bg-white p-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <h2 className="text-sm font-bold text-slate-950">ER Pre-Arrival Readiness Checklist</h2>
              <span className="font-mono text-xs text-slate-600">
                {activeHandover.pre_arrival_checklist.filter((c) => c.done).length}/
                {activeHandover.pre_arrival_checklist.length} Ready
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {activeHandover.pre_arrival_checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => runAction(item.id, { toggleChecklistItemId: item.id })}
                  className={`flex w-full items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                    item.done
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {item.done ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-emerald-700" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <span className={item.done ? 'line-through opacity-80' : ''}>{item.label}</span>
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
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2.5 text-xs font-bold ${
                  activeHandover.acknowledged_by_er
                    ? 'border border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'bg-slate-950 text-white hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                {activeHandover.acknowledged_by_er
                  ? 'ER Acknowledged (Click to Undo)'
                  : 'Acknowledge Incoming Patient'}
              </button>

              {linkedIncident && linkedIncident.status !== 'handed_over' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => runAction('handed_over', { markHandedOver: true })}
                  className="rounded-md border border-slate-900 bg-white px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100"
                >
                  Mark Handed Over
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right: PM-RAHAT-Style Mock Handover Packet */}
        <section className="rounded-lg border border-slate-300 bg-white p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-800" />
              <h2 className="text-sm font-bold text-slate-950">
                PM-RAHAT-Style Pre-Arrival Mock Packet
              </h2>
            </div>
            <SimulatedBadge variant="mock" />
          </div>

          <div className="mt-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            {packet.disclaimer}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 p-3 text-xs">
              <p className="font-bold uppercase text-slate-500">Incident Reference</p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-950">
                {packet.incident_code}
              </p>
              <p className="mt-1 text-slate-700">{packet.location_label}</p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                GPS: {packet.crash_coordinates.lat.toFixed(4)},{' '}
                {packet.crash_coordinates.lng.toFixed(4)}
              </p>
            </div>

            <div className="rounded-md border border-slate-200 p-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold uppercase text-slate-500">Mock Cashless Intake</p>
                <SimulatedBadge variant="mock" label="MOCK" />
              </div>
              <p className="mt-1 font-semibold text-slate-950">
                {packet.mock_cashless_intake.scheme_reference}
              </p>
              <p className="mt-1 font-mono text-[11px] text-amber-900">
                Status: {packet.mock_cashless_intake.edar_verification_status}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                Timestamp (UTC): {new Date(packet.crash_timestamp_utc).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-1.5 text-xs font-bold uppercase text-slate-700">
              Structured Mock Packet Payload (JSON Preview)
            </p>
            <pre className="max-h-72 overflow-auto rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-[11px] text-slate-900">
              {JSON.stringify(packet, null, 2)}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
