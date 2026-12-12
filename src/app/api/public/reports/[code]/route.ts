import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import type { IncidentReportRow } from '../../../../../types/db';

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const reportCode = String(code ?? '').trim();
    const url = new URL(request.url);
    const token = String(url.searchParams.get('token') ?? '').trim();

    if (!reportCode || !token || token.length < 16) {
      return NextResponse.json(
        { error: 'Report code and valid receipt token are required.' },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: report, error: repErr } = await supabase
      .from('incident_reports')
      .select('*')
      .eq('report_code', reportCode)
      .maybeSingle();

    if (repErr) {
      return NextResponse.json({ error: repErr.message }, { status: 500 });
    }
    if (!report) {
      return NextResponse.json({ error: 'Report receipt not found.' }, { status: 404 });
    }

    const typedRep = report as IncidentReportRow;
    if (!tokensEqual(typedRep.reporter_token, token)) {
      return NextResponse.json({ error: 'Invalid receipt token.' }, { status: 403 });
    }

    const { data: parentInc, error: incErr } = await supabase
      .from('incidents')
      .select('incident_code, status, triage_level, report_count, sms_payload, updated_at')
      .eq('id', typedRep.incident_id)
      .single();

    if (incErr || !parentInc) {
      return NextResponse.json({ error: 'Linked incident not found.' }, { status: 404 });
    }

    // Strict least-privilege response: returns ONLY this reporter's own status receipt.
    // Never exposes hospital ER loads, other callers' reports, or ER handover packets.
    return NextResponse.json(
      {
        receipt: {
          reportCode: typedRep.report_code,
          incidentCode: parentInc.incident_code,
          incidentStatus: parentInc.status,
          triageLevel: parentInc.triage_level,
          mergedIntoExisting: typedRep.merged_into_existing,
          triggeredEscalation: typedRep.triggered_escalation,
          reportCount: parentInc.report_count,
          locationLabel: typedRep.location_label,
          smsPayload: parentInc.sms_payload,
          createdAt: typedRep.created_at,
          updatedAt: parentInc.updated_at,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error fetching report receipt.' },
      { status: 500 }
    );
  }
}
