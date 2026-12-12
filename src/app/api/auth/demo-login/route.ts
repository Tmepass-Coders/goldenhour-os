import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { getSupabaseAnonServer, setAuthCookies } from '../../../../lib/authServer';
import type { OfficialRole } from '../../../../types';

const DEMO_ENV_MAP: Record<OfficialRole, { emailKey: string; passwordKey: string }> = {
  dispatch: {
    emailKey: 'DEMO_DISPATCH_EMAIL',
    passwordKey: 'DEMO_DISPATCH_PASSWORD',
  },
  er_desk: {
    emailKey: 'DEMO_ER_EMAIL',
    passwordKey: 'DEMO_ER_PASSWORD',
  },
  hospital_admin: {
    emailKey: 'DEMO_HOSPITAL_ADMIN_EMAIL',
    passwordKey: 'DEMO_HOSPITAL_ADMIN_PASSWORD',
  },
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const role = String(body?.role ?? '') as OfficialRole;

    const envSpec = DEMO_ENV_MAP[role];
    if (!envSpec) {
      return NextResponse.json(
        { error: "Invalid demo role. Must be 'dispatch', 'er_desk', or 'hospital_admin'." },
        { status: 400 }
      );
    }

    const email = process.env[envSpec.emailKey]?.trim();
    const password = process.env[envSpec.passwordKey];

    if (!email || !password) {
      return NextResponse.json(
        {
          error: `Demo login for '${role}' is not configured on the server (${envSpec.emailKey} / ${envSpec.passwordKey} missing).`,
        },
        { status: 503 }
      );
    }

    const anonClient = getSupabaseAnonServer();
    const { data, error } = await anonClient.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      return NextResponse.json(
        {
          error:
            'Demo account sign-in failed. Confirm you ran `npm run seed:demo` after running `002_auth_and_upgrades.sql`.',
        },
        { status: 503 }
      );
    }

    const admin = getSupabaseAdmin();
    const { data: profile, error: profErr } = await admin
      .from('official_profiles')
      .select('*')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (profErr || !profile) {
      return NextResponse.json(
        { error: 'Demo user profile missing in official_profiles. Run `npm run seed:demo`.' },
        { status: 503 }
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
      { error: err instanceof Error ? err.message : 'Unexpected demo login error.' },
      { status: 500 }
    );
  }
}
