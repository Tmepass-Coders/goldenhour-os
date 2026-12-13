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
    <section
      aria-label="Judge Demo Access"
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <h2 className="text-sm font-semibold text-slate-950">Judge Demo Access</h2>
        <span className="text-xs text-slate-500">
          Real Supabase Auth + RLS — no sign-up required
        </span>
      </div>

      {error && (
        <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('dispatch')}
          className="group flex items-center justify-between rounded-md border border-slate-300 bg-white px-3.5 py-3 text-left text-slate-950 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60"
        >
          <div className="flex items-center gap-2.5">
            <Radio className="h-4 w-4 shrink-0 text-slate-900" />
            <div>
              <div className="text-sm font-semibold">
                {loadingRole === 'dispatch' ? 'Signing in...' : '108 Dispatch'}
              </div>
              <div className="text-xs text-slate-500">Corridor map &amp; ETDC routing</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-900" />
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('er_desk')}
          className="group flex items-center justify-between rounded-md border border-slate-300 bg-white px-3.5 py-3 text-left text-slate-950 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60"
        >
          <div className="flex items-center gap-2.5">
            <Stethoscope className="h-4 w-4 shrink-0 text-emerald-700" />
            <div>
              <div className="text-sm font-semibold">
                {loadingRole === 'er_desk' ? 'Signing in...' : 'Sparsh ER Desk'}
              </div>
              <div className="text-xs text-slate-500">Incoming mock handovers</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-900" />
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('hospital_admin')}
          className="group flex items-center justify-between rounded-md border border-slate-300 bg-white px-3.5 py-3 text-left text-slate-950 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60"
        >
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="text-sm font-semibold">
                {loadingRole === 'hospital_admin' ? 'Signing in...' : 'Sparsh Hospital Admin'}
              </div>
              <div className="text-xs text-slate-500">ER load, ICU &amp; assets</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-900" />
        </button>
      </div>
    </section>
  );
}
