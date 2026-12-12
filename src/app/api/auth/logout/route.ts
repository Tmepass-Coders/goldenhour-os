import { NextResponse } from 'next/server';
import { clearAuthCookies } from '../../../../lib/authServer';

export async function POST() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  clearAuthCookies(response);
  return response;
}
