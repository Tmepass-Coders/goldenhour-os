'use client';

import { getSupabaseBrowserClient } from './supabaseClient';
import type { OfficialRole } from '../types';
import type { HospitalRow, OfficialProfileRow } from '../types/db';

export interface MePayload {
  profile: OfficialProfileRow;
  hospital: HospitalRow | null;
  session?: {
    access_token: string;
    refresh_token: string;
  };
}

export function getRoleHomePath(role: OfficialRole): string {
  switch (role) {
    case 'dispatch':
      return '/ops/dispatch';
    case 'er_desk':
      return '/ops/er';
    case 'hospital_admin':
      return '/ops/hospital';
  }
}

export async function hydrateBrowserSupabaseSession(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) {
    throw new Error(`Failed to activate Realtime auth session: ${error.message}`);
  }
}

export async function loginWithDemoRole(role: OfficialRole): Promise<OfficialProfileRow> {
  const res = await fetch('/api/auth/demo-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Demo login failed.');
  }
  await hydrateBrowserSupabaseSession(data.session.access_token, data.session.refresh_token);
  return data.profile as OfficialProfileRow;
}

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<OfficialProfileRow> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Sign in failed.');
  }
  await hydrateBrowserSupabaseSession(data.session.access_token, data.session.refresh_token);
  return data.profile as OfficialProfileRow;
}

export async function logoutOfficial(): Promise<void> {
  try {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
  } catch {
    // ignore client signout errors if env not loaded
  }
  await fetch('/api/auth/logout', { method: 'POST' });
}

/**
 * Wrapper around fetch() that attaches the Supabase access token as Bearer header
 * in addition to the HttpOnly cookie so server routes always verify the active JWT.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    const supabase = getSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  } catch {
    // fallback to HttpOnly cookie
  }
  return fetch(input, { ...init, headers });
}

export async function fetchCurrentOfficial(): Promise<MePayload | null> {
  const res = await authFetch('/api/auth/me', { method: 'GET' });
  if (res.status === 401 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to verify current session.');
  }
  const payload = (await res.json()) as MePayload;
  if (payload.session?.access_token && payload.session?.refresh_token) {
    try {
      await hydrateBrowserSupabaseSession(
        payload.session.access_token,
        payload.session.refresh_token
      );
    } catch {
      // Non-fatal: HttpOnly cookies remain refreshed even if browser Realtime hydration fails
    }
  }
  return payload;
}
