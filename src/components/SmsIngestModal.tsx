'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquareWarning, Send, X } from 'lucide-react';
import { decodeSmsPayload } from '../lib/smsPayload';
import { evaluateTriage } from '../lib/triageEngine';
import { authFetch } from '../lib/authClient';
import type { TrafficRegime } from '../types';
import type { IncidentRow } from '../types/db';

interface SmsIngestModalProps {
  open: boolean;
  onClose: () => void;
  onIngested: (result: {
    incident: IncidentRow;
    merged: boolean;
    escalated: boolean;
    reportCode: string;
  }) => void;
}

const SAMPLE_RURAL_SMS =
  'GH1|RURAL-9041|13.2620,77.5420|L1|PCC2|HOSP-NH44-SPARSH-YEL';

export function SmsIngestModal({ open, onClose, onIngested }: SmsIngestModalProps) {
  const [rawSms, setRawSms] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('FREE_FLOW');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const trimmed = rawSms.trim();
    if (!trimmed) return { ok: false as const, error: null };
    try {
      const decoded = decodeSmsPayload(trimmed);
      const triage = evaluateTriage(decoded.triageInput);
      return { ok: true as const, decoded, triage };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Malformed GH1 SMS payload.',
      };
    }
  }, [rawSms]);

  if (!open) return null;

  async function handleIngest() {
    if (!parsed.ok) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await authFetch('/api/dispatch/sms-ingest', {
        method: 'POST',
        body: JSON.stringify({
          rawSms: rawSms.trim(),
          locationLabel: locationLabel.trim(),
          trafficRegime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to ingest 2G SMS.');
      }
      onIngested({
        incident: data.incident as IncidentRow,
        merged: Boolean(data.merged),
        escalated: Boolean(data.escalated),
        reportCode: String(data.reportCode ?? ''),
      });
      setRawSms('');
      setLocationLabel('');
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'SMS ingest failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inbound 2G SMS Decoder"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-300 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <MessageSquareWarning className="h-5 w-5 text-slate-900" />
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Inbound 2G SMS Fallback Decoder
              </h2>
              <p className="text-xs text-slate-600">
                Paste a compact <code className="font-mono">GH1|...</code> SMS from an offline
                bystander or rural EMT to decode, merge/escalate, and route.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="sms-input" className="text-xs font-bold uppercase text-slate-800">
                Raw GSM-7 SMS Payload
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawSms(SAMPLE_RURAL_SMS);
                  setLocationLabel('SH-9 Rural Stretch near Doddaballapur (2G SMS)');
                  setSubmitError(null);
                }}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Load Sample Rural SMS
              </button>
            </div>
            <textarea
              id="sms-input"
              rows={2}
              value={rawSms}
              onChange={(e) => {
                setRawSms(e.target.value);
                setSubmitError(null);
              }}
              placeholder="GH1|OFF-1234|13.2620,77.5420|L1|PCC2|NONE"
              className="w-full rounded-md border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs text-slate-950"
            />
          </div>

          {/* Live Decode Preview */}
          {parsed.ok && (
            <div className="rounded-md border border-emerald-700 bg-emerald-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-950">
                  <CheckCircle2 className="h-4 w-4" /> Valid GH1 Payload Decoded
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono font-bold ${
                    parsed.triage.level === 'L1'
                      ? 'bg-red-700 text-white'
                      : parsed.triage.level === 'L2'
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-emerald-200 text-emerald-950'
                  }`}
                >
                  Recomputed: {parsed.triage.level} (Score {parsed.triage.score})
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-800">
                <div>
                  <dt className="text-slate-500">Coordinates</dt>
                  <dd className="font-mono font-semibold">
                    {parsed.decoded.lat.toFixed(4)}, {parsed.decoded.lng.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">SMS Tag / Ref</dt>
                  <dd className="font-mono font-semibold">{parsed.decoded.incidentCode}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Flags (AVPU / Bleed / Airway)</dt>
                  <dd className="font-mono font-semibold">
                    {parsed.decoded.triageInput.avpu} / {parsed.decoded.triageInput.bleeding} /{' '}
                    {parsed.decoded.triageInput.airway}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Mechanism</dt>
                  <dd className="font-mono font-semibold">
                    {parsed.decoded.triageInput.mechanism}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {!parsed.ok && parsed.error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
              Decode Error: {parsed.error}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sms-location-label"
                className="mb-1 block text-xs font-bold uppercase text-slate-700"
              >
                Optional Location Note
              </label>
              <input
                id="sms-location-label"
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g. Doddaballapur SH-9 KM 14"
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="sms-traffic"
                className="mb-1 block text-xs font-bold uppercase text-slate-700"
              >
                Traffic Assumption
              </label>
              <select
                id="sms-traffic"
                value={trafficRegime}
                onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-950"
              >
                <option value="FREE_FLOW">Free Flow (1.0x)</option>
                <option value="MODERATE">Moderate (1.25x)</option>
                <option value="PEAK_CONGESTION">Peak Congestion (1.55x)</option>
              </select>
            </div>
          </div>

          {submitError && (
            <div className="rounded-md border border-red-700 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
              {submitError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed.ok || submitting}
              onClick={handleIngest}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Ingesting & Routing...' : 'Ingest Into 108 Dispatch'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
