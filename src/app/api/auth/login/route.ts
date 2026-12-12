import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { getSupabaseAnonServer, setAuthCookies } from '../../../../lib/authServer';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const anonClient = getSupabaseAnonServer();
    const { data, error } = await anonClient.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: profile, error: profErr } = await admin
      .from('official_profiles')
      .select('*')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }
    if (!profile) {
      return NextResponse.json(
        { error: 'Account has no assigned role in official_profiles.' },
        { status: 403 }
      );
    }

    const response = NextResponse.json(
      {
        profile,
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      },
      { status: 200 }
    );
    setAuthCookies(response, data.session.access_token, data.session.refresh_token);
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected login error.' },
      { status: 500 }
    );
  }
}
