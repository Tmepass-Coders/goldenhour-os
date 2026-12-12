'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Building2, KeyRound, Radio, Stethoscope } from 'lucide-react';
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
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-slate-700" />
          <h2 className="text-sm font-bold text-slate-950">
            Judge Demo Access — No Sign-Up Required
          </h2>
        </div>
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
          Real Supabase Auth + RLS
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        Each button signs into a separate pre-seeded Supabase Auth account via a server-only route
        (zero credentials in client code). Database policies isolate each role.
      </p>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('dispatch')}
          className="group flex flex-col justify-between rounded-lg border border-slate-900 bg-slate-900 p-3.5 text-left text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          <div className="flex w-full items-center justify-between">
            <Radio className="h-4 w-4 text-slate-200" />
            <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-bold">
              {loadingRole === 'dispatch' ? 'Signing in...' : '108 Dispatch Console'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">
              Corridor map, ETDC routing, 2G SMS ingest &amp; override log
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('er_desk')}
          className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left text-slate-950 transition-colors hover:border-slate-400 hover:bg-white disabled:opacity-60"
        >
          <div className="flex w-full items-center justify-between">
            <Stethoscope className="h-4 w-4 text-emerald-700" />
            <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-bold">
              {loadingRole === 'er_desk' ? 'Signing in...' : 'Sparsh ER Desk'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Isolated to Sparsh Yelahanka handovers &amp; mock intake packet
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={loadingRole !== null}
          onClick={() => handleDemoClick('hospital_admin')}
          className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left text-slate-950 transition-colors hover:border-slate-400 hover:bg-white disabled:opacity-60"
        >
          <div className="flex w-full items-center justify-between">
            <Building2 className="h-4 w-4 text-slate-700" />
            <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-bold">
              {loadingRole === 'hospital_admin' ? 'Signing in...' : 'Sparsh Hospital Admin'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Self-update simulated ER load, ICU beds &amp; asset availability
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
