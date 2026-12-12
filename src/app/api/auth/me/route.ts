import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export async function GET(request: Request) {
  const auth = await requireOfficial(request);
  if (!auth.ok) return auth.response;

  const { profile } = auth.official;
  let hospital = null;

  if (profile.hospital_id) {
    const admin = getSupabaseAdmin();
    const { data } = await admin
      .from('hospitals')
      .select('*')
      .eq('id', profile.hospital_id)
      .maybeSingle();
    hospital = data ?? null;
  }

  return NextResponse.json({ profile, hospital }, { status: 200 });
}
