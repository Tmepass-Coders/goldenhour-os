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

const ROLE_META: Record<OfficialProfileRow['role'], { label: string; pillClass: string }> = {
  dispatch: {
    label: '108 Dispatch',
    pillClass: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  er_desk: {
    label: 'Receiving ER Desk',
    pillClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  hospital_admin: {
    label: 'Hospital Admin',
    pillClass: 'border-blue-300 bg-blue-50 text-blue-900',
  },
};

export function OpsHeader({ profile, hospital, rightSlot }: OpsHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const meta = ROLE_META[profile.role];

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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between lg:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white transition-colors hover:bg-slate-800"
            title="GoldenHour OS Home"
          >
            <Activity className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-950">
                GoldenHour OS
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.pillClass}`}
              >
                <ShieldCheck className="h-3 w-3" />
                {meta.label}
              </span>
              {profile.is_demo && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                  Demo session
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500">
              {hospital ? `Scoped to ${hospital.name} (RLS)` : 'Bengaluru North/NW Corridor'} •{' '}
              {profile.full_name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}

          <Link
            href="/ops/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
          >
            <SwitchCamera className="h-3.5 w-3.5" />
            Switch Role
          </Link>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </div>
    </header>
  );
}
