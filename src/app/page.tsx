'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Activity, AlertTriangle, ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { JudgeDemoBar } from '../components/JudgeDemoBar';

export default function HomeGatewayPage() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-950">GoldenHour OS</h1>
              <p className="text-xs text-slate-600">
                Bengaluru North/NW Corridor Trauma Routing &amp; Handover PoC
              </p>
            </div>
          </div>
          <span className="rounded border border-slate-300 bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold text-slate-800">
            SIMULATED HOSPITAL STATUSES
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* Dual Portal Cards */}
        <div className="grid gap-5 md:grid-cols-2">
          {/* Public Bystander Portal */}
          <section className="flex flex-col justify-between rounded-lg border-2 border-red-700 bg-white p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded bg-red-100 px-2.5 py-1 font-mono text-[11px] font-bold text-red-900">
                <AlertTriangle className="h-3.5 w-3.5" /> PUBLIC / BYSTANDER PORTAL — NO LOGIN
              </span>
              <h2 className="mt-3 text-xl font-bold text-slate-950">
                Report a Road Crash Immediately
              </h2>
              <p className="mt-2 text-sm text-slate-700">
                Fast, plain-language crash reporting designed for low-signal highways. Collects{' '}
                <strong>zero personal identity (no name, phone, or photo)</strong> and generates a
                single-SMS 2G backup string when offline.
              </p>
              <ul className="mt-3 space-y-1 text-xs text-slate-600">
                <li>• Deterministic severity assessment (zero LLM guessing)</li>
                <li>• Anonymous reporters see only their own report status receipt</li>
                <li>• Zero direct access to hospital loads or other incidents</li>
              </ul>
            </div>

            <Link
              href="/report"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-red-700 px-4 py-3 text-sm font-bold text-white hover:bg-red-800"
            >
              Open Public Crash Reporter (/report)
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>

          {/* Officials Portal */}
          <section className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-900">
                <Lock className="h-3.5 w-3.5" /> OFFICIALS PORTAL — ROLE-BASED LOGIN
              </span>
              <h2 className="mt-3 text-xl font-bold text-slate-950">
                108 Dispatch, ER Desk &amp; Hospital Admin
              </h2>
              <p className="mt-2 text-sm text-slate-700">
                Authenticated workspaces protected by Supabase Auth JWT verification and strict
                PostgreSQL Row-Level Security (RLS).
              </p>
              <ul className="mt-3 space-y-1 text-xs text-slate-600">
                <li>
                  • <strong>108 Dispatch (/ops/dispatch):</strong> Corridor map, ETDC routing,
                  dispatch confirmation
                </li>
                <li>
                  • <strong>ER Desk (/ops/er):</strong> Isolated to assigned hospital handovers &amp;
                  PM-RAHAT-style mock packet
                </li>
                <li>
                  • <strong>Hospital Admin (/ops/hospital):</strong> Self-updates own simulated ER
                  load &amp; ICU status
                </li>
              </ul>
            </div>

            <Link
              href="/ops/login"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800"
            >
              Sign In to Officials Portal (/ops/login)
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        </div>

        {/* One-Click Judge Demo Bar */}
        <JudgeDemoBar />

        {/* Honest Prototype Disclosure Footer */}
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Prototype Transparency Notice:</strong> Hospital trauma levels, PM-RAHAT
            designations, ER load percentages, and ICU counts are <strong>SIMULATED</strong> and do
            not represent real hospital accreditation or live occupancy. Pre-arrival ER packets are{' '}
            <strong>PM-RAHAT-style mock packets</strong>, not live MoRTH e-DAR or 108 CAD
            integrations.
          </p>
        </div>
      </main>
    </div>
  );
}
