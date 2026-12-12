'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Building2, Radio, Stethoscope } from 'lucide-react';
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
    <section aria-label="Judge Demo Access" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          One-Click Demo Workspaces
        </h2>
        <span className="font-mono text-[10px] font-medium text-emerald-700">
          Supabase Auth + RLS
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('dispatch')}
          className="group flex items-center justify-between rounded-xl border border-slate-900 bg-slate-900 px-4 py-3.5 text-left text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <Radio className="h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <div className="text-sm font-bold">
                {loadingRole === 'dispatch' ? 'Signing in...' : '108 Dispatch'}
              </div>
              <div className="text-[11px] text-slate-300">Corridor map &amp; ETDC routing</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('er_desk')}
          className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left text-slate-950 shadow-sm transition-colors hover:border-slate-400 disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <Stethoscope className="h-4 w-4 shrink-0 text-emerald-700" />
            <div>
              <div className="text-sm font-bold">
                {loadingRole === 'er_desk' ? 'Signing in...' : 'Sparsh ER Desk'}
              </div>
              <div className="text-[11px] text-slate-500">Incoming mock handovers</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('hospital_admin')}
          className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left text-slate-950 shadow-sm transition-colors hover:border-slate-400 disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <Building2 className="h-4 w-4 shrink-0 text-slate-700" />
            <div>
              <div className="text-sm font-bold">
                {loadingRole === 'hospital_admin' ? 'Signing in...' : 'Sparsh Admin'}
              </div>
              <div className="text-[11px] text-slate-500">ER load, ICU &amp; assets</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </section>
  );
}
