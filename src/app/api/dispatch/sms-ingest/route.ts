import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { decodeSmsPayload } from '../../../../lib/smsPayload';
import { queueReportForReview, ReportIntakeConflict } from '../../../../lib/reportIntake';

export async function POST(request: Request) {
  try {
    const auth = await requireOfficial(request, ['dispatch']);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const rawSms = typeof body?.rawSms === 'string' ? body.rawSms.trim() : '';
    if (!rawSms || rawSms.length > 160) {
      return NextResponse.json({ error: 'Provide a single-segment GH1 SMS code.' }, { status: 400 });
    }

    let decoded;
    try {
      decoded = decodeSmsPayload(rawSms);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Malformed GH1 SMS payload.' },
        { status: 400 },
      );
    }

    const customLabel = typeof body?.locationLabel === 'string' ? body.locationLabel.trim() : '';
    const { incident, report } = await queueReportForReview(getSupabaseAdmin(), {
      crashLat: decoded.lat,
      crashLng: decoded.lng,
      locationLabel: customLabel.slice(0, 200) || `2G SMS (${decoded.lat.toFixed(4)}, ${decoded.lng.toFixed(4)})`,
      triageInput: decoded.triageInput,
      language: 'en',
      sourceMode: 'sms_fallback',
      clientOfflineId: null,
    });
    return NextResponse.json({
      incident,
      merged: report.merged_into_existing,
      escalated: report.triggered_escalation,
      reportCode: report.report_code,
    }, { status: report.merged_into_existing ? 200 : 201 });
  } catch (err) {
    if (err instanceof ReportIntakeConflict) return NextResponse.json({ error: err.message }, { status: 409 });
    return NextResponse.json({ error: 'Unable to queue the decoded SMS.' }, { status: 500 });
  }
}
