'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Activity, LogOut, ShieldCheck, SwitchCamera } from 'lucide-react';
import { logoutOfficial } from '../lib/authClient';
import type { HospitalRow, OfficialProfileRow } from '../types/db';

interface OpsHeaderProps {
  profile: OfficialProfileRow;
  hospital: HospitalRow | null;
  rightSlot?: React.ReactNode;
}

const ROLE_LABELS: Record<OfficialProfileRow['role'], string> = {
  dispatch: '108 DISPATCH CONSOLE',
  er_desk: 'RECEIVING ER DESK',
  hospital_admin: 'HOSPITAL ADMIN',
};

export function OpsHeader({ profile, hospital, rightSlot }: OpsHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logoutOfficial();
      router.push('/ops/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-white"
            title="GoldenHour OS Home"
          >
            <Activity className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-950">
                GoldenHour OS
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-900">
                <ShieldCheck className="h-3 w-3" />
                {ROLE_LABELS[profile.role]}
              </span>
              {profile.is_demo && (
                <span className="rounded border border-amber-600 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                  JUDGE DEMO ACCOUNT
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Signed in as <strong>{profile.full_name}</strong>
              {hospital ? ` • Scoped to ${hospital.name}` : ' • Bengaluru North/NW Corridor'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}

          <Link
            href="/ops/login"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <SwitchCamera className="h-3.5 w-3.5" />
            Switch Role
          </Link>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-900 bg-slate-950 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? 'Signing Out...' : 'Sign Out'}
          </button>
        </div>
      </div>
    </header>
  );
}
