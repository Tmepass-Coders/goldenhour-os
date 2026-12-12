import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid hospital UUID.' }, { status: 400 });
    }

    const body = await request.json();
    const updates: Record<string, number> = {};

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

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Provide simErLoadPct and/or simIcuBedsAvailable.' },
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
      { error: err instanceof Error ? err.message : 'Unexpected error updating hospital load.' },
      { status: 500 }
    );
  }
}
