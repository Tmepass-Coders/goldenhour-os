import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { makePublicReceipt, queueReportForReview, ReportIntakeConflict } from '../../../../lib/reportIntake';
import { getClientIp, publicReportRateLimiter } from '../../../../lib/rateLimit';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  ReportLanguage,
  TrafficRegime,
  TriageInput,
} from '../../../../types';

const VALID_AVPU = new Set<AvpuState>(['A', 'V', 'P', 'U']);
const VALID_BLEEDING = new Set<BleedingState>(['NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED']);
const VALID_AIRWAY = new Set<AirwayState>(['CLEAR', 'COMPROMISED', 'OBSTRUCTED']);
const VALID_MECHANISM = new Set<CrashMechanism>([
  'LOW_SPEED_FALL',
  'TWO_WHEELER_MODERATE',
  'HIGH_SPEED_COLLISION',
  'PEDESTRIAN_STRUCK',
  'EJECTION_OR_ROLLOVER',
]);
const VALID_TRAFFIC = new Set<TrafficRegime>(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION']);
const VALID_LANG = new Set<ReportLanguage>(['en', 'kn', 'hi']);

export async function POST(request: Request) {
  try {
    // 1. Rate-limit public submissions per IP (10 requests / 60s)
    const ip = getClientIp(request);
    const limit = publicReportRateLimiter.check(ip);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many reports from this network. Please wait ${limit.retryAfterSec}s before trying again (or dial 108 directly).`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const body = await request.json().catch(() => null);

    const crashLat = typeof body?.crashLat === 'number' ? body.crashLat : Number.NaN;
    const crashLng = typeof body?.crashLng === 'number' ? body.crashLng : Number.NaN;
    const locationLabel = typeof body?.locationLabel === 'string' ? body.locationLabel.trim() : '';
    const trafficRegime = (body?.trafficRegime ?? 'MODERATE') as TrafficRegime;
    const language = (body?.language ?? 'en') as ReportLanguage;
    const sourceMode = body?.sourceMode === 'offline_sync' ? 'offline_sync' : 'public_report';
    const clientOfflineId =
      typeof body?.clientOfflineId === 'string' && body.clientOfflineId.trim().length > 0
        ? body.clientOfflineId.trim().slice(0, 100)
        : null;

    const ti = body?.triageInput as Partial<TriageInput> | undefined;

    if (!Number.isFinite(crashLat) || crashLat < -90 || crashLat > 90) {
      return NextResponse.json({ error: 'Invalid crashLat (-90 to 90 required).' }, { status: 400 });
    }
    if (!Number.isFinite(crashLng) || crashLng < -180 || crashLng > 180) {
      return NextResponse.json({ error: 'Invalid crashLng (-180 to 180 required).' }, { status: 400 });
    }
    if (!locationLabel || locationLabel.length > 200) {
      return NextResponse.json({ error: 'Valid locationLabel (1-200 chars) is required.' }, { status: 400 });
    }
    if (!VALID_TRAFFIC.has(trafficRegime)) {
      return NextResponse.json({ error: 'Invalid trafficRegime.' }, { status: 400 });
    }
    if (!VALID_LANG.has(language)) {
      return NextResponse.json({ error: "Invalid language (must be 'en', 'kn', or 'hi')." }, { status: 400 });
    }
    if (
      !ti ||
      !VALID_AVPU.has(ti.avpu as AvpuState) ||
      !VALID_BLEEDING.has(ti.bleeding as BleedingState) ||
      !VALID_AIRWAY.has(ti.airway as AirwayState) ||
      !VALID_MECHANISM.has(ti.mechanism as CrashMechanism)
    ) {
      return NextResponse.json(
        { error: 'Invalid triageInput (avpu, bleeding, airway, mechanism).' },
        { status: 400 }
      );
    }

    const triageInput: TriageInput = {
      avpu: ti.avpu as AvpuState,
      bleeding: ti.bleeding as BleedingState,
      airway: ti.airway as AirwayState,
      mechanism: ti.mechanism as CrashMechanism,
    };

    const { incident, report, deduplicated } = await queueReportForReview(getSupabaseAdmin(), {
      crashLat, crashLng, locationLabel, triageInput, language, sourceMode, clientOfflineId,
    });
    return NextResponse.json({
      deduplicated,
      receipt: { ...makePublicReceipt(incident, report), reporterToken: report.reporter_token },
    }, { status: deduplicated ? 200 : 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof ReportIntakeConflict) return NextResponse.json({ error: err.message }, { status: 409 });
    return NextResponse.json({ error: 'Unable to submit the crash report.' }, { status: 500 });
  }
}
