import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireOfficial(request, ['hospital_admin', 'dispatch']);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid hospital UUID.' }, { status: 400 });
    }

    const body = await request.json();
    const { profile } = auth.official;

    // Hospital Admin can update ONLY their assigned hospital.
    if (profile.role === 'hospital_admin' && profile.hospital_id !== id) {
      return NextResponse.json(
        { error: 'Forbidden: Hospital Admin can only update their own assigned hospital.' },
        { status: 403 }
      );
    }

    // Dispatch cannot normally edit hospital capacity; allowed ONLY for demo-account simulation presets.
    if (profile.role === 'dispatch') {
      if (!profile.is_demo || body?.demoSimulation !== true) {
        return NextResponse.json(
          {
            error:
              'Forbidden: Only a Hospital Admin can update hospital capacity (Dispatch overrides restricted to demo simulation presets).',
          },
          { status: 403 }
        );
      }
    }

    const updates: Record<string, unknown> = {};

    if (body?.simErLoadPct !== undefined) {
      const load = Number(body.simErLoadPct);
      if (!Number.isInteger(load) || load < 0 || load > 100) {
        return NextResponse.json(
          { error: 'simErLoadPct must be an integer between 0 and 100.' },
          { status: 400 }
        );
      }
      updates.sim_er_load_pct = load;
    }

    if (body?.simIcuBedsAvailable !== undefined) {
      const icu = Number(body.simIcuBedsAvailable);
      if (!Number.isInteger(icu) || icu < 0 || icu > 100) {
        return NextResponse.json(
          { error: 'simIcuBedsAvailable must be an integer between 0 and 100.' },
          { status: 400 }
        );
      }
      updates.sim_icu_beds_available = icu;
    }

    if (body?.simCapabilities && typeof body.simCapabilities === 'object') {
      const c = body.simCapabilities as Record<string, unknown>;
      if (
        typeof c.ct_scan !== 'boolean' ||
        typeof c.neurosurgery !== 'boolean' ||
        typeof c.blood_bank !== 'boolean' ||
        typeof c.ot_24x7 !== 'boolean'
      ) {
        return NextResponse.json(
          { error: 'simCapabilities requires boolean ct_scan, neurosurgery, blood_bank, ot_24x7.' },
          { status: 400 }
        );
      }
      updates.sim_capabilities = {
        ct_scan: c.ct_scan,
        neurosurgery: c.neurosurgery,
        blood_bank: c.blood_bank,
        ot_24x7: c.ot_24x7,
      };
    }

    if (body?.confirmFresh === true) {
      updates.status_updated_at = new Date().toISOString();
    } else if (typeof body?.simulateStaleHours === 'number' && profile.is_demo) {
      const hrs = Math.max(0, Math.min(24, body.simulateStaleHours));
      updates.status_updated_at = new Date(Date.now() - hrs * 60 * 60 * 1000).toISOString();
    } else if (Object.keys(updates).length > 0) {
      updates.status_updated_at = new Date().toISOString();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Provide simErLoadPct, simIcuBedsAvailable, simCapabilities, or confirmFresh.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('hospitals')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ hospital: data }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error updating hospital status.' },
      { status: 500 }
    );
  }
}
