import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { SEED_HOSPITALS } from '../../../../../supabase/seed';
import type { HospitalRow } from '../../../../types/db';

/**
 * POST /api/hospitals/reset-demo
 * Resets all 12 corridor hospitals' SIMULATED capacity, capability toggles, and
 * freshness timestamps back to their seeded baseline (preserving hospital UUIDs).
 * Strictly gated to authenticated demo dispatch / hospital_admin accounts.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireOfficial(request, ['dispatch', 'hospital_admin']);
    if (!auth.ok) return auth.response;

    if (!auth.official.profile.is_demo) {
      return NextResponse.json(
        { error: 'Demo corridor reset is restricted to judge demo accounts.' },
        { status: 403 }
      );
    }

    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const updatePromises = SEED_HOSPITALS.map((h) =>
      supabase
        .from('hospitals')
        .update({
          sim_trauma_level: h.sim_trauma_level,
          sim_pm_rahat_status: h.sim_pm_rahat_status,
          sim_er_load_pct: h.sim_er_load_pct,
          sim_icu_beds_available: h.sim_icu_beds_available,
          sim_capabilities: h.sim_capabilities,
          status_updated_at: nowIso,
        })
        .eq('code', h.code)
    );

    const results = await Promise.all(updatePromises);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return NextResponse.json(
        { error: `Failed resetting corridor hospitals: ${failed.error.message}` },
        { status: 500 }
      );
    }

    const { data: hospitals, error: fetchErr } = await supabase
      .from('hospitals')
      .select('*')
      .order('code', { ascending: true });

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    return NextResponse.json(
      { reset: true, count: (hospitals ?? []).length, hospitals: (hospitals ?? []) as HospitalRow[] },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected demo reset error.' },
      { status: 500 }
    );
  }
}
