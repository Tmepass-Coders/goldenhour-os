'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, MapPin, RefreshCw, Send, WifiOff } from 'lucide-react';
import { evaluateTriage } from '../lib/triageEngine';
import { rankHospitalsForCrash } from '../lib/routingEngine';
import { decodeSmsPayload, encodeSmsPayload } from '../lib/smsPayload';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  OfflineIncidentPayload,
  QueuedIncidentItem,
  TrafficRegime,
  TriageInput,
} from '../types';
import type { HospitalRow } from '../types/db';

interface EmtViewProps {
  hospitals: HospitalRow[];
  isOfflineEffective: boolean;
  pendingQueue: QueuedIncidentItem[];
  onSubmitLive: (payload: {
    crashLat: number;
    crashLng: number;
    locationLabel: string;
    trafficRegime: TrafficRegime;
    triageInput: TriageInput;
  }) => Promise<void>;
  onEnqueueOffline: (payload: OfflineIncidentPayload) => void;
  onFlushQueue: () => Promise<void>;
  flushingQueue: boolean;
}

const LOCATION_QUICK_PICKS = [
  { label: 'Avalahalli Main Rd (13.1365, 77.5646)', lat: 13.1365, lng: 77.5646 },
  { label: 'NH-44 Kogilu Cross (13.1060, 77.6040)', lat: 13.106, lng: 77.604 },
  { label: 'NH-44 Hebbal Flyover (13.0480, 77.5920)', lat: 13.048, lng: 77.592 },
  { label: 'NH-48 Chikkabanavara (13.0710, 77.5080)', lat: 13.071, lng: 77.508 },
  { label: 'SH-9 Rural Dead Zone (13.2620, 77.5420)', lat: 13.262, lng: 77.542 },
];

