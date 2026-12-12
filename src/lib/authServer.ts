import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from './supabaseAdmin';
import type { OfficialRole } from '../types';
import type { OfficialProfileRow } from '../types/db';

export const ACCESS_TOKEN_COOKIE = 'gh_access_token';
export const REFRESH_TOKEN_COOKIE = 'gh_refresh_token';

export function getSupabaseAnonServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function setAuthCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken: string
): void {
  const isProd = process.env.NODE_ENV === 'production';
  response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 60 * 60 * 8, // 8 hours
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function extractAccessToken(request?: Request): Promise<string | null> {
  if (request) {
    const authHeader = request.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length > 10) return token;
    }
  }
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
}

export interface VerifiedOfficial {
  userId: string;
  profile: OfficialProfileRow;
  accessToken: string;
}

export type AuthResult =
  | { ok: true; official: VerifiedOfficial }
  | { ok: false; response: NextResponse };

/**
 * Verifies the caller's Supabase JWT server-side using Supabase Auth (getUser)
 * and loads their official_profiles role & hospital scope.
 */
export async function requireOfficial(
  request: Request,
  allowedRoles?: OfficialRole[]
): Promise<AuthResult> {
  const token = await extractAccessToken(request);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required. Sign in at /ops/login.' },
        { status: 401 }
      ),
    };
  }

  const admin = getSupabaseAdmin();
  const { data: userData, error: userErr } = await admin.auth.getUser(token);

  if (userErr || !userData?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid or expired session token. Please sign in again.' },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profErr } = await admin
    .from('official_profiles')
    .select('*')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (profErr) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Failed to verify official profile: ${profErr.message}` },
        { status: 500 }
      ),
    };
  }

  if (!profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authenticated account is not provisioned in official_profiles.' },
        { status: 403 }
      ),
    };
  }

  const typedProfile = profile as OfficialProfileRow;
  if (allowedRoles && !allowedRoles.includes(typedProfile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Forbidden: role '${typedProfile.role}' is not permitted for this action (requires ${allowedRoles.join(' or ')}).`,
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    official: {
      userId: userData.user.id,
      profile: typedProfile,
      accessToken: token,
    },
  };
}

export function getHomePathForRole(role: OfficialRole): string {
  switch (role) {
    case 'dispatch':
      return '/ops/dispatch';
    case 'er_desk':
      return '/ops/er';
    case 'hospital_admin':
      return '/ops/hospital';
  }
}
