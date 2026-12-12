import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  getSupabaseAnonServer,
  REFRESH_TOKEN_COOKIE,
  requireOfficial,
  setAuthCookies,
} from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import type { HospitalRow, OfficialProfileRow } from '../../../../types/db';

async function loadHospitalForProfile(profile: OfficialProfileRow): Promise<HospitalRow | null> {
  if (!profile.hospital_id) return null;
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from('hospitals')
    .select('*')
    .eq('id', profile.hospital_id)
    .maybeSingle();
  return (data as HospitalRow | null) ?? null;
}

export async function GET(request: Request) {
  const auth = await requireOfficial(request);
  if (auth.ok) {
    const { profile } = auth.official;
    const hospital = await loadHospitalForProfile(profile);
    return NextResponse.json({ profile, hospital }, { status: 200 });
  }

  // Silent refresh when the 1h Supabase access token expires while gh_refresh_token cookie is valid
  if (auth.response.status === 401) {
    try {
      const cookieStore = await cookies();
      const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
      if (refreshToken && refreshToken.length > 10) {
        const anonClient = getSupabaseAnonServer();
        const { data, error } = await anonClient.auth.refreshSession({
          refresh_token: refreshToken,
        });

        if (!error && data.session && data.user) {
          const admin = getSupabaseAdmin();
          const { data: profileData, error: profErr } = await admin
            .from('official_profiles')
            .select('*')
            .eq('user_id', data.user.id)
            .maybeSingle();

          if (!profErr && profileData) {
            const profile = profileData as OfficialProfileRow;
            const hospital = await loadHospitalForProfile(profile);
            const response = NextResponse.json(
              {
                profile,
                hospital,
                session: {
                  access_token: data.session.access_token,
                  refresh_token: data.session.refresh_token,
                },
              },
              { status: 200 }
            );
            setAuthCookies(response, data.session.access_token, data.session.refresh_token);
            return response;
          }
        }
      }
    } catch {
      // Fall through to original 401 response
    }
  }

  return auth.response;
}