export function EmtView({
  hospitals,
  isOfflineEffective,
  pendingQueue,
  onSubmitLive,
  onEnqueueOffline,
  onFlushQueue,
  flushingQueue,
}: EmtViewProps) {
  const [avpu, setAvpu] = useState<AvpuState>('A');
  const [bleeding, setBleeding] = useState<BleedingState>('NONE');
  const [airway, setAirway] = useState<AirwayState>('CLEAR');
  const [mechanism, setMechanism] = useState<CrashMechanism>('TWO_WHEELER_MODERATE');
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [crashLat, setCrashLat] = useState(13.1365);
  const [crashLng, setCrashLng] = useState(77.5646);
  const [locationLabel, setLocationLabel] = useState('Avalahalli Main Rd, Bengaluru');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const triageInput: TriageInput = useMemo(
    () => ({ avpu, bleeding, airway, mechanism }),
    [avpu, bleeding, airway, mechanism]
  );

  const triagePreview = useMemo(() => evaluateTriage(triageInput), [triageInput]);

  const localRoutePreview = useMemo(() => {
    if (hospitals.length === 0) return null;
    return rankHospitalsForCrash({
      crashLat,
      crashLng,
      triageInput,
      hospitals,
      trafficRegime,
    });
  }, [crashLat, crashLng, triageInput, hospitals, trafficRegime]);

  const smsString = useMemo(
    () =>
      encodeSmsPayload({
        incidentCode: 'GH-PREVIEW',
        lat: crashLat,
        lng: crashLng,
        triageLevel: triagePreview.level,
        triageInput,
        recommendedHospitalCode: localRoutePreview?.recommendedHospital.hospital.code,
      }),
    [crashLat, crashLng, triagePreview.level, triageInput, localRoutePreview]
  );

  const decodedPreview = useMemo(() => {
    try {
      return decodeSmsPayload(smsString);
    } catch {
      return null;
    }
  }, [smsString]);

  function handleUseBrowserGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({ type: 'err', text: 'Browser geolocation not supported on this device.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCrashLat(Number(pos.coords.latitude.toFixed(4)));
        setCrashLng(Number(pos.coords.longitude.toFixed(4)));
        setLocationLabel('Device GPS Capture');
        setFeedback({ type: 'ok', text: 'GPS coordinates captured.' });
      },
      () => {
        setFeedback({
          type: 'err',
          text: 'GPS permission denied. Using corridor quick-pick coordinates.',
        });
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  async function handleCopySms() {
    try {
      await navigator.clipboard.writeText(smsString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback({ type: 'err', text: 'Clipboard blocked. Select and copy the SMS string manually.' });
    }
  }

  async function handleSubmit() {
    setFeedback(null);

    if (isOfflineEffective) {
      const clientOfflineId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `off-${Date.now()}`;
      const sms = encodeSmsPayload({
        incidentCode: `OFF-${clientOfflineId.slice(0, 6).toUpperCase()}`,
        lat: crashLat,
        lng: crashLng,
        triageLevel: triagePreview.level,
        triageInput,
        recommendedHospitalCode: localRoutePreview?.recommendedHospital.hospital.code,
      });

      onEnqueueOffline({
        clientOfflineId,
        createdAt: new Date().toISOString(),
        crashLat,
        crashLng,
        locationLabel,
        trafficRegime,
        triageInput,
        smsPayload: sms,
      });
      setFeedback({
        type: 'ok',
        text: 'Saved to local offline queue. Copy the SMS fallback string or reconnect to auto-sync.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitLive({
        crashLat,
        crashLng,
        locationLabel,
        trafficRegime,
        triageInput,
      });
      setFeedback({
        type: 'ok',
        text: 'Incident triaged and transmitted to 108 Dispatch Console.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to transmit incident.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const levelBadgeStyle =
    triagePreview.level === 'L1'
      ? 'border-red-800 bg-red-700 text-white'
      : triagePreview.level === 'L2'
        ? 'border-amber-700 bg-amber-100 text-amber-950'
        : 'border-emerald-800 bg-emerald-100 text-emerald-950';

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: 1-Tap Deterministic Triage Form */}
      <section className="space-y-5 rounded-lg border border-slate-300 bg-white p-4 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">EMT 15-Second Deterministic Triage</h2>
            <p className="text-xs text-slate-600">
              Rule-based clinical classification (no LLM hallucination risk).
            </p>
          </div>
          <span className={`rounded-md border px-3 py-1 font-mono text-sm font-bold ${levelBadgeStyle}`}>
            {triagePreview.level} • SCORE {triagePreview.score}
          </span>
        </div>

        {isOfflineEffective && (
          <div className="flex items-start gap-2.5 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">Offline Dead-Zone Mode Active</p>
              <p>
                Triage runs 100% locally. Submitting stores the case in the idempotent offline queue
                and generates a &lt;160-char SMS fallback string.
              </p>
            </div>
          </div>
        )}

        {/* 1. AVPU */}
        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-800">
            1. Consciousness (AVPU)
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['A', 'Alert (0)'],
                ['V', 'Voice (+2)'],
                ['P', 'Pain (L1 Flag)'],
                ['U', 'Unresponsive (L1)'],
              ] as Array<[AvpuState, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAvpu(val)}
                className={`rounded-md border px-3 py-3 text-left text-xs font-bold transition-colors ${
                  avpu === val
                    ? val === 'P' || val === 'U'
                      ? 'border-red-900 bg-red-700 text-white'
                      : 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="font-mono text-sm">{val}</div>
                <div className="mt-0.5 font-normal opacity-90">{label}</div>
              </button>
            ))}
          </div>
        </fieldset>

        {/* 2. Bleeding */}
        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-800">
            2. Hemorrhage / Bleeding
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                ['NONE', 'None (0)'],
                ['CONTROLLED', 'Controlled (+2)'],
                ['SEVERE_UNCONTROLLED', 'Severe / Uncontrolled (L1 Flag)'],
              ] as Array<[BleedingState, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBleeding(val)}
                className={`rounded-md border px-3 py-3 text-left text-xs font-bold transition-colors ${
                  bleeding === val
                    ? val === 'SEVERE_UNCONTROLLED'
                      ? 'border-red-900 bg-red-700 text-white'
                      : 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {/* 3. Airway */}
        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-800">
            3. Airway Status
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                ['CLEAR', 'Clear (0)'],
                ['COMPROMISED', 'Compromised (L1 Flag)'],
                ['OBSTRUCTED', 'Obstructed (L1 Flag)'],
              ] as Array<[AirwayState, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAirway(val)}
                className={`rounded-md border px-3 py-3 text-left text-xs font-bold transition-colors ${
                  airway === val
                    ? val !== 'CLEAR'
                      ? 'border-red-900 bg-red-700 text-white'
                      : 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {/* 4. Mechanism */}
        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-800">
            4. Crash Mechanism
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                ['LOW_SPEED_FALL', 'Low-Speed Fall (+0)'],
                ['TWO_WHEELER_MODERATE', 'Two-Wheeler Moderate (+1)'],
                ['HIGH_SPEED_COLLISION', 'High-Speed Highway Collision (+2)'],
                ['PEDESTRIAN_STRUCK', 'Pedestrian Struck (+3)'],
                ['EJECTION_OR_ROLLOVER', 'Ejection / Rollover (+3)'],
              ] as Array<[CrashMechanism, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMechanism(val)}
                className={`rounded-md border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  mechanism === val
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {/* Location & Traffic */}
        <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
              5. Crash Location &amp; Traffic Regime
            </span>
            <button
              type="button"
              onClick={handleUseBrowserGps}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <MapPin className="h-3.5 w-3.5" /> Use Device GPS
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Corridor Quick-Pick"
              value={`${crashLat},${crashLng}`}
              onChange={(e) => {
                const chosen = LOCATION_QUICK_PICKS.find(
                  (p) => `${p.lat},${p.lng}` === e.target.value
                );
                if (chosen) {
                  setCrashLat(chosen.lat);
                  setCrashLng(chosen.lng);
                  setLocationLabel(chosen.label);
                }
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
            >
              {LOCATION_QUICK_PICKS.map((p) => (
                <option key={p.label} value={`${p.lat},${p.lng}`}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Traffic Regime"
              value={trafficRegime}
              onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
            >
              <option value="FREE_FLOW">Traffic: Free Flow (1.0x)</option>
              <option value="MODERATE">Traffic: Moderate (1.25x)</option>
              <option value="PEAK_CONGESTION">Traffic: Peak Congestion (1.55x)</option>
            </select>
          </div>

          <input
            type="text"
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            placeholder="Location description"
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
          />
        </div>

        {feedback && (
          <div
            className={`rounded-md border px-3 py-2 text-xs font-semibold ${
              feedback.type === 'ok'
                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                : 'border-red-700 bg-red-50 text-red-950'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          {submitting
            ? 'Transmitting to 108 Dispatch...'
            : isOfflineEffective
              ? 'Save to Offline Queue + Generate SMS'
              : 'Transmit Triage to 108 Dispatch'}
        </button>
      </section>

      {/* Right: Deterministic Reasoning, SMS Fallback & Offline Queue */}
      <aside className="space-y-5 lg:col-span-5">
        {/* Deterministic Triage Audit */}
        <div className="rounded-lg border border-slate-300 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-950">Deterministic Triage Output</h3>
          <p className="mt-1 text-xs text-slate-600">
            Required Facility Tier: <strong>Level {triagePreview.requiredTraumaLevel}</strong> or higher
          </p>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-800">
            {triagePreview.reasons.map((reason) => (
              <li
                key={reason}
                className={`rounded border px-2.5 py-1.5 ${
                  reason.startsWith('RED FLAG')
                    ? 'border-red-300 bg-red-50 font-semibold text-red-950'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                {reason}
              </li>
            ))}
          </ul>
        </div>

        {/* Copyable SMS Fallback String */}
        <div className="rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">Rural SMS Fallback Payload</h3>
            <span className="font-mono text-[11px] text-slate-600">{smsString.length}/160 chars</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Single-segment GSM-7 string for 2G/no-data highway stretches.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <code className="block flex-1 overflow-x-auto rounded border border-slate-300 bg-slate-100 p-2.5 font-mono text-xs text-slate-950">
              {smsString}
            </code>
            <button
              type="button"
              onClick={handleCopySms}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-900 bg-white px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {decodedPreview && (
            <p className="mt-2 font-mono text-[11px] text-slate-600">
              Verified decode: {decodedPreview.triageLevel} | {decodedPreview.lat.toFixed(4)},
              {decodedPreview.lng.toFixed(4)} | {decodedPreview.recommendedHospitalCode ?? 'NONE'}
            </p>
          )}
        </div>

        {/* Offline Queue */}
        <div className="rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">
              Offline Queue ({pendingQueue.length} Pending)
            </h3>
            <button
              type="button"
              disabled={flushingQueue || pendingQueue.length === 0 || isOfflineEffective}
              onClick={onFlushQueue}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${flushingQueue ? 'animate-spin' : ''}`} />
              {flushingQueue ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>

          {pendingQueue.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              No unsynced offline cases. Toggle offline mode or trigger Preset 2 to test.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {pendingQueue.map((item) => (
                <li
                  key={item.payload.clientOfflineId}
                  className="rounded border border-amber-300 bg-amber-50 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-950">
                    <span>{item.payload.locationLabel}</span>
                    <span className="font-mono text-[10px] text-amber-900">
                      Attempts: {item.attempts}
                    </span>
                  </div>
                  <code className="mt-1 block truncate font-mono text-[10px] text-slate-700">
                    {item.payload.smsPayload}
                  </code>
                  {item.lastError && (
                    <p className="mt-1 text-[11px] text-red-700">Last error: {item.lastError}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
