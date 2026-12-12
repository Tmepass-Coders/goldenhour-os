'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Building2, KeyRound, Radio, Stethoscope } from 'lucide-react';
import { getRoleHomePath, loginWithDemoRole } from '../lib/authClient';
import type { OfficialRole } from '../types';

export function JudgeDemoBar() {
  const router = useRouter();
  const [loadingRole, setLoadingRole] = useState<OfficialRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoClick(role: OfficialRole) {
    setError(null);
    setLoadingRole(role);
    try {
      const profile = await loginWithDemoRole(role);
      router.push(getRoleHomePath(profile.role));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoadingRole(null);
    }
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-slate-800" />
          <h3 className="text-sm font-bold text-slate-950">
            Evaluator / Judge Demo Access (No Sign-Up Required)
          </h3>
        </div>
        <span className="rounded border border-emerald-700 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-900">
          REAL SUPABASE AUTH + RLS
        </span>
      </div>
      <p className="mt-2 text-xs text-slate-600">
        One click signs into a pre-seeded role-scoped Supabase Auth account via a server-only API
        route (no credentials in client code). Database Row-Level Security isolates each role.
      </p>

      {error && (
        <div className="mt-3 rounded-md border border-red-700 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
          {error}
        </div>
      )}

      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('dispatch')}
          className="flex flex-col items-start rounded-md border border-slate-900 bg-slate-950 p-3 text-left text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Radio className="h-4 w-4" />
            {loadingRole === 'dispatch' ? 'Signing in...' : 'Demo as 108 Dispatcher'}
          </div>
          <span className="mt-1 text-[11px] text-slate-300">
            All corridor incidents, map &amp; ETDC routing
          </span>
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('er_desk')}
          className="flex flex-col items-start rounded-md border border-slate-300 bg-white p-3 text-left text-slate-950 hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Stethoscope className="h-4 w-4 text-emerald-800" />
            {loadingRole === 'er_desk' ? 'Signing in...' : 'Demo as Sparsh ER Desk'}
          </div>
          <span className="mt-1 text-[11px] text-slate-600">
            Scoped strictly to Sparsh Yelahanka handovers
          </span>
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('hospital_admin')}
          className="flex flex-col items-start rounded-md border border-slate-300 bg-white p-3 text-left text-slate-950 hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Building2 className="h-4 w-4 text-slate-800" />
            {loadingRole === 'hospital_admin' ? 'Signing in...' : 'Demo as Sparsh Admin'}
          </div>
          <span className="mt-1 text-[11px] text-slate-600">
            Self-update Sparsh simulated ER load &amp; ICU
          </span>
        </button>
      </div>
    </div>
  );
}
