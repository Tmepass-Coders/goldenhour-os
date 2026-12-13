import type { HandoverRow } from '../types/db';

/**
 * Computes the ambulance arrival epoch (ms) anchored strictly to dispatch time
 * (`mock_packet_payload.dispatched_at`) or fallback `created_at` — NEVER `updated_at`,
 * so ER checklist toggles and acknowledgments cannot reset the live ETA countdown.
 */
export function getHandoverArrivalEpochMs(
  handover: Pick<HandoverRow, 'created_at' | 'eta_minutes' | 'mock_packet_payload'>
): number {
  const anchorIso = handover.mock_packet_payload?.dispatched_at || handover.created_at;
  const anchorMs = new Date(anchorIso).getTime();
  const safeAnchorMs = Number.isFinite(anchorMs) ? anchorMs : Date.now();
  return safeAnchorMs + Number(handover.eta_minutes) * 60 * 1000;
}

export function computeHandoverRemainingSeconds(
  dispatchedAtIso: string,
  etaMinutes: number,
  nowMs: number = Date.now()
): number {
  const anchorMs = new Date(dispatchedAtIso).getTime();
  const safeAnchorMs = Number.isFinite(anchorMs) ? anchorMs : nowMs;
  const arrivalMs = safeAnchorMs + Number(etaMinutes) * 60 * 1000;
  return Math.max(0, Math.floor((arrivalMs - nowMs) / 1000));
}

export function getHandoverSecondsRemaining(
  handover: Pick<HandoverRow, 'created_at' | 'eta_minutes' | 'mock_packet_payload'>,
  nowMs: number = Date.now()
): number {
  const arrivalMs = getHandoverArrivalEpochMs(handover);
  return Math.max(0, Math.floor((arrivalMs - nowMs) / 1000));
}

export function formatCountdown(secondsRemaining: number): string {
  if (secondsRemaining <= 0) return 'ARRIVED';
  const mins = Math.floor(secondsRemaining / 60);
  const secs = Math.floor(secondsRemaining % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
